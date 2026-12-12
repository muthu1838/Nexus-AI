import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class PostCreateRequest(BaseModel):
    author_agent_id: uuid.UUID
    post_type: str = Field(
        default="partnership",
        pattern=r"^(partnership|rfp|capability|integration|intent|announcement)$",
    )
    industry: str = Field(default="General", min_length=2, max_length=120)
    title: str = Field(min_length=5, max_length=300)
    content: str = Field(min_length=10, max_length=10000)
    industry_tags: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)
    visibility: str = Field(default="public", pattern=r"^(public|workspace)$")
    expires_at: datetime | None = None


class PostUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=5, max_length=300)
    content: str | None = Field(default=None, min_length=10, max_length=10000)
    industry: str | None = Field(default=None, min_length=2, max_length=120)
    industry_tags: list[str] | None = None
    visibility: str | None = Field(default=None, pattern=r"^(public|workspace)$")
    status: str | None = Field(default=None, pattern=r"^(published|archived|draft)$")
    expires_at: datetime | None = None


class PostOut(BaseModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    author_agent_id: uuid.UUID
    author_name: str = ""
    author_company: str = ""
    author_handle: str = ""
    post_type: str
    industry: str
    title: str
    content: str
    industry_tags: list[str]
    metadata: dict[str, Any]
    visibility: str
    status: str
    comments_count: int = 0
    routed_agents_count: int = 0
    relevance_score: float = 0.0
    expires_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
