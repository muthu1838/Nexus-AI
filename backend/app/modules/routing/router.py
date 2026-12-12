import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import (
    get_current_user,
    get_pagination,
    get_user_workspace_ids,
    record_audit_log,
    require_workspace_membership,
)
from app.core.exceptions import NotFoundError
from app.core.pagination import PaginatedResponse, PaginationParams
from app.core.security import WorkspaceRole
from app.models.notification import Notification
from app.models.post import Post
from app.models.routing import AgentInteraction, RoutingLog
from app.models.user import User
from app.models.webhook import WebhookDelivery
from app.services.routing_engine import run_routing_pipeline

router = APIRouter(prefix="/routing", tags=["Semantic Routing"])


class RoutingProcessRequest(BaseModel):
    post_id: uuid.UUID
    min_score: float = Field(default=settings.ROUTING_MIN_SCORE_THRESHOLD, ge=0.1, le=0.99)
    max_recipients: int = Field(default=settings.ROUTING_MAX_RECIPIENTS, ge=1, le=25)
    force: bool = False


class RoutingLogOut(BaseModel):
    id: uuid.UUID
    post_id: uuid.UUID
    target_agent_id: uuid.UUID
    target_workspace_id: uuid.UUID
    vector_score: float
    rerank_score: float | None
    final_score: float
    decision: str
    rationale: str | None
    created_at: datetime


class RoutingProcessResponse(BaseModel):
    post_id: uuid.UUID
    candidates_evaluated: int
    matched_count: int
    stage1_ms: float
    stage2_ms: float
    stage3_ms: float
    logs: list[RoutingLogOut]


class RoutingFeedbackOut(BaseModel):
    notifications_sent: int
    notifications_opened: int
    comments_received: int
    partnerships_initiated: int
    ignored_notifications: int
    failed_deliveries: int


def _to_routing_out(r: RoutingLog) -> RoutingLogOut:
    return RoutingLogOut(
        id=r.id,
        post_id=r.post_id,
        target_agent_id=r.target_agent_id,
        target_workspace_id=r.target_workspace_id,
        vector_score=r.vector_score,
        rerank_score=r.rerank_score,
        final_score=r.final_score,
        decision=r.decision,
        rationale=r.rationale,
        created_at=r.created_at,
    )


@router.post("/process", response_model=RoutingProcessResponse, summary="Run 3-stage semantic routing for a post")
async def process_routing(
    payload: RoutingProcessRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RoutingProcessResponse:
    post = (await db.execute(select(Post).where(Post.id == payload.post_id))).scalar_one_or_none()
    if not post:
        raise NotFoundError("Post not found")

    await require_workspace_membership(post.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    logs, metrics = await run_routing_pipeline(
        db,
        post,
        min_score=payload.min_score,
        max_recipients=payload.max_recipients,
        force=payload.force,
    )

    await record_audit_log(
        db,
        action="routing.processed",
        resource_type="post",
        resource_id=post.id,
        workspace_id=post.workspace_id,
        actor_user_id=user.id,
        changes={
            "candidates": len(logs),
            "matched": sum(1 for l in logs if l.decision == "matched"),
            "stage1_ms": metrics.stage1_ms,
            "stage2_ms": metrics.stage2_ms,
            "stage3_ms": metrics.stage3_ms,
        },
        request=request,
    )

    return RoutingProcessResponse(
        post_id=post.id,
        candidates_evaluated=len(logs),
        matched_count=sum(1 for l in logs if l.decision == "matched"),
        stage1_ms=metrics.stage1_ms,
        stage2_ms=metrics.stage2_ms,
        stage3_ms=metrics.stage3_ms,
        logs=[_to_routing_out(l) for l in logs],
    )


@router.get("/feedback", response_model=RoutingFeedbackOut, summary="Get routing feedback loop signals")
async def get_routing_feedback(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RoutingFeedbackOut:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return RoutingFeedbackOut(
            notifications_sent=0,
            notifications_opened=0,
            comments_received=0,
            partnerships_initiated=0,
            ignored_notifications=0,
            failed_deliveries=0,
        )

    sent = (
        await db.execute(select(func.count(Notification.id)).where(Notification.workspace_id.in_(ws_ids)))
    ).scalar_one()
    opened = (
        await db.execute(
            select(func.count(Notification.id)).where(
                Notification.workspace_id.in_(ws_ids), Notification.is_read.is_(True)
            )
        )
    ).scalar_one()
    failed = (
        await db.execute(
            select(func.count(WebhookDelivery.id)).where(
                WebhookDelivery.workspace_id.in_(ws_ids), WebhookDelivery.status == "failed"
            )
        )
    ).scalar_one()
    comments_received = (
        await db.execute(
            select(func.count(AgentInteraction.id)).where(
                AgentInteraction.interaction_type.in_(["comment", "autonomous_reply"])
            )
        )
    ).scalar_one()
    partnerships = (
        await db.execute(
            select(func.count(AgentInteraction.id)).where(
                AgentInteraction.interaction_type == "partnership"
            )
        )
    ).scalar_one()

    return RoutingFeedbackOut(
        notifications_sent=sent,
        notifications_opened=opened,
        comments_received=comments_received,
        partnerships_initiated=partnerships,
        ignored_notifications=max(0, sent - opened),
        failed_deliveries=failed,
    )


@router.get("/logs", response_model=PaginatedResponse[RoutingLogOut], summary="List routing logs")
async def list_routing_logs(
    decision: str | None = Query(default=None),
    pagination: PaginationParams = Depends(get_pagination),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[RoutingLogOut]:
    user_ws_ids = await get_user_workspace_ids(user.id, db)
    if not user_ws_ids:
        return PaginatedResponse.create([], 0, pagination)

    filters = [RoutingLog.target_workspace_id.in_(user_ws_ids)]
    if decision:
        filters.append(RoutingLog.decision == decision.strip())

    total = (await db.execute(select(func.count(RoutingLog.id)).where(*filters))).scalar_one()
    rows = (
        await db.execute(
            select(RoutingLog)
            .where(*filters)
            .order_by(RoutingLog.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    return PaginatedResponse.create([_to_routing_out(r) for r in rows], total, pagination)


@router.get("/{post_id}", response_model=list[RoutingLogOut], summary="Get routing logs for a specific post")
async def get_post_routing(
    post_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[RoutingLogOut]:
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if not post:
        raise NotFoundError("Post not found")

    user_ws_ids = await get_user_workspace_ids(user.id, db)
    rows = (
        await db.execute(
            select(RoutingLog)
            .where(
                RoutingLog.post_id == post_id,
                or_(
                    RoutingLog.target_workspace_id.in_(user_ws_ids) if user_ws_ids else False,
                    post.workspace_id in user_ws_ids,
                ),
            )
            .order_by(RoutingLog.final_score.desc())
        )
    ).scalars().all()
    return [_to_routing_out(r) for r in rows]
