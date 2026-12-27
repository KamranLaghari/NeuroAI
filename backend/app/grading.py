"""Shared grading logic for quiz answers and spaced-repetition reviews."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import ai_service, srs
from .config import get_settings
from .models import QuizQuestion, QuizResult, RevisionSchedule, User, utcnow


def get_or_create_schedule(db: Session, user: User, question: QuizQuestion, now: datetime) -> RevisionSchedule:
    state = db.scalar(
        select(RevisionSchedule).where(
            RevisionSchedule.user_id == user.id, RevisionSchedule.question_id == question.id
        )
    )
    if state is None:
        state = RevisionSchedule(
            user_id=user.id,
            question_id=question.id,
            ease_factor=2.5,
            interval_days=0.0,
            repetitions=0,
            lapses=0,
            due_at=now,
            status="active",
            is_demo=user.is_demo,
        )
        db.add(state)
        db.flush()
    return state


def count_due(db: Session, user_id: int, now: datetime) -> int:
    return int(
        db.scalar(
            select(func.count(RevisionSchedule.id)).where(
                RevisionSchedule.user_id == user_id,
                RevisionSchedule.status == "active",
                RevisionSchedule.due_at <= now,
            )
        )
        or 0
    )


def grade_attempt(
    db: Session,
    user: User,
    question: QuizQuestion,
    *,
    selected_index: int,
    response_time_ms: int,
    mode: str,
    quiz_session_id: str | None,
) -> dict[str, Any]:
    """Grade one answer, update the SM-2 schedule and persist a QuizResult."""
    options = list(question.options or [])
    if not (0 <= selected_index < len(options)):
        raise ValueError("selected_index is out of range for this question")
    now = utcnow()
    is_correct = selected_index == question.correct_index
    quality = srs.quality_from_attempt(is_correct, response_time_ms)
    state = get_or_create_schedule(db, user, question, now)
    updated = srs.next_schedule(
        quality=quality,
        ease_factor=state.ease_factor,
        interval_days=state.interval_days,
        repetitions=state.repetitions,
        lapses=state.lapses,
        now=now,
    )
    state.ease_factor = updated.ease_factor
    state.interval_days = updated.interval_days
    state.repetitions = updated.repetitions
    state.lapses = updated.lapses
    state.due_at = updated.due_at
    state.last_reviewed_at = now
    state.last_quality = updated.quality
    state.updated_at = now
    state.is_demo = user.is_demo

    # Explanations: built-in explanation for correct answers; Gemini (with fallback) for mistakes.
    allow_ai = get_settings().ai_explain_on_answer
    explanation = ai_service.explain_answer(
        db, user, question, selected_index, response_time_ms, allow_ai=allow_ai
    )

    result = QuizResult(
        user_id=user.id,
        question_id=question.id,
        quiz_session_id=quiz_session_id,
        mode=mode,
        selected_index=selected_index,
        is_correct=is_correct,
        response_time_ms=response_time_ms,
        quality=quality,
        ai_explanation=explanation["explanation"] if explanation["source"] == "gemini" else None,
        ai_tip=explanation.get("tip") if explanation["source"] == "gemini" else None,
        explanation_source=explanation["source"],
        is_demo=user.is_demo,
        created_at=now,
    )
    db.add(result)
    db.flush()

    return {
        "result_id": result.id,
        "question_id": question.id,
        "topic": question.topic,
        "selected_index": selected_index,
        "correct_index": question.correct_index,
        "selected_option": options[selected_index],
        "correct_option": options[question.correct_index],
        "is_correct": is_correct,
        "explanation": explanation,
        "revision": {
            "question_id": question.id,
            "ease_factor": state.ease_factor,
            "interval_days": state.interval_days,
            "repetitions": state.repetitions,
            "lapses": state.lapses,
            "due_at": state.due_at,
            "last_quality": state.last_quality,
            "next_review_label": srs.interval_label(state.interval_days),
        },
    }
