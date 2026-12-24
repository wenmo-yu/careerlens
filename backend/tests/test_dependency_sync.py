"""Version / lockfile consistency across backend, frontend and uv.lock.

``uv lock --check`` runs in CI for dependency resolution; these checks cover the
release fields the CONTRIBUTING version-bump rule requires to move together.
"""

import json
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _load_pyproject() -> dict:
    return tomllib.loads((ROOT / "backend" / "pyproject.toml").read_text(encoding="utf-8"))[
        "project"
    ]


def _backend_lock_package() -> dict:
    lock = tomllib.loads((ROOT / "backend" / "uv.lock").read_text(encoding="utf-8"))
    matches = [item for item in lock["package"] if item["name"] == "careerlens-backend"]
    assert matches, "careerlens-backend entry missing from backend/uv.lock"
    return matches[0]


def test_release_version_matches_across_pyproject_uv_lock_and_frontend():
    project = _load_pyproject()
    frontend = json.loads((ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
    assert project["name"] == "careerlens-backend"
    assert project["version"] == frontend["version"]
    assert _backend_lock_package()["version"] == project["version"]


def test_backend_lock_requires_python_matches_pyproject():
    project = _load_pyproject()
    lock = tomllib.loads((ROOT / "backend" / "uv.lock").read_text(encoding="utf-8"))
    assert lock["requires-python"] == project["requires-python"]


def test_lockfile_lists_every_declared_runtime_dependency():
    project = _load_pyproject()
    lock = tomllib.loads((ROOT / "backend" / "uv.lock").read_text(encoding="utf-8"))
    locked = {item["name"] for item in lock["package"]}
    declared = [
        item.split("[")[0].split(">")[0].split("<")[0].split("=")[0]
        for item in project["dependencies"]
    ]
    missing = [name for name in declared if name not in locked]
    assert missing == []
