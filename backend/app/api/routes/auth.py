"""
CipherTrust — Auth Routes
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from starlette.concurrency import run_in_threadpool

from app.core.database import get_db
from app.core.security import (
    hash_password, verify_password,
    create_access_token, get_current_user,
)
from app.models.user import User, Organization
from app.schemas.schemas import (
    UserRegisterRequest, UserLoginRequest, TokenResponse, UserResponse, OrgResponse,
)

router = APIRouter()


class AuthResult(TokenResponse):
    organization: OrgResponse | None = None


# ─── Register ──────────────────────────────────────────────────────────────────

@router.post("/register", response_model=AuthResult, status_code=201)
async def register(payload: UserRegisterRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == payload.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=payload.email,
        hashed_password=await run_in_threadpool(hash_password, payload.password),
        full_name=payload.full_name,
        role=payload.role,
    )
    db.add(user)
    await db.flush()

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return AuthResult(access_token=token, user_id=user.id, role=user.role)


# ─── Login ─────────────────────────────────────────────────────────────────────

@router.post("/login", response_model=AuthResult)
async def login(payload: UserLoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User, Organization).outerjoin(Organization, User.organization_id == Organization.id)
        .where(User.email == payload.email)
    )
    user, org = result.one_or_none() or (None, None)

    if not user or not await run_in_threadpool(verify_password, payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is inactive")

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return AuthResult(
        access_token=token, user_id=user.id, role=user.role,
        organization=OrgResponse.model_validate(org) if org and user.role == "org_admin" else None,
    )


# ─── Profile ──────────────────────────────────────────────────────────────────

class SessionResponse(UserResponse):
    organization: OrgResponse | None = None


@router.get("/me", response_model=SessionResponse)
async def me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    session = SessionResponse(**UserResponse.model_validate(current_user).model_dump())
    if session.role == "org_admin" and session.organization_id:
        org = await db.get(Organization, session.organization_id)
        if not org:
            raise HTTPException(status_code=404, detail="Organization not found")
        session.organization = OrgResponse.model_validate(org)
    return session
