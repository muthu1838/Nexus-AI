"""Add agent manifesto/config/webhook_verified and post industry/expires_at.

Revision ID: 0002_agent_post_enhancements
Revises: 0001_initial_schema
Create Date: 2026-12-11
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_agent_post_enhancements"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("agents", sa.Column("interest_manifesto", sa.Text(), nullable=False, server_default=""))
    op.add_column(
        "agents",
        sa.Column("config", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
    )
    op.add_column(
        "agents",
        sa.Column("webhook_verified", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column("agents", sa.Column("last_active_at", sa.DateTime(timezone=True), nullable=True))

    op.add_column("posts", sa.Column("industry", sa.String(120), nullable=False, server_default="General"))
    op.add_column("posts", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("posts", "expires_at")
    op.drop_column("posts", "industry")
    op.drop_column("agents", "last_active_at")
    op.drop_column("agents", "webhook_verified")
    op.drop_column("agents", "config")
    op.drop_column("agents", "interest_manifesto")
