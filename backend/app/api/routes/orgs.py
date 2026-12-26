"""
CipherTrust — Organization Routes
"""
import hashlib
import base64
from app.blockchain.wallet import Anchor, note_for
from app.core.config import settings

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.blockchain.algorand_client import algorand
from app.blockchain.wallet import verify_anchor
from app.core.database import get_db
from app.models.user import Organization, User
from app.core.security import get_current_user, require_owner
from sqlalchemy import update
from algosdk.encoding import is_valid_address
from app.schemas.schemas import OrgCreateRequest, OrgRegisterOnchainRequest, OrgResponse

router = APIRouter()


@router.post("/", response_model=OrgResponse, status_code=201)
async def create_org(payload: OrgCreateRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.role != "org_admin":
        raise HTTPException(403, "Organisation administrator required")
    if user.organization_id is not None:
        raise HTTPException(409, "Organisation already assigned")
    org = Organization(
        name=payload.name,
    )
    db.add(org)
    await db.flush()
    assignment = await db.execute(
        update(User).where(User.id == user.id, User.organization_id.is_(None))
        .values(organization_id=org.id)
    )
    if assignment.rowcount != 1:
        raise HTTPException(409, "Organisation already assigned")
    await db.refresh(org)
    return org


@router.get("/", response_model=list[OrgResponse])
async def list_orgs(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    query = select(Organization)
    if user.role not in ("regulator", "auditor"):
        query = query.where(Organization.id == user.organization_id)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{org_id}", response_model=OrgResponse, dependencies=[Depends(require_owner)])
async def get_org(org_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    return org


@router.post("/{org_id}/wallet-note", dependencies=[Depends(require_owner)])
async def wallet_note(org_id: int, request: Anchor, db: AsyncSession = Depends(get_db)):
    note = await note_for(db, org_id, request)
    return {"note": base64.b64encode(note).decode()}


@router.get("/{org_id}/signing", dependencies=[Depends(require_owner)])
async def signing(org_id: int):
    return {
        "network": settings.ALGORAND_NETWORK,
        "deployer": "ready" if algorand.deployer_address else (
            "invalid" if settings.ALGORAND_DEPLOYER_MNEMONIC else "missing"),
        "contracts": {"identity": bool(settings.IDENTITY_APP_ID),
                      "proof": bool(settings.PROOF_VERIFIER_APP_ID),
                      "certificate": bool(settings.COMPLIANCE_CERT_APP_ID),
                      "consent": bool(settings.CONSENT_REGISTRY_APP_ID)},
    }


@router.post("/{org_id}/register-onchain", response_model=OrgResponse, dependencies=[Depends(require_owner)])
async def register_onchain(
    org_id: int,
    payload: OrgRegisterOnchainRequest,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    if not is_valid_address(payload.wallet_address):
        raise HTTPException(422, "Connect a valid Algorand wallet")
    if org.is_registered_onchain:
        raise HTTPException(status_code=400, detail="Organization already registered on-chain")

    # Build metadata hash (org name + wallet address)
    metadata = f"{org.name}:{payload.wallet_address}"
    metadata_hash = hashlib.sha256(metadata.encode()).hexdigest()

    # Check if this wallet is already linked to another org
    existing = await db.execute(
        select(Organization).where(
            Organization.wallet_address == payload.wallet_address,
            Organization.id != org_id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="This wallet address is already linked to another organization")

    if payload.wallet_txid:
        await verify_anchor(db, org_id, "identity", org_id, payload.wallet_txid, payload.wallet_address)
    elif not settings.IDENTITY_APP_ID:
        raise HTTPException(409, "Approve the TestNet registration in Pera Wallet first.")
    try:
        if not payload.wallet_txid:
            algorand.register_org(org.name, metadata_hash)
        # DID uses the org's wallet address (unique per org)
        org.did = f"did:algo:{payload.wallet_address}"
        org.wallet_address = payload.wallet_address
        org.metadata_hash = metadata_hash
        org.is_registered_onchain = True
        await db.flush()
        await db.refresh(org)
        return org
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Blockchain registration failed: {str(e)}")
