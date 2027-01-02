"""TestNet note anchors signed in Pera. Never accept a secret from the browser."""
import base64
import hashlib
from datetime import datetime, timezone
from typing import Literal

from algosdk.encoding import is_valid_address
from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.blockchain.algorand_client import algorand
from app.core.config import settings
from app.models.user import Organization, ZKProof, ConsentRecord, ComplianceCertificate


class Anchor(BaseModel):
    kind: Literal["identity", "proof", "certificate", "consent"]
    record_id: int = Field(gt=0)
    address: str


async def note_for(db: AsyncSession, org_id: int, request: Anchor) -> bytes:
    org = await db.get(Organization, org_id)
    if not org or not is_valid_address(request.address):
        raise HTTPException(422, "Select a valid Pera account.")
    if settings.ALGORAND_NETWORK.lower() != "testnet":
        raise HTTPException(409, "Wallet anchors require TestNet.")
    apps = {"identity": settings.IDENTITY_APP_ID, "proof": settings.PROOF_VERIFIER_APP_ID,
            "certificate": settings.COMPLIANCE_CERT_APP_ID, "consent": settings.CONSENT_REGISTRY_APP_ID}
    if apps[request.kind]:
        raise HTTPException(409, "A contract is configured. Use the contract submission flow.")
    if request.kind == "identity":
        if org.is_registered_onchain or request.record_id != org_id:
            raise HTTPException(409, "Check the organisation registration status.")
        owner = await db.scalar(select(Organization.id).where(Organization.wallet_address == request.address))
        if owner is not None and owner != org_id:
            raise HTTPException(409, "This account already belongs to another organisation.")
        source = f"{org.name}:{org.created_at.isoformat()}:{request.address}"
    else:
        if not org.is_registered_onchain:
            raise HTTPException(409, "Register your organisation with Pera first.")
        model = ConsentRecord if request.kind == "consent" else ZKProof
        record = await db.get(model, request.record_id)
        if not record or record.organization_id != org_id:
            raise HTTPException(404, "Record not found.")
        required = {"consent": "active", "proof": "generated", "certificate": "verified"}
        if record.status != required[request.kind]:
            raise HTTPException(409, "Record status changed. Refresh this page.")
        if request.kind == "consent":
            if record.expires_at and record.expires_at.replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc):
                raise HTTPException(409, "This consent has expired.")
            if record.is_anchored:
                raise HTTPException(409, "Consent already anchored.")
            source = record.consent_hash
        else:
            source = record.proof_hash
            if request.kind == "certificate":
                if await db.scalar(select(ComplianceCertificate.id).where(
                        ComplianceCertificate.proof_id == record.id)):
                    raise HTTPException(409, "Certificate already issued.")
                source = f"DPDPA:{source}:{record.txn_id}"
    if not source:
        raise HTTPException(409, "Record hash missing.")
    # Keep existing registration-wallet notes valid, including pending retries.
    # A different account gets a note specific to that transaction sender.
    if request.kind != "identity" and request.address != org.wallet_address:
        source = f"{source}:sender:{request.address}"
    digest = hashlib.sha256(source.encode()).hexdigest()
    return f"CipherTrust/TestNet/v1/{request.kind}/{org_id}/{request.record_id}/{digest}".encode()


async def verify_anchor(db, org_id, kind, record_id, txid, address=None):
    try:
        response = await run_in_threadpool(algorand.get_transaction, txid)
    except Exception as exc:
        raise HTTPException(503, "Waiting for TestNet indexing. Retry to check the same transaction.") from exc
    txn = response.get("transaction") or {}
    signer = txn.get("sender")
    if not isinstance(signer, str) or not is_valid_address(signer) or (kind == "identity" and signer != address):
        raise HTTPException(422, "The transaction sender does not match the signing account.")
    request = Anchor(kind=kind, record_id=record_id, address=signer)
    expected = await note_for(db, org_id, request)
    payment = txn.get("payment-transaction") or {}
    if not (txn.get("id") == txid and txn.get("confirmed-round") and txn.get("tx-type") == "pay"
            and payment.get("receiver") == signer
            and payment.get("amount") == 0 and not payment.get("close-remainder-to")
            and not txn.get("rekey-to") and txn.get("note") == base64.b64encode(expected).decode()):
        raise HTTPException(422, "The transaction does not match this TestNet record.")
