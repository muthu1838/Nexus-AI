import re
import uuid

from fastapi import APIRouter, Depends, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import bearer_scheme, get_current_user, rate_limit, record_audit_log
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.sanitize import sanitize_text
from app.core.security import (
    WorkspaceRole,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    revoke_token_local,
    verify_password,
)
from app.models.user import User
from app.models.workspace import Workspace, WorkspaceMember
from app.modules.authentication.schemas import (
    AuthResponse,
    LoginRequest,
    MeResponse,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    UserOut,
    WorkspaceSummary,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "workspace"
    return f"{base[:80]}-{uuid.uuid4().hex[:6]}"


async def _user_workspaces(user_id: uuid.UUID, db: AsyncSession) -> list[WorkspaceSummary]:
    stmt = (
        select(Workspace.id, Workspace.name, Workspace.slug, WorkspaceMember.role)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user_id, Workspace.is_active.is_(True))
    )
    rows = (await db.execute(stmt)).all()
    return [WorkspaceSummary(id=r.id, name=r.name, slug=r.slug, role=r.role) for r in rows]


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))],
    summary="Register operator account and default enterprise workspace",
)
async def register(
    payload: RegisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    email_norm = payload.email.strip().lower()
    existing = await db.execute(select(User).where(User.email == email_norm))
    if existing.scalar_one_or_none():
        raise ConflictError("An account with this email already exists")

    user = User(
        email=email_norm,
        password_hash=hash_password(payload.password),
        full_name=sanitize_text(payload.full_name, preserve_newlines=False),
    )
    db.add(user)
    await db.flush()

    ws = Workspace(
        name=sanitize_text(payload.workspace_name, preserve_newlines=False),
        slug=_slugify(payload.workspace_name),
        industry=sanitize_text(payload.industry or "Enterprise AI", preserve_newlines=False),
    )
    db.add(ws)
    await db.flush()

    member = WorkspaceMember(
        workspace_id=ws.id,
        user_id=user.id,
        role=WorkspaceRole.OWNER.value,
    )
    db.add(member)

    await record_audit_log(
        db,
        action="user.registered",
        resource_type="user",
        resource_id=user.id,
        workspace_id=ws.id,
        actor_user_id=user.id,
        request=request,
    )

    tokens = TokenPair(
        access_token=create_access_token(str(user.id)),
        refresh_token=create_refresh_token(str(user.id)),
    )
    return AuthResponse(
        user=UserOut(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
        tokens=tokens,
        workspaces=[WorkspaceSummary(id=ws.id, name=ws.name, slug=ws.slug, role=member.role)],
    )


@router.post(
    "/login",
    response_model=AuthResponse,
    dependencies=[Depends(rate_limit(max_requests=15, window_seconds=60))],
    summary="Authenticate operator and issue JWT pair",
)
async def login(
    payload: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    email_norm = payload.email.strip().lower()
    result = await db.execute(select(User).where(User.email == email_norm, User.is_active.is_(True)))
    user = result.scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedError("Invalid email or password")

    workspaces = await _user_workspaces(user.id, db)
    await record_audit_log(
        db,
        action="user.logged_in",
        resource_type="user",
        resource_id=user.id,
        workspace_id=workspaces[0].id if workspaces else None,
        actor_user_id=user.id,
        request=request,
    )

    return AuthResponse(
        user=UserOut(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
        tokens=TokenPair(
            access_token=create_access_token(str(user.id)),
            refresh_token=create_refresh_token(str(user.id)),
        ),
        workspaces=workspaces,
    )


@router.post("/refresh", response_model=TokenPair, summary="Rotate access & refresh tokens")
async def refresh(payload: RefreshRequest, db: AsyncSession = Depends(get_db)) -> TokenPair:
    decoded = decode_token(payload.refresh_token)
    if decoded.get("type") != "refresh":
        raise UnauthorizedError("Invalid refresh token")
    user_id = decoded.get("sub")
    if not user_id:
        raise UnauthorizedError("Invalid token subject")

    result = await db.execute(
        select(User).where(User.id == uuid.UUID(user_id), User.is_active.is_(True))
    )
    user = result.scalar_one_or_none()
    if not user:
        raise UnauthorizedError("User not found or inactive")

    if jti := decoded.get("jti"):
        revoke_token_local(jti)

    return TokenPair(
        access_token=create_access_token(str(user.id)),
        refresh_token=create_refresh_token(str(user.id)),
    )


@router.post("/logout", status_code=status.HTTP_200_OK, summary="Revoke current access token")
async def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    if credentials and credentials.credentials:
        decoded = decode_token(credentials.credentials)
        if jti := decoded.get("jti"):
            revoke_token_local(jti)
    return {"status": "logged_out", "user_id": str(user.id)}


@router.get("/me", response_model=MeResponse, summary="Get authenticated operator and workspaces")
async def me(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    workspaces = await _user_workspaces(user.id, db)
    return MeResponse(
        user=UserOut(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
        workspaces=workspaces,
    )
