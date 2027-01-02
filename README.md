<div align="center">

<img src="frontend/public/ciphertrust-stack.svg" alt="CipherTrust logo" width="120" />

# CipherTrust

### Consent records you can trace to Algorand TestNet

**Record consent, sign it with Pera Wallet, and download a certificate that points to the same transaction.**

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Neon](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.tech/)
[![Algorand](https://img.shields.io/badge/Algorand-TestNet-000000?style=for-the-badge&logo=algorand&logoColor=white)](https://algorand.co/)

[Live app](https://ciphertrust.vercel.app) · [API docs](https://ciphertrust-api.vercel.app/docs) · [Health](https://ciphertrust-api.vercel.app/api/v1/health)

</div>

---

## Application Walkthrough

<table>
  <tr>
    <td align="center" width="33%"><strong>Landing Page</strong><br/><br/><img src="docs/images/home.png" alt="Landing page" width="100%"/></td>
    <td align="center" width="33%"><strong>Sign In</strong><br/><br/><img src="docs/images/login.png" alt="Sign in" width="100%"/></td>
    <td align="center" width="33%"><strong>Dashboard</strong><br/><br/><img src="docs/images/overview.png" alt="Organisation overview" width="100%"/></td>
  </tr>
  <tr>
    <td align="center" width="33%"><strong>Consent Records</strong><br/><br/><img src="docs/images/consents.png" alt="Consent records" width="100%"/></td>
    <td align="center" width="33%"><strong>Proofs</strong><br/><br/><img src="docs/images/proofs.png" alt="Proofs and transactions" width="100%"/></td>
    <td align="center" width="33%"><strong>Analytics</strong><br/><br/><img src="docs/images/analytics.png" alt="Compliance analytics" width="100%"/></td>
  </tr>
</table>

## Overview

**CipherTrust** helps an organisation answer one question: which transaction goes with this customer's permission? An administrator records the consent, signs it with Pera Wallet, and gets a proof record and PDF certificate that carry the same TestNet transaction ID.

```
Save consent  ──▶  Sign with Pera  ──▶  API checks the transaction  ──▶  Proof + certificate
```

> [!IMPORTANT]
> **Demo scope:** Pera sends real transactions on Algorand **TestNet**, but the hosted demo uses simulated proof data and illustrative certificates. A confirmed transaction shows that a note was recorded. It does not show that the customer signed, that a zero-knowledge proof was verified on-chain, or that an organisation complies with a law.

## Key Features

| Feature | What it does |
|---|---|
| **Organisation workspaces** | Create an admin account and register the organisation with Pera |
| **Consent lifecycle** | Draft, sign, set an expiry, revoke or remove a local record |
| **Document fingerprints** | Store an attached document's filename and SHA-256 digest |
| **Wallet signing** | Switch Pera accounts between transactions |
| **Proofs and certificates** | Created after confirmation, with PDF download |
| **Analytics** | Risk flags, consent counts, grade and 30 days of activity |
| **Reviewer access** | Regulators and auditors can review summaries and look up transactions |
| **Themes** | Light, dark and mobile layouts |

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript |
| **Styling** | Tailwind CSS 3, Lucide, Recharts |
| **State** | Zustand, Axios |
| **Backend** | Python, FastAPI, Pydantic, ReportLab |
| **Database** | Neon PostgreSQL, SQLAlchemy 2, asyncpg |
| **Blockchain** | Pera Wallet Connect, Algorand JS and Python SDKs |
| **Hosting** | Vercel (separate web and API projects) |
| **Local dev** | Docker Compose, PostgreSQL, Redis |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Browser - Next.js Client"]
        Public["Landing + Auth"]
        Dash["Organisation Dashboard"]
        Review["Regulator Portal"]
        PeraFlow["usePeraWallet.ts"]
    end

    subgraph API["FastAPI Service"]
        Routes["API routes: auth, orgs, consent, proofs, compliance, analytics"]
        Services["Services: evidence, proof generation, analytics"]
        Chain["blockchain: notes + transaction checks"]
    end

    subgraph External["External Services"]
        Wallet["Pera Wallet"]
        Algo["Algorand TestNet + Indexer"]
        DB[("Neon PostgreSQL")]
    end

    Public --> Routes
    Dash --> Routes
    Review --> Routes
    Dash --> PeraFlow
    PeraFlow -->|approval request| Wallet
    Wallet -->|signed transaction| Algo
    Routes --> Services
    Routes --> Chain
    Chain -->|confirm transaction| Algo
    Routes --> DB
    Services --> DB

    classDef ext fill:#1e293b,stroke:#3FCF8E,color:#fff;
    classDef svc fill:#111827,stroke:#204AE2,color:#fff;
    class Wallet,Algo,DB ext;
    class Routes,Services,Chain svc;
```

## Consent → Certificate Flow

```mermaid
flowchart LR
    A["Save consent"] --> B["Sign with Pera"]
    B --> C{"Transaction confirmed and matching?"}
    C -->|yes| D["Create proof"]
    D --> E["Issue certificate"]
    E --> F["Download PDF"]
    C -->|indexer delayed| G["Retry in the same tab"]
    G --> C

    style A fill:#204AE2,color:#fff
    style E fill:#204AE2,color:#fff
    style G fill:#334155,color:#fff
```

---

## Project Structure

```
CipherTrust/
├── frontend/
│   ├── public/              # Logo and favicon
│   ├── src/
│   │   ├── app/             # Routes: dashboard, regulator, auth
│   │   ├── components/ui/   # Forms, navigation, themes, cards
│   │   ├── lib/             # API client, session store, Pera flow
│   │   └── styles/          # Global styles and tokens
│   └── tests/pera.mjs       # Offline wallet encoding checks
├── backend/
│   ├── main.py              # FastAPI entry point
│   ├── app/                 # api, blockchain, core, models, schemas, services
│   ├── alembic/             # Migrations
│   ├── tests/test_api.py    # API tests
│   └── seed.py              # Local sample data
├── contracts/               # Contract sources and ARC-56 specs
├── zk-circuits/             # Circom source and proof tooling
├── docs/images/             # Screenshots
├── docker-compose.yml
└── start-local.cmd          # Windows launcher
```

---

## Getting Started

### Docker Compose

Requires Git, Docker Compose and OpenSSL.

```bash
git clone https://github.com/Premkumar1845/CipherTrust.git
cd CipherTrust
export SECRET_KEY="$(openssl rand -hex 32)"
docker compose up --build
```

The website runs at **http://localhost:3000** and the API docs at **http://localhost:8000/docs**.

To add sample accounts to a **fresh local** database, run `docker compose exec backend python seed.py` once. The script contains public test credentials, so never run it on a hosted database.

<details>
<summary><strong>Native setup with SQLite (Python 3.11/3.12, Node.js 22)</strong></summary>

```bash
# Terminal 1: API
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
export DATABASE_URL="sqlite+aiosqlite:///./ciphertrust.db"
export DATABASE_PRIVATE_URL=""
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
python -m uvicorn main:app --reload --port 8000

# Terminal 2: frontend
cd frontend
npm ci
npm run dev
```

The `export` lines are for Bash. On Windows, put these values in `backend/.env`.

</details>

### Try the Demo

1. [Register](https://ciphertrust.vercel.app/register) and name your organisation.
2. Connect Pera with a funded TestNet account ([get TestNet ALGO](https://lora.algokit.io/testnet/fund)).
3. Sign the registration. For the standard flow, the recipient is your own address, the amount is 0 and the fee is 0.001 ALGO.
4. Add a consent using fictional data, then choose **Save & sign once**.
5. Compare the transaction ID in **Proofs** and **Certificates**.

---

## Environment Variables

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | API | PostgreSQL or local SQLAlchemy URL |
| `DATABASE_PRIVATE_URL` | API | Overrides `DATABASE_URL` when set |
| `AUTO_CREATE_TABLES` | API | `true` locally, `false` once hosted tables exist |
| `SECRET_KEY` | API | JWT signing secret |
| `JWT_ALGORITHM` | API | Default `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | API | Default `60` |
| `CORS_ORIGINS` | API | JSON array of allowed origins |
| `REDIS_URL` | API | Optional analytics cache |
| `ALGORAND_NETWORK` | API | `testnet` |
| `ALGORAND_NODE_URL`, `ALGORAND_INDEXER_URL` | API | Node and indexer endpoints |
| `NEXT_PUBLIC_API_URL` | Web | API origin, without `/api/v1` or a trailing slash |
| `NEXT_PUBLIC_ALGORAND_NETWORK` | Web | `testnet` |

The Pera flow needs no deployer mnemonic or contract deployment. Leave the mnemonic empty and the contract IDs at `0`.

## Database Setup

<p align="center">
  <img src="docs/images/database.png" width="810" alt="Database relationships" />
</p>

- **Local:** Docker Compose provisions PostgreSQL and the API creates missing tables.
- **Hosted:** initialise an empty Neon schema with a setup role, then switch to a restricted runtime role and set `AUTO_CREATE_TABLES=false`.
- **Verify:** call `GET /api/v1/health`.

---

## API Reference

Base URL: `https://ciphertrust-api.vercel.app/api/v1`. Protected routes need `Authorization: Bearer <access_token>`.

| Area | Method and path |
|---|---|
| Health | `GET /health` |
| Auth | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` |
| Organisations | `POST /orgs/` · `GET /orgs/` · `GET /orgs/{org_id}` |
| Overview | `GET /orgs/{org_id}/overview` |
| Registration | `POST /orgs/{org_id}/wallet-note` · `POST /orgs/{org_id}/register-onchain` |
| Consents | `GET` / `POST /consent/{org_id}/records` |
| Confirm | `POST /consent/{org_id}/records/{consent_id}/confirm-anchor` |
| Revoke | `DELETE /consent/{org_id}/records/{consent_id}` |
| Proofs | `GET /proofs/{org_id}` |
| Certificates | `GET /compliance/{org_id}/certificates` |
| PDF | `GET /compliance/{org_id}/certificates/{cert_id}/pdf` |
| Review | `GET /compliance/{org_id}/summary` · `GET /compliance/verify/{txn_id}` |
| Analytics | `GET /analytics/{org_id}/dashboard` |

---

## Security

- **Accounts:** passwords are hashed, JWTs expire, and public sign-up creates organisation admins only.
- **Authorisation:** the API checks user, role and organisation.
- **Personal data:** subject identifiers are hashed with the organisation ID. Hashes can still be linkable.
- **Public ledger:** sender, transaction ID and note are public. Revoking or deleting a record does not erase the transaction.
- **Consent hash:** covers organisation ID, subject hash, category and grant time. It does **not** cover purpose, expiry or the document digest.
- **Wallet safety:** never paste a recovery phrase into the app.

## Testing

```bash
python -m pip install -r backend/requirements-test.txt
(cd backend && python -m pytest -q)
node frontend/tests/pera.mjs
(cd frontend && npx tsc --noEmit && npm run build)
```

API tests use in-memory SQLite and simulated network responses. Phone approval and TestNet submission need a manual test.

## Roadmap

- [x] Organisation and reviewer workspaces
- [x] Pera signing across accounts and devices
- [x] Proof records, PDF certificates and analytics
- [x] Vercel deployment with Neon PostgreSQL
- [ ] Validate the full circuit and verifier path with test vectors
- [ ] End-to-end browser tests
- [ ] Tested backup and restore procedure

---

<div align="center">

**Team BlockVeritas**

© BlockVeritas · CipherTrust

</div>
