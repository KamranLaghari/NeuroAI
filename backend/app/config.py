"""Application configuration.

All secrets are read from environment variables (or a local ``backend/.env``
file). Nothing sensitive is ever shipped to the frontend.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _as_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _default_database_url() -> str:
    data_dir = BACKEND_DIR / "data"
    return f"sqlite:///{(data_dir / 'neurolearn.db').as_posix()}"


@dataclass(frozen=True)
class Settings:
    app_name: str
    version: str
    database_url: str
    gemini_api_key: str | None
    gemini_model: str
    gemini_timeout_seconds: float
    cors_origins: tuple[str, ...]
    seed_demo_data: bool
    ai_explain_on_answer: bool


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    origins = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
    )
    api_key = os.getenv("GEMINI_API_KEY", "").strip() or os.getenv(
        "GOOGLE_API_KEY", ""
    ).strip()
    return Settings(
        app_name="NeuroLearn AI API",
        version="1.0.0",
        database_url=os.getenv("NEUROLEARN_DATABASE_URL", "").strip()
        or os.getenv("DATABASE_URL", "").strip()
        or _default_database_url(),
        gemini_api_key=api_key or None,
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip(),
        gemini_timeout_seconds=float(os.getenv("GEMINI_TIMEOUT_SECONDS", "20")),
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()),
        seed_demo_data=_as_bool(os.getenv("SEED_DEMO_DATA"), True),
        ai_explain_on_answer=_as_bool(os.getenv("AI_EXPLAIN_ON_ANSWER"), True),
    )
