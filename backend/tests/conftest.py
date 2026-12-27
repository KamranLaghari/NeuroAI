"""Pytest configuration: isolated SQLite database + seeded TestClient."""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

_TMP_DIR = Path(tempfile.mkdtemp(prefix="neurolearn-tests-"))
os.environ["NEUROLEARN_DATABASE_URL"] = f"sqlite:///{(_TMP_DIR / 'test.db').as_posix()}"
os.environ["GEMINI_API_KEY"] = ""
os.environ.pop("GOOGLE_API_KEY", None)
os.environ["SEED_DEMO_DATA"] = "true"
os.environ["AI_EXPLAIN_ON_ANSWER"] = "true"
os.environ["GEMINI_TIMEOUT_SECONDS"] = "5"

from fastapi.testclient import TestClient  # noqa: E402

from app.database import get_sessionmaker  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client
    shutil.rmtree(_TMP_DIR, ignore_errors=True)


@pytest.fixture()
def db_session():
    session = get_sessionmaker()()
    try:
        yield session
    finally:
        session.close()


def create_user(client: TestClient, name: str = "Test Learner", **extra) -> dict:
    payload = {"name": name, **extra}
    response = client.post("/api/users", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture()
def new_user(client):
    return create_user(client)
