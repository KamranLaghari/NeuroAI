"""Persistence helpers for memory and attention assessment submissions."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import CognitiveAssessment, LearningSession, User, utcnow
from .schemas import AssessmentOut, HistoryOut, TypeSummary
from .scoring import ScoringError, score_submission


def create_assessment(
    db: Session,
    user: User,
    *,
    domain: str,
    assessment_type: str,
    difficulty: str | None,
    duration_ms: int,
    details: dict[str, Any],
) -> tuple[CognitiveAssessment, LearningSession]:
    try:
        result = score_submission(assessment_type, details)
    except ScoringError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid exercise data: {exc}") from exc

    now = utcnow()
    started = now - timedelta(milliseconds=duration_ms)
    rounds = details.get("rounds") or details.get("trials") or []
    assessment = CognitiveAssessment(
        user_id=user.id,
        domain=domain,
        assessment_type=assessment_type,
        difficulty=difficulty,
        score=result.score,
        accuracy=result.accuracy,
        avg_response_ms=result.avg_response_ms,
        raw_score=result.raw_score,
        duration_ms=duration_ms,
        details=details,
        is_demo=user.is_demo,
        created_at=now,
    )
    session = LearningSession(
        user_id=user.id,
        session_type=domain,
        activity=assessment_type,
        started_at=started,
        ended_at=now,
        created_at=now,
        duration_seconds=max(1, round(duration_ms / 1000)),
        items_completed=len(rounds) if isinstance(rounds, list) else 0,
        score=result.score,
        is_demo=user.is_demo,
    )
    db.add_all([assessment, session])
    db.commit()
    db.refresh(assessment)
    db.refresh(session)
    return assessment, session


def build_history(db: Session, user: User, *, domain: str, types: tuple[str, ...], limit: int) -> HistoryOut:
    rows = list(
        db.scalars(
            select(CognitiveAssessment)
            .where(CognitiveAssessment.user_id == user.id, CognitiveAssessment.domain == domain)
            .order_by(CognitiveAssessment.created_at.desc(), CognitiveAssessment.id.desc())
            .limit(limit)
        ).all()
    )
    all_rows = list(
        db.scalars(
            select(CognitiveAssessment).where(
                CognitiveAssessment.user_id == user.id, CognitiveAssessment.domain == domain
            )
        ).all()
    )
    summaries: list[TypeSummary] = []
    for assessment_type in types:
        typed = sorted([a for a in all_rows if a.assessment_type == assessment_type], key=lambda a: (a.created_at, a.id))
        if not typed:
            continue
        rts = [a.avg_response_ms for a in typed if a.avg_response_ms is not None]
        summaries.append(
            TypeSummary(
                assessment_type=assessment_type,
                attempts=len(typed),
                avg_score=round(sum(a.score for a in typed) / len(typed), 1),
                best_score=round(max(a.score for a in typed), 1),
                latest_score=round(typed[-1].score, 1),
                avg_response_ms=round(sum(rts) / len(rts), 1) if rts else None,
            )
        )
    return HistoryOut(assessments=[AssessmentOut.model_validate(row) for row in rows], by_type=summaries)
