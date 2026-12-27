"""Aggregated dashboard endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from .. import insights
from ..database import get_db
from ..schemas import DashboardOut
from .common import get_user_or_404

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(
    user_id: int = Query(default=1, ge=1),
    tz_offset: int = Query(default=0, ge=-720, le=840),
    db: Session = Depends(get_db),
) -> DashboardOut:
    user = get_user_or_404(db, user_id)
    data = insights.compute_dashboard(db, user, tz=tz_offset)
    return DashboardOut.model_validate(data)
