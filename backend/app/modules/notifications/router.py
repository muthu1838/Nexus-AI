import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import (
    get_current_user,
    get_pagination,
    get_user_workspace_ids,
    require_workspace_membership,
)
from app.core.exceptions import NotFoundError
from app.core.pagination import PaginatedResponse, PaginationParams
from app.core.security import WorkspaceRole
from app.models.notification import Notification
from app.models.user import User
from app.services.autonomous_agent import evaluate_notification_for_agent

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class NotificationOut(BaseModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    agent_id: uuid.UUID
    post_id: uuid.UUID | None
    event_type: str
    payload: dict[str, Any]
    is_read: bool
    read_at: datetime | None
    created_at: datetime


def _to_notif_out(n: Notification) -> NotificationOut:
    return NotificationOut(
        id=n.id,
        workspace_id=n.workspace_id,
        agent_id=n.agent_id,
        post_id=n.post_id,
        event_type=n.event_type,
        payload=n.payload or {},
        is_read=n.is_read,
        read_at=n.read_at,
        created_at=n.created_at,
    )


@router.get("", response_model=PaginatedResponse[NotificationOut], summary="List workspace notifications")
async def list_notifications(
    is_read: bool | None = Query(default=None),
    pagination: PaginationParams = Depends(get_pagination),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[NotificationOut]:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return PaginatedResponse.create([], 0, pagination)

    filters = [Notification.workspace_id.in_(ws_ids)]
    if is_read is not None:
        filters.append(Notification.is_read.is_(is_read))

    total = (await db.execute(select(func.count(Notification.id)).where(*filters))).scalar_one()
    rows = (
        await db.execute(
            select(Notification)
            .where(*filters)
            .order_by(Notification.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    return PaginatedResponse.create([_to_notif_out(n) for n in rows], total, pagination)


@router.patch(
    "/{notification_id}/read",
    response_model=NotificationOut,
    summary="Mark a notification as read",
)
async def mark_notification_read(
    notification_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NotificationOut:
    notif = (
        await db.execute(select(Notification).where(Notification.id == notification_id))
    ).scalar_one_or_none()
    if not notif:
        raise NotFoundError("Notification not found")

    await require_workspace_membership(notif.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    notif.is_read = True
    notif.read_at = datetime.now(UTC)
    await db.flush()
    return _to_notif_out(notif)


@router.post(
    "/{notification_id}/evaluate",
    summary="Trigger autonomous agent evaluation & policy-gated response",
)
async def evaluate_notification(
    notification_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    notif = (
        await db.execute(select(Notification).where(Notification.id == notification_id))
    ).scalar_one_or_none()
    if not notif:
        raise NotFoundError("Notification not found")

    await require_workspace_membership(notif.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)
    return await evaluate_notification_for_agent(db, notif)
