"""Stage A: deployment preflight and explicit demo-mode warnings."""

import json

import pytest

from app.core.config import Settings
from app.core.preflight import evaluate_preflight, main

DEV = {
    "app_env": "development",
    "auth_mode": "disabled",
    "auth_token_pepper": "change-me-in-production",
    "auto_create_schema": True,
    "mcp_auth_mode": "disabled",
    "cors_origins": "http://localhost:3000,http://127.0.0.1:3000",
    "retrieval_backend": "local",
    "retrieval_provider": "hash",
    "qdrant_api_key": "",
    "ai_provider": "demo",
    "ai_api_key": "",
    "ai_base_url": "https://api.deepseek.com",
    "ai_model": "deepseek-flash",
    "ai_failure_policy": "allow_fallback",
    "agent_model_provider": "demo",
    "agent_model_name": "",
    "agent_runtime_enabled": False,
    "agent_sandbox": "off",
    "agent_sandbox_runtime": "",
    "auth_registration_enabled": False,
    "ops_access_token": "",
}

PROD = {
    **DEV,
    "app_env": "production",
    "auth_mode": "required",
    "auth_token_pepper": "correct-horse-battery-staple-careerlens-2026",
    "auto_create_schema": False,
    "mcp_auth_mode": "required",
    "cors_origins": "https://career.example.com",
    "ai_provider": "local",
    "ai_api_key": "local-placeholder",
    "ai_base_url": "http://127.0.0.1:11434/v1",
    "ai_model": "qwen2.5:3b",
    "ai_failure_policy": "strict",
    "agent_model_provider": "local",
    "agent_model_name": "qwen2.5:3b",
    "agent_runtime_enabled": True,
    "agent_sandbox": "appcontainer",
    "agent_sandbox_runtime": "staged/runtime",
}


def _settings(**overrides) -> Settings:
    return Settings(**{**DEV, **overrides})


def test_development_defaults_pass_with_explicit_demo_warnings():
    report = evaluate_preflight(_settings())
    assert report["status"] == "passed"
    assert report["errors"] == []
    codes = {item["code"] for item in report["warnings"]}
    assert {"production_env", "auth_mode", "auto_create_schema", "demo_mode"} <= codes


def test_valid_production_configuration_passes_cleanly():
    report = evaluate_preflight(_settings(**{**PROD, "app_env": "production"}))
    assert report["status"] == "passed"
    assert report["errors"] == []
    assert report["warnings"] == []


@pytest.mark.parametrize(
    ("overrides", "code"),
    [
        ({"auth_mode": "disabled"}, "auth_mode"),
        ({"auth_token_pepper": "too-short"}, "strong_auth_pepper"),
        ({"auto_create_schema": True}, "auto_create_schema"),
        ({"mcp_auth_mode": "disabled"}, "mcp_auth_mode"),
        ({"cors_origins": "http://career.example.com"}, "https_cors_origins"),
        ({"ai_provider": "demo", "ai_api_key": ""}, "demo_ai_provider"),
        ({"retrieval_backend": "qdrant", "qdrant_api_key": ""}, "vector_api_key"),
        (
            {"agent_model_provider": "demo", "agent_runtime_enabled": True},
            "demo_agent_model",
        ),
        ({"agent_sandbox_runtime": ""}, "missing_sandbox_runtime"),
        (
            {"ai_provider": "deepseek", "ai_api_key": "replace-with-provider-api-key"},
            "model_api_key",
        ),
        (
            {"auth_registration_enabled": True, "auth_registration_secret": ""},
            "weak_registration_secret",
        ),
        ({"ops_access_token": "short"}, "weak_ops_token"),
    ],
)
def test_production_preflight_rejects_unsafe_combinations(overrides, code):
    report = evaluate_preflight(_settings(**{**PROD, **overrides}))
    assert report["status"] == "failed"
    assert code in {item["code"] for item in report["errors"]}


def test_production_warns_when_runtime_or_sandbox_is_disabled():
    disabled = evaluate_preflight(_settings(**{**PROD, "agent_runtime_enabled": False}))
    assert disabled["status"] == "passed"
    assert "agent_runtime_disabled" in {item["code"] for item in disabled["warnings"]}

    host = evaluate_preflight(_settings(**{**PROD, "agent_sandbox": "off"}))
    assert host["status"] == "passed"
    assert "agent_sandbox_off" in {item["code"] for item in host["warnings"]}


def test_preflight_report_never_leaks_secrets():
    secret = "super-secret-value-that-must-not-appear"
    report = evaluate_preflight(_settings(
        **{**PROD, "auth_token_pepper": secret, "ai_api_key": secret, "ops_access_token": secret},
    ))
    rendered = json.dumps(report, ensure_ascii=False)
    assert secret not in rendered


def test_cli_json_output(capsys, monkeypatch):
    monkeypatch.setattr("app.core.preflight.get_settings", lambda: _settings())
    assert main(["--json"]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["status"] == "passed"
    assert payload["app_env"] == "development"
    assert payload["summary"]["warnings"] >= 3
    assert "grounding" not in payload  # sanity: report contains only config checks


async def test_runtime_status_exposes_deployment_report(client):
    response = await client.get("/api/v1/runtime/status", params={"user_id": "preflight-user"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["deployment"]["status"] in {"passed", "failed"}
    assert isinstance(payload["deployment"]["warnings"], list)
