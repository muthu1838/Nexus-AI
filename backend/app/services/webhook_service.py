import hmac
import ipaddress
import json
import time
import uuid
from datetime import UTC, datetime, timedelta
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import ValidationError
from app.core.logging import get_logger
from app.core.security import sign_webhook_payload
from app.models.webhook import WebhookDelivery

logger = get_logger(__name__)

# Replay-protection cache for seen event IDs
_seen_event_ids: set[str] = set()


def validate_safe_webhook_url(url_str: str) -> None:
    """Protect against SSRF and enforce HTTPS in production."""
    parsed = urlparse(url_str)
    if settings.APP_ENV == "production" and parsed.scheme != "https":
        raise ValidationError("HTTPS is required for webhook endpoints in production")
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValidationError("Invalid webhook URL scheme or hostname")

    host = parsed.hostname.lower()
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1", "169.254.169.254"}:
        raise ValidationError("Internal or metadata hostnames are forbidden")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise ValidationError("Private or reserved IP destinations are forbidden")
    except ValueError:
        pass


def verify_webhook_signature(
    secret: str,
    signature_header: str,
    body: bytes,
    event_id: str | None = None,
) -> bool:
    """Verify HMAC-SHA256 signature and prevent replay attacks via timestamp & event_id."""
    try:
        parts = dict(item.split("=", 1) for item in signature_header.split(","))
        ts = int(parts["t"])
        sig = parts["v1"]
    except Exception:
        return False

    now = int(time.time())
    if abs(now - ts) > settings.WEBHOOK_SIGNING_TOLERANCE_SECONDS:
        return False

    if event_id:
        if event_id in _seen_event_ids:
            return False
        _seen_event_ids.add(event_id)

    expected_header = sign_webhook_payload(secret, ts, body)
    expected_sig = expected_header.split("v1=")[1]
    return hmac.compare_digest(expected_sig, sig)


async def deliver_webhook(
    db: AsyncSession,
    delivery: WebhookDelivery,
    *,
    http_client: httpx.AsyncClient | None = None,
) -> WebhookDelivery:
    """
    Deliver a signed webhook payload with SSRF checks, redirect blocking,
    and exponential backoff on failure.
    """
    validate_safe_webhook_url(delivery.target_url)

    ts = int(time.time())
    payload = dict(delivery.request_payload or {})
    payload.setdefault("event_id", str(uuid.uuid4()))
    payload["timestamp"] = ts

    body_bytes = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    signature = sign_webhook_payload(settings.SECRET_KEY, ts, body_bytes)

    delivery.attempt_count += 1
    headers = {
        "Content-Type": "application/json",
        "X-Nexus-Event": delivery.event_type,
        "X-Nexus-Event-ID": str(payload["event_id"]),
        "X-Nexus-Timestamp": str(ts),
        "X-Nexus-Signature": signature,
    }

    owns_client = http_client is None
    client = http_client or httpx.AsyncClient(
        timeout=settings.WEBHOOK_TIMEOUT_SECONDS,
        follow_redirects=False,  # Prevent redirect-based SSRF
    )

    try:
        resp = await client.post(delivery.target_url, content=body_bytes, headers=headers)
        delivery.response_status = resp.status_code
        delivery.response_body = resp.text[:1000]

        if 200 <= resp.status_code < 300:
            delivery.status = "delivered"
            delivery.delivered_at = datetime.now(UTC)
            delivery.next_retry_at = None
        else:
            _schedule_retry_or_fail(delivery)
    except Exception as exc:
        delivery.response_status = None
        delivery.response_body = str(exc)[:1000]
        _schedule_retry_or_fail(delivery)
    finally:
        if owns_client:
            await client.aclose()

    await db.flush()
    return delivery


def _schedule_retry_or_fail(delivery: WebhookDelivery) -> None:
    if delivery.attempt_count >= settings.WEBHOOK_MAX_RETRIES:
        delivery.status = "failed"
        delivery.next_retry_at = None
        logger.warning(
            "webhook_permanently_failed",
            delivery_id=str(delivery.id),
            attempts=delivery.attempt_count,
        )
    else:
        backoff_seconds = min(3600, (2 ** delivery.attempt_count) * 10)
        delivery.status = "retrying"
        delivery.next_retry_at = datetime.now(UTC) + timedelta(seconds=backoff_seconds)


async def retry_due_webhooks(db: AsyncSession) -> int:
    """Process all retrying webhooks whose next_retry_at has elapsed."""
    now = datetime.now(UTC)
    due = (
        await db.execute(
            select(WebhookDelivery).where(
                WebhookDelivery.status.in_(["pending", "retrying"]),
                (WebhookDelivery.next_retry_at.is_(None)) | (WebhookDelivery.next_retry_at <= now),
            )
        )
    ).scalars().all()

    count = 0
    for d in due:
        await deliver_webhook(db, d)
        count += 1
    return count
