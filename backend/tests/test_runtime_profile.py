"""W05: the runtime profile must not let "configured" read as "actually running"."""

from types import SimpleNamespace

from app.services.runtime_profile import describe_runtime, profile_name, warnings_for

DEFAULTS = dict(
    retrieval_backend="local",
    retrieval_provider="hash",
    rerank_stages_enabled=False,
    embedding_dimension=384,
    qwen_embedding_model="Qwen/Qwen3-Embedding-0.6B",
    qwen_embedding_revision="rev-1",
    retrieval_query_instruction="retrieve",
    ai_provider="demo",
    ai_api_key="",
    ai_failure_policy="allow_fallback",
    agent_model_provider="demo",
    agent_runtime_enabled=False,
)


def _settings(**overrides):
    return SimpleNamespace(**{**DEFAULTS, **overrides})


def test_offline_defaults_are_demo_without_warnings():
    settings = _settings()
    profile = describe_runtime(settings)
    assert profile["profile"] == "demo"
    assert profile["retrieval"]["semantic_embeddings"] is False
    assert profile["model"] == {
        "configured_provider": "demo",
        "requires_key": False,
        "key_present": False,
        "failure_policy": "allow_fallback",
        "agent_provider": "demo",
        "agent_requires_key": False,
    }
    assert profile["warnings"] == []


def test_default_auto_backend_is_still_demo():
    assert profile_name(_settings(retrieval_backend="auto")) == "demo"


def test_qdrant_with_hash_is_flagged_as_lexical():
    settings = _settings(retrieval_backend="qdrant")
    profile = describe_runtime(settings)
    assert profile["retrieval"]["semantic_embeddings"] is False
    codes = [warning["code"] for warning in profile["warnings"]]
    assert "hash_embedding_not_semantic" in codes
    assert profile["profile"] == "custom"


def test_semantic_embeddings_with_local_backend_is_learning_with_warning():
    settings = _settings(retrieval_provider="qwen")
    profile = describe_runtime(settings)
    assert profile["profile"] == "learning"
    assert profile["retrieval"]["requires_model_download"] is True
    codes = [warning["code"] for warning in profile["warnings"]]
    assert "vector_backend_disabled" in codes


def test_full_profile_requires_semantics_models_and_agent_runtime():
    settings = _settings(
        retrieval_backend="qdrant", retrieval_provider="qwen",
        ai_provider="deepseek", ai_api_key="sk-test", agent_runtime_enabled=True,
    )
    profile = describe_runtime(settings)
    assert profile["profile"] == "full"
    assert profile["warnings"] == []
    assert profile["model"]["key_present"] is True


def test_missing_key_is_reported_without_leaking_a_placeholder():
    settings = _settings(ai_provider="deepseek", agent_model_provider="openai_compatible")
    codes = [warning["code"] for warning in warnings_for(settings)]
    assert "model_key_missing" in codes
    assert "agent_model_key_missing" in codes
    placeholder = _settings(ai_provider="deepseek", ai_api_key="replace-with-key")
    assert "model_key_missing" in [w["code"] for w in warnings_for(placeholder)]


def test_rerank_without_semantic_provider_is_reported():
    settings = _settings(rerank_stages_enabled=True)
    assert "rerank_falls_back_to_lexical" in [w["code"] for w in warnings_for(settings)]


def test_description_never_contains_the_key():
    settings = _settings(
        ai_provider="deepseek", ai_api_key="sk-super-secret", retrieval_provider="qwen",
        retrieval_backend="qdrant",
    )
    text = str(describe_runtime(settings))
    assert "sk-super-secret" not in text
    assert "sk-" not in text.replace("skills", "")


def test_fingerprint_tracks_dimension_and_provider():
    base = describe_runtime(_settings())["retrieval"]["fingerprint"]
    assert describe_runtime(_settings())["retrieval"]["fingerprint"] == base
    changed = describe_runtime(_settings(embedding_dimension=768))["retrieval"]["fingerprint"]
    assert changed != base
    semantic = describe_runtime(_settings(retrieval_provider="qwen"))["retrieval"]["fingerprint"]
    assert semantic != base
    assert profile_name(_settings(retrieval_provider="qwen")) == "learning"


async def test_runtime_status_exposes_the_profile(client):
    response = await client.get("/api/v1/runtime/status", params={"user_id": "profile-user"})
    assert response.status_code == 200, response.text
    profile = response.json()["runtime_profile"]
    assert profile["profile"] in {"demo", "learning", "full", "custom"}
    assert "fingerprint" in profile["retrieval"]
    assert isinstance(profile["warnings"], list)
