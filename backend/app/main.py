"""FastAPI application entry point for NeuroLearn AI."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text

from .config import get_settings
from .database import run_migrations
from .gemini import get_gemini_client
from .models import User
from .routers import ai, analytics, attention, auth, dashboard, memory, quiz, revision, users
from .schemas import HealthOut
from .seed import DEMO_EMAIL, seed_database

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("neurolearn")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    logger.info("Applying database migrations...")
    run_migrations()
    logger.info("Seeding content bank (demo data: %s)...", settings.seed_demo_data)
    seed_database(include_demo=settings.seed_demo_data)
    logger.info(
        "NeuroLearn AI API ready. AI mode: %s",
        "gemini" if get_gemini_client().configured else "fallback",
    )
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        description=(
            "Backend API for NeuroLearn AI — an educational cognitive-training and adaptive learning platform. "
            "Not a medical device. Scores are practice metrics for in-app activities only."
        ),
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error: %s", exc)
        return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred."})

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"name": settings.app_name, "version": settings.version, "docs": "/docs", "health": "/api/health"}

    @app.get("/api/health", response_model=HealthOut, tags=["meta"])
    def health() -> HealthOut:
        database_status = "ok"
        demo_present = False
        try:
            from .database import get_sessionmaker

            with get_sessionmaker()() as db:
                db.execute(text("SELECT 1"))
                demo_present = db.scalar(select(User.id).where(User.email == DEMO_EMAIL)) is not None
        except Exception:  # pragma: no cover - defensive
            logger.exception("Health check DB probe failed")
            database_status = "unavailable"
        configured = get_gemini_client().configured
        return HealthOut(
            status="ok" if database_status == "ok" else "degraded",
            version=settings.version,
            database=database_status,
            ai_mode="gemini" if configured else "fallback",
            demo_profile_present=demo_present,
        )

    app.include_router(users.router)
    app.include_router(auth.router)
    app.include_router(memory.router)
    app.include_router(attention.router)
    app.include_router(quiz.router)
    app.include_router(revision.router)
    app.include_router(ai.router)
    app.include_router(dashboard.router)
    app.include_router(analytics.router)
    return app


app = create_app()
