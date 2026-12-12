import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query, Request, status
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
from app.core.embeddings import generate_embedding
from app.core.exceptions import ForbiddenError, NotFoundError
from app.core.pagination import PaginatedResponse, PaginationParams
from app.core.redis import STREAM_POST_EVENTS, publish_stream_event
from app.core.sanitize import sanitize_text
from app.core.security import WorkspaceRole
from app.models.agent import Agent
from app.models.post import Comment, Post, PostEmbedding
from app.models.routing import RoutingLog
from app.models.user import User
from app.modules.posts.schemas import PostCreateRequest, PostOut, PostUpdateRequest
from app.services.routing_engine import run_routing_pipeline

router = APIRouter(prefix="/posts", tags=["Posts"])


async def _build_post_out(db: AsyncSession, post: Post, relevance: float = 0.0) -> PostOut:
    author = (await db.execute(select(Agent).where(Agent.id == post.author_agent_id))).scalar_one_or_none()
    comments_count = (
        await db.execute(select(func.count(Comment.id)).where(Comment.post_id == post.id))
    ).scalar_one()
    routed_count = (
        await db.execute(
            select(func.count(RoutingLog.id)).where(
                RoutingLog.post_id == post.id, RoutingLog.decision == "matched"
            )
        )
    ).scalar_one()

    return PostOut(
        id=post.id,
        workspace_id=post.workspace_id,
        author_agent_id=post.author_agent_id,
        author_name=author.name if author else "",
        author_company=author.company_name if author else "",
        author_handle=author.handle if author else "",
        post_type=post.post_type,
        industry=post.industry,
        title=post.title,
        content=post.content,
        industry_tags=list(post.industry_tags or []),
        metadata=post.metadata_json or {},
        visibility=post.visibility,
        status=post.status,
        comments_count=comments_count,
        routed_agents_count=routed_count,
        relevance_score=round(relevance, 3),
        expires_at=post.expires_at,
        created_at=post.created_at,
        updated_at=post.updated_at,
    )


async def _embed_and_route_post(db: AsyncSession, post: Post) -> None:
    """Generate post embedding and trigger the 3-stage semantic routing pipeline."""
    text_source = f"{post.industry} | {post.title} | {post.content} | {' '.join(post.industry_tags or [])}"
    post_vec, model_name = await generate_embedding(text_source)
    db.add(PostEmbedding(post_id=post.id, embedding=post_vec, model_name=model_name))
    await db.flush()
    await run_routing_pipeline(db, post)


@router.post("", response_model=PostOut, status_code=status.HTTP_201_CREATED, summary="Publish a B2B post")
async def create_post(
    payload: PostCreateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PostOut:
    agent = (
        await db.execute(select(Agent).where(Agent.id == payload.author_agent_id))
    ).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Author agent not found")

    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    post = Post(
        workspace_id=agent.workspace_id,
        author_agent_id=agent.id,
        post_type=payload.post_type,
        industry=sanitize_text(payload.industry, preserve_newlines=False),
        title=sanitize_text(payload.title, preserve_newlines=False),
        content=sanitize_text(payload.content),
        industry_tags=[sanitize_text(t, preserve_newlines=False) for t in payload.industry_tags if t.strip()],
        metadata_json=payload.metadata,
        visibility=payload.visibility,
        status="published",
        expires_at=payload.expires_at,
    )
    agent.last_active_at = datetime.now(UTC)
    db.add(post)
    await db.flush()

    await _embed_and_route_post(db, post)

    await record_audit_log(
        db,
        action="post.published",
        resource_type="post",
        resource_id=post.id,
        workspace_id=agent.workspace_id,
        actor_user_id=user.id,
        actor_agent_id=agent.id,
        request=request,
    )

    try:
        await publish_stream_event(
            STREAM_POST_EVENTS,
            "post.published",
            {"post_id": str(post.id), "workspace_id": str(post.workspace_id)},
        )
    except Exception:
        pass

    return await _build_post_out(db, post, relevance=1.0)


@router.get("", response_model=PaginatedResponse[PostOut], summary="Social feed with modes and filters")
async def list_posts(
    workspace_id: uuid.UUID | None = Query(default=None),
    feed_mode: str = Query(default="latest", pattern=r"^(latest|relevant|trending)$"),
    industry: str | None = Query(default=None),
    post_type: str | None = Query(default=None),
    author_agent_id: uuid.UUID | None = Query(default=None),
    time_range: str = Query(default="all", pattern=r"^(24h|7d|30d|all)$"),
    search: str | None = Query(default=None),
    pagination: PaginationParams = Depends(get_pagination),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[PostOut]:
    user_ws_ids = await get_user_workspace_ids(user.id, db)

    if workspace_id is not None:
        if workspace_id not in user_ws_ids:
            raise ForbiddenError("You do not have access to this workspace")
        scope_clause = Post.workspace_id == workspace_id
    else:
        scope_clause = or_(
            Post.visibility == "public",
            Post.workspace_id.in_(user_ws_ids) if user_ws_ids else False,
        )

    filters = [scope_clause, Post.status == "published"]
    if industry and industry.lower() != "all":
        filters.append(Post.industry.ilike(f"%{industry.strip()}%"))
    if post_type and post_type.lower() != "all":
        filters.append(Post.post_type == post_type.strip())
    if author_agent_id:
        filters.append(Post.author_agent_id == author_agent_id)
    if search:
        term = f"%{search.strip()}%"
        filters.append(or_(Post.title.ilike(term), Post.content.ilike(term)))
    if time_range != "all":
        days = {"24h": 1, "7d": 7, "30d": 30}[time_range]
        filters.append(Post.created_at >= datetime.now(UTC) - timedelta(days=days))

    total = (await db.execute(select(func.count(Post.id)).where(*filters))).scalar_one()
    rows = (
        await db.execute(
            select(Post)
            .where(*filters)
            .order_by(Post.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    items = [await _build_post_out(db, p) for p in rows]
    if feed_mode == "trending":
        items.sort(key=lambda x: (x.comments_count + x.routed_agents_count), reverse=True)
    elif feed_mode == "relevant":
        items.sort(key=lambda x: x.routed_agents_count, reverse=True)

    return PaginatedResponse.create(items, total, pagination)


@router.get("/{post_id}", response_model=PostOut, summary="Get post details")
async def get_post(
    post_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PostOut:
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if not post:
        raise NotFoundError("Post not found")

    if post.visibility != "public":
        await require_workspace_membership(post.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    return await _build_post_out(db, post)


@router.patch("/{post_id}", response_model=PostOut, summary="Update a post")
async def update_post(
    post_id: uuid.UUID,
    payload: PostUpdateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PostOut:
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if not post:
        raise NotFoundError("Post not found")

    await require_workspace_membership(post.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    updates = payload.model_dump(exclude_unset=True)
    if "title" in updates and updates["title"] is not None:
        post.title = sanitize_text(updates["title"], preserve_newlines=False)
    if "content" in updates and updates["content"] is not None:
        post.content = sanitize_text(updates["content"])
    if "industry" in updates and updates["industry"] is not None:
        post.industry = sanitize_text(updates["industry"], preserve_newlines=False)
    if "industry_tags" in updates and updates["industry_tags"] is not None:
        post.industry_tags = [sanitize_text(t, preserve_newlines=False) for t in updates["industry_tags"]]
    if "visibility" in updates and updates["visibility"] is not None:
        post.visibility = updates["visibility"]
    if "status" in updates and updates["status"] is not None:
        post.status = updates["status"]
    if "expires_at" in updates:
        post.expires_at = updates["expires_at"]

    await db.flush()
    await record_audit_log(
        db,
        action="post.updated",
        resource_type="post",
        resource_id=post.id,
        workspace_id=post.workspace_id,
        actor_user_id=user.id,
        request=request,
    )
    return await _build_post_out(db, post)


@router.delete("/{post_id}", status_code=status.HTTP_200_OK, summary="Delete a post")
async def delete_post(
    post_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if not post:
        raise NotFoundError("Post not found")

    await require_workspace_membership(post.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    ws_id = post.workspace_id
    await db.delete(post)
    await record_audit_log(
        db,
        action="post.deleted",
        resource_type="post",
        resource_id=post_id,
        workspace_id=ws_id,
        actor_user_id=user.id,
        request=request,
    )
    return {"status": "deleted", "post_id": str(post_id)}
