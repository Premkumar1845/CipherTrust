"""Read the owner dashboard in one authenticated request."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.compliance import list_certificates
from app.api.routes.consent import list_consents
from app.api.routes.orgs import signing
from app.api.routes.proofs import list_proofs
from app.core.database import get_db
from app.core.security import require_owner
from app.schemas.schemas import CertificateResponse, ConsentResponse, ProofResponse

router = APIRouter()


class Overview(BaseModel):
    records: list[ConsentResponse]
    proofs: list[ProofResponse]
    certificates: list[CertificateResponse]
    signing: dict


@router.get("/{org_id}/overview", response_model=Overview, dependencies=[Depends(require_owner)])
async def overview(org_id: int, db: AsyncSession = Depends(get_db)):
    return Overview(
        records=await list_consents(org_id, db),
        proofs=await list_proofs(org_id, db),
        certificates=await list_certificates(org_id, db),
        signing=await signing(org_id),
    )
