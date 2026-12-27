"""AI assistant endpoints: recommendations, study plan, analysis, explanations."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import ai_service
from ..database import get_db
from ..models import AIRecommendation, QuizQuestion, utcnow
from ..schemas import (
    AIStatusOut,
    AnalyzeResponse,
    ExplainRequest,
    ExplanationOut,
    GenerateAIRequest,
    RecommendationOut,
    RecommendationsOut,
    StudyPlanRequest,
    StudyPlanResponse,
)
from .common import get_user_or_404

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.get("/status", response_model=AIStatusOut)
def ai_status() -> AIStatusOut:
    return AIStatusOut(**ai_service.ai_status())


def _current_recommendations(db: Session, user_id: int) -> list[AIRecommendation]:
    return list(
        db.scalars(
            select(AIRecommendation)
            .where(AIRecommendation.user_id == user_id)
            .order_by(AIRecommendation.priority.asc(), AIRecommendation.id.asc())
        ).all()
    )


@router.get("/recommendations", response_model=RecommendationsOut)
def get_recommendations(
    user_id: int = Query(default=1, ge=1), db: Session = Depends(get_db)
) -> RecommendationsOut:
    user = get_user_or_404(db, user_id)
    rows = _current_recommendations(db, user.id)
    return RecommendationsOut(
        recommendations=[RecommendationOut.model_validate(row) for row in rows],
        source=rows[0].source if rows else None,
    )


@router.post("/recommendations/generate", response_model=RecommendationsOut)
def generate_recommendations(payload: GenerateAIRequest, db: Session = Depends(get_db)) -> RecommendationsOut:
    user = get_user_or_404(db, payload.user_id)
    result = ai_service.generate_recommendations(db, user, tz=payload.tz_offset)
    db.commit()
    rows = _current_recommendations(db, user.id)
    return RecommendationsOut(
        recommendations=[RecommendationOut.model_validate(row) for row in rows],
        source=result["source"],
        notice=result.get("notice"),
    )


@router.post("/study-plan", response_model=StudyPlanResponse)
def study_plan(payload: StudyPlanRequest, db: Session = Depends(get_db)) -> StudyPlanResponse:
    user = get_user_or_404(db, payload.user_id)
    result = ai_service.generate_study_plan(db, user, tz=payload.tz_offset)
    return StudyPlanResponse(**result)


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze(payload: StudyPlanRequest, db: Session = Depends(get_db)) -> AnalyzeResponse:
    user = get_user_or_404(db, payload.user_id)
    result = ai_service.analyze_learning(db, user, tz=payload.tz_offset)
    return AnalyzeResponse(**result)


@router.post("/explain", response_model=ExplanationOut)
def explain(payload: ExplainRequest, db: Session = Depends(get_db)) -> ExplanationOut:
    user = get_user_or_404(db, payload.user_id)
    question = db.get(QuizQuestion, payload.question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    try:
        result = ai_service.explain_answer(
            db, user, question, payload.selected_index, payload.response_time_ms, allow_ai=True
        )
    except ai_service.AIValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return ExplanationOut(**result)
