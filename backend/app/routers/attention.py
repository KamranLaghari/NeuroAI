"""Attention training endpoints: submissions and history."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..assessments import build_history, create_assessment
from ..database import get_db
from ..models import ATTENTION_TYPES
from ..schemas import (
    AssessmentOut,
    AssessmentSubmissionOut,
    AttentionSubmission,
    HistoryOut,
    SessionOut,
)
from .common import get_user_or_404

router = APIRouter(prefix="/api/attention", tags=["attention"])


@router.post("/assessments", response_model=AssessmentSubmissionOut, status_code=201)
def submit_attention_assessment(
    payload: AttentionSubmission, db: Session = Depends(get_db)
) -> AssessmentSubmissionOut:
    user = get_user_or_404(db, payload.user_id)
    assessment, session = create_assessment(
        db,
        user,
        domain="attention",
        assessment_type=payload.assessment_type,
        difficulty=payload.difficulty,
        duration_ms=payload.duration_ms,
        details=payload.details,
    )
    return AssessmentSubmissionOut(
        assessment=AssessmentOut.model_validate(assessment), session=SessionOut.model_validate(session)
    )


@router.get("/history", response_model=HistoryOut)
def attention_history(
    user_id: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> HistoryOut:
    user = get_user_or_404(db, user_id)
    return build_history(db, user, domain="attention", types=ATTENTION_TYPES, limit=limit)
