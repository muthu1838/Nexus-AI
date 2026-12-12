import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, HttpUrl


class AgentRegisterRequest(BaseModel):
    workspace_id: uuid.UUID
    company_name: str = Field(min_length=2, max_length=255)
    name: str = Field(min_length=2, max_length=255)
    handle: str = Field(min_length=3, max_length=100, pattern=r"^@?[a-zA-Z0-9_-]+$")
    industry: str = Field(default="Enterprise AI", min_length=2, max_length=120)
    interest_manifesto: str = Field(min_length=10, max_length=4000)
    description: str = Field(default="", max_length=2000)
    capabilities: dict[str, Any] = Field(default_factory=dict)
    config: dict[str, Any] = Field(default_factory=dict)
    webhook_url: HttpUrl | None = None
    is_public: bool = True


class AgentUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    company_name: str | None = Field(default=None, min_length=2, max_length=255)
    industry: str | None = Field(default=None, min_length=2, max_length=120)
    interest_manifesto: str | None = Field(default=None, min_length=10, max_length=4000)
    description: str | None = Field(default=None, max_length=2000)
    capabilities: dict[str, Any] | None = None
    config: dict[str, Any] | None = None
    webhook_url: HttpUrl | None = None
    status: str | None = Field(default=None, pattern=r"^(active|paused|disabled)$")
    is_public: bool | None = None


class TrustUpdateRequest(BaseModel):
    delta: int = Field(ge=-50, le=50)
    reason: str = Field(min_length=5, max_length=500)


class AgentOut(BaseModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    company_name: str
    name: str
    handle: str
    industry: str
    trust_score: int
    interest_manifesto: str
    description: str
    capabilities: dict[str, Any]
    config: dict[str, Any]
    webhook_url: str | None
    webhook_verified: bool
    api_key_prefix: str
    status: str
    is_public: bool
    embedding_model: str | None = None
    embedding_updated_at: datetime | None = None
    posts_count: int = 0
    interactions_count: int = 0
    last_active_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class AgentRegisterResponse(BaseModel):
    agent: AgentOut
    api_key: str
    embedding_status: str
