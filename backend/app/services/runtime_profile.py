"""Describe what the AI/retrieval stack is configured to do and can really do.

Three states are deliberately kept apart, because collapsing them is how a
deployment ends up claiming semantic search it does not have:

- configured: the env var / template says so;
- enabled: the code path will actually use it on the next call;
- degraded: the call fell back (reported per response by retrieval/model
  diagnostics, not here).

This module is read-only and redacted: no keys, prompts, URLs with credentials or
model responses. `key_present` is a boolean, never the value.
"""

from app.core.config import Settings
from app.retrieval.providers import embedding_fingerprint

# Providers that run without any remote credential (ADR/W05 profile table).
OFFLINE_MODEL_PROVIDERS = frozenset({"demo", "scripted"})

PROFILE_LABELS = {
    "demo": "Demo：无密钥，确定性规则 + 本地词法检索",
    "learning": "Learning：真实模型或语义向量已启用",
    "full": "Full：语义检索 + 持久 Agent",
    "custom": "Custom：组合不在三档模板内，按实际诊断判断",
}


def _key_present(settings: Settings) -> bool:
    value = settings.ai_api_key.strip()
    return bool(value) and not value.startswith("replace-with")


def embedding_is_semantic(settings: Settings) -> bool:
    """Hash embeddings are a deterministic lexical approximation, not semantics."""
    return settings.retrieval_provider == "qwen"


def profile_name(settings: Settings) -> str:
    semantic = embedding_is_semantic(settings)
    real_model = settings.ai_provider not in OFFLINE_MODEL_PROVIDERS
    if not semantic and not real_model:
        # Compose default is `auto` with hash embeddings: still the offline demo
        # stack, just with a local Qdrant container available.
        return "demo" if settings.retrieval_backend in {"local", "auto"} else "custom"
    if semantic and real_model and settings.agent_runtime_enabled:
        return "full"
    if semantic or real_model:
        return "learning"
    return "custom"


def warnings_for(settings: Settings) -> list[dict]:
    """Configuration combinations that would otherwise read as more than they are."""
    warnings: list[dict] = []
    if settings.retrieval_backend != "local" and not embedding_is_semantic(settings):
        warnings.append({
            "code": "hash_embedding_not_semantic",
            "message": (
                "向量库已配置，但 RETRIEVAL_PROVIDER=hash：检索仍是词法近似排序，"
                "不是语义向量；需要语义检索请用 learning 模板。"
            ),
        })
    if settings.rerank_stages_enabled and not embedding_is_semantic(settings):
        warnings.append({
            "code": "rerank_falls_back_to_lexical",
            "message": "精排阶段已开启，但 provider 不是 qwen，fine 阶段实际仍是词法重排。",
        })
    if settings.ai_provider not in OFFLINE_MODEL_PROVIDERS and not _key_present(settings):
        warnings.append({
            "code": "model_key_missing",
            "message": (
                "AI_PROVIDER 不是 demo，但没有可用的 AI_API_KEY："
                "生成链路会在启动或首轮失败。"
            ),
        })
    if (
        settings.agent_model_provider not in OFFLINE_MODEL_PROVIDERS
        and not _key_present(settings)
    ):
        warnings.append({
            "code": "agent_model_key_missing",
            "message": (
                "AGENT_MODEL_PROVIDER 需要密钥，当前未配置：持久 Agent 无法调用真实模型。"
            ),
        })
    if profile_name(settings) in {"learning", "full"} and (
        settings.retrieval_backend == "local"
    ):
        warnings.append({
            "code": "vector_backend_disabled",
            "message": (
                "已启用真实模型/语义向量配置，但 RETRIEVAL_BACKEND=local："
                "本次检索只走本地词法。"
            ),
        })
    return warnings


def describe_runtime(settings: Settings) -> dict:
    """Redacted summary safe to show in settings and probe responses."""
    semantic = embedding_is_semantic(settings)
    name = profile_name(settings)
    return {
        "profile": name,
        "label": PROFILE_LABELS[name],
        "retrieval": {
            "configured_backend": settings.retrieval_backend,
            "embedding": settings.retrieval_provider,
            "semantic_embeddings": semantic,
            "sparse": "blake2b-32-terms-idf-v1",
            "fusion": "rrf",
            "rerank_stages": settings.rerank_stages_enabled,
            "fingerprint": embedding_fingerprint(settings),
            "requires_model_download": semantic,
        },
        "model": {
            "configured_provider": settings.ai_provider,
            "requires_key": settings.ai_provider not in OFFLINE_MODEL_PROVIDERS,
            "key_present": _key_present(settings),
            "failure_policy": settings.ai_failure_policy,
            "agent_provider": settings.agent_model_provider,
            "agent_requires_key": settings.agent_model_provider not in OFFLINE_MODEL_PROVIDERS,
        },
        "warnings": warnings_for(settings),
    }
