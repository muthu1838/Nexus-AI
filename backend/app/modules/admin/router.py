import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy import func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, get_pagination, record_audit_log
from app.core.exceptions import ForbiddenError, NotFoundError, ValidationError
from app.core.pagination import PaginatedResponse, PaginationParams
from app.core.redis import check_redis_health
from app.core.security import WorkspaceRole
from app.models.agent import Agent
from app.models.audit import AuditLog
from app.models.user import User
from app.models.webhook import WebhookDelivery
from app.models.workspace import Workspace, WorkspaceMember

router = APIRouter(prefix="/admin", tags=["Administration"])


async def require_admin_access(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    if user.is_superuser:
        return user
    admin_membership = (
        await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.user_id == user.id,
                WorkspaceMember.role.in_([WorkspaceRole.OWNER.value, WorkspaceRole.ADMIN.value]),
            )
        )
    ).scalar_one_or_none()
    if not admin_membership:
        raise ForbiddenError("Administrator or workspace owner privileges required")
    return user


class AdminUserOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    is_active: bool
    is_superuser: bool
    created_at: datetime


class AdminWorkspaceOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    industry: str | None
    plan_tier: str
    is_active: bool
    member_count: int
    agent_count: int
    created_at: datetime


class AdminAuditOut(BaseModel):
    id: uuid.UUID
    workspace_id: uuid.UUID | None
    actor_user_id: uuid.UUID | None
    actor_agent_id: uuid.UUID | None
    action: str
    resource_type: str
    resource_id: uuid.UUID | None
    changes: dict
    ip_address: str | None
    created_at: datetime


@router.get("/users", response_model=PaginatedResponse[AdminUserOut], summary="List users (Admin)")
async def list_users(
    search: str | None = Query(default=None),
    pagination: PaginationParams = Depends(get_pagination),
    _: User = Depends(require_admin_access),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AdminUserOut]:
    filters = []
    if search:
        term = f"%{search.strip()}%"
        filters.append(or_(User.email.ilike(term), User.full_name.ilike(term)))

    total = (await db.execute(select(func.count(User.id)).where(*filters))).scalar_one()
    rows = (
        await db.execute(
            select(User)
            .where(*filters)
            .order_by(User.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    return PaginatedResponse.create(
        [
            AdminUserOut(
                id=u.id,
                email=u.email,
                full_name=u.full_name,
                is_active=u.is_active,
                is_superuser=u.is_superuser,
                created_at=u.created_at,
            )
            for u in rows
        ],
        total,
        pagination,
    )


@router.patch("/users/{user_id}/status", response_model=AdminUserOut, summary="Activate or deactivate user")
async def update_user_status(
    user_id: uuid.UUID,
    is_active: bool,
    request: Request,
    admin: User = Depends(require_admin_access),
    db: AsyncSession = Depends(get_db),
) -> AdminUserOut:
    if user_id == admin.id and not is_active:
        raise ValidationError("Cannot deactivate your own administrator account")

    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not target:
        raise NotFoundError("User not found")

    target.is_active = is_active
    await db.flush()
    await record_audit_log(
        db,
        action="admin.user_status_changed",
        resource_type="user",
        resource_id=target.id,
        actor_user_id=admin.id,
        changes={"is_active": is_active},
        request=request,
    )
    return AdminUserOut(
        id=target.id,
        email=target.email,
        full_name=target.full_name,
        is_active=target.is_active,
        is_superuser=target.is_superuser,
        created_at=target.created_at,
    )


@router.get("/workspaces", response_model=PaginatedResponse[AdminWorkspaceOut], summary="List workspaces (Admin)")
async def list_workspaces(
    pagination: PaginationParams = Depends(get_pagination),
    _: User = Depends(require_admin_access),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AdminWorkspaceOut]:
    total = (await db.execute(select(func.count(Workspace.id)))).scalar_one()
    rows = (
        await db.execute(
            select(Workspace)
            .order_by(Workspace.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    items: list[AdminWorkspaceOut] = []
    for ws in rows:
        mem_cnt = (
            await db.execute(select(func.count(WorkspaceMember.id)).where(WorkspaceMember.workspace_id == ws.id))
        ).scalar_one()
        ag_cnt = (
            await db.execute(select(func.count(Agent.id)).where(Agent.workspace_id == ws.id))
        ).scalar_one()
        items.append(
            AdminWorkspaceOut(
                id=ws.id,
                name=ws.name,
                slug=ws.slug,
                industry=ws.industry,
                plan_tier=ws.plan_tier,
                is_active=ws.is_active,
                member_count=mem_cnt,
                agent_count=ag_cnt,
                created_at=ws.created_at,
            )
        )
    return PaginatedResponse.create(items, total, pagination)


@router.get("/system-health", summary="System, Database, Redis & Queue health (Admin)")
async def system_health(
    _: User = Depends(require_admin_access),
    db: AsyncSession = Depends(get_db),
) -> dict:
    db_ok = False
    redis_ok = False
    try:
        await db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        pass

    try:
        redis_ok = await check_redis_health()
    except Exception:
        pass

    pending_hooks = (
        await db.execute(select(func.count(WebhookDelivery.id)).where(WebhookDelivery.status.in_(["pending", "retrying"])))
    ).scalar_one()
    failed_hooks = (
        await db.execute(select(func.count(WebhookDelivery.id)).where(WebhookDelivery.status == "failed"))
    ).scalar_one()

    return {
        "api": "healthy",
        "database": "healthy" if db_ok else "degraded",
        "redis": "healthy" if redis_ok else "unavailable",
        "worker_queue_depth": pending_hooks,
        "failed_jobs": failed_hooks,
    }


@router.get("/audit-logs", response_model=PaginatedResponse[AdminAuditOut], summary="Inspect audit logs (Admin)")
async def list_audit_logs(
    action: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    pagination: PaginationParams = Depends(get_pagination),
    _: User = Depends(require_admin_access),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AdminAuditOut]:
    filters = []
    if action:
        filters.append(AuditLog.action.ilike(f"%{action.strip()}%"))
    if resource_type:
        filters.append(AuditLog.resource_type == resource_type.strip())

    total = (await db.execute(select(func.count(AuditLog.id)).where(*filters))).scalar_one()
    rows = (
        await db.execute(
            select(AuditLog)
            .where(*filters)
            .order_by(AuditLog.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    return PaginatedResponse.create(
        [
            AdminAuditOut(
                id=a.id,
                workspace_id=a.workspace_id,
                actor_user_id=a.actor_user_id,
                actor_agent_id=a.actor_agent_id,
                action=a.action,
                resource_type=a.resource_type,
                resource_id=a.resource_id,
                changes=a.changes or {},
                ip_address=a.ip_address,
                created_at=a.created_at,
            )
            for a in rows
        ],
        total,
        pagination,
    )
