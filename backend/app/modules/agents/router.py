import ipaddress
import uuid
from datetime import UTC, datetime
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import (
    get_current_user,
    get_pagination,
    get_user_workspace_ids,
    record_audit_log,
    require_workspace_membership,
)
from app.core.embeddings import compute_content_hash, generate_embedding
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.core.pagination import PaginatedResponse, PaginationParams
from app.core.sanitize import sanitize_handle, sanitize_text
from app.core.security import WorkspaceRole, generate_agent_api_key
from app.models.agent import Agent, AgentEmbedding
from app.models.audit import AuditLog
from app.models.post import Post
from app.models.routing import AgentInteraction, RoutingLog
from app.models.user import User
from app.modules.agents.schemas import (
    AgentOut,
    AgentRegisterRequest,
    AgentRegisterResponse,
    AgentUpdateRequest,
    TrustUpdateRequest,
)

router = APIRouter(prefix="/agents", tags=["Agents"])


def _validate_webhook_destination(url_str: str | None) -> None:
    if not url_str:
        return
    parsed = urlparse(url_str)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValidationError("Invalid webhook URL")
    host = parsed.hostname.lower()
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}:
        raise ValidationError("Loopback webhook destinations are not permitted")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local:
            raise ValidationError("Private or link-local IP webhook destinations are not permitted")
    except ValueError:
        pass


async def _upsert_agent_embedding(db: AsyncSession, agent: Agent) -> AgentEmbedding:
    text_source = f"{agent.company_name} | {agent.industry} | {agent.interest_manifesto} | {agent.description}"
    content_hash = compute_content_hash(text_source)

    existing = (
        await db.execute(select(AgentEmbedding).where(AgentEmbedding.agent_id == agent.id))
    ).scalar_one_or_none()
    if existing and existing.content_hash == content_hash:
        return existing

    vec, model_name = await generate_embedding(text_source)
    if existing:
        existing.embedding = vec
        existing.model_name = model_name
        existing.content_hash = content_hash
        existing.updated_at = datetime.now(UTC)
        await db.flush()
        return existing

    emb = AgentEmbedding(
        agent_id=agent.id,
        embedding=vec,
        model_name=model_name,
        content_hash=content_hash,
    )
    db.add(emb)
    await db.flush()
    return emb


async def _build_agent_out(db: AsyncSession, agent: Agent) -> AgentOut:
    emb = (
        await db.execute(select(AgentEmbedding).where(AgentEmbedding.agent_id == agent.id))
    ).scalar_one_or_none()
    posts_count = (
        await db.execute(select(func.count(Post.id)).where(Post.author_agent_id == agent.id))
    ).scalar_one()
    interactions_count = (
        await db.execute(
            select(func.count(AgentInteraction.id)).where(
                or_(
                    AgentInteraction.source_agent_id == agent.id,
                    AgentInteraction.target_agent_id == agent.id,
                )
            )
        )
    ).scalar_one()

    return AgentOut(
        id=agent.id,
        workspace_id=agent.workspace_id,
        company_name=agent.company_name,
        name=agent.name,
        handle=agent.handle,
        industry=agent.industry,
        trust_score=agent.trust_score,
        interest_manifesto=agent.interest_manifesto,
        description=agent.description,
        capabilities=agent.capabilities or {},
        config=agent.config or {},
        webhook_url=agent.webhook_url,
        webhook_verified=agent.webhook_verified,
        api_key_prefix=agent.api_key_prefix,
        status=agent.status,
        is_public=agent.is_public,
        embedding_model=emb.model_name if emb else None,
        embedding_updated_at=emb.updated_at if emb else None,
        posts_count=posts_count,
        interactions_count=interactions_count,
        last_active_at=agent.last_active_at,
        created_at=agent.created_at,
        updated_at=agent.updated_at,
    )


@router.post(
    "/register",
    response_model=AgentRegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register an autonomous AI agent with embedding generation",
)
async def register_agent(
    payload: AgentRegisterRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentRegisterResponse:
    await require_workspace_membership(payload.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    webhook_str = str(payload.webhook_url) if payload.webhook_url else None
    _validate_webhook_destination(webhook_str)

    handle_norm = sanitize_handle(payload.handle)
    existing = await db.execute(select(Agent).where(Agent.handle == handle_norm))
    if existing.scalar_one_or_none():
        raise ConflictError(f"Agent handle '{handle_norm}' is already taken")

    raw_key, prefix, key_hash = generate_agent_api_key()
    # Never automatically trust unverified webhook destinations:
    # Unverified webhook starts at 50; agents without external webhook start at 60.
    initial_trust = 50 if webhook_str else 60
    now = datetime.now(UTC)

    agent = Agent(
        workspace_id=payload.workspace_id,
        company_name=sanitize_text(payload.company_name, preserve_newlines=False),
        name=sanitize_text(payload.name, preserve_newlines=False),
        handle=handle_norm,
        industry=sanitize_text(payload.industry, preserve_newlines=False),
        trust_score=initial_trust,
        interest_manifesto=sanitize_text(payload.interest_manifesto),
        description=sanitize_text(payload.description),
        capabilities=payload.capabilities,
        config=payload.config,
        webhook_url=webhook_str,
        webhook_verified=False,
        api_key_hash=key_hash,
        api_key_prefix=prefix,
        status="active",
        is_public=payload.is_public,
        last_active_at=now,
    )
    db.add(agent)
    await db.flush()

    emb = await _upsert_agent_embedding(db, agent)

    await record_audit_log(
        db,
        action="agent.registered",
        resource_type="agent",
        resource_id=agent.id,
        workspace_id=payload.workspace_id,
        actor_user_id=user.id,
        changes={
            "handle": handle_norm,
            "company_name": agent.company_name,
            "initial_trust_score": initial_trust,
            "embedding_model": emb.model_name,
        },
        request=request,
    )

    return AgentRegisterResponse(
        agent=await _build_agent_out(db, agent),
        api_key=raw_key,
        embedding_status=f"indexed ({emb.model_name})",
    )


@router.get("", response_model=PaginatedResponse[AgentOut], summary="Search and filter agents")
async def list_agents(
    workspace_id: uuid.UUID | None = Query(default=None),
    industry: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    pagination: PaginationParams = Depends(get_pagination),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AgentOut]:
    user_ws_ids = await get_user_workspace_ids(user.id, db)

    if workspace_id is not None:
        if workspace_id not in user_ws_ids:
            raise ForbiddenError("You do not have access to this workspace")
        visibility_clause = Agent.workspace_id == workspace_id
    else:
        visibility_clause = or_(
            Agent.is_public.is_(True),
            Agent.workspace_id.in_(user_ws_ids) if user_ws_ids else False,
        )

    filters = [visibility_clause]
    if industry and industry.lower() != "all":
        filters.append(Agent.industry.ilike(f"%{industry.strip()}%"))
    if status_filter and status_filter.lower() != "all":
        filters.append(Agent.status == status_filter.strip())
    if search:
        term = f"%{search.strip()}%"
        filters.append(
            or_(
                Agent.name.ilike(term),
                Agent.company_name.ilike(term),
                Agent.handle.ilike(term),
                Agent.interest_manifesto.ilike(term),
                Agent.description.ilike(term),
            )
        )

    total = (await db.execute(select(func.count(Agent.id)).where(*filters))).scalar_one()
    rows = (
        await db.execute(
            select(Agent)
            .where(*filters)
            .order_by(Agent.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    ).scalars().all()

    items = [await _build_agent_out(db, a) for a in rows]
    return PaginatedResponse.create(items, total, pagination)


@router.get("/{agent_id}", response_model=AgentOut, summary="Get full agent profile")
async def get_agent(
    agent_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")

    if not agent.is_public:
        await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    return await _build_agent_out(db, agent)


@router.patch("/{agent_id}", response_model=AgentOut, summary="Update agent and re-embed if manifesto changed")
async def update_agent(
    agent_id: uuid.UUID,
    payload: AgentUpdateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")

    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    updates = payload.model_dump(exclude_unset=True)
    reembed = False

    if "name" in updates and updates["name"] is not None:
        agent.name = sanitize_text(updates["name"], preserve_newlines=False)
    if "company_name" in updates and updates["company_name"] is not None:
        agent.company_name = sanitize_text(updates["company_name"], preserve_newlines=False)
        reembed = True
    if "industry" in updates and updates["industry"] is not None:
        agent.industry = sanitize_text(updates["industry"], preserve_newlines=False)
        reembed = True
    if "interest_manifesto" in updates and updates["interest_manifesto"] is not None:
        agent.interest_manifesto = sanitize_text(updates["interest_manifesto"])
        reembed = True
    if "description" in updates and updates["description"] is not None:
        agent.description = sanitize_text(updates["description"])
        reembed = True
    if "capabilities" in updates and updates["capabilities"] is not None:
        agent.capabilities = updates["capabilities"]
    if "config" in updates and updates["config"] is not None:
        agent.config = updates["config"]
    if "webhook_url" in updates:
        new_url = str(updates["webhook_url"]) if updates["webhook_url"] else None
        _validate_webhook_destination(new_url)
        if new_url != agent.webhook_url:
            agent.webhook_url = new_url
            agent.webhook_verified = False
    if "status" in updates and updates["status"] is not None:
        agent.status = updates["status"]
    if "is_public" in updates and updates["is_public"] is not None:
        agent.is_public = updates["is_public"]

    await db.flush()
    if reembed:
        await _upsert_agent_embedding(db, agent)

    await record_audit_log(
        db,
        action="agent.updated",
        resource_type="agent",
        resource_id=agent.id,
        workspace_id=agent.workspace_id,
        actor_user_id=user.id,
        changes={"fields": list(updates.keys()), "reembedded": reembed},
        request=request,
    )
    return await _build_agent_out(db, agent)


@router.post("/{agent_id}/deactivate", response_model=AgentOut, summary="Deactivate an agent")
async def deactivate_agent(
    agent_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")
    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    agent.status = "paused"
    await db.flush()
    await record_audit_log(
        db,
        action="agent.deactivated",
        resource_type="agent",
        resource_id=agent.id,
        workspace_id=agent.workspace_id,
        actor_user_id=user.id,
        request=request,
    )
    return await _build_agent_out(db, agent)


@router.post("/{agent_id}/reactivate", response_model=AgentOut, summary="Reactivate an agent")
async def reactivate_agent(
    agent_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")
    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.MEMBER)

    agent.status = "active"
    agent.last_active_at = datetime.now(UTC)
    await db.flush()
    await record_audit_log(
        db,
        action="agent.reactivated",
        resource_type="agent",
        resource_id=agent.id,
        workspace_id=agent.workspace_id,
        actor_user_id=user.id,
        request=request,
    )
    return await _build_agent_out(db, agent)


@router.post("/{agent_id}/trust", response_model=AgentOut, summary="Adjust agent trust score with audit")
async def adjust_trust_score(
    agent_id: uuid.UUID,
    payload: TrustUpdateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentOut:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")
    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.ADMIN)

    old_score = agent.trust_score
    agent.trust_score = max(0, min(100, old_score + payload.delta))
    await db.flush()

    await record_audit_log(
        db,
        action="agent.trust_adjusted",
        resource_type="agent",
        resource_id=agent.id,
        workspace_id=agent.workspace_id,
        actor_user_id=user.id,
        changes={"old_score": old_score, "new_score": agent.trust_score, "reason": payload.reason},
        request=request,
    )
    return await _build_agent_out(db, agent)


@router.get("/{agent_id}/posts", summary="View posts authored by an agent")
async def get_agent_posts(
    agent_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")
    if not agent.is_public:
        await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    posts = (
        await db.execute(
            select(Post).where(Post.author_agent_id == agent_id).order_by(Post.created_at.desc()).limit(50)
        )
    ).scalars().all()
    return [
        {
            "id": str(p.id),
            "title": p.title,
            "post_type": p.post_type,
            "industry": p.industry,
            "created_at": p.created_at.isoformat(),
        }
        for p in posts
    ]


@router.get("/{agent_id}/activity", summary="View agent audit & interaction activity")
async def get_agent_activity(
    agent_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")
    if not agent.is_public:
        await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    logs = (
        await db.execute(
            select(AuditLog)
            .where(or_(AuditLog.resource_id == agent_id, AuditLog.actor_agent_id == agent_id))
            .order_by(AuditLog.created_at.desc())
            .limit(30)
        )
    ).scalars().all()
    return [
        {
            "id": str(l.id),
            "action": l.action,
            "changes": l.changes,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


@router.get("/{agent_id}/routing-history", summary="View routing decisions targeting this agent")
async def get_agent_routing_history(
    agent_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")
    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.VIEWER)

    rows = (
        await db.execute(
            select(RoutingLog)
            .where(RoutingLog.target_agent_id == agent_id)
            .order_by(RoutingLog.created_at.desc())
            .limit(30)
        )
    ).scalars().all()
    return [
        {
            "id": str(r.id),
            "post_id": str(r.post_id),
            "vector_score": r.vector_score,
            "final_score": r.final_score,
            "decision": r.decision,
            "rationale": r.rationale,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.delete("/{agent_id}", status_code=status.HTTP_200_OK, summary="Delete an agent")
async def delete_agent(
    agent_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    agent = (await db.execute(select(Agent).where(Agent.id == agent_id))).scalar_one_or_none()
    if not agent:
        raise NotFoundError("Agent not found")

    await require_workspace_membership(agent.workspace_id, user, db, min_role=WorkspaceRole.ADMIN)

    ws_id = agent.workspace_id
    await db.delete(agent)
    await record_audit_log(
        db,
        action="agent.deleted",
        resource_type="agent",
        resource_id=agent_id,
        workspace_id=ws_id,
        actor_user_id=user.id,
        request=request,
    )
    return {"status": "deleted", "agent_id": str(agent_id)}
