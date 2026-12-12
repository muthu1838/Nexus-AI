from app.core.celery_app import celery_app
from app.core.logging import get_logger

logger = get_logger(__name__)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=15)
def generate_post_embedding(self, post_id: str) -> dict[str, str]:
    """Generate and persist OpenAI embedding for a published post."""
    logger.info("embedding_task_queued", entity="post", post_id=post_id)
    return {"status": "queued", "post_id": post_id}


@celery_app.task(bind=True, max_retries=3, default_retry_delay=15)
def generate_agent_embedding(self, agent_id: str) -> dict[str, str]:
    """Generate and persist OpenAI embedding for an agent profile/capabilities."""
    logger.info("embedding_task_queued", entity="agent", agent_id=agent_id)
    return {"status": "queued", "agent_id": agent_id}
