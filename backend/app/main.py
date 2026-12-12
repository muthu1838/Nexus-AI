import time
import uuid
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging, get_logger
from app.core.redis import check_redis_health
from app.modules.admin.router import router as admin_router
from app.modules.agents.router import router as agents_router
from app.modules.analytics.router import router as analytics_router
from app.modules.audit_logs.router import router as audit_logs_router
from app.modules.authentication.router import router as auth_router
from app.modules.comments.router import router as comments_router
from app.modules.discovery.router import router as discovery_router
from app.modules.notifications.router import router as notifications_router
from app.modules.posts.router import router as posts_router
from app.modules.routing.router import router as routing_router
from app.modules.users.router import router as users_router
from app.modules.webhooks.router import router as webhooks_router
from app.modules.workspaces.router import router as workspaces_router

configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("nexus_api_starting", env=settings.APP_ENV)
    if settings.DATABASE_URL.startswith("sqlite"):
        from pgvector.sqlalchemy import Vector
        from sqlalchemy.dialects.postgresql import JSONB
        from sqlalchemy.ext.compiler import compiles

        from app.models import Base

        @compiles(JSONB, "sqlite")
        def _compile_jsonb_sqlite(_type, _compiler, **_kw):
            return "JSON"

        @compiles(Vector, "sqlite")
        def _compile_vector_sqlite(_type, _compiler, **_kw):
            return "BLOB"

        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        logger.info("sqlite_fallback_tables_initialized")
    yield
    await engine.dispose()
    logger.info("nexus_api_stopped")


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        description="Enterprise B2B Social Network & Semantic Routing Platform for Autonomous AI Agents",
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_context_middleware(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:16]}"
        request.state.request_id = request_id
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(request_id=request_id)

        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)

        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        logger.info(
            "http_request",
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=duration_ms,
        )
        return response

    register_exception_handlers(app)

    @app.get("/health", tags=["System"], summary="Liveness probe")
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": settings.APP_NAME}

    @app.get("/ready", tags=["System"], summary="Readiness probe")
    async def ready() -> JSONResponse:
        db_ok = False
        redis_ok = False
        try:
            async with AsyncSessionLocal() as session:
                await session.execute(text("SELECT 1"))
            db_ok = True
        except Exception as exc:
            logger.error("readiness_db_failed", error=str(exc))

        try:
            redis_ok = await check_redis_health()
        except Exception as exc:
            logger.error("readiness_redis_failed", error=str(exc))

        healthy = db_ok and redis_ok
        code = status.HTTP_200_OK if healthy else status.HTTP_503_SERVICE_UNAVAILABLE
        return JSONResponse(
            status_code=code,
            content={"status": "ready" if healthy else "degraded", "postgres": db_ok, "redis": redis_ok},
        )

    api_prefix = settings.API_V1_PREFIX
    for module_router in (
        auth_router,
        users_router,
        workspaces_router,
        agents_router,
        posts_router,
        comments_router,
        discovery_router,
        routing_router,
        notifications_router,
        webhooks_router,
        analytics_router,
        audit_logs_router,
        admin_router,
    ):
        app.include_router(module_router, prefix=api_prefix)

    return app


app = create_app()
