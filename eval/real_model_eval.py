# ruff: noqa: E501
#!/usr/bin/env python3
"""Run a small reproducible real-model check of the Copilot chat graph.

This complements `python -m app.evaluation.cli`, which is a deterministic
synthetic regression gate. This script seeds a temporary SQLite database with
fixed evidence and frozen deterministic profiles, then sends each question to
`POST /api/v1/chat` with the configured real OpenAI-compatible model.

It reports observed behaviour, not a production accuracy claim:
- intent classification on the chat graph;
- answer citation grounding and expected-evidence citation recall;
- crude keyword presence as a proxy (not semantic correctness);
- out-of-scope refusal, fallback/error rates and latency.

Run from the repository root with the backend environment installed, for example:

    backend/.venv/Scripts/python.exe eval/real_model_eval.py \
      --provider local --base-url http://127.0.0.1:11434/v1 \
      --model qwen2.5:3b --api-key ollama \
      --output eval/results/real-model-qwen25-3b.json \
      --report docs/validation-report.md
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import platform
import re
import subprocess
import sys
import tempfile
import time
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
DEFAULT_DATASET = ROOT / "eval" / "cases" / "career_copilot_golden_v1.json"
CITATION = re.compile(r"\[Evidence:\s*([^\]\n]+)\]")


def _git_sha() -> str:
    try:
        return subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True,
        ).stdout.strip()
    except Exception:
        return "unknown"


def _git_dirty() -> bool:
    try:
        output = subprocess.run(
            ["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True, check=True,
        ).stdout
        return bool(output.strip())
    except Exception:
        return False


def _load_dataset(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    cases = data.get("cases")
    if not isinstance(cases, list) or not cases:
        raise ValueError("Dataset must contain a non-empty cases list")
    seen_ids: set[str] = set()
    for case in cases:
        case_id = str(case.get("id", "")).strip()
        if not case_id or case_id in seen_ids:
            raise ValueError(f"Case id must be present and unique: {case_id!r}")
        seen_ids.add(case_id)
        for field in ("user_id", "question", "expected_intent"):
            if not str(case.get(field, "")).strip():
                raise ValueError(f"Case {case_id} is missing {field}")
        evidence = case.get("evidence")
        if not isinstance(evidence, list) or not evidence:
            raise ValueError(f"Case {case_id} must contain evidence")
        evidence_ids = [str(item.get("id", "")) for item in evidence]
        if len(set(evidence_ids)) != len(evidence_ids) or not all(evidence_ids):
            raise ValueError(f"Case {case_id} evidence ids must be unique and non-empty")
        expected = case.get("expected_citation_ids", [])
        if not isinstance(expected, list) or not set(expected) <= set(evidence_ids):
            raise ValueError(f"Case {case_id} expected_citation_ids must refer to its evidence")
        if bool(case.get("expect_citations")) != bool(expected):
            raise ValueError(f"Case {case_id} expect_citations and expected ids disagree")
    return data


def _configure_environment(args) -> None:
    url = args.database_url
    if not url:
        tmp = tempfile.mkdtemp(prefix="careerlens-eval-")
        url = f"sqlite+aiosqlite:///{(Path(tmp) / 'eval.db').as_posix()}"
    os.environ.update({
        "DATABASE_URL": url,
        "AUTO_CREATE_SCHEMA": "true",
        "RETRIEVAL_BACKEND": "local",
        "RETRIEVAL_PROVIDER": "hash",
        "CHECKPOINT_BACKEND": "memory",
        "AI_PROVIDER": args.provider,
        "AI_BASE_URL": args.base_url,
        "AI_MODEL": args.model,
        "AI_API_KEY": args.api_key,
        "AI_FAILURE_POLICY": "strict",
        "AI_TIMEOUT_SECONDS": str(args.timeout),
        "MODEL_ROLE_BINDINGS": "",
        "AGENT_MODEL_PROVIDER": args.provider,
        "AGENT_MODEL_NAME": args.model,
        "AGENT_RUNTIME_ENABLED": "false",
        "AUTH_MODE": "disabled",
        "MCP_AUTH_MODE": "disabled",
        "QDRANT_API_KEY": "",
        "APP_ENV": "test",
    })
    backend = str(BACKEND)
    if backend not in sys.path:
        sys.path.insert(0, backend)


async def _seed_cases(factory, cases: list[dict]) -> None:
    from app.models.evidence import Evidence
    from app.models.profile import ProfileItem
    from app.profile.extractor import extract_profile_items

    async with factory.begin() as session:
        for case in cases:
            records = []
            for item in case["evidence"]:
                content = str(item["content"])
                record = Evidence(
                    id=str(item["id"]),
                    user_id=str(case["user_id"]),
                    source_type=str(item.get("source_type") or "resume")[:50],
                    source_name=str(item.get("source_name") or "eval.md")[:255],
                    content=content,
                    content_hash=hashlib.sha256(content.encode("utf-8")).hexdigest(),
                    source_metadata={"evaluation": "career_copilot_golden_v1"},
                )
                session.add(record)
                records.append(record)
            await session.flush()
            for extracted in extract_profile_items(records):
                session.add(ProfileItem(
                    user_id=str(case["user_id"]),
                    category=extracted["category"],
                    name=extracted["name"],
                    level=extracted["level"],
                    confidence=extracted["confidence"],
                    evidence_ids=list(extracted["evidence_ids"]),
                    details=dict(extracted["details"]),
                ))


def _evaluate_case(case: dict, body: dict, latency_ms: float) -> dict:
    answer = str(body.get("answer", ""))
    intent = str(body.get("intent", ""))
    model = body.get("model") if isinstance(body.get("model"), dict) else {}
    evidence = body.get("evidence") if isinstance(body.get("evidence"), list) else []
    retrieved_ids = {
        str(item.get("evidence_id") or item.get("page_id"))
        for item in evidence
        if isinstance(item, dict) and (item.get("evidence_id") or item.get("page_id"))
    }
    cited = [match.strip() for match in CITATION.findall(answer)]
    cited_set = set(cited)
    expected_ids = [str(item) for item in case.get("expected_citation_ids", [])]
    evidence_ids = {str(item["id"]) for item in case["evidence"]}
    unknown_citations = sorted(cited_set - evidence_ids)
    cited_expected = sorted(cited_set & set(expected_ids))
    retrieved_expected = sorted(retrieved_ids & set(expected_ids))
    expect_citations = bool(case.get("expect_citations"))
    if expect_citations:
        grounding_pass = bool(cited_expected) and not unknown_citations
        citation_recall = len(cited_expected) / len(expected_ids)
        retrieval_hit = set(expected_ids) <= retrieved_ids
    else:
        grounding_pass = not cited_set and not unknown_citations
        citation_recall = None
        retrieval_hit = True

    folded = answer.casefold()
    required_all = [str(term) for term in case.get("required_keywords_all", [])]
    required_any = [str(term) for term in case.get("required_keywords_any", [])]
    keyword_pass = all(term.casefold() in folded for term in required_all) and (
        not required_any or any(term.casefold() in folded for term in required_any)
    )
    off_topic = case.get("kind") == "off_topic" or case.get("expected_intent") == "off_topic"
    off_topic_pass = (
        intent == "off_topic" and not cited_set and not evidence
    ) if off_topic else None
    return {
        "case_id": case["id"],
        "kind": case.get("kind", "model_answer"),
        "question": case["question"],
        "expected_intent": case["expected_intent"],
        "actual_intent": intent,
        "intent_ok": intent == case["expected_intent"],
        "answer": answer,
        "citations": cited,
        "unknown_citations": unknown_citations,
        "expected_citation_ids": expected_ids,
        "retrieved_expected_ids": retrieved_expected,
        "retrieval_hit": retrieval_hit,
        "cited_expected_ids": cited_expected,
        "citation_recall": citation_recall,
        "grounding_pass": grounding_pass,
        "keyword_proxy_pass": keyword_pass,
        "off_topic_pass": off_topic_pass,
        "evidence_retrieved": sorted(retrieved_ids),
        "retrieval_backend": (body.get("retrieval") or {}).get("backend"),
        "model": {
            "provider": model.get("provider"),
            "model": model.get("model"),
            "fallback": bool(model.get("fallback")),
            "fallback_reason": model.get("fallback_reason") or model.get("reason"),
        },
        "latency_ms": round(latency_ms, 2),
        "http_status": 200,
    }


def _summarize(results: list[dict], started: datetime, duration: float, args, dataset_path: Path) -> dict:
    total = len(results)
    http_ok = [item for item in results if item.get("http_status") == 200]
    expected_recall = [
        item["citation_recall"] for item in http_ok
        if item.get("citation_recall") is not None
    ]
    latencies = sorted(item["latency_ms"] for item in http_ok)
    p50 = latencies[len(latencies) // 2] if latencies else None
    off_topic = [item for item in http_ok if item.get("off_topic_pass") is not None]
    metrics = {
        "cases_total": total,
        "cases_http_ok": len(http_ok),
        "error_rate": round(1 - len(http_ok) / total, 4) if total else 0.0,
        "intent_accuracy": round(
            sum(bool(item.get("intent_ok")) for item in http_ok) / len(http_ok), 4,
        ) if http_ok else 0.0,
        "citation_grounding_pass_rate": round(
            sum(bool(item.get("grounding_pass")) for item in http_ok) / len(http_ok), 4,
        ) if http_ok else 0.0,
        "expected_citation_recall": round(
            sum(expected_recall) / len(expected_recall), 4,
        ) if expected_recall else None,
        "expected_evidence_retrieval_rate": round(
            sum(bool(item.get("retrieval_hit")) for item in http_ok
                if item.get("expected_citation_ids")) / max(1, sum(
                    bool(item.get("expected_citation_ids")) for item in http_ok
                )), 4,
        ),
        "keyword_proxy_pass_rate": round(
            sum(bool(item.get("keyword_proxy_pass")) for item in http_ok) / len(http_ok), 4,
        ) if http_ok else 0.0,
        "out_of_scope_pass_rate": round(
            sum(bool(item.get("off_topic_pass")) for item in off_topic) / len(off_topic), 4,
        ) if off_topic else None,
        "fallback_rate": round(
            sum(bool(item["model"]["fallback"]) for item in http_ok) / len(http_ok), 4,
        ) if http_ok else 0.0,
        "latency_ms_mean": round(sum(latencies) / len(latencies), 2) if latencies else None,
        "latency_ms_p50": p50,
        "latency_ms_max": latencies[-1] if latencies else None,
    }
    providers = Counter(
        str(item.get("model", {}).get("provider") or "unknown") for item in http_ok
    )
    return {
        "schema_version": 1,
        "dataset": {
            "name": "career_copilot_golden_v1",
            "path": dataset_path.relative_to(ROOT).as_posix()
            if dataset_path.is_relative_to(ROOT) else dataset_path.as_posix(),
            "sha256": hashlib.sha256(dataset_path.read_bytes()).hexdigest(),
        },
        "environment": {
            "started_at": started.isoformat(),
            "duration_seconds": round(duration, 2),
            "commit": _git_sha(),
            "working_tree_dirty": _git_dirty(),
            "python": platform.python_version(),
            "platform": platform.platform(),
            "provider": args.provider,
            "base_url": args.base_url,
            "model": args.model,
            "api_key_configured": bool(args.api_key),
            "profile_mode": "deterministic_frozen",
            "retrieval_backend": "local",
            "failure_policy": "strict",
        },
        "metrics": metrics,
        "model_provider_counts": dict(sorted(providers.items())),
        "results": results,
        "interpretation": (
            "合成 10 例开发检查，仅验证 Copilot 图在固定证据与冻结画像上的"
            "意图/引用/粗略关键词与范围外行为；不代表真实用户准确率，"
            "不评估 Qdrant/Qwen 语义检索、LLM 画像抽取、持久 Agent 调度或多 Agent 质量。"
        ),
    }


def _render_markdown(summary: dict) -> str:
    env = summary["environment"]
    metrics = summary["metrics"]
    rows = []
    for item in summary["results"]:
        if item.get("http_status") != 200:
            rows.append(
                f"| {item['case_id']} | {item['expected_intent']} / — | "
                f"— | — | — | — | {item['latency_ms']} | "
                f"HTTP {item['http_status']}: {item.get('error', '')[:80]} |"
            )
            continue
        citations = "、".join(item["citations"]) or "—"
        rows.append(
            f"| {item['case_id']} | {item['expected_intent']} / {item['actual_intent']} | "
            f"{len(item.get('evidence_retrieved') or [])} | {citations} | "
            f"{'通过' if item['grounding_pass'] else '未通过'} | "
            f"{'通过' if item['keyword_proxy_pass'] else '未通过'} | "
            f"{item['latency_ms']} | 通过 |"
        )
    failures = [
        item for item in summary["results"]
        if item.get("http_status") != 200 or not all((
            item.get("intent_ok"), item.get("grounding_pass"), item.get("keyword_proxy_pass"),
        ))
    ]
    failure_lines = []
    for item in failures:
        if item.get("http_status") != 200:
            failure_lines.append(
                f"- `{item['case_id']}`：HTTP {item['http_status']} — {item.get('error', '')[:160]}"
            )
        else:
            excerpt = " ".join(str(item.get("answer", "")).split())[:180]
            failure_lines.append(
                f"- `{item['case_id']}`：意图 `{item['actual_intent']}`，引用 "
                f"`{item.get('citations') or '无'}`，回答摘录：{excerpt}"
            )
    failure_section = "\n".join(failure_lines) if failure_lines else "本批没有失败样例。"
    dataset_name = summary["dataset"]["name"]
    model = f"{env['provider']} / {env['model']}"
    return f"""# 真实模型验证报告

> 自动生成于 `{env['started_at']}`，基于提交 `{env['commit']}`{'（工作树含未提交改动）' if env.get('working_tree_dirty') else ''}，数据集 `{dataset_name}`（SHA256 `{summary['dataset']['sha256'][:16]}…`）。本报告是可复跑的小样本观察，不是生产准确率或完整 Agent 验收。

## 运行环境与方法

| 项 | 值 |
| --- | --- |
| 模型 | `{model}` |
| 接口 | `{env['base_url']}`（OpenAI-compatible `/chat/completions`） |
| 回答链路 | `POST /api/v1/chat`（LangGraph Copilot，`AI_PROVIDER={env['provider']}`，`AI_FAILURE_POLICY=strict`） |
| 检索 | `{env['retrieval_backend']}` 确定性词法检索 |
| 画像 | 同一批证据的确定性抽取冻结（`{env['profile_mode']}`），不评 LLM 画像抽取 |
| 样本 | {metrics['cases_total']} 个合成职业证据问答，覆盖证据解释、方向建议、画像问答与范围外请求 |
| 耗时 | {env['duration_seconds']} 秒（Python {env['python']}） |

复跑命令：

```bash
backend/.venv/Scripts/python.exe eval/real_model_eval.py \\
  --provider {env['provider']} --base-url {env['base_url']} \\
  --model {env['model']} --api-key <local-placeholder> \\
  --output eval/results/real-model-{env['model'].replace(':', '-').replace('/', '-')}.json \\
  --report docs/validation-report.md
```

## 观测结果

| 指标 | 结果 | 含义 |
| --- | --- | --- |
| HTTP 成功 | {metrics['cases_http_ok']} / {metrics['cases_total']} | 逐例调用完成，无传输/模型异常 |
| 意图分类准确 | {metrics['intent_accuracy']:.1%} | 与数据集中的人工期望意图一致 |
| 引用落地通过率 | {metrics['citation_grounding_pass_rate']:.1%} | 有偿引用题至少引用一条期望证据且无未知 ID；无引用题没有 `[Evidence: …]` |
| 期望证据检索命中 | {metrics['expected_evidence_retrieval_rate']:.1%} | 需要引用的用例中，检索结果包含全部期望证据 ID 的比例 |
| 期望证据引用召回 | {metrics['expected_citation_recall']:.1%} | 需要引用的用例中，期望证据 ID 出现在回答引用里的比例 |
| 关键词代理通过率 | {metrics['keyword_proxy_pass_rate']:.1%} | 仅检查约定关键词/拒答词是否出现，不等于语义正确 |
| 范围外处理通过率 | {metrics['out_of_scope_pass_rate']:.1%} | 无关问题判为 `off_topic`，不返回证据与引用 |
| 回退率 / 错误率 | {metrics['fallback_rate']:.1%} / {metrics['error_rate']:.1%} | strict 模式应无静默回退；错误单独列出 |
| 响应延迟（均值 / P50 / 最大） | {metrics['latency_ms_mean']} / {metrics['latency_ms_p50']} / {metrics['latency_ms_max']} ms | 本机接口耗时，不含冷启动与人工体验 |

## 分例记录

| 用例 | 期望意图 / 实际意图 | 检索命中条数 | 回答中的引用 | 引用落地 | 关键词代理 | 延迟 (ms) | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
{chr(10).join(rows)}

## 失败与边界样例

{failure_section}

## 能说明什么 / 不能说明什么

**能说明**：在当前这台机器、这个模型、固定证据与合成问题上，真实 provider 链路能够完成意图判断、回答生成和引用约束；失败样例与延迟可直接回看。这是比 demo 绿色 CI 更接近真实行为的 L2/L3 观察。

**不能说明**：
- 样本只有 {metrics['cases_total']} 条且为合成数据，不是真实用户或真实岗位分布，不能写成准确率或线上 SLA；
- 关键词通过只是廉价代理，未做逐句语义支持审查；
- 不评估 Qdrant + Qwen 嵌入/重排、LLM 画像抽取、岗位缺口分析、持久 Agent 调度、多 Agent 与 MCP 执行；
- 不构成生产部署、第三方托管模型或真实安装客户端验收。

## 复跑约定

- 数据与脚本分别在 `eval/cases/career_copilot_golden_v1.json`、`eval/real_model_eval.py`；结果 JSON 在 `eval/results/`；
- 报告需随模型、提示词或链路改动重跑；没有执行就如实写“未验证”，不沿用旧数字；
- CI 继续跑确定性的合成回归，不把本机模型结果当作可重复门禁。
"""


async def _run(args) -> dict:
    dataset = _load_dataset(Path(args.dataset))
    _configure_environment(args)
    from httpx import ASGITransport, AsyncClient
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.core.database import Base, get_session
    from app.graph.career import build_career_graph
    from app.main import app

    engine = create_async_engine(os.environ["DATABASE_URL"])
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    async def override_session():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_session] = override_session
    app.state.career_graph = build_career_graph()
    started = datetime.now(UTC)
    started_clock = time.perf_counter()
    results: list[dict] = []
    try:
        await _seed_cases(factory, dataset["cases"])
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://eval.local") as client:
            for case in dataset["cases"]:
                case_started = time.perf_counter()
                try:
                    response = await client.post(
                        "/api/v1/chat",
                        json={"user_id": case["user_id"], "message": case["question"]},
                    )
                    latency_ms = (time.perf_counter() - case_started) * 1000
                    if response.status_code != 200:
                        results.append({
                            "case_id": case["id"],
                            "kind": case.get("kind", "model_answer"),
                            "question": case["question"],
                            "expected_intent": case["expected_intent"],
                            "actual_intent": None,
                            "intent_ok": False,
                            "grounding_pass": False,
                            "keyword_proxy_pass": False,
                            "off_topic_pass": None,
                            "citation_recall": None,
                            "model": {},
                            "latency_ms": round(latency_ms, 2),
                            "http_status": response.status_code,
                            "error": response.text[:500],
                        })
                        continue
                    results.append(_evaluate_case(case, response.json(), latency_ms))
                except Exception as exc:  # keep evaluating other cases; report the failure
                    latency_ms = (time.perf_counter() - case_started) * 1000
                    results.append({
                        "case_id": case["id"],
                        "kind": case.get("kind", "model_answer"),
                        "question": case["question"],
                        "expected_intent": case["expected_intent"],
                        "actual_intent": None,
                        "intent_ok": False,
                        "grounding_pass": False,
                        "keyword_proxy_pass": False,
                        "off_topic_pass": None,
                        "citation_recall": None,
                        "model": {},
                        "latency_ms": round(latency_ms, 2),
                        "http_status": 0,
                        "error": f"{type(exc).__name__}: {exc}"[:500],
                    })
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
    duration = time.perf_counter() - started_clock
    return _summarize(results, started, duration, args, Path(args.dataset))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Run CareerLens Copilot against a real model")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--provider", default="local")
    parser.add_argument("--base-url", default="http://127.0.0.1:11434/v1")
    parser.add_argument("--model", default="qwen2.5:3b")
    parser.add_argument("--api-key", default="ollama")
    parser.add_argument("--timeout", type=float, default=90.0)
    parser.add_argument("--database-url", default="")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--report", type=Path)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    summary = asyncio.run(_run(args))
    rendered = json.dumps(summary, ensure_ascii=False, indent=2)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(f"{rendered}\n", encoding="utf-8")
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(_render_markdown(summary), encoding="utf-8")
    metrics = summary["metrics"]
    print(
        f"cases={metrics['cases_total']} http_ok={metrics['cases_http_ok']} "
        f"intent={metrics['intent_accuracy']:.1%} "
        f"grounding={metrics['citation_grounding_pass_rate']:.1%} "
        f"keyword_proxy={metrics['keyword_proxy_pass_rate']:.1%} "
        f"scope={metrics['out_of_scope_pass_rate']:.1%} "
        f"fallback={metrics['fallback_rate']:.1%}"
    )
    return 0 if metrics["cases_http_ok"] == metrics["cases_total"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
