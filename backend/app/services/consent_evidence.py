"""Derive local evidence from a confirmed consent without another network write."""
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import ComplianceCertificate, ConsentRecord, ZKProof
from app.services.zk_service import zk_service
from app.core.redis import get_redis

SHARED_PROOF = "consent_anchor"


async def invalidate_analytics(org_id: int):
    cache = get_redis()
    if cache is not None:
        try:
            await cache.delete(f"analytics:dashboard:{org_id}")
        except Exception:
            # Cache entries also expire on their own if Redis is unavailable.
            pass


async def complete_consent(db: AsyncSession, consent: ConsentRecord, txid: str):
    # Serialize retries on the consent, including on SQLite where FOR UPDATE is ignored.
    now = datetime.now(timezone.utc)
    claim = await db.execute(
        update(ConsentRecord).where(
            ConsentRecord.id == consent.id,
            ConsentRecord.organization_id == consent.organization_id,
            ConsentRecord.status == "active",
            ConsentRecord.expires_at.is_(None) | (ConsentRecord.expires_at > now),
            ConsentRecord.is_anchored.is_(False) | (ConsentRecord.txn_id == txid),
        ).values(is_anchored=True, txn_id=txid).execution_options(synchronize_session=False)
    )
    if claim.rowcount != 1:
        raise HTTPException(409, "Consent is inactive or already linked to another transaction.")
    await db.refresh(consent)
    existing = await db.scalar(select(ZKProof.id).where(
        ZKProof.organization_id == consent.organization_id,
        ZKProof.proof_type == SHARED_PROOF,
        ZKProof.txn_id == txid,
    ))
    if existing is not None:
        # An intentionally deleted certificate must stay deleted on confirmation retries.
        return consent

    granted = consent.granted_at
    if granted.tzinfo is None:
        granted = granted.replace(tzinfo=timezone.utc)
    try:
        result = zk_service.generate_proof(consent.organization_id, [{
            "id": consent.id,
            "consent_hash": consent.consent_hash,
            "consent_type": consent.consent_type,
            "granted_at": granted.timestamp(),
            "status": consent.status,
        }])
        if not zk_service.verify_proof(result, result["public_inputs"]):
            raise ValueError("Proof verification failed")
    except Exception as exc:
        raise HTTPException(502, "Could not verify the proof. Retry this confirmation without signing again.") from exc

    proof = ZKProof(
        organization_id=consent.organization_id, proof_type=SHARED_PROOF,
        proof_data=result["proof"], proof_hash=result["proof_hash"],
        public_inputs=result["public_inputs"], circuit_version=result["circuit_version"],
        verification_result=True, verified_at=now, status="verified", txn_id=txid,
    )
    db.add(proof)
    await db.flush()
    expires = now + timedelta(days=365)
    if consent.expires_at:
        expiry = consent.expires_at
        expires = min(expires, expiry if expiry.tzinfo else expiry.replace(tzinfo=timezone.utc))
    db.add(ComplianceCertificate(
        organization_id=consent.organization_id, proof_id=proof.id,
        regulation="DPDPA", issued_at=now, expires_at=expires,
        status="compliant", txn_id=txid,
        certificate_metadata={
            "consent_id": consent.id, "transaction_source": "consent",
            "proof_hash": proof.proof_hash, "public_inputs": proof.public_inputs,
            "issued_by": "CipherTrust", "regulation": "DPDPA",
            "is_mock": result.get("is_mock", True),
        },
    ))
    await db.flush()
    await invalidate_analytics(consent.organization_id)
    return consent


async def expire_linked_certificate(db: AsyncSession, consent: ConsentRecord):
    await invalidate_analytics(consent.organization_id)
    if not consent.txn_id:
        return
    now = datetime.now(timezone.utc)
    await db.execute(update(ComplianceCertificate).where(
        ComplianceCertificate.organization_id == consent.organization_id,
        ComplianceCertificate.txn_id == consent.txn_id,
        ComplianceCertificate.status == "compliant",
        ComplianceCertificate.proof_id.in_(select(ZKProof.id).where(
            ZKProof.organization_id == consent.organization_id,
            ZKProof.proof_type == SHARED_PROOF, ZKProof.txn_id == consent.txn_id,
        )),
    ).values(status="expired", expires_at=now, revoked_at=now))
