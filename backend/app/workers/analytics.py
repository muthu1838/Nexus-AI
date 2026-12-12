from app.core.celery_app import celery_app
from app.core.logging import get_logger

logger = get_logger(__name__)


@celery_app.task
def aggregate_workspace_analytics(workspace_id: str) -> dict[str, str]:
    """Aggregate agent interaction and routing metrics for a workspace."""
    logger.info("analytics_task_queued", workspace_id=workspace_id)
    return {"status": "queued", "workspace_id": workspace_id}
