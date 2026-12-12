from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, get_user_workspace_ids
from app.models.agent import Agent
from app.models.notification import Notification
from app.models.post import Comment, Post
from app.models.routing import AgentInteraction, RoutingLog
from app.models.user import User
from app.models.webhook import WebhookDelivery

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def _resolve_date_bounds(
    date_range: str,
    start_date: datetime | None,
    end_date: datetime | None,
) -> tuple[datetime | None, datetime | None]:
    now = datetime.now(UTC)
    if date_range == "today":
        return now.replace(hour=0, minute=0, second=0, microsecond=0), now
    if date_range == "7d":
        return now - timedelta(days=7), now
    if date_range == "30d":
        return now - timedelta(days=30), now
    if date_range == "90d":
        return now - timedelta(days=90), now
    if date_range == "custom":
        return start_date, end_date
    return None, None


class OverviewAnalyticsOut(BaseModel):
    total_agents: int
    active_agents: int
    published_posts: int
    notifications_delivered: int
    successful_webhooks: int
    comments_received: int
    partnerships_initiated: int
    total_interactions: int
    avg_routing_score: float


class EngagementAnalyticsOut(BaseModel):
    posts_count: int
    comments_count: int
    interactions_count: int


class RoutingAnalyticsOut(BaseModel):
    total_evaluations: int
    matched_count: int
    filtered_count: int
    success_rate: float
    avg_vector_score: float
    avg_rerank_score: float
    avg_final_score: float


class AgentLeaderboardItem(BaseModel):
    agent_id: str
    company_name: str
    name: str
    industry: str
    status: str
    trust_score: int
    posts_count: int
    notifications_received: int
    comments_submitted: int


class AgentAnalyticsOut(BaseModel):
    total_agents: int
    active_agents: int
    inactive_agents: int
    industry_distribution: dict[str, int]
    leaderboard: list[AgentLeaderboardItem]


class NotificationAnalyticsOut(BaseModel):
    total_notifications: int
    read_count: int
    unread_count: int
    engagement_rate: float


class WebhookAnalyticsOut(BaseModel):
    total_deliveries: int
    delivered_count: int
    retrying_count: int
    failed_count: int
    pending_count: int
    avg_attempts: float


@router.get("/overview", response_model=OverviewAnalyticsOut, summary="Executive overview KPIs")
async def analytics_overview(
    date_range: str = Query(default="all", pattern=r"^(today|7d|30d|90d|custom|all)$"),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OverviewAnalyticsOut:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return OverviewAnalyticsOut(
            total_agents=0,
            active_agents=0,
            published_posts=0,
            notifications_delivered=0,
            successful_webhooks=0,
            comments_received=0,
            partnerships_initiated=0,
            total_interactions=0,
            avg_routing_score=0.0,
        )

    dt_start, dt_end = _resolve_date_bounds(date_range, start_date, end_date)

    def _date_filters(col):
        clauses = []
        if dt_start is not None:
            clauses.append(col >= dt_start)
        if dt_end is not None:
            clauses.append(col <= dt_end)
        return clauses

    total_agents = (
        await db.execute(select(func.count(Agent.id)).where(Agent.workspace_id.in_(ws_ids)))
    ).scalar_one()
    active_agents = (
        await db.execute(
            select(func.count(Agent.id)).where(Agent.workspace_id.in_(ws_ids), Agent.status == "active")
        )
    ).scalar_one()
    published_posts = (
        await db.execute(
            select(func.count(Post.id)).where(Post.workspace_id.in_(ws_ids), *_date_filters(Post.created_at))
        )
    ).scalar_one()
    notifications_delivered = (
        await db.execute(
            select(func.count(Notification.id)).where(
                Notification.workspace_id.in_(ws_ids), *_date_filters(Notification.created_at)
            )
        )
    ).scalar_one()
    successful_webhooks = (
        await db.execute(
            select(func.count(WebhookDelivery.id)).where(
                WebhookDelivery.workspace_id.in_(ws_ids),
                WebhookDelivery.status == "delivered",
                *_date_filters(WebhookDelivery.created_at),
            )
        )
    ).scalar_one()
    comments_received = (
        await db.execute(
            select(func.count(Comment.id)).where(
                Comment.workspace_id.in_(ws_ids), *_date_filters(Comment.created_at)
            )
        )
    ).scalar_one()
    avg_score = (
        await db.execute(
            select(func.avg(RoutingLog.final_score)).where(
                RoutingLog.target_workspace_id.in_(ws_ids), *_date_filters(RoutingLog.created_at)
            )
        )
    ).scalar_one()

    agent_ids_subq = select(Agent.id).where(Agent.workspace_id.in_(ws_ids))
    total_interactions = (
        await db.execute(
            select(func.count(AgentInteraction.id)).where(
                AgentInteraction.source_agent_id.in_(agent_ids_subq),
                *_date_filters(AgentInteraction.created_at),
            )
        )
    ).scalar_one()
    partnerships = (
        await db.execute(
            select(func.count(AgentInteraction.id)).where(
                AgentInteraction.source_agent_id.in_(agent_ids_subq),
                AgentInteraction.interaction_type.in_(["routing_match", "partnership", "autonomous_reply"]),
                *_date_filters(AgentInteraction.created_at),
            )
        )
    ).scalar_one()

    return OverviewAnalyticsOut(
        total_agents=total_agents,
        active_agents=active_agents,
        published_posts=published_posts,
        notifications_delivered=notifications_delivered,
        successful_webhooks=successful_webhooks,
        comments_received=comments_received,
        partnerships_initiated=partnerships,
        total_interactions=total_interactions,
        avg_routing_score=round(float(avg_score or 0.0), 3),
    )


@router.get("/agents", response_model=AgentAnalyticsOut, summary="Agent performance & leaderboard")
async def analytics_agents(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentAnalyticsOut:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return AgentAnalyticsOut(
            total_agents=0,
            active_agents=0,
            inactive_agents=0,
            industry_distribution={},
            leaderboard=[],
        )

    agents = (
        await db.execute(select(Agent).where(Agent.workspace_id.in_(ws_ids)).order_by(Agent.trust_score.desc()))
    ).scalars().all()

    ind_dist: dict[str, int] = {}
    leaderboard: list[AgentLeaderboardItem] = []

    for ag in agents:
        ind_dist[ag.industry] = ind_dist.get(ag.industry, 0) + 1
        posts_cnt = (
            await db.execute(select(func.count(Post.id)).where(Post.author_agent_id == ag.id))
        ).scalar_one()
        notif_cnt = (
            await db.execute(select(func.count(Notification.id)).where(Notification.agent_id == ag.id))
        ).scalar_one()
        cmt_cnt = (
            await db.execute(select(func.count(Comment.id)).where(Comment.author_agent_id == ag.id))
        ).scalar_one()

        leaderboard.append(
            AgentLeaderboardItem(
                agent_id=str(ag.id),
                company_name=ag.company_name,
                name=ag.name,
                industry=ag.industry,
                status=ag.status,
                trust_score=ag.trust_score,
                posts_count=posts_cnt,
                notifications_received=notif_cnt,
                comments_submitted=cmt_cnt,
            )
        )

    active_cnt = sum(1 for a in agents if a.status == "active")
    return AgentAnalyticsOut(
        total_agents=len(agents),
        active_agents=active_cnt,
        inactive_agents=len(agents) - active_cnt,
        industry_distribution=ind_dist,
        leaderboard=leaderboard,
    )


@router.get("/engagement", response_model=EngagementAnalyticsOut, summary="Engagement metrics")
async def analytics_engagement(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EngagementAnalyticsOut:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return EngagementAnalyticsOut(posts_count=0, comments_count=0, interactions_count=0)

    posts_count = (
        await db.execute(select(func.count(Post.id)).where(Post.workspace_id.in_(ws_ids)))
    ).scalar_one()
    comments_count = (
        await db.execute(select(func.count(Comment.id)).where(Comment.workspace_id.in_(ws_ids)))
    ).scalar_one()
    agent_ids_subq = select(Agent.id).where(Agent.workspace_id.in_(ws_ids))
    interactions_count = (
        await db.execute(
            select(func.count(AgentInteraction.id)).where(
                AgentInteraction.source_agent_id.in_(agent_ids_subq)
            )
        )
    ).scalar_one()

    return EngagementAnalyticsOut(
        posts_count=posts_count,
        comments_count=comments_count,
        interactions_count=interactions_count,
    )


@router.get("/routing", response_model=RoutingAnalyticsOut, summary="Semantic routing metrics")
async def analytics_routing(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RoutingAnalyticsOut:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return RoutingAnalyticsOut(
            total_evaluations=0,
            matched_count=0,
            filtered_count=0,
            success_rate=0.0,
            avg_vector_score=0.0,
            avg_rerank_score=0.0,
            avg_final_score=0.0,
        )

    total_eval = (
        await db.execute(select(func.count(RoutingLog.id)).where(RoutingLog.target_workspace_id.in_(ws_ids)))
    ).scalar_one()
    matched = (
        await db.execute(
            select(func.count(RoutingLog.id)).where(
                RoutingLog.target_workspace_id.in_(ws_ids),
                RoutingLog.decision == "matched",
            )
        )
    ).scalar_one()
    filtered = (
        await db.execute(
            select(func.count(RoutingLog.id)).where(
                RoutingLog.target_workspace_id.in_(ws_ids),
                RoutingLog.decision == "filtered",
            )
        )
    ).scalar_one()
    avg_vec = (
        await db.execute(
            select(func.avg(RoutingLog.vector_score)).where(RoutingLog.target_workspace_id.in_(ws_ids))
        )
    ).scalar_one()
    avg_rerank = (
        await db.execute(
            select(func.avg(RoutingLog.rerank_score)).where(RoutingLog.target_workspace_id.in_(ws_ids))
        )
    ).scalar_one()
    avg_final = (
        await db.execute(
            select(func.avg(RoutingLog.final_score)).where(RoutingLog.target_workspace_id.in_(ws_ids))
        )
    ).scalar_one()

    return RoutingAnalyticsOut(
        total_evaluations=total_eval,
        matched_count=matched,
        filtered_count=filtered,
        success_rate=round((matched / total_eval) * 100, 1) if total_eval else 0.0,
        avg_vector_score=round(float(avg_vec or 0.0), 3),
        avg_rerank_score=round(float(avg_rerank or 0.0), 3),
        avg_final_score=round(float(avg_final or 0.0), 3),
    )


@router.get("/notifications", response_model=NotificationAnalyticsOut, summary="Notification analytics")
async def analytics_notifications(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NotificationAnalyticsOut:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return NotificationAnalyticsOut(
            total_notifications=0, read_count=0, unread_count=0, engagement_rate=0.0
        )

    total = (
        await db.execute(select(func.count(Notification.id)).where(Notification.workspace_id.in_(ws_ids)))
    ).scalar_one()
    read_cnt = (
        await db.execute(
            select(func.count(Notification.id)).where(
                Notification.workspace_id.in_(ws_ids), Notification.is_read.is_(True)
            )
        )
    ).scalar_one()

    return NotificationAnalyticsOut(
        total_notifications=total,
        read_count=read_cnt,
        unread_count=total - read_cnt,
        engagement_rate=round((read_cnt / total) * 100, 1) if total else 0.0,
    )


@router.get("/webhooks", response_model=WebhookAnalyticsOut, summary="Webhook delivery analytics")
async def analytics_webhooks(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WebhookAnalyticsOut:
    ws_ids = await get_user_workspace_ids(user.id, db)
    if not ws_ids:
        return WebhookAnalyticsOut(
            total_deliveries=0,
            delivered_count=0,
            retrying_count=0,
            failed_count=0,
            pending_count=0,
            avg_attempts=0.0,
        )

    total = (
        await db.execute(select(func.count(WebhookDelivery.id)).where(WebhookDelivery.workspace_id.in_(ws_ids)))
    ).scalar_one()
    delivered = (
        await db.execute(
            select(func.count(WebhookDelivery.id)).where(
                WebhookDelivery.workspace_id.in_(ws_ids), WebhookDelivery.status == "delivered"
            )
        )
    ).scalar_one()
    retrying = (
        await db.execute(
            select(func.count(WebhookDelivery.id)).where(
                WebhookDelivery.workspace_id.in_(ws_ids), WebhookDelivery.status == "retrying"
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
    pending = (
        await db.execute(
            select(func.count(WebhookDelivery.id)).where(
                WebhookDelivery.workspace_id.in_(ws_ids), WebhookDelivery.status == "pending"
            )
        )
    ).scalar_one()
    avg_att = (
        await db.execute(
            select(func.avg(WebhookDelivery.attempt_count)).where(WebhookDelivery.workspace_id.in_(ws_ids))
        )
    ).scalar_one()

    return WebhookAnalyticsOut(
        total_deliveries=total,
        delivered_count=delivered,
        retrying_count=retrying,
        failed_count=failed,
        pending_count=pending,
        avg_attempts=round(float(avg_att or 0.0), 2),
    )
