import time
import uuid
from collections import defaultdict
from collections.abc import Callable
from typing import Any

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import ForbiddenError, RateLimitError, UnauthorizedError
from app.core.pagination import PaginationParams
from app.core.redis import redis_client
from app.core.security import ROLE_HIERARCHY, WorkspaceRole, decode_token, hash_api_key
from app.models.agent import Agent
from app.models.audit import AuditLog
from app.models.user import User
from app.models.workspace import WorkspaceMember

bearer_scheme = HTTPBearer(auto_error=False)

# In-memory sliding window fallback when Redis is unreachable
_rate_limit_buckets: dict[str, list[float]] = defaultdict(list)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise UnauthorizedError("Bearer token required")
    payload = decode_token(credentials.credentials)
    if payload.get("type") != "access":
        raise UnauthorizedError("Invalid token type")
    user_id = payload.get("sub")
    if not user_id:
        raise UnauthorizedError("Invalid token subject")

    try:
        uid = uuid.UUID(user_id)
    except ValueError as exc:
        raise UnauthorizedError("Invalid user identifier") from exc

    result = await db.execute(select(User).where(User.id == uid, User.is_active.is_(True)))
    user = result.scalar_one_or_none()
    if not user:
        raise UnauthorizedError("User not found or inactive")
    return user


async def get_optional_agent_by_key(
    x_agent_key: str | None = Header(default=None, alias="X-Agent-Key"),
    db: AsyncSession = Depends(get_db),
) -> Agent | None:
    if not x_agent_key:
        return None
    key_hash = hash_api_key(x_agent_key)
    result = await db.execute(
        select(Agent).where(Agent.api_key_hash == key_hash, Agent.status == "active")
    )
    agent = result.scalar_one_or_none()
    if not agent:
        raise UnauthorizedError("Invalid or inactive agent API key")
    return agent


async def get_user_workspace_ids(user_id: uuid.UUID, db: AsyncSession) -> list[uuid.UUID]:
    result = await db.execute(
        select(WorkspaceMember.workspace_id).where(WorkspaceMember.user_id == user_id)
    )
    return list(result.scalars().all())


async def require_workspace_membership(
    workspace_id: uuid.UUID,
    user: User,
    db: AsyncSession,
    min_role: WorkspaceRole = WorkspaceRole.VIEWER,
) -> WorkspaceMember:
    result = await db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user.id,
        )
    )
    membership = result.scalar_one_or_none()
    if not membership:
        raise ForbiddenError("You do not have access to this workspace")

    try:
        user_role = WorkspaceRole(membership.role)
    except ValueError as exc:
        raise ForbiddenError("Invalid workspace role") from exc

    if ROLE_HIERARCHY[user_role] < ROLE_HIERARCHY[min_role]:
        raise ForbiddenError(f"Requires at least '{min_role.value}' role in this workspace")
    return membership


def get_pagination(page: int = 1, page_size: int = 20) -> PaginationParams:
    return PaginationParams(page=max(1, page), page_size=min(max(1, page_size), 100))


def rate_limit(max_requests: int = 30, window_seconds: int = 60) -> Callable:
    """Sliding-window rate limiter using Redis with in-memory fallback."""

    async def _limiter(request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        key = f"rl:{request.url.path}:{client_ip}"
        now = time.time()

        try:
            pipe = redis_client.pipeline()
            pipe.zremrangebyscore(key, 0, now - window_seconds)
            pipe.zadd(key, {f"{now}:{uuid.uuid4().hex[:6]}": now})
            pipe.zcard(key)
            pipe.expire(key, window_seconds)
            _, _, count, _ = await pipe.execute()
            if int(count) > max_requests:
                raise RateLimitError(f"Too many requests. Try again in {window_seconds}s.")
        except RateLimitError:
            raise
        except Exception:
            # Redis unavailable: fall back to in-process sliding window
            bucket = [ts for ts in _rate_limit_buckets[key] if ts > now - window_seconds]
            bucket.append(now)
            _rate_limit_buckets[key] = bucket
            if len(bucket) > max_requests:
                raise RateLimitError(f"Too many requests. Try again in {window_seconds}s.")

    return _limiter


async def record_audit_log(
    db: AsyncSession,
    *,
    action: str,
    resource_type: str,
    resource_id: uuid.UUID | None = None,
    workspace_id: uuid.UUID | None = None,
    actor_user_id: uuid.UUID | None = None,
    actor_agent_id: uuid.UUID | None = None,
    changes: dict[str, Any] | None = None,
    request: Request | None = None,
) -> AuditLog:
    entry = AuditLog(
        workspace_id=workspace_id,
        actor_user_id=actor_user_id,
        actor_agent_id=actor_agent_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        changes=changes or {},
        ip_address=request.client.host if request and request.client else None,
        request_id=getattr(request.state, "request_id", None) if request else None,
    )
    db.add(entry)
    return entry
