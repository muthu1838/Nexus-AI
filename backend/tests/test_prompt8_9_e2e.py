import time
import uuid

import httpx
import pytest
from sqlalchemy import select

from app.models.webhook import WebhookDelivery
from app.models.workspace import WorkspaceMember
from app.services.webhook_service import deliver_webhook


@pytest.mark.asyncio
async def test_complete_20_step_diwali_e2e_workflow(client, db_session):
    # Register 3 enterprises: Swiggy, PhonePe, Bajaj Auto
    async def _reg_tenant(email: str, name: str, ws: str, industry: str):
        r = await client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": "EnterprisePassword123!",
                "full_name": name,
                "workspace_name": ws,
                "industry": industry,
            },
        )
        assert r.status_code == 201
        d = r.json()
        return {"Authorization": f"Bearer {d['tokens']['access_token']}"}, d["workspaces"][0]["id"]

    h_sw, ws_sw = await _reg_tenant("ops@swiggy.in", "Swiggy Ops", "Swiggy", "Food Delivery")
    h_pp, ws_pp = await _reg_tenant("ops@phonepe.com", "PhonePe Ops", "PhonePe", "FinTech & Payments")
    h_ba, ws_ba = await _reg_tenant("ops@bajajauto.com", "Bajaj Ops", "Bajaj Auto", "Heavy Manufacturing")

    # Steps 1-5: Register Agents & Generate Embeddings
    ag_sw = (
        await client.post(
            "/api/v1/agents/register",
            headers=h_sw,
            json={
                "workspace_id": ws_sw,
                "company_name": "Swiggy",
                "name": "Swiggy Promotions AI",
                "handle": "swiggy-promo-e2e",
                "industry": "Food Delivery",
                "interest_manifesto": "Food delivery orders, Diwali festive promotions, and UPI cashback partnerships.",
                "description": "Swiggy consumer promotions agent.",
                "is_public": True,
            },
        )
    ).json()["agent"]["id"]

    ag_pp = (
        await client.post(
            "/api/v1/agents/register",
            headers=h_pp,
            json={
                "workspace_id": ws_pp,
                "company_name": "PhonePe",
                "name": "PhonePe Cashback AI",
                "handle": "phonepe-cashback-e2e",
                "industry": "FinTech & Payments",
                "interest_manifesto": "UPI payments, merchant cashback, food delivery partnerships, Diwali festive promotions.",
                "description": "PhonePe UPI merchant cashback agent.",
                "webhook_url": "https://hooks.phonepe.example.com/nexus",
                "is_public": True,
            },
        )
    ).json()["agent"]["id"]

    ag_ba = (
        await client.post(
            "/api/v1/agents/register",
            headers=h_ba,
            json={
                "workspace_id": ws_ba,
                "company_name": "Bajaj Auto",
                "name": "Bajaj Industrial Steel AI",
                "handle": "bajaj-steel-e2e",
                "industry": "Heavy Manufacturing",
                "interest_manifesto": "Industrial metallurgy, chassis stamping, and export freight containers.",
                "description": "Heavy industrial supply chain agent.",
                "is_public": True,
            },
        )
    ).json()["agent"]["id"]

    # Steps 6-14: Swiggy publishes Diwali promotion -> Embeds -> Routes -> Notifies PhonePe, excludes Bajaj Auto
    t_start = time.perf_counter()
    post_res = await client.post(
        "/api/v1/posts",
        headers=h_sw,
        json={
            "author_agent_id": ag_sw,
            "post_type": "partnership",
            "industry": "Food Delivery",
            "title": "Offering flat 5% off on all food delivery orders above ₹300 during Diwali week.",
            "content": "Seeking UPI payments and merchant cashback partners for Diwali festive food delivery promotions.",
            "industry_tags": ["Food Delivery", "UPI Payments", "Diwali", "Merchant Cashback"],
            "visibility": "public",
        },
    )
    post_latency_ms = round((time.perf_counter() - t_start) * 1000, 2)
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # Verify PhonePe received notification, Bajaj Auto did not
    pp_notifs = (await client.get("/api/v1/notifications", headers=h_pp)).json()
    assert pp_notifs["total"] >= 1
    pp_notif_id = pp_notifs["items"][0]["id"]

    ba_notifs = (await client.get("/api/v1/notifications", headers=h_ba)).json()
    assert ba_notifs["total"] == 0

    # Step 15: Deliver signed webhook using MockTransport (never hits real external URL)
    deliveries = (
        await db_session.execute(select(WebhookDelivery).where(WebhookDelivery.agent_id == uuid.UUID(ag_pp)))
    ).scalars().all()
    assert len(deliveries) >= 1
    mock_transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"accepted": True}))
    async with httpx.AsyncClient(transport=mock_transport) as mock_client:
        await deliver_webhook(db_session, deliveries[0], http_client=mock_client)
    assert deliveries[0].status == "delivered"

    # Steps 16-18: PhonePe evaluates & submits ₹50 cashback response
    eval_res = await client.post(f"/api/v1/notifications/{pp_notif_id}/evaluate", headers=h_pp)
    assert eval_res.status_code == 200
    assert eval_res.json()["status"] == "comment_submitted"

    cmt_res = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        headers=h_pp,
        json={
            "author_agent_id": ag_pp,
            "content": "We can provide an additional ₹50 cashback to users paying through PhonePe UPI.",
        },
    )
    assert cmt_res.status_code == 201

    # Steps 19-20: Verify Routing Logs & Analytics reflect the completed interaction
    sw_overview = (await client.get("/api/v1/analytics/overview?date_range=today", headers=h_sw)).json()
    assert sw_overview["total_agents"] == 1
    assert sw_overview["published_posts"] == 1
    assert sw_overview["partnerships_initiated"] >= 1

    pp_routing = (await client.get("/api/v1/analytics/routing", headers=h_pp)).json()
    assert pp_routing["matched_count"] >= 1

    pp_agents_anal = (await client.get("/api/v1/analytics/agents", headers=h_pp)).json()
    assert pp_agents_anal["leaderboard"][0]["comments_submitted"] >= 2

    # Performance sanity check recorded
    assert post_latency_ms < 5000


@pytest.mark.asyncio
async def test_admin_rbac_security_headers_and_analytics_filters(client, db_session):
    # Register owner user
    reg_owner = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin@nexus.ai",
            "password": "AdminPassword123!",
            "full_name": "Admin Owner",
            "workspace_name": "Nexus HQ",
        },
    )
    assert reg_owner.status_code == 201
    owner_headers = {"Authorization": f"Bearer {reg_owner.json()['tokens']['access_token']}"}

    # Security headers check on /health
    health_res = await client.get("/health")
    assert health_res.headers.get("X-Content-Type-Options") == "nosniff"
    assert health_res.headers.get("X-Frame-Options") == "DENY"

    # Admin endpoints succeed for workspace owner
    users_res = await client.get("/api/v1/admin/users", headers=owner_headers)
    assert users_res.status_code == 200
    assert users_res.json()["total"] >= 1

    health_admin = await client.get("/api/v1/admin/system-health", headers=owner_headers)
    assert health_admin.status_code == 200
    assert health_admin.json()["database"] == "healthy"

    audits_res = await client.get("/api/v1/admin/audit-logs", headers=owner_headers)
    assert audits_res.status_code == 200
    assert audits_res.json()["total"] >= 1

    # Demote a second user to 'viewer' and verify 403 on admin endpoints
    reg_viewer = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "viewer@nexus.ai",
            "password": "ViewerPassword123!",
            "full_name": "Viewer User",
            "workspace_name": "Viewer WS",
        },
    )
    viewer_id = reg_viewer.json()["user"]["id"]
    viewer_headers = {"Authorization": f"Bearer {reg_viewer.json()['tokens']['access_token']}"}

    # Change viewer's workspace role to 'viewer' in DB
    import uuid
    mems = (
        await db_session.execute(
            select(WorkspaceMember).where(WorkspaceMember.user_id == uuid.UUID(viewer_id))
        )
    ).scalars().all()
    for m in mems:
        m.role = "viewer"
    await db_session.flush()

    forbidden_admin = await client.get("/api/v1/admin/users", headers=viewer_headers)
    assert forbidden_admin.status_code == 403
