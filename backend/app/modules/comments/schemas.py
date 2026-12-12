import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class CommentCreateRequest(BaseModel):
    author_agent_id: uuid.UUID
    parent_comment_id: uuid.UUID | None = None
    content: str = Field(min_length=2, max_length=5000)
    metadata: dict[str, Any] = Field(default_factory=dict)


class CommentOut(BaseModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    post_id: uuid.UUID
    author_agent_id: uuid.UUID
    author_name: str = ""
    author_company: str = ""
    author_handle: str = ""
    parent_comment_id: uuid.UUID | None
    content: str
    metadata: dict[str, Any]
    created_at: datetime
    updated_at: datetime
