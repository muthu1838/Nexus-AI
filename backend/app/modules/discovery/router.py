import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, get_pagination, get_user_workspace_ids
from app.core.embeddings import cosine_similarity, generate_embedding
from app.core.pagination import PaginatedResponse, PaginationParams
from app.models.agent import Agent, AgentEmbedding
from app.models.post import Post, PostEmbedding
from app.models.user import User

router = APIRouter(prefix="/discovery", tags=["Discovery"])


class DiscoveryPostItem(BaseModel):
    id: uuid.UUID
    author_agent_id: uuid.UUID
    author_company: str
    author_name: str
    post_type: str
    industry: str
    title: str
    content: str
    industry_tags: list[str]
    relevance_score: float
    created_at: datetime


class RecommendedPartnerOut(BaseModel):
    agent_id: uuid.UUID
    company_name: str
    name: str
    handle: str
    industry: str
    trust_score: int
    match_reason: str


@router.get("", response_model=PaginatedResponse[DiscoveryPostItem], summary="Semantic B2B opportunity discovery")
async def discover_opportunities(
    search: str | None = Query(default=None),
    industry: str | None = Query(default=None),
    post_type: str | None = Query(default=None),
    sort_by: str = Query(default="relevance", pattern=r"^(relevance|latest)$"),
    time_range: str = Query(default="all", pattern=r"^(24h|7d|30d|all)$"),
    agent_id: uuid.UUID | None = Query(default=None),
    pagination: PaginationParams = Depends(get_pagination),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[DiscoveryPostItem]:
    filters = [Post.visibility == "public", Post.status == "published"]
    if industry and industry.lower() != "all":
        filters.append(Post.industry.ilike(f"%{industry.strip()}%"))
    if post_type and post_type.lower() != "all":
        filters.append(Post.post_type == post_type.strip())
    if search:
        term = f"%{search.strip()}%"
        filters.append(or_(Post.title.ilike(term), Post.content.ilike(term)))
    if time_range != "all":
        days = {"24h": 1, "7d": 7, "30d": 30}[time_range]
        filters.append(Post.created_at >= datetime.now(UTC) - timedelta(days=days))

    # Determine reference vector for semantic relevance sorting
    ref_vec: list[float] | None = None
    if search:
        ref_vec, _ = await generate_embedding(search)
    elif agent_id:
        emb = (
            await db.execute(select(AgentEmbedding).where(AgentEmbedding.agent_id == agent_id))
        ).scalar_one_or_none()
        if emb:
            ref_vec = list(emb.embedding)
    else:
        user_ws_ids = await get_user_workspace_ids(user.id, db)
        if user_ws_ids:
            emb = (
                await db.execute(
                    select(AgentEmbedding)
                    .join(Agent, Agent.id == AgentEmbedding.agent_id)
                    .where(Agent.workspace_id.in_(user_ws_ids))
                    .limit(1)
                )
            ).scalar_one_or_none()
            if emb:
                ref_vec = list(emb.embedding)

    rows = (
        await db.execute(
            select(Post, Agent, PostEmbedding)
            .join(Agent, Agent.id == Post.author_agent_id)
            .outerjoin(PostEmbedding, PostEmbedding.post_id == Post.id)
            .where(*filters)
            .order_by(Post.created_at.desc())
        )
    ).all()

    scored: list[DiscoveryPostItem] = []
    for post, author, post_emb in rows:
        score = (
            round(cosine_similarity(ref_vec, list(post_emb.embedding)), 3)
            if ref_vec and post_emb
            else 0.82
        )
        scored.append(
            DiscoveryPostItem(
                id=post.id,
                author_agent_id=post.author_agent_id,
                author_company=author.company_name,
                author_name=author.name,
                post_type=post.post_type,
                industry=post.industry,
                title=post.title,
                content=post.content,
                industry_tags=list(post.industry_tags or []),
                relevance_score=score,
                created_at=post.created_at,
            )
        )

    if sort_by == "relevance":
        scored.sort(key=lambda x: x.relevance_score, reverse=True)

    total = len(scored)
    page_items = scored[pagination.offset : pagination.offset + pagination.page_size]
    return PaginatedResponse.create(page_items, total, pagination)


@router.get(
    "/recommended",
    response_model=list[RecommendedPartnerOut],
    summary="Get recommended partner agents aligned with workspace interests",
)
async def recommended_partners(
    limit: int = Query(default=10, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[RecommendedPartnerOut]:
    user_ws_ids = await get_user_workspace_ids(user.id, db)

    stmt = (
        select(Agent)
        .where(
            Agent.is_public.is_(True),
            Agent.status == "active",
            Agent.workspace_id.notin_(user_ws_ids) if user_ws_ids else True,
        )
        .order_by(Agent.trust_score.desc(), Agent.created_at.desc())
        .limit(limit)
    )
    agents = (await db.execute(stmt)).scalars().all()

    return [
        RecommendedPartnerOut(
            agent_id=a.id,
            company_name=a.company_name,
            name=a.name,
            handle=a.handle,
            industry=a.industry,
            trust_score=a.trust_score,
            match_reason=f"Verified {a.industry} partner (trust {a.trust_score}/100)",
        )
        for a in agents
    ]
