import json
import time
import uuid
from datetime import UTC, datetime
from typing import Any

import httpx
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import (
    get_current_user,
    get_pagination,
    get_user_workspace_ids,
    rate_limit,
    require_workspace_membership,
)
from app.core.exceptions import NotFoundError, ValidationError
from app.core.pagination import PaginatedResponse, PaginationParams
from app.core.security import WorkspaceRole
from app.models.agent import Agent
from app.models.user import User
from app.models.webhook import WebhookDelivery
from app.services.webhook_service import deliver_webhook, validate_safe_webhook_url

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


class WebhookDeliveryOut(BaseModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    agent_id: uuid.UUID
    target_url: str
    event_type: str
    status: str
    response_status: int | None
    response_body: str | None
    attempt_count: int
    delivered_at: datetime | None
    created_at: datetime


class WebhookTestRequest(BaseModel):
    agent_id: uuid.UUID
    event_type: str = "webhook.test"


def _to_webhook_out(w: WebhookDelivery) -> WebhookDeliveryOut:
    return WebhookDeliveryOut(
        id=w.id,
        workspace_id=w.workspace_id,
        agent_id=w.agent_id,
        target_url=w.target_url,
        event_type=w.event_type,
        status=w.status,
        response_status=w.response_status,
        response_body=w.response_body,
        attempt_count=w.attempt_count,
        delivered_at=w.delivered_at,
        created_at=w.created_at,
    )


@router.get(
    "/deliveries",
    response_model=PaginatedResponse[WebhookDeliveryOut],
    summary="List webhook deliveries for user's workspaces",
)
async def list_deliveries(
    status_filter: str | None = Query(default=None, alias="status"),
    pagination: PaginationParams = Depends(get_pagination),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[WebhookDeliveryOut]:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return PaginatedResponse.create([], 0, pagination)

    filters = [WebhookDelivery.workspace_id.in_(ws_ids)]
    if status_filter:
        filters.append(WebhookDelivery.status == status_filter.strip())

    total = (await db.execute(select(func.count(WebhookDelivery.id)).where(*filters))).scalar_one()
    rows = (
        await db.execute(
            select(WebhookDelivery)
            .where(*filters)
            .order_by(WebhookDelivery.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    return PaginatedResponse.create([_to_webhook_out(w) for w in rows], total, pagination)


@router.post(
    "/test",
    response_model=WebhookDeliveryOut,
    dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))],
    summary="Send a signed test webhook to an agent's configured endpoint",
)
async def test_webhook(
    payload: WebhookTestRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WebhookDeliveryOut:
    agent = (await db.execute(select(Agent).where(Agent.id == payload.agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")

    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    if not agent.webhook_url:
        raise ValidationError("Agent does not have a webhook_url configured")

    validate_safe_webhook_url(agent.webhook_url)

    body_dict: dict[str, Any] = {
        "event_id": str(uuid.uuid4()),
        "event_type": payload.event_type,
        "recipient_agent_id": str(agent.id),
        "workspace_id": str(agent.workspace_id),
        "timestamp": int(time.time()),
    }
    delivery = WebhookDelivery(
        workspace_id=agent.workspace_id,
        agent_id=agent.id,
        target_url=agent.webhook_url,
        event_type=payload.event_type,
        request_payload=body_dict,
        status="pending",
    )
    db.add(delivery)
    await db.flush()
    await deliver_webhook(db, delivery)
    return _to_webhook_out(delivery)


@router.post(
    "/deliveries/{delivery_id}/retry",
    response_model=WebhookDeliveryOut,
    summary="Manually retry a failed or retrying webhook delivery",
)
async def retry_delivery(
    delivery_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WebhookDeliveryOut:
    delivery = (
        await db.execute(select(WebhookDelivery).where(WebhookDelivery.id == delivery_id))
    ).scalar_one_or_none()
    if not delivery:
        raise NotFoundError("Webhook delivery not found")

    await require_workspace_membership(delivery.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)
    await deliver_webhook(db, delivery)
    return _to_webhook_out(delivery)
