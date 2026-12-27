"""AI quiz generation, answer grading, session recording and quiz history."""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from .. import ai_service
from ..content import MIXED_TOPIC, TOPICS
from ..database import get_db
from ..grading import grade_attempt
from ..models import LearningSession, QuizQuestion, QuizResult, utcnow
from ..schemas import (
    QuizAnswerRequest,
    QuizAnswerResponse,
    QuizGenerateRequest,
    QuizGenerateResponse,
    QuizHistoryItem,
    QuizQuestionOut,
    SessionCreate,
    SessionOut,
)
from .common import get_user_or_404

router = APIRouter(prefix="/api", tags=["quiz"])


@router.get("/quiz/topics")
def quiz_topics() -> dict:
    return {"topics": TOPICS, "mixed_topic": MIXED_TOPIC}


@router.post("/quiz/generate", response_model=QuizGenerateResponse)
def generate_quiz(payload: QuizGenerateRequest, db: Session = Depends(get_db)) -> QuizGenerateResponse:
    user = get_user_or_404(db, payload.user_id)
    result = ai_service.generate_quiz(
        db,
        user,
        topic=payload.topic,
        difficulty=payload.difficulty,
        num_questions=payload.num_questions,
        tz=0,
    )
    db.commit()
    return QuizGenerateResponse(
        session_id=result["session_id"],
        topic=result["topic"],
        difficulty=result["difficulty"],
        source=result["source"],
        notice=result.get("notice"),
        questions=[QuizQuestionOut.model_validate(q) for q in result["questions"]],
    )


@router.post("/quiz/answer", response_model=QuizAnswerResponse)
def answer_quiz_question(payload: QuizAnswerRequest, db: Session = Depends(get_db)) -> QuizAnswerResponse:
    user = get_user_or_404(db, payload.user_id)
    question = db.get(QuizQuestion, payload.question_id)
    if question is None or not question.is_active:
        raise HTTPException(status_code=404, detail="Question not found")
    try:
        data = grade_attempt(
            db,
            user,
            question,
            selected_index=payload.selected_index,
            response_time_ms=payload.response_time_ms,
            mode=payload.mode,
            quiz_session_id=payload.quiz_session_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    db.commit()
    return QuizAnswerResponse.model_validate(data)


@router.get("/quiz/history", response_model=list[QuizHistoryItem])
def quiz_history(
    user_id: int = Query(default=1, ge=1),
    limit: int = Query(default=40, ge=1, le=200),
    db: Session = Depends(get_db),
) -> list[QuizHistoryItem]:
    user = get_user_or_404(db, user_id)
    rows = list(
        db.scalars(
            select(QuizResult)
            .options(joinedload(QuizResult.question))
            .where(QuizResult.user_id == user.id)
            .order_by(QuizResult.created_at.desc(), QuizResult.id.desc())
            .limit(limit)
        ).all()
    )
    return [
        QuizHistoryItem(
            id=row.id,
            question_id=row.question_id,
            question=row.question.question if row.question else "",
            topic=row.question.topic if row.question else "General",
            selected_index=row.selected_index,
            correct_index=row.question.correct_index if row.question else 0,
            is_correct=row.is_correct,
            response_time_ms=row.response_time_ms,
            mode=row.mode,
            explanation_source=row.explanation_source,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.post("/sessions", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def record_session(payload: SessionCreate, db: Session = Depends(get_db)) -> SessionOut:
    user = get_user_or_404(db, payload.user_id)
    now = utcnow()
    duration = max(0, payload.duration_seconds)
    session = LearningSession(
        user_id=user.id,
        session_type=payload.session_type,
        activity=payload.activity,
        started_at=now - timedelta(seconds=duration),
        ended_at=now,
        created_at=now,
        duration_seconds=duration,
        items_completed=payload.items_completed,
        score=payload.score,
        is_demo=user.is_demo,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return SessionOut.model_validate(session)
