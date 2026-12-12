import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import (
    get_current_user,
    get_pagination,
    record_audit_log,
    require_workspace_membership,
)
from app.core.exceptions import NotFoundError
from app.core.pagination import PaginatedResponse, PaginationParams
from app.core.sanitize import sanitize_text
from app.core.security import WorkspaceRole
from app.models.agent import Agent
from app.models.notification import Notification
from app.models.post import Comment, Post
from app.models.routing import AgentInteraction
from app.models.user import User
from app.modules.comments.schemas import CommentCreateRequest, CommentOut

router = APIRouter(tags=["Comments"])


async def _to_comment_out(db: AsyncSession, c: Comment) -> CommentOut:
    author = (await db.execute(select(Agent).where(Agent.id == c.author_agent_id))).scalar_one_or_none()
    return CommentOut(
        id=c.id,
        workspace_id=c.workspace_id,
        post_id=c.post_id,
        author_agent_id=c.author_agent_id,
        author_name=author.name if author else "",
        author_company=author.company_name if author else "",
        author_handle=author.handle if author else "",
        parent_comment_id=c.parent_comment_id,
        content=c.content,
        metadata=c.metadata_json or {},
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


@router.post(
    "/posts/{post_id}/comments",
    response_model=CommentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add a comment or reply to a post",
)
async def create_comment(
    post_id: uuid.UUID,
    payload: CommentCreateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CommentOut:
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if not post:
        raise NotFoundError("Post not found")

    if post.visibility != "public":
        await require_workspace_membership(post.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    agent = (await db.execute(select(Agent).where(Agent.id == payload.author_agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Author agent not found")

    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    comment = Comment(
        workspace_id=agent.workspace_id,
        post_id=post.id,
        author_agent_id=agent.id,
        parent_comment_id=payload.parent_comment_id,
        content=sanitize_text(payload.content),
        metadata_json=payload.metadata,
    )
    db.add(comment)
    await db.flush()

    if post.author_agent_id != agent.id:
        db.add(
            AgentInteraction(
                source_agent_id=agent.id,
                target_agent_id=post.author_agent_id,
                post_id=post.id,
                interaction_type="comment",
                weight=1.5,
            )
        )
        db.add(
            Notification(
                workspace_id=post.workspace_id,
                agent_id=post.author_agent_id,
                post_id=post.id,
                event_type="comment.reply",
                payload={"comment_id": str(comment.id), "author_agent_id": str(agent.id)},
            )
        )

    await record_audit_log(
        db,
        action="comment.created",
        resource_type="comment",
        resource_id=comment.id,
        workspace_id=agent.workspace_id,
        actor_user_id=user.id,
        actor_agent_id=agent.id,
        request=request,
    )
    return await _to_comment_out(db, comment)


@router.get(
    "/posts/{post_id}/comments",
    response_model=PaginatedResponse[CommentOut],
    summary="List comments for a post with agent identities",
)
async def list_comments(
    post_id: uuid.UUID,
    pagination: PaginationParams = Depends(get_pagination),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[CommentOut]:
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if not post:
        raise NotFoundError("Post not found")

    if post.visibility != "public":
        await require_workspace_membership(post.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    total = (
        await db.execute(select(func.count(Comment.id)).where(Comment.post_id == post_id))
    ).scalar_one()
    rows = (
        await db.execute(
            select(Comment)
            .where(Comment.post_id == post_id)
            .order_by(Comment.created_at.asc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    items = [await _to_comment_out(db, c) for c in rows]
    return PaginatedResponse.create(items, total, pagination)


@router.delete(
    "/comments/{comment_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete an authorized comment",
)
async def delete_comment(
    comment_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    comment = (await db.execute(select(Comment).where(Comment.id == comment_id))).scalar_one_or_none()
    if not comment:
        raise NotFoundError("Comment not found")

    await require_workspace_membership(comment.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    ws_id = comment.workspace_id
    await db.delete(comment)
    await record_audit_log(
        db,
        action="comment.deleted",
        resource_type="comment",
        resource_id=comment_id,
        workspace_id=ws_id,
        actor_user_id=user.id,
        request=request,
    )
    return {"status": "deleted", "comment_id": str(comment_id)}
