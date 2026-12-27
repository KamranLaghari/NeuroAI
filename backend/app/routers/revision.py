"""Spaced-repetition endpoints (SM-2 queue, schedule summary and reviews)."""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import insights
from ..database import get_db
from ..grading import count_due, grade_attempt
from ..models import RevisionSchedule, utcnow
from ..schemas import (
    ForecastPoint,
    MasteryBucket,
    QuizAnswerRequest,
    ReviewDay,
    RevisionDueOut,
    RevisionItemOut,
    RevisionReviewResponse,
    RevisionSummaryOut,
)
from .common import get_user_or_404

router = APIRouter(prefix="/api/revision", tags=["revision"])


def _load_revisions(db: Session, user_id: int) -> list[RevisionSchedule]:
    return list(
        db.scalars(
            select(RevisionSchedule)
            .where(RevisionSchedule.user_id == user_id, RevisionSchedule.status == "active")
            .order_by(RevisionSchedule.due_at.asc(), RevisionSchedule.id.asc())
        ).all()
    )


def _to_item(state: RevisionSchedule) -> RevisionItemOut:
    question = state.question
    return RevisionItemOut(
        id=state.id,
        question_id=state.question_id,
        topic=question.topic if question else "General",
        question=question.question if question else "",
        options=list(question.options) if question else [],
        difficulty=question.difficulty if question else "medium",
        ease_factor=state.ease_factor,
        interval_days=state.interval_days,
        repetitions=state.repetitions,
        lapses=state.lapses,
        due_at=state.due_at,
        last_reviewed_at=state.last_reviewed_at,
        last_quality=state.last_quality,
        status=state.status,
    )


@router.get("/summary", response_model=RevisionSummaryOut)
def revision_summary(
    user_id: int = Query(default=1, ge=1),
    tz_offset: int = Query(default=0, ge=-720, le=840),
    db: Session = Depends(get_db),
) -> RevisionSummaryOut:
    user = get_user_or_404(db, user_id)
    tz = insights.clamp_tz(tz_offset)
    now = utcnow()
    today = insights.local_today(tz, now)
    revisions = _load_revisions(db, user.id)
    info = insights._revision_overview(revisions, now, tz)

    since = insights.local_day_start_utc(today - timedelta(days=6), tz)
    results = [
        r
        for r in insights._load_quiz_results(db, user.id, since=since)
        if r.mode == "revision"
    ]
    reviews_7d: list[ReviewDay] = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        day_rows = [r for r in results if insights.local_date(r.created_at, tz) == day]
        reviews_7d.append(
            ReviewDay(
                date=day.isoformat(),
                reviews=len(day_rows),
                accuracy=round(100.0 * sum(1 for r in day_rows if r.is_correct) / len(day_rows), 1) if day_rows else None,
            )
        )

    learning = sum(1 for r in revisions if r.interval_days < insights.MATURE_YOUNG_THRESHOLD_DAYS)
    young = sum(
        1
        for r in revisions
        if insights.MATURE_YOUNG_THRESHOLD_DAYS <= r.interval_days < insights.MASTERED_INTERVAL_DAYS
    )
    mature = sum(1 for r in revisions if r.interval_days >= insights.MASTERED_INTERVAL_DAYS)
    return RevisionSummaryOut(
        tracked=info["tracked"],
        due_now=info["due_now"],
        due_next_24h=info["due_next_24h"],
        upcoming_7d=info["upcoming_7d"],
        avg_ease=info["avg_ease"],
        avg_interval_days=info["avg_interval_days"],
        mature_count=info["mature_count"],
        forecast=[ForecastPoint(**point) for point in info["forecast"]],
        reviews_7d=reviews_7d,
        mastery=[
            MasteryBucket(name="Learning (<3 days)", value=learning),
            MasteryBucket(name="Young (3–20 days)", value=young),
            MasteryBucket(name="Mature (21+ days)", value=mature),
        ],
        next_due_at=info["next_due_any_at"],
    )


@router.get("/due", response_model=RevisionDueOut)
def revision_due(
    user_id: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=50),
    include_upcoming: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> RevisionDueOut:
    user = get_user_or_404(db, user_id)
    now = utcnow()
    revisions = _load_revisions(db, user.id)
    due_all = [r for r in revisions if r.due_at <= now]
    selected = revisions if include_upcoming else due_all
    return RevisionDueOut(items=[_to_item(r) for r in selected[:limit]], due_now=len(due_all))


@router.post("/review", response_model=RevisionReviewResponse)
def review_item(payload: QuizAnswerRequest, db: Session = Depends(get_db)) -> RevisionReviewResponse:
    user = get_user_or_404(db, payload.user_id)
    state = db.scalar(
        select(RevisionSchedule).where(
            RevisionSchedule.user_id == user.id, RevisionSchedule.question_id == payload.question_id
        )
    )
    if state is None or state.status != "active":
        raise HTTPException(status_code=404, detail="This question is not in your revision schedule.")
    question = state.question
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    try:
        data = grade_attempt(
            db,
            user,
            question,
            selected_index=payload.selected_index,
            response_time_ms=payload.response_time_ms,
            mode="revision",
            quiz_session_id=None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    db.commit()
    remaining = count_due(db, user.id, utcnow())
    return RevisionReviewResponse(**data, remaining_due=remaining)
