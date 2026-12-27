"""Learner profile endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..schemas import UserCreate, UserOut, UserUpdate
from ..seed import DEMO_EMAIL, clear_user_activity, seed_demo_user
from .common import get_user_or_404

router = APIRouter(prefix="/api/users", tags=["users"])


def _email_in_use(db: Session, email: str | None, exclude_id: int | None = None) -> bool:
    if not email:
        return False
    stmt = select(User.id).where(func.lower(User.email) == email.lower())
    if exclude_id is not None:
        stmt = stmt.where(User.id != exclude_id)
    return db.scalar(stmt.limit(1)) is not None


@router.get("", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)) -> list[User]:
    return list(db.scalars(select(User).order_by(User.id.asc())).all())


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(payload: UserCreate, db: Session = Depends(get_db)) -> User:
    if _email_in_use(db, payload.email):
        raise HTTPException(status_code=409, detail="A profile with this email already exists.")
    user = User(
        name=payload.name,
        email=str(payload.email) if payload.email else None,
        learning_goal=payload.learning_goal,
        daily_goal_minutes=payload.daily_goal_minutes,
        preferred_session_minutes=payload.preferred_session_minutes,
        is_demo=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.get("/{user_id}", response_model=UserOut)
def get_user(user_id: int, db: Session = Depends(get_db)) -> User:
    return get_user_or_404(db, user_id)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: int, payload: UserUpdate, db: Session = Depends(get_db)) -> User:
    user = get_user_or_404(db, user_id)
    changes = payload.model_dump(exclude_unset=True)
    if "email" in changes:
        new_email = str(changes["email"]) if changes["email"] else None
        if _email_in_use(db, new_email, exclude_id=user.id):
            raise HTTPException(status_code=409, detail="A profile with this email already exists.")
        changes["email"] = new_email
    if "name" in changes and changes["name"] is None:
        raise HTTPException(status_code=422, detail="Name cannot be empty.")
    for field, value in changes.items():
        if value is not None:
            setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


@router.post("/{user_id}/reset-demo", response_model=UserOut)
def reset_demo(user_id: int, db: Session = Depends(get_db)) -> User:
    user = get_user_or_404(db, user_id)
    if user.email != DEMO_EMAIL:
        raise HTTPException(
            status_code=400,
            detail="Demo data can only be restored on the built-in demo profile. New profiles start with an empty history.",
        )
    restored = seed_demo_user(db, reset=True)
    assert restored is not None
    return restored


@router.delete("/{user_id}/activity", response_model=UserOut)
def clear_activity(user_id: int, db: Session = Depends(get_db)) -> User:
    """Delete every activity record for a profile. Built-in content is kept."""
    user = get_user_or_404(db, user_id)
    clear_user_activity(db, user)
    user.is_demo = False
    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, db: Session = Depends(get_db)) -> Response:
    user = get_user_or_404(db, user_id)
    if user.email == DEMO_EMAIL:
        raise HTTPException(status_code=400, detail="The built-in demo profile cannot be deleted.")
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
