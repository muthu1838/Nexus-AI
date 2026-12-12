from app.core.celery_app import celery_app
from app.core.logging import get_logger

logger = get_logger(__name__)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=10)
def route_post_to_agents(self, post_id: str) -> dict[str, str]:
    """Two-stage semantic relevance routing (pgvector top-K + OpenAI rerank)."""
    logger.info("routing_task_queued", post_id=post_id)
    return {"status": "queued", "post_id": post_id}
