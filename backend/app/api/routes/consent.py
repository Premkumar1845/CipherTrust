"""
CipherTrust — Consent Routes
"""
import base64
import hashlib
from fastapi.concurrency import run_in_threadpool
import json
from datetime import datetime, timezone
from typing import Optional

import structlog
from algosdk.encoding import is_valid_address
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.blockchain.algorand_client import algorand
from app.blockchain.wallet import verify_anchor
from app.core.database import get_db
from app.models.user import ConsentRecord, ConsentType, Organization
from app.schemas.schemas import ConsentResponse

from app.core.security import require_owner
from app.services.consent_evidence import complete_consent, expire_linked_certificate

log = structlog.get_logger()
router = APIRouter(dependencies=[Depends(require_owner)])


ANCHOR_RECEIVER = "PWW7ASSQVVHMMVLB4ZTCT47XAWQWSF6KU74TVEXKC3J37LC2NWNNSPFK3I"
ANCHOR_AMOUNT = 1_000_000


def anchor_note(consent: ConsentRecord) -> bytes:
    return json.dumps({
        "app": "ciphertrust-consent",
        "hash": consent.consent_hash,
        "org_id": consent.organization_id,
        "type": consent.consent_type,
    }).encode()


def _hash_consent(org_id: int, user_hash: str, consent_type: str, granted_at: datetime) -> str:
    payload = json.dumps({
        "org_id": org_id,
        "user_hash": user_hash,
        "type": consent_type,
        "ts": granted_at.isoformat(),
    }, sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()


@router.post("/{org_id}/records", response_model=ConsentResponse, status_code=201)
async def create_consent(
    org_id: int,
    user_identifier: str = Form(...),
    consent_type: ConsentType = Form(...),
    purpose: str = Form(...),
    expires_at: Optional[str] = Form(None),
    document: Optional[UploadFile] = File(None),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    if len(purpose) < 10:
        raise HTTPException(status_code=422, detail="Purpose must be at least 10 characters")

    # Hash the user identifier — PII never stored in plaintext
    user_hash = hashlib.sha256(f"{org_id}:{user_identifier}".encode()).hexdigest()
    granted_at = datetime.now(timezone.utc)

    # Parse optional expires_at
    parsed_expires = None
    if expires_at:
        try:
            parsed_expires = datetime.fromisoformat(expires_at)
            if parsed_expires.tzinfo is None:
                parsed_expires = parsed_expires.replace(tzinfo=timezone.utc)
            if parsed_expires <= granted_at:
                raise HTTPException(422, "Choose an expiry in the future.")
        except ValueError as exc:
            raise HTTPException(422, "Choose a valid expiry.") from exc

    # Process optional document
    doc_name = None
    doc_hash = None
    if document and document.filename:
        contents = await document.read()
        doc_name = document.filename
        doc_hash = hashlib.sha256(contents).hexdigest()

    consent = ConsentRecord(
        organization_id=org_id,
        user_identifier_hash=user_hash,
        consent_type=consent_type,
        purpose=purpose,
        granted_at=granted_at,
        expires_at=parsed_expires,
        document_name=doc_name,
        document_hash=doc_hash,
    )
    db.add(consent)
    await db.flush()

    # Compute consent hash
    consent.consent_hash = _hash_consent(org_id, user_hash, consent_type, granted_at)

    await db.flush()
    await db.refresh(consent)

    return consent


@router.get("/{org_id}/records", response_model=list[ConsentResponse])
async def list_consents(org_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ConsentRecord).where(ConsentRecord.organization_id == org_id)
    )
    records = result.scalars().all()
    now = datetime.now(timezone.utc)
    output = []
    for record in records:
        response = ConsentResponse.model_validate(record)
        if (record.status == "active" and record.expires_at
                and record.expires_at.replace(tzinfo=timezone.utc) <= now):
            response.status = "expired"
        output.append(response)
    return output


@router.post("/{org_id}/records/{consent_id}/anchor", response_model=ConsentResponse)
async def anchor_consent(
    org_id: int,
    consent_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Anchor a consent hash on the Algorand Consent Registry contract."""
    result = await db.execute(
        select(ConsentRecord).where(
            ConsentRecord.id == consent_id,
            ConsentRecord.organization_id == org_id,
        )
    )
    consent = result.scalar_one_or_none()
    if not consent:
        raise HTTPException(status_code=404, detail="Consent record not found")
    if consent.is_anchored:
        raise HTTPException(status_code=400, detail="Consent already anchored on-chain")
    if not consent.consent_hash:
        raise HTTPException(status_code=400, detail="Consent hash not computed")

    try:
        txn_id = algorand.log_consent(consent.consent_hash, org_id, consent.consent_type)
        return await complete_consent(db, consent, txn_id)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Anchoring failed: {str(e)}")


# ─── Build unsigned transaction for Pera Wallet signing ───────────────────────

@router.post("/{org_id}/records/{consent_id}/build-anchor-txn")
async def build_anchor_txn(
    org_id: int,
    consent_id: int,
    db: AsyncSession = Depends(get_db),
):
    """
    Return the unsigned payment transaction bytes (base64) so the
    frontend can have the user sign via Pera Wallet before broadcasting.
    """
    result = await db.execute(
        select(ConsentRecord).where(
            ConsentRecord.id == consent_id,
            ConsentRecord.organization_id == org_id,
        )
    )
    consent = result.scalar_one_or_none()
    if not consent:
        raise HTTPException(status_code=404, detail="Consent record not found")
    if consent.is_anchored:
        raise HTTPException(status_code=400, detail="Consent already anchored on-chain")
    if not consent.consent_hash:
        raise HTTPException(status_code=400, detail="Consent hash not computed")

    if consent.status != "active":
        raise HTTPException(409, "Consent is no longer active")
    try:
        params = await run_in_threadpool(algorand.get_params)
        note = anchor_note(consent)
        return {
            "note": base64.b64encode(note).decode(),
            "receiver": ANCHOR_RECEIVER,
            "amount": ANCHOR_AMOUNT,
            "consent_hash": consent.consent_hash,
            "first_round": params.first,
            "last_round": params.last,
            "genesis_hash": params.gh,
            "genesis_id": params.gen,
            "fee": params.min_fee,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to build transaction: {str(e)}")


# ─── Record signed transaction after Pera Wallet approval ─────────────────────

class ConfirmAnchorRequest(BaseModel):
    self_payment: bool = False
    txn_id: str = Field(pattern=r"^[A-Z2-7]{52}$")


@router.post("/{org_id}/records/{consent_id}/confirm-anchor", response_model=ConsentResponse)
async def confirm_anchor(
    org_id: int,
    consent_id: int,
    payload: ConfirmAnchorRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Called by the frontend after the user signs and submits the transaction
    via Pera Wallet. Records the txn_id and marks the consent as anchored.
    """
    result = await db.execute(
        select(ConsentRecord).where(
            ConsentRecord.id == consent_id,
            ConsentRecord.organization_id == org_id,
        )
    )
    consent = result.scalar_one_or_none()
    if not consent:
        raise HTTPException(status_code=404, detail="Consent record not found")
    if consent.is_anchored:
        if consent.txn_id != payload.txn_id:
            raise HTTPException(409, "This consent already has a different transaction.")
        return await complete_consent(db, consent, payload.txn_id)

    if consent.status != "active":
        raise HTTPException(409, "Consent is no longer active")
    if payload.self_payment:
        await verify_anchor(db, org_id, "consent", consent_id, payload.txn_id)
    else:
        org = await db.get(Organization, org_id)
        try:
            response = await run_in_threadpool(algorand.get_transaction, payload.txn_id)
        except Exception as exc:
            raise HTTPException(503, "Waiting for TestNet indexing. Retry confirmation without paying again.") from exc
        txn = response.get("transaction") or {}
        payment = txn.get("payment-transaction") or {}
        if not (
            txn.get("id") == payload.txn_id and txn.get("confirmed-round")
            and txn.get("tx-type") == "pay"
            and payment.get("receiver") == ANCHOR_RECEIVER
            and payment.get("amount") == ANCHOR_AMOUNT
            and txn.get("note") == base64.b64encode(anchor_note(consent)).decode()
            and org and isinstance(txn.get("sender"), str) and is_valid_address(txn["sender"])
            and not txn.get("rekey-to") and not payment.get("close-remainder-to")
        ):
            raise HTTPException(422, "Transaction does not match this consent payment")
    return await complete_consent(db, consent, payload.txn_id)


@router.post("/{org_id}/records/{consent_id}/evidence", response_model=ConsentResponse)
async def complete_historical_consent(org_id: int, consent_id: int, db: AsyncSession = Depends(get_db)):
    """Reuse a stored anchor for an older record. No wallet request."""
    record = await db.scalar(select(ConsentRecord).where(
        ConsentRecord.organization_id == org_id, ConsentRecord.id == consent_id,
    ))
    if not record:
        raise HTTPException(404, "Consent record not found")
    if not record.is_anchored or not record.txn_id or not record.consent_hash:
        raise HTTPException(409, "Sign this consent before creating evidence.")
    return await complete_consent(db, record, record.txn_id)


@router.delete("/{org_id}/records/{consent_id}/permanent", status_code=204)
async def delete_consent(org_id: int, consent_id: int, db: AsyncSession = Depends(get_db)):
    record = await db.scalar(select(ConsentRecord).where(
        ConsentRecord.organization_id == org_id, ConsentRecord.id == consent_id,
    ).with_for_update())
    if not record:
        raise HTTPException(404, "Consent record not found")
    await expire_linked_certificate(db, record)
    await db.delete(record)
    await db.flush()


@router.delete("/{org_id}/records/{consent_id}", response_model=ConsentResponse)
async def revoke_consent(
    org_id: int,
    consent_id: int,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ConsentRecord).where(
            ConsentRecord.id == consent_id,
            ConsentRecord.organization_id == org_id,
        )
    )
    consent = result.scalar_one_or_none()
    if not consent:
        raise HTTPException(status_code=404, detail="Consent record not found")

    await expire_linked_certificate(db, consent)
    consent.status = "revoked"
    consent.revoked_at = datetime.now(timezone.utc)
    await db.flush()
    await db.refresh(consent)
    return consent
