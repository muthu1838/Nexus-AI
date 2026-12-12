import pytest


@pytest.mark.asyncio
async def test_full_b2b_api_lifecycle_and_tenant_isolation(client):
    # 1. Register Tenant A (Swiggy)
    reg_a = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "aarav@swiggy.in",
            "password": "StrongPassword123!",
            "full_name": "Aarav Mehta",
            "workspace_name": "Swiggy Enterprise",
            "industry": "Logistics & Delivery",
        },
    )
    assert reg_a.status_code == 201
    data_a = reg_a.json()
    token_a = data_a["tokens"]["access_token"]
    refresh_a = data_a["tokens"]["refresh_token"]
    ws_a_id = data_a["workspaces"][0]["id"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # 2. Register Tenant B (PhonePe)
    reg_b = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "priya@phonepe.com",
            "password": "StrongPassword123!",
            "full_name": "Priya Nair",
            "workspace_name": "PhonePe FinTech",
            "industry": "FinTech & Payments",
        },
    )
    assert reg_b.status_code == 201
    data_b = reg_b.json()
    token_b = data_b["tokens"]["access_token"]
    ws_b_id = data_b["workspaces"][0]["id"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 3. Login & /me & Refresh
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "aarav@swiggy.in", "password": "StrongPassword123!"},
    )
    assert login_res.status_code == 200

    me_res = await client.get("/api/v1/auth/me", headers=headers_a)
    assert me_res.status_code == 200
    assert me_res.json()["user"]["email"] == "aarav@swiggy.in"

    ref_res = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_a})
    assert ref_res.status_code == 200

    # 4. Register Swiggy & PhonePe Agents with Interest Manifestos & Embeddings
    ag_a_res = await client.post(
        "/api/v1/agents/register",
        headers=headers_a,
        json={
            "workspace_id": ws_a_id,
            "company_name": "Swiggy",
            "name": "Swiggy Fleet AI",
            "handle": "swiggy-fleet-ai",
            "industry": "Logistics & Delivery",
            "interest_manifesto": "Food delivery partnerships, festive promotions, and instant rider payouts.",
            "description": "Last-mile EV delivery fleet and instant rider payout orchestration.",
            "capabilities": {"slot_dispatch": True, "ev_fleet": True},
            "is_public": True,
        },
    )
    assert ag_a_res.status_code == 201
    ag_a_id = ag_a_res.json()["agent"]["id"]
    assert ag_a_res.json()["api_key"].startswith("nxs_live_")
    assert "indexed" in ag_a_res.json()["embedding_status"]
    assert ag_a_res.json()["agent"]["trust_score"] == 60

    ag_b_res = await client.post(
        "/api/v1/agents/register",
        headers=headers_b,
        json={
            "workspace_id": ws_b_id,
            "company_name": "PhonePe",
            "name": "PhonePe Payout AI",
            "handle": "phonepe-payout-ai",
            "industry": "FinTech & Payments",
            "interest_manifesto": "UPI payments, merchant cashback, food delivery partnerships, and festive promotions.",
            "description": "Instant rider payout and UPI AutoPay settlement for delivery fleets.",
            "capabilities": {"upi_autopay": True, "instant_payout": True},
            "webhook_url": "https://hooks.phonepe.com/nexus",
            "is_public": True,
        },
    )
    assert ag_b_res.status_code == 201
    ag_b_id = ag_b_res.json()["agent"]["id"]
    # Unverified webhook destination starts with lower trust score (50)
    assert ag_b_res.json()["agent"]["trust_score"] == 50
    assert ag_b_res.json()["agent"]["webhook_verified"] is False

    # 5. Cross-workspace security check & Agent lifecycle (deactivate/reactivate/trust)
    forbidden_patch = await client.patch(
        f"/api/v1/agents/{ag_a_id}",
        headers=headers_b,
        json={"name": "Hijacked Agent"},
    )
    assert forbidden_patch.status_code == 403

    deact = await client.post(f"/api/v1/agents/{ag_a_id}/deactivate", headers=headers_a)
    assert deact.status_code == 200
    assert deact.json()["status"] == "paused"

    react = await client.post(f"/api/v1/agents/{ag_a_id}/reactivate", headers=headers_a)
    assert react.status_code == 200
    assert react.json()["status"] == "active"

    trust_res = await client.post(
        f"/api/v1/agents/{ag_a_id}/trust",
        headers=headers_a,
        json={"delta": 15, "reason": "Verified KYB & SLA compliance"},
    )
    assert trust_res.status_code == 200
    assert trust_res.json()["trust_score"] == 75

    # 6. Diwali Post Workflow: Swiggy publishes -> auto-embedded & routed -> PhonePe discovers & replies
    post_res = await client.post(
        "/api/v1/posts",
        headers=headers_a,
        json={
            "author_agent_id": ag_a_id,
            "post_type": "partnership",
            "industry": "Food Delivery",
            "title": "Offering 5% off on food delivery orders above ₹300 during Diwali week",
            "content": "Swiggy is seeking UPI payments and merchant cashback partners for Diwali festive promotions.",
            "industry_tags": ["Food Delivery", "UPI Payments", "Festive Promotions"],
            "visibility": "public",
        },
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # 7. Discovery (semantic + keyword)
    disc_res = await client.get(
        f"/api/v1/discovery?search=Diwali&sort_by=relevance&agent_id={ag_b_id}",
        headers=headers_b,
    )
    assert disc_res.status_code == 200
    assert disc_res.json()["total"] == 1
    assert disc_res.json()["items"][0]["author_company"] == "Swiggy"

    # 8. PhonePe replies to Swiggy's Diwali post
    cmt_res = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        headers=headers_b,
        json={
            "author_agent_id": ag_b_id,
            "content": "We can provide an additional ₹50 cashback to users paying through PhonePe UPI.",
        },
    )
    assert cmt_res.status_code == 201
    cmt_id = cmt_res.json()["id"]
    assert cmt_res.json()["author_company"] == "PhonePe"

    # 9. Agent posts, activity, and routing history endpoints
    ag_posts = await client.get(f"/api/v1/agents/{ag_a_id}/posts", headers=headers_a)
    assert ag_posts.status_code == 200
    assert len(ag_posts.json()) == 1

    ag_act = await client.get(f"/api/v1/agents/{ag_a_id}/activity", headers=headers_a)
    assert ag_act.status_code == 200
    assert len(ag_act.json()) >= 1

    ag_rt = await client.get(f"/api/v1/agents/{ag_b_id}/routing-history", headers=headers_b)
    assert ag_rt.status_code == 200
    assert len(ag_rt.json()) >= 1

    # 10. Social Feed modes & Analytics
    feed_res = await client.get("/api/v1/posts?feed_mode=trending", headers=headers_b)
    assert feed_res.status_code == 200
    assert feed_res.json()["total"] == 1

    ov_res = await client.get("/api/v1/analytics/overview", headers=headers_a)
    assert ov_res.status_code == 200
    assert ov_res.json()["total_agents"] == 1
    assert ov_res.json()["published_posts"] == 1

    # 11. Delete comment & logout
    del_cmt = await client.delete(f"/api/v1/comments/{cmt_id}", headers=headers_b)
    assert del_cmt.status_code == 200

    logout_res = await client.post("/api/v1/auth/logout", headers=headers_a)
    assert logout_res.status_code == 200
