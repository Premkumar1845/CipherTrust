"""
CipherTrust — Backend Test Suite

Tests cover:
  - Auth (register, login, JWT)
  - Organisations (create, on-chain registration)
  - Consent (create, anchor, revoke)
  - ZK Proofs (generate, submit)
  - Compliance (summary, certificate)

Run: pytest backend/tests/ -v
"""

import hashlib
import json
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport

# Point to SQLite for tests (no Postgres needed)
import os
os.environ["DATABASE_PRIVATE_URL"] = ""
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"
os.environ["REDIS_URL"] = "redis://localhost:6379"  # will be mocked
os.environ["ALGORAND_DEPLOYER_MNEMONIC"] = ""

from main import app
from app.core.database import Base, engine


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


# ─── Helpers ──────────────────────────────────────────────────────────────────

async def register_and_login(client, email="test@example.com", password="password123", role="org_admin"):
    await client.post("/api/v1/auth/register", json={
        "email": email,
        "password": password,
        "full_name": "Test User",
        "role": role,
    })
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return res.json()["access_token"]


async def create_org(client, token, name="Test Corp"):
    res = await client.post(
        "/api/v1/orgs/",
        json={"name": name},
        headers={"Authorization": f"Bearer {token}"},
    )
    return res.json()


# ─── Health ───────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_health(client):
    res = await client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


# ─── Auth ─────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_register_user(client):
    res = await client.post("/api/v1/auth/register", json={
        "email": "user@test.com",
        "password": "password123",
        "full_name": "Test User",
        "role": "org_admin",
    })
    assert res.status_code == 201
    data = res.json()
    assert data["access_token"] and data["role"] == "org_admin"
    assert "hashed_password" not in data


@pytest.mark.asyncio
async def test_duplicate_registration_fails(client):
    payload = {"email": "dup@test.com", "password": "password123", "full_name": "Dup"}
    await client.post("/api/v1/auth/register", json=payload)
    res = await client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_login_returns_jwt(client):
    await client.post("/api/v1/auth/register", json={
        "email": "login@test.com", "password": "password123", "full_name": "Login User",
    })
    res = await client.post("/api/v1/auth/login", json={
        "email": "login@test.com", "password": "password123",
    })
    assert res.status_code == 200
    assert "access_token" in res.json()


@pytest.mark.asyncio
async def test_wrong_password_rejected(client):
    await client.post("/api/v1/auth/register", json={
        "email": "wp@test.com", "password": "correct123", "full_name": "WP",
    })
    res = await client.post("/api/v1/auth/login", json={
        "email": "wp@test.com", "password": "wrong",
    })
    assert res.status_code == 401


# ─── Organizations ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_org(client):
    token = await register_and_login(client)
    res = await client.post(
        "/api/v1/orgs/",
        json={"name": "Acme Corp"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    assert res.json()["name"] == "Acme Corp"
    assert res.json()["is_registered_onchain"] is False


@pytest.mark.asyncio
async def test_list_orgs(client):
    token = await register_and_login(client)
    await create_org(client, token, "Org A")
    await create_org(client, await register_and_login(client, "second@example.com"), "Org B")
    res = await client.get("/api/v1/orgs/", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert [item["name"] for item in res.json()] == ["Org A"]


# ─── Consent ──────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_consent_record(client):
    token = await register_and_login(client)
    org = await create_org(client, token)
    org_id = org["id"]

    res = await client.post(
        f"/api/v1/consent/{org_id}/records",
        data={
            "user_identifier": "user@example.com",
            "consent_type": "data_processing",
            "purpose": "Processing data for service delivery under DPDPA Section 7",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    data = res.json()
    # PII must not appear in response
    assert "user@example.com" not in json.dumps(data)
    assert data["consent_hash"] is not None
    assert data["status"] == "active"


@pytest.mark.asyncio
async def test_revoke_consent(client):
    token = await register_and_login(client)
    org = await create_org(client, token)
    org_id = org["id"]

    create_res = await client.post(
        f"/api/v1/consent/{org_id}/records",
        data={
            "user_identifier": "revoke@example.com",
            "consent_type": "marketing",
            "purpose": "Marketing communications with explicit consent under DPDPA",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    consent_id = create_res.json()["id"]

    revoke_res = await client.delete(
        f"/api/v1/consent/{org_id}/records/{consent_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert revoke_res.status_code == 200
    assert revoke_res.json()["status"] == "revoked"


# ─── ZK Proofs ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_generate_proof(client):
    token = await register_and_login(client)
    org = await create_org(client, token)
    org_id = org["id"]

    # Create a consent record first
    consent_res = await client.post(
        f"/api/v1/consent/{org_id}/records",
        data={
            "user_identifier": "proof@example.com",
            "consent_type": "data_processing",
            "purpose": "Processing data for service delivery under DPDPA Section 7(a)",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    consent_id = consent_res.json()["id"]

    # Generate proof
    proof_res = await client.post(
        f"/api/v1/proofs/{org_id}/generate",
        json={"proof_type": "consent_compliance", "consent_ids": [consent_id]},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert proof_res.status_code == 201
    proof = proof_res.json()
    assert proof["status"] == "generated"
    assert proof["proof_hash"] is not None
    assert proof["public_inputs"] is not None


@pytest.mark.asyncio
async def test_full_compliance_flow(client, monkeypatch):
    """End-to-end: create org → consent → proof → submit → certificate."""
    from app.blockchain.algorand_client import algorand
    monkeypatch.setattr(algorand, "submit_proof", lambda **kw: "test-proof")
    monkeypatch.setattr(algorand, "issue_certificate", lambda *args: {"txn_id": "test-cert"})
    token = await register_and_login(client, email="flow@test.com")
    org = await create_org(client, token, "Flow Corp")
    org_id = org["id"]

    # Step 1: Consent
    c = await client.post(
        f"/api/v1/consent/{org_id}/records",
        data={
            "user_identifier": "flowuser@example.com",
            "consent_type": "data_processing",
            "purpose": "Processing user data for core service delivery under DPDPA",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert c.status_code == 201
    consent_id = c.json()["id"]

    # Step 2: Generate proof
    p = await client.post(
        f"/api/v1/proofs/{org_id}/generate",
        json={"proof_type": "consent_compliance", "consent_ids": [consent_id]},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert p.status_code == 201
    proof_id = p.json()["id"]

    # Step 3: Submit proof on-chain (mock — no real Algorand needed)
    s = await client.post(
        f"/api/v1/proofs/{org_id}/submit/{proof_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert s.status_code == 200
    assert s.json()["status"] == "verified"
    assert s.json()["verification_result"] is True

    # Step 4: Compliance summary
    summary = await client.get(
        f"/api/v1/compliance/{org_id}/summary",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert summary.status_code == 200
    data = summary.json()
    assert data["verified_proofs"] == 1
    assert data["compliance_score"] > 0

    # Step 5: Issue certificate
    cert = await client.post(
        f"/api/v1/compliance/{org_id}/issue-certificate",
        params={"proof_id": proof_id, "regulation": "DPDPA"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert cert.status_code == 201
    assert cert.json()["status"] == "compliant"
    headers = {"Authorization": f"Bearer {token}"}
    summary = await client.get(f"/api/v1/compliance/{org_id}/summary", headers=headers)
    assert summary.json()["is_compliant"] is True
    pdf = await client.get(
        f"/api/v1/compliance/{org_id}/certificates/{cert.json()['id']}/pdf",
        headers=headers,
    )
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


@pytest.mark.asyncio
async def test_workspace_access(client):
    token = await register_and_login(client)
    org = await create_org(client, token)
    owner = {"Authorization": f"Bearer {token}"}
    me = await client.get("/api/v1/auth/me", headers=owner)
    assert me.json()["organization_id"] == org["id"]
    assert me.json()["organization"]["id"] == org["id"]
    login = await client.post("/api/v1/auth/login", json={
        "email": "test@example.com", "password": "password123"
    })
    assert login.json()["organization"] == me.json()["organization"]
    snapshot = await client.get(f"/api/v1/orgs/{org['id']}/overview", headers=owner)
    assert snapshot.status_code == 200
    assert snapshot.json()["records"] == []
    assert snapshot.json()["proofs"] == []
    assert snapshot.json()["certificates"] == []
    other_token = await register_and_login(client, "other@example.com")
    other = {"Authorization": f"Bearer {other_token}"}
    for resource in ("orgs/{}/overview", "consent/{}/records", "analytics/{}/dashboard", "proofs/{}", "compliance/{}/summary"):
        url = "/api/v1/" + resource.format(org["id"])
        assert (await client.get(url)).status_code == 401
        assert (await client.get(url, headers=other)).status_code == 403
    assert (await client.post("/api/v1/orgs/", json={"name": "Another"}, headers=owner)).status_code == 409


@pytest.mark.asyncio
async def test_reviewer_access(client):
    from app.core.database import AsyncSessionLocal
    from app.models.user import User, UserRole
    from app.core.security import create_access_token
    token = await register_and_login(client)
    org = await create_org(client, token)
    async with AsyncSessionLocal() as db:
        reviewer = User(email="review@example.com", full_name="Reviewer",
                        hashed_password="unused", role=UserRole.REGULATOR)
        db.add(reviewer)
        await db.commit()
        jwt = create_access_token({"sub": str(reviewer.id)})
        headers = {"Authorization": f"Bearer {jwt}"}
        assert (await client.get(f"/api/v1/compliance/{org['id']}/summary", headers=headers)).status_code == 200
        assert (await client.get(f"/api/v1/consent/{org['id']}/records", headers=headers)).status_code == 403
        reviewer.is_active = False
        await db.commit()
        assert (await client.get("/api/v1/auth/me", headers=headers)).status_code == 401


@pytest.mark.asyncio
async def test_wallet_confirmation(client, monkeypatch):
    from algosdk.encoding import encode_address
    from app.api.routes.consent import ANCHOR_RECEIVER, ANCHOR_AMOUNT, algorand
    from types import SimpleNamespace
    token = await register_and_login(client)
    org = await create_org(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    url = f"/api/v1/consent/{org['id']}/records"
    record = await client.post(url, headers=headers, data={
        "user_identifier": "id-123", "purpose": "Product communications", "consent_type": "marketing"
    })
    url += f"/{record.json()['id']}"
    monkeypatch.setattr(algorand, "get_params", lambda: SimpleNamespace(
        first=10, last=100, gh="hash", gen="testnet-v1.0", min_fee=1000
    ))
    params = (await client.post(url + "/build-anchor-txn", headers=headers)).json()
    payment = {"receiver": ANCHOR_RECEIVER, "amount": ANCHOR_AMOUNT}
    txn = {"id": "A" * 52, "tx-type": "pay", "payment-transaction": payment,
           "confirmed-round": 11, "sender": encode_address(bytes(range(32))), "note": params["note"]}
    monkeypatch.setattr(algorand, "get_transaction", lambda txid: {"transaction": txn})
    monkeypatch.setattr(algorand, "submit_proof", lambda **kw: "test-proof")
    result = await client.post(url + "/confirm-anchor", headers=headers, json={"txn_id": txn["id"]})
    assert result.status_code == 200
    assert result.json()["is_anchored"] is True
    certs = f"/api/v1/compliance/{org['id']}/certificates"
    proof_url = f"/api/v1/proofs/{org['id']}"
    certificate, = (await client.get(certs, headers=headers)).json()
    proof, = (await client.get(proof_url, headers=headers)).json()
    assert certificate["txn_id"] == proof["txn_id"] == txn["id"]
    deleted = await client.delete(f"{certs}/{certificate['id']}", headers=headers)
    assert deleted.status_code == 204
    retry = await client.post(url + "/confirm-anchor", headers=headers, json={"txn_id": txn["id"]})
    assert retry.status_code == 200 and retry.json()["is_anchored"] is True
    assert (await client.get(certs, headers=headers)).json() == []
    assert (await client.get(proof_url, headers=headers)).json() == [proof]



@pytest.mark.asyncio
@pytest.mark.parametrize("switch_wallet", [False, True])
async def test_pera_only_workflow(client, monkeypatch, switch_wallet):
    from algosdk.encoding import encode_address
    from app.blockchain.algorand_client import algorand
    from app.core.config import settings

    for key in ("IDENTITY_APP_ID", "PROOF_VERIFIER_APP_ID", "COMPLIANCE_CERT_APP_ID", "CONSENT_REGISTRY_APP_ID"):
        monkeypatch.setattr(settings, key, 0)
    monkeypatch.setattr(settings, "ALGORAND_NETWORK", "testnet")
    token = await register_and_login(client)
    org = await create_org(client, token)
    root = "/api/v1"
    oid = org["id"]
    wallet = encode_address(bytes(range(32)))
    client.headers.update({"Authorization": f"Bearer {token}"})
    ledger = {}
    monkeypatch.setattr(algorand, "get_transaction", lambda txid: ledger[txid])

    async def anchor(kind, rid):
        note = await client.post(f"{root}/orgs/{oid}/wallet-note",
                                 json={"address": wallet, "record_id": rid, "kind": kind})
        assert note.status_code == 200, note.text
        txid = chr(65 + len(ledger)) * 52
        ledger[txid] = {"transaction": {
            "tx-type": "pay", "confirmed-round": 10, "id": txid, "sender": wallet,
            "payment-transaction": {"receiver": wallet, "amount": 0}, "note": note.json()["note"],
        }}
        return txid

    registration = {"wallet_address": wallet, "wallet_txid": await anchor("identity", oid)}
    second = encode_address(bytes(range(1, 33)))
    mismatch = await client.post(f"{root}/orgs/{oid}/register-onchain",
                                 json={**registration, "wallet_address": second})
    assert mismatch.status_code == 422
    res = await client.post(f"{root}/orgs/{oid}/register-onchain", json=registration)
    assert res.status_code == 200 and res.json()["wallet_address"] == wallet
    if switch_wallet:
        wallet = second
    record = await client.post(f"{root}/consent/{oid}/records", data={
        "consent_type": "marketing", "purpose": "Monthly newsletter", "user_identifier": "subscriber"
    })
    cid = record.json()["id"]
    url = f"{root}/consent/{oid}/records/{cid}"
    txid = await anchor("consent", cid)
    payload = {"txn_id": txid, "self_payment": True}
    if switch_wallet:
        txn = ledger[txid]["transaction"]
        original = registration["wallet_address"]
        txn["payment-transaction"]["receiver"] = original
        assert (await client.post(url + "/confirm-anchor", json=payload)).status_code == 422
        txn["sender"] = original
        assert (await client.post(url + "/confirm-anchor", json=payload)).status_code == 422
        txn["sender"] = txn["payment-transaction"]["receiver"] = second
    from app.services.zk_service import zk_service
    with monkeypatch.context() as fault:
        fault.setattr(zk_service, "verify_proof", lambda *args: False)
        failure = await client.post(url + "/confirm-anchor", json=payload)
        assert failure.status_code == 502
        assert not (await client.get(f"{root}/proofs/{oid}")).json()
    for _ in range(2):
        res = await client.post(url + "/confirm-anchor", json=payload)
        assert res.status_code == 200 and res.json()["txn_id"] == txid, res.text
    assert len(ledger) == 2  # Registration and one consent only
    assert (await client.get(f"{root}/orgs/{oid}")).json()["wallet_address"] == registration["wallet_address"]
    assert (await client.post(url + "/evidence")).status_code == 200
    proofs = (await client.get(f"{root}/proofs/{oid}")).json()
    cert_url = f"{root}/compliance/{oid}/certificates"
    certs = (await client.get(cert_url)).json()
    assert len(proofs) == len(certs) == 1
    assert proofs[0]["txn_id"] == certs[0]["txn_id"] == txid
    assert proofs[0]["id"] == certs[0]["proof_id"]
    lookup = await client.get(f"{root}/compliance/verify/{txid}")
    assert lookup.json()["proof_id"] == proofs[0]["id"]
    identity = await client.get(f"{root}/compliance/verify/{registration['wallet_txid']}")
    assert identity.json()["confirmed"] and identity.json()["proof_id"] is None
    assert certs[0]["certificate_metadata"]["consent_id"] == cid
    cert = cert_url + "/" + str(certs[0]["id"])
    assert (await client.get(cert + "/pdf")).content.startswith(b"%PDF")
    analytics = await client.get(f"{root}/analytics/{oid}/dashboard")
    assert analytics.status_code == 200, analytics.text
    assert sum(item["proofs"] for item in analytics.json()["trend"]) == 1
    assert sum(item["consents"] for item in analytics.json()["trend"]) == 1

    other = await register_and_login(client, "another@example.com")
    headers = {"Authorization": f"Bearer {other}"}
    assert (await client.post(url + "/confirm-anchor", headers=headers, json=payload)).status_code == 403
    assert (await client.delete(cert, headers=headers)).status_code == 403
    assert (await client.delete(url + "/permanent", headers=headers)).status_code == 403
    assert (await client.delete(url + "/permanent")).status_code == 204
    assert (await client.get(f"{root}/consent/{oid}/records")).json() == []
    assert (await client.get(cert_url)).json()[0]["status"] == "expired"
    assert (await client.delete(cert)).status_code == 204
    assert (await client.get(cert_url)).json() == []
    assert (await client.get(cert + "/pdf")).status_code == 404
    assert (await client.get(f"{root}/proofs/{oid}")).json() == proofs


@pytest.mark.asyncio
async def test_delete_old_revoked_consent(client):
    token = await register_and_login(client)
    org = await create_org(client, token)
    client.headers.update({"Authorization": f"Bearer {token}"})
    root = f"/api/v1/consent/{org['id']}/records"
    record = await client.post(root, data={
        "consent_type": "marketing", "purpose": "Product updates", "user_identifier": "old"
    })
    url = root + "/" + str(record.json()["id"])
    assert (await client.delete(url)).json()["status"] == "revoked"
    assert (await client.delete(url + "/permanent")).status_code == 204
    assert (await client.get(root)).json() == []


@pytest.mark.asyncio
async def test_existing_anchor_needs_no_new_signature(client):
    from app.core.database import AsyncSessionLocal
    from app.models.user import ConsentRecord
    token = await register_and_login(client)
    org = await create_org(client, token)
    client.headers.update({"Authorization": f"Bearer {token}"})
    oid = org["id"]
    url = f"/api/v1/consent/{oid}/records"
    record = await client.post(url, data={
        "user_identifier": "legacy", "purpose": "Newsletter updates", "consent_type": "marketing"
    })
    cid = record.json()["id"]
    async with AsyncSessionLocal() as db:
        stored = await db.get(ConsentRecord, cid)
        stored.is_anchored = True
        stored.txn_id = "C" * 52
        await db.commit()
    for _ in range(2):
        assert (await client.post(f"{url}/{cid}/evidence")).status_code == 200
    proof, = (await client.get(f"/api/v1/proofs/{oid}")).json()
    cert, = (await client.get(f"/api/v1/compliance/{oid}/certificates")).json()
    assert proof["txn_id"] == cert["txn_id"] == "C" * 52
    assert (await client.delete(f"{url}/{cid}")).status_code == 200
    cert, = (await client.get(f"/api/v1/compliance/{oid}/certificates")).json()
    assert cert["status"] == "expired"
    assert (await client.get(f"/api/v1/proofs/{oid}")).json() == [proof]
