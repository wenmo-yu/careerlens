"""Pre-deployment configuration checks and explicit demo/unsafe warnings.

`Settings.validate_security` rejects a subset of invalid production settings at
API startup. This module adds a shared, redacted preflight report used by:

- `python -m app.core.preflight` before deployment;
- API production startup (errors block startup);
- `/api/v1/runtime/status` and `/api/v1/runtime/capabilities` for UI hints.

It never prints secret values, only pass/fail and guidance.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from typing import Any

from app.core.config import Settings, _strong_secret, get_settings

OFFLINE_AGENT_PROVIDERS = frozenset({"demo", "scripted"})
DEMO_AI_PROVIDERS = frozenset({"demo"})
SANDBOX_MODES = frozenset({"off", "appcontainer"})


def _has_key(value: str) -> bool:
    text = value.strip()
    return bool(text) and not text.startswith(("replace-with", "change-me"))


def _entry(
    checks: list[dict[str, Any]],
    *,
    code: str,
    ok: bool,
    severity: str,
    message: str,
) -> None:
    checks.append({
        "code": code,
        "ok": bool(ok),
        "severity": severity,
        "message": "检查通过" if ok else message,
    })


def evaluate_preflight(settings: Settings) -> dict[str, Any]:
    """Evaluate a Settings snapshot and return a redacted, listable report."""
    checks: list[dict[str, Any]] = []
    production = settings.app_env == "production"

    _entry(
        checks,
        code="production_env",
        ok=production,
        severity="warning",
        message=(
            "当前不是 APP_ENV=production：鉴权、自动建表与演示模型等仅适合本机，"
            "对公网开放前必须切换到 production 组合并完成预检。"
        ),
    )
    _entry(
        checks,
        code="auth_mode",
        ok=settings.auth_mode == "required",
        severity="error" if production else "warning",
        message=(
            "AUTH_MODE 未设为 required：未登录请求可能访问业务 API。"
            if production else
            "AUTH_MODE 未设为 required：当前适合本机/演示，不要直接暴露到公网。"
        ),
    )
    _entry(
        checks,
        code="auto_create_schema",
        ok=not settings.auto_create_schema,
        severity="error" if production else "warning",
        message=(
            "AUTO_CREATE_SCHEMA=true：生产环境应由迁移任务建表，而不是启动时自动改 schema。"
            if production else
            "AUTO_CREATE_SCHEMA=true：本地启动会自动建表；生产请关闭并使用迁移。"
        ),
    )
    demo_ai = settings.ai_provider in DEMO_AI_PROVIDERS
    _entry(
        checks,
        code="demo_ai_provider",
        ok=not (production and demo_ai),
        severity="error",
        message=(
            "AI_PROVIDER=demo：当前是确定性演示模型，不代表真实模型效果；"
            "生产请切换为受支持的模型 provider。"
        ),
    )
    if not production and demo_ai:
        _entry(
            checks,
            code="demo_mode",
            ok=False,
            severity="warning",
            message="AI_PROVIDER=demo：当前使用确定性演示模型，无网络/无密钥，结果不代表真实模型质量。",
        )
    if settings.auth_mode != "disabled":
        _entry(
            checks,
            code="strong_auth_pepper",
            ok=_strong_secret(settings.auth_token_pepper),
            severity="error",
            message=(
                "AUTH_TOKEN_PEPPER 需要至少 32 个字符、足够的随机字符种类，"
                "且不能使用 replace-with/change-me 占位值。"
            ),
        )
    if production:
        _entry(
            checks,
            code="mcp_auth_mode",
            ok=settings.mcp_auth_mode == "required",
            severity="error",
            message="MCP_AUTH_MODE 必须在生产环境设为 required，避免 MCP 端无鉴权暴露。",
        )
        origins = settings.cors_origin_list
        _entry(
            checks,
            code="https_cors_origins",
            ok=bool(origins) and all(origin.startswith("https://") for origin in origins),
            severity="error",
            message="CORS_ORIGINS 在生产环境必须显式配置，且每个来源都使用 https://。",
        )
        if settings.retrieval_backend != "local":
            _entry(
                checks,
                code="vector_api_key",
                ok=_strong_secret(settings.qdrant_api_key),
                severity="error",
                message=(
                    "语义/向量检索已启用，但 QDRANT_API_KEY 不是强度足够的密钥；"
                    "生产请配置强密钥或显式改用本地检索。"
                ),
            )
    if settings.ai_provider not in DEMO_AI_PROVIDERS:
        _entry(
            checks,
            code="model_api_key",
            ok=_has_key(settings.ai_api_key),
            severity="error",
            message="AI_PROVIDER 不是 demo，但 AI_API_KEY 缺失或仍是占位值，生成链路会失败。",
        )
    if settings.agent_model_provider not in OFFLINE_AGENT_PROVIDERS:
        _entry(
            checks,
            code="agent_model_api_key",
            ok=_has_key(settings.ai_api_key),
            severity="error",
            message=(
                "AGENT_MODEL_PROVIDER 需要真实模型凭据，但 AI_API_KEY 缺失或仍是占位值。"
            ),
        )
    if production and settings.agent_runtime_enabled and (
        settings.agent_model_provider in OFFLINE_AGENT_PROVIDERS
    ):
        _entry(
            checks,
            code="demo_agent_model",
            ok=False,
            severity="error",
            message="生产环境开启持久 Agent 时不能使用 demo/scripted 模型 provider。",
        )
    if settings.agent_sandbox not in SANDBOX_MODES:
        _entry(
            checks,
            code="invalid_sandbox_mode",
            ok=False,
            severity="error",
            message="AGENT_SANDBOX 只能是 off 或 appcontainer。",
        )
    if settings.agent_sandbox == "appcontainer" and not settings.agent_sandbox_runtime.strip():
        _entry(
            checks,
            code="missing_sandbox_runtime",
            ok=False,
            severity="error",
            message=(
                "AGENT_SANDBOX=appcontainer 需要 AGENT_SANDBOX_RUNTIME 指向已暂存的运行时目录。"
            ),
        )
    if production and settings.agent_runtime_enabled and settings.agent_sandbox == "off":
        _entry(
            checks,
            code="agent_sandbox_off",
            ok=False,
            severity="warning",
            message=(
                "持久 Agent 已开启但 AGENT_SANDBOX=off：CLI 仍在宿主进程运行，"
                "生产建议先准备 AppContainer 运行时再启用沙箱。"
            ),
        )
    if production and not settings.agent_runtime_enabled:
        _entry(
            checks,
            code="agent_runtime_disabled",
            ok=False,
            severity="warning",
            message="AGENT_RUNTIME_ENABLED=false：持久 Agent scheduler/CLI 不会启动。",
        )
    if production and settings.auth_registration_enabled and not _strong_secret(
        settings.auth_registration_secret
    ):
        _entry(
            checks,
            code="weak_registration_secret",
            ok=False,
            severity="error",
            message="生产开启注册时必须配置强 AUTH_REGISTRATION_SECRET。",
        )
    if production and settings.ops_access_token and not _strong_secret(settings.ops_access_token):
        _entry(
            checks,
            code="weak_ops_token",
            ok=False,
            severity="error",
            message="OPS_ACCESS_TOKEN 已配置但不是强密钥。",
        )

    errors = [
        {"code": item["code"], "message": item["message"]}
        for item in checks
        if not item["ok"] and item["severity"] == "error"
    ]
    warnings = [
        {"code": item["code"], "message": item["message"]}
        for item in checks
        if not item["ok"] and item["severity"] == "warning"
    ]
    return {
        "status": "failed" if errors else "passed",
        "app_env": settings.app_env,
        "summary": {
            "checks": len(checks),
            "errors": len(errors),
            "warnings": len(warnings),
        },
        "checks": checks,
        "errors": errors,
        "warnings": warnings,
    }


def _render_text(report: dict[str, Any]) -> str:
    lines = [
        f"CareerLens deployment preflight: {report['status'].upper()} "
        f"(app_env={report['app_env']}, errors={report['summary']['errors']}, "
        f"warnings={report['summary']['warnings']})",
    ]
    for item in report["errors"]:
        lines.append(f"  ERROR   {item['code']}: {item['message']}")
    for item in report["warnings"]:
        lines.append(f"  WARNING {item['code']}: {item['message']}")
    if not report["errors"] and not report["warnings"]:
        lines.append("  All configured checks passed.")
    return "\n".join(lines)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validate CareerLens deployment configuration without printing secrets"
    )
    parser.add_argument("--json", action="store_true", help="Print the full report as JSON")
    parser.add_argument(
        "--env-file", help="Read configuration from an env file instead of process env",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    settings = Settings(_env_file=args.env_file) if args.env_file else get_settings()
    report = evaluate_preflight(settings)
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(_render_text(report))
    return 0 if report["status"] == "passed" else 1


if __name__ == "__main__":
    sys.exit(main())
