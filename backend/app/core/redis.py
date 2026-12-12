import json
from typing import Any

from redis.asyncio import Redis

from app.core.config import settings

redis_client: Redis = Redis.from_url(settings.REDIS_URL, decode_responses=True)

# Canonical Redis Stream names
STREAM_POST_EVENTS = "nexus:events:posts"
STREAM_AGENT_EVENTS = "nexus:events:agents"
STREAM_NOTIFICATION_EVENTS = "nexus:events:notifications"


async def publish_stream_event(stream: str, event_type: str, payload: dict[str, Any]) -> str:
    """Publish a JSON-encoded domain event to a Redis Stream."""
    message_id = await redis_client.xadd(
        stream,
        {
            "event_type": event_type,
            "payload": json.dumps(payload, default=str),
        },
        maxlen=100_000,
        approximate=True,
    )
    return str(message_id)


async def check_redis_health() -> bool:
    return bool(await redis_client.ping())
