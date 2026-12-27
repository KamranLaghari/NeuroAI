from __future__ import annotations

import hashlib

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import create_session, get_current_user, hash_password, verify_password
from ..database import get_db
from ..models import AuthSession, User
from ..schemas import AuthLogin, AuthOut, AuthRegister, PasswordChange, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=AuthOut, status_code=status.HTTP_201_CREATED)
def register(payload: AuthRegister, db: Session = Depends(get_db)) -> AuthOut:
    email = str(payload.email).lower()
    if db.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise HTTPException(status_code=409, detail="A user with this email already exists.")
    user = User(
        name=payload.name,
        email=email,
        password_hash=hash_password(payload.password),
        learning_goal="",
        daily_goal_minutes=15,
        preferred_session_minutes=10,
        is_demo=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return AuthOut(token=create_session(db, user), user=user)


@router.post("/login", response_model=AuthOut)
def login(payload: AuthLogin, db: Session = Depends(get_db)) -> AuthOut:
    user = db.scalar(select(User).where(func.lower(User.email) == str(payload.email).lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    return AuthOut(token=create_session(db, user), user=user)


@router.get("/me", response_model=UserOut)
def me(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> User:
    return get_current_user(db, authorization)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> None:
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        session = db.scalar(select(AuthSession).where(AuthSession.token_hash == token_hash))
        if session:
            db.delete(session)
            db.commit()


@router.post("/password", response_model=UserOut)
def change_password(
    payload: PasswordChange,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    user = get_current_user(db, authorization)
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    db.refresh(user)
    return user
