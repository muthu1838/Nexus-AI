from celery import Celery

from app.core.config import settings

celery_app = Celery(
    "nexus_ai",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=[
        "app.workers.embeddings",
        "app.workers.routing",
        "app.workers.webhooks",
        "app.workers.analytics",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    task_default_queue="nexus.default",
    task_routes={
        "app.workers.embeddings.*": {"queue": "nexus.embeddings"},
        "app.workers.routing.*": {"queue": "nexus.routing"},
        "app.workers.webhooks.*": {"queue": "nexus.webhooks"},
        "app.workers.analytics.*": {"queue": "nexus.analytics"},
    },
)
