"""Cognitive analytics aggregation endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from .. import insights
from ..database import get_db
from ..schemas import AnalyticsOverview
from .common import get_user_or_404

router = APIRouter(prefix="/api", tags=["analytics"])


@router.get("/analytics/overview", response_model=AnalyticsOverview)
def analytics_overview(
    user_id: int = Query(default=1, ge=1),
    days: int = Query(default=30, ge=7, le=90),
    tz_offset: int = Query(default=0, ge=-720, le=840),
    db: Session = Depends(get_db),
) -> AnalyticsOverview:
    user = get_user_or_404(db, user_id)
    data = insights.compute_analytics(db, user, days=days, tz=tz_offset)
    return AnalyticsOverview.model_validate(data)
