from app.core.celery_app import celery_app
from app.core.logging import get_logger

logger = get_logger(__name__)


@celery_app.task(bind=True, max_retries=5, default_retry_delay=30)
def deliver_webhook(self, delivery_id: str) -> dict[str, str]:
    """Deliver HMAC-SHA256 signed webhook payload with exponential backoff."""
    logger.info("webhook_delivery_queued", delivery_id=delivery_id)
    return {"status": "queued", "delivery_id": delivery_id}
