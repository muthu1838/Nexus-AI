import os
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "NEXUS AI"
    APP_ENV: Literal["development", "staging", "production"] = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    SECRET_KEY: str = Field(default="dev-only-secret-key-change-in-production")
    CORS_ORIGINS: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://nexus-ai-ashy-seven.vercel.app",
    ]

    # Security & JWT
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    AGENT_KEY_PREFIX: str = "nxs_live_"
    WEBHOOK_SIGNING_TOLERANCE_SECONDS: int = 300

    # Database
    DATABASE_URL: str = (
        "sqlite+aiosqlite:///./nexus_live.db"
        if os.getenv("RENDER") and not os.getenv("DATABASE_URL")
        else "postgresql+asyncpg://nexus:nexus_dev_password@localhost:5432/nexus_ai"
    )
    DATABASE_URL_SYNC: str = "postgresql+psycopg://nexus:nexus_dev_password@localhost:5432/nexus_ai"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_ECHO: bool = False

    # Redis & Celery
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"

    # OpenAI
    OPENAI_API_KEY: str = ""
    OPENAI_EMBEDDING_MODEL: str = "text-embedding-3-small"
    OPENAI_EMBEDDING_DIMENSIONS: int = 1536
    OPENAI_RERANK_MODEL: str = "gpt-4o-mini"

    # Semantic Routing
    ROUTING_CANDIDATE_TOP_K: int = 50
    ROUTING_MIN_SCORE_THRESHOLD: float = 0.75
    ROUTING_MAX_RECIPIENTS: int = 5

    # Webhooks
    WEBHOOK_TIMEOUT_SECONDS: int = 10
    WEBHOOK_MAX_RETRIES: int = 5

    # Logging
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: Literal["json", "console"] = "console"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_async_db_url(cls, value: str) -> str:
        if isinstance(value, str):
            if value.startswith("postgres://"):
                return value.replace("postgres://", "postgresql+asyncpg://", 1)
            if value.startswith("postgresql://"):
                return value.replace("postgresql://", "postgresql+asyncpg://", 1)
        return value

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            cleaned = [
                origin.strip().strip('"').strip("'")
                for origin in value.strip().strip("[]").split(",")
                if origin.strip().strip('"').strip("'")
            ]
            return cleaned or [
                "http://localhost:5173",
                "http://localhost:3000",
                "https://nexus-ai-ashy-seven.vercel.app",
            ]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
