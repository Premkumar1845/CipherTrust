<div align="center">

<img src="frontend/public/ciphertrust-stack.svg" alt="CipherTrust stacked layers logo" width="108" height="108" />

# CipherTrust

### Consent records you can trace to Algorand TestNet

**Record consent, sign with Pera Wallet, and follow one transaction from the original record to a downloadable certificate.**

[Open CipherTrust](https://ciphertrust.vercel.app) · [API explorer](https://ciphertrust-api.vercel.app/docs) · [Service health](https://ciphertrust-api.vercel.app/api/v1/health)

[![Next.js](https://img.shields.io/badge/Next.js-14-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=nextdotjs&logoColor=204AE2)](frontend/package.json)
[![React](https://img.shields.io/badge/React-18-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=react&logoColor=204AE2)](frontend/src/app)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=typescript&logoColor=204AE2)](frontend/tsconfig.json)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=tailwindcss&logoColor=204AE2)](frontend/tailwind.config.js)

[![FastAPI](https://img.shields.io/badge/FastAPI-Python-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=fastapi&logoColor=204AE2)](backend/main.py)
[![Neon](https://img.shields.io/badge/Neon-PostgreSQL-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=postgresql&logoColor=204AE2)](backend/app/core/database.py)
[![Algorand](https://img.shields.io/badge/Algorand-TestNet-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=algorand&logoColor=204AE2)](backend/app/blockchain/wallet.py)
[![Vercel](https://img.shields.io/badge/Vercel-Web_%2B_API-EAF1FF?style=for-the-badge&labelColor=FFFFFF&logo=vercel&logoColor=204AE2)](backend/vercel.json)

[Walkthrough](#application-walkthrough) · [Architecture](#system-architecture) · [Quick start](#getting-started) · [API](#api-reference) · [Security](#security-and-privacy)

</div>

---

## Application walkthrough

<table>
  <tr>
    <td width="33%" align="center" valign="top"><strong>Landing page</strong><br/><br/><a href="docs/images/home.png"><img src="docs/images/home.png" alt="CipherTrust landing page" width="100%" /></a></td>
    <td width="33%" align="center" valign="top"><strong>Sign in</strong><br/><br/><a href="docs/images/login.png"><img src="docs/images/login.png" alt="CipherTrust sign in" width="100%" /></a></td>
    <td width="33%" align="center" valign="top"><strong>Organisation overview</strong><br/><br/><a href="docs/images/overview.png"><img src="docs/images/overview.png" alt="CipherTrust organisation overview" width="100%" /></a></td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top"><strong>Consent records</strong><br/><br/><a href="docs/images/consents.png"><img src="docs/images/consents.png" alt="CipherTrust consent records" width="100%" /></a></td>
    <td width="33%" align="center" valign="top"><strong>Proofs and transactions</strong><br/><br/><a href="docs/images/proofs.png"><img src="docs/images/proofs.png" alt="CipherTrust proofs and transactions" width="100%" /></a></td>
    <td width="33%" align="center" valign="top"><strong>Compliance analytics</strong><br/><br/><a href="docs/images/analytics.png"><img src="docs/images/analytics.png" alt="CipherTrust compliance analytics" width="100%" /></a></td>
  </tr>
</table>

Select a screenshot to enlarge it. All six screens use the light theme and fictional data for Willow Labs.

## Overview

A customer agrees to receive a monthly newsletter. Later, a reviewer asks which transaction corresponds to that permission. In **CipherTrust**, an administrator can find the consent, open its proof, and download a certificate. All three records point to the same TestNet transaction ID.

| Question | Where to look | What you can check |
|---|---|---|
| What did the customer agree to? | **Consents** | Purpose, category, grant date, expiry and current status |
| Was a transaction confirmed? | **Proofs** | Transaction ID, TestNet explorer link and proof details |
| Is the supporting record still active? | **Certificates** | Certificate status, expiry and downloadable PDF |
| What can a reviewer independently look up? | **Review evidence** | Confirmed round and any matching proof visible to the reviewer |

> [!IMPORTANT]
> **Demo scope** — Pera sends real transactions on Algorand **TestNet**. The hosted demo uses simulated proof data and illustrative certificates. A confirmed transaction establishes that a note was recorded. It does not establish that the customer signed, that a zero-knowledge proof was verified on-chain, or that an organisation complies with a law.

## Key features

| Feature | How it works |
|---|---|
| **Organisation workspaces** | Create an administrator account, name the organisation and register it once with Pera. |
| **Consent lifecycle** | Save a draft, sign later, set an expiry, revoke consent or remove a local record. |
| **Document fingerprints** | Attach a document to record its filename and SHA-256 digest. |
| **Flexible signing** | Switch Pera accounts between transactions without changing the organisation’s original identity. |
| **Linked evidence** | One confirmed consent creates a proof record and certificate. Older signed records can reuse their existing transaction. |
| **PDF export** | Download a certificate from the organisation’s workspace. |
| **Analytics** | Inspect risk flags, consent counts, a calculated grade and 30 days of activity. |
| **Reviewer access** | Provisioned regulators and auditors can review organisation summaries and look up transactions. |
| **Responsive interface** | Light and dark themes, compact mobile views and reduced-motion support. |

## Tech stack

| Layer | Technology | Responsibility |
|---|---|---|
| Web | Next.js 14 App Router, React 18, TypeScript | Public pages, organisation dashboard and regulator portal |
| Interface | Tailwind CSS 3, Lucide, Recharts | Layout, controls, status indicators and charts |
| Browser state | Zustand, Axios | Session state, API requests and short-lived dashboard data |
| Service | Python, FastAPI, Pydantic, ReportLab | Authentication, validation, record management and PDF output |
| Storage | SQLAlchemy 2, asyncpg, Neon PostgreSQL | Users, organisations, consents, proofs and certificates |
| Wallet | Pera Wallet Connect, Algorand JS and Python SDKs | Account selection, TestNet signing and transaction checks |
| Hosting | Two Vercel projects | Independent web and API deployments |
| Local development | Docker Compose, PostgreSQL, Redis | Local services and optional analytics caching |

## System architecture

The browser talks to FastAPI for records and to Pera for approvals. The API checks the confirmed transaction through the Algorand indexer before creating evidence in PostgreSQL.

<p align="center">
  <img src="docs/images/architecture.png" width="790" alt="Browser, FastAPI, Neon and Algorand TestNet connections" />
</p>

[Diagram source](docs/diagrams/architecture.mmd)

### Consent to certificate

<p align="center">
  <img src="docs/images/workflow.png" width="740" alt="How a saved consent becomes a proof and certificate" />
</p>

[Diagram source](docs/diagrams/workflow.mmd)

**Try it in the demo**

1. [Create an account](https://ciphertrust.vercel.app/register), then name your organisation.
2. Choose **Connect Pera** and select a funded TestNet account. [Get TestNet ALGO](https://lora.algokit.io/testnet/fund) if needed.
3. Select **Sign registration**. For the standard wallet flow, check that the recipient is your own address, the amount is zero and the fee is 0.001 TestNet ALGO.
4. In **Consents**, enter a fictional identifier and a purpose such as “Send the monthly newsletter”. Choose **Save & sign once** or save the record for later.
5. After confirmation, compare the transaction ID in **Proofs** and **Certificates**. Download the PDF or open the explorer link.

Finish pending approvals before changing phones or accounts. If indexing is delayed, keep the same tab open and retry the action. The browser retains the pending ID for that account and record. You can then disconnect and use another Pera account for future records.

---

## Project structure

```text
CipherTrust/
├── frontend/
│   ├── public/                      # Logo and favicon
│   ├── src/
│   │   ├── app/                     # Next.js routes and layouts
│   │   │   ├── dashboard/           # Consents, proofs, certificates, analytics
│   │   │   └── regulator/           # Organisation reviews and verification
│   │   ├── components/ui/           # Access forms, navigation, themes and cards
│   │   ├── lib/                     # API client, session store and Pera flow
│   │   └── styles/                  # Global styles and design tokens
│   └── tests/pera.mjs               # Offline wallet encoding checks
├── backend/
│   ├── main.py                      # FastAPI entry point
│   ├── app/
│   │   ├── api/routes/              # HTTP endpoints
│   │   ├── blockchain/              # TestNet notes and transaction checks
│   │   ├── core/                    # Configuration, database and authentication
│   │   ├── models/                  # SQLAlchemy tables
│   │   ├── schemas/                 # Request and response models
│   │   └── services/                # Evidence, proof generation and analytics
│   ├── alembic/                     # Database migration history
│   ├── tests/test_api.py            # API integration tests
│   └── seed.py                      # Local sample accounts and records
├── contracts/                       # Contract sources and ARC-56 specifications
├── zk-circuits/                     # Circom source and proof tooling
├── docs/images/                     # Walkthrough screenshots
├── docker-compose.yml               # Local web, API, PostgreSQL and Redis
└── start-local.cmd                  # Windows development launcher
```

## Getting started

### Prerequisites

Use Git and Docker Compose for the full local stack. For a native installation, use Python 3.11 or 3.12, Node.js 22 and npm.

### Installation with Docker Compose

```bash
git clone https://github.com/Premkumar1845/CipherTrust.git
cd CipherTrust
# Generate a signing secret for this terminal session.
export SECRET_KEY="$(openssl rand -hex 32)"
docker compose up --build
```

The shell example uses Bash and OpenSSL. For a persistent local setup, put a generated `SECRET_KEY` in the root `.env` instead.

| Local service | URL |
|---|---|
| Website | [localhost:3000](http://localhost:3000) |
| Interactive API | [localhost:8000/docs](http://localhost:8000/docs) |
| Database health | [localhost:8000/api/v1/health](http://localhost:8000/api/v1/health) |

### Local demo without a wallet

You can register, create an organisation, save consent records and explore the dashboard without signing a transaction. To populate a **fresh local Compose database** with sample administrator and regulator accounts, run `docker compose exec backend python seed.py` once. The [seed script](backend/seed.py) contains public test credentials. Never run it against a shared or hosted database.

<details>
<summary><strong>Native development with SQLite</strong></summary>

From the repository root, start the API in one terminal.

```bash
cd backend
python -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
export DATABASE_URL="sqlite+aiosqlite:///./ciphertrust.db"
export DATABASE_PRIVATE_URL=""
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
python -m uvicorn main:app --reload --port 8000
```

In a second terminal, start the frontend from the repository root.

```bash
cd frontend
npm ci
npm run dev
```

On Windows, activate the environment with `venv\Scripts\Activate.ps1` in PowerShell. Put the database URL and a generated secret in `backend/.env` and leave `DATABASE_PRIVATE_URL` empty. After installing both sets of dependencies, run [start-local.cmd](start-local.cmd) from the repository root.

</details>

## Environment variables

For native development, FastAPI reads `backend/.env` when started from that directory. Next.js reads `frontend/.env.local`. Compose uses the repository-root `.env` and the mappings in [docker-compose.yml](docker-compose.yml).

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | API | Neon PostgreSQL connection string or a local SQLAlchemy URL |
| `DATABASE_PRIVATE_URL` | API | Overrides `DATABASE_URL` when set. Clear any old Railway value. |
| `AUTO_CREATE_TABLES` | API | Defaults to `true` for a fresh local database. Set to `false` after provisioning hosted tables. |
| `SECRET_KEY` | API | Private JWT signing secret. Generate a distinct value per environment. |
| `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | API | Defaults are `HS256` and 60 minutes |
| `CORS_ORIGINS` | API | JSON array of permitted origins, e.g. `["https://ciphertrust.vercel.app"]` |
| `REDIS_URL` | API | Optional analytics cache for the dashboard |
| `ALGORAND_NETWORK` | API | Use `testnet` for the wallet workflow |
| `ALGORAND_NODE_URL`, `ALGORAND_INDEXER_URL` | API | Node and indexer endpoints for backend operations |
| `NEXT_PUBLIC_API_URL` | Web | API origin without a trailing slash or `/api/v1`. Defaults to `http://localhost:8000`. |
| `NEXT_PUBLIC_ALGORAND_NETWORK` | Web | Set to `testnet` for Pera signing |

The Pera flow uses the browser’s wallet connection. Leave the deployer mnemonic empty and the four contract IDs at zero for this path. See [backend settings](backend/app/core/config.py) and the [wallet client](frontend/src/lib/usePeraWallet.ts) for the exact configuration.

## Database setup

The hosted API uses **Neon PostgreSQL**. FastAPI handles email and password authentication against `public.users`. Neon Auth tables are separate from CipherTrust accounts.

<p align="center">
  <img src="docs/images/database.png" width="810" alt="Organisation, user, consent, proof and certificate relationships" />
</p>

[Diagram source](docs/diagrams/database.mmd)

The [SQLAlchemy models](backend/app/models/user.py) define these foreign keys. A signed consent and its generated proof share a transaction ID within the organisation. The certificate references the proof through `proof_id`.

1. **Local** — Compose provisions PostgreSQL. On startup, the API creates missing tables when `AUTO_CREATE_TABLES=true`.
2. **Hosted** — Choose a Neon branch and database. Initialise an empty schema with a setup role that can create tables, sequences and enum types. Check the five tables before switching to a restricted runtime role.
3. **Runtime** — Grant schema usage, read/write access to the application tables and access to their sequences. Store the TLS connection string in the API project and set `AUTO_CREATE_TABLES=false`.
4. **Verify** — Call `GET /api/v1/health`. A successful response requires a working query against the users table. Creating missing tables does not migrate existing data.

## API reference

**Base URL** · `https://ciphertrust-api.vercel.app/api/v1` · [Swagger UI](https://ciphertrust-api.vercel.app/docs) · [OpenAPI schema](https://ciphertrust-api.vercel.app/openapi.json)

Routes below are relative to `/api/v1`. For protected calls send `Authorization: Bearer <access_token>`. Use IDs returned for your own organisation.

| Area | Method and path | Result |
|---|---|---|
| Health | `GET /health` | Database readiness and network |
| Authentication | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` | Create a session or restore a profile |
| Organisations | `POST /orgs/` · `GET /orgs/` · `GET /orgs/{org_id}` | Create or list accessible organisations |
| Dashboard | `GET /orgs/{org_id}/overview` | Consents, proofs, certificates and signing status in one response |
| Registration | `POST /orgs/{org_id}/wallet-note` · `POST /orgs/{org_id}/register-onchain` | Prepare a wallet note and confirm registration |
| Consents | `GET` or `POST /consent/{org_id}/records` | List or save records |
| Confirmation | `POST /consent/{org_id}/records/{consent_id}/confirm-anchor` | Check a submitted transaction and create evidence |
| Lifecycle | `DELETE /consent/{org_id}/records/{consent_id}` | Revoke consent. The separate `/permanent` route removes a local record. |
| Proofs | `GET /proofs/{org_id}` | List organisation proofs |
| Certificates | `GET /compliance/{org_id}/certificates` | List certificates and their status |
| PDF | `GET /compliance/{org_id}/certificates/{cert_id}/pdf` | Download a PDF |
| Review | `GET /compliance/{org_id}/summary` · `GET /compliance/verify/{txn_id}` | Review an organisation or look up a confirmed transaction |
| Analytics | `GET /analytics/{org_id}/dashboard` | Score, grade, risk flags and activity trend |

### Example requests

**1. Register a local administrator** — In Bash, use a fresh local email and a password of at least eight characters.

```bash
API=http://localhost:8000/api/v1
curl -sS "$API/auth/register" -H 'Content-Type: application/json' \
  -d '{"full_name":"Alex Demo","email":"alex@example.com","password":"local-example-only"}'
```

A successful registration returns HTTP 201 with `access_token`, `token_type`, `user_id`, `role` and `organization`. For an existing account, use `POST /auth/login` with email and password.

**2. Create an organisation** — Copy the token from the response into the local prompt.

```bash
read -rs -p "Access token: " TOKEN
curl -sS "$API/orgs/" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"name":"Willow Labs"}'
```

**3. Save a consent** — Enter the organisation ID returned above. The endpoint accepts multipart form data, including optional `expires_at` and `document` fields.

```bash
read -r -p "Organisation ID: " ORG_ID
curl -sS "$API/consent/$ORG_ID/records" -H "Authorization: Bearer $TOKEN" \
  -F 'user_identifier=sample-001' -F 'consent_type=marketing' \
  -F 'purpose=Send the monthly newsletter'
```

Use the dashboard for Pera approval. An expired session returns **401**, access to another organisation can return **403**, and invalid fields return **422**. A **503** during confirmation can mean that the indexer is still catching up.

---

## Workspace guide

| Workspace | User | Example task |
|---|---|---|
| [Overview](https://ciphertrust.vercel.app/dashboard) | Administrator | Check registration and find the next unsigned record |
| [Consents](https://ciphertrust.vercel.app/dashboard/consent) | Administrator | Record permission for marketing, analytics, data processing or third-party sharing |
| [Proofs](https://ciphertrust.vercel.app/dashboard/proofs) | Administrator | Inspect a proof hash and follow its transaction |
| [Certificates](https://ciphertrust.vercel.app/dashboard/certificates) | Administrator | Download the PDF linked to a proof |
| [Analytics](https://ciphertrust.vercel.app/dashboard/analytics) | Administrator | Check the trend and prioritise risk flags |
| [Regulator portal](https://ciphertrust.vercel.app/regulator) | Regulator or auditor | Review an organisation and search by transaction ID |

## Design system

- **Colour** — Cobalt blue `#204AE2` marks primary actions in light mode. Dark mode uses lighter blue accents against navy surfaces.
- **Typography** — Fluid headings, compact labels and monospace identifiers keep long transaction IDs readable.
- **Motion** — The floating document illustration and loading effects respect reduced-motion preferences.
- **Theme** — The first visit follows the device preference. The sun and moon control saves a browser-local override.

See [studio.css](frontend/src/styles/studio.css), [Tailwind configuration](frontend/tailwind.config.js) and the [brand component](frontend/src/components/ui/Brand.tsx).

## Security and privacy

| Boundary | What to know |
|---|---|
| Accounts | FastAPI hashes passwords and issues expiring JWTs. The browser stores the session token in `sessionStorage`. Public registration creates organisation administrators only. |
| Authorisation | API dependencies check the active user, role and organisation. The dashboard reuses recent data for up to 15 seconds and clears it on writes or session changes. |
| Personal data | The API hashes each subject identifier with its organisation ID. Hashes can still be linkable. Use fictional data and keep sensitive details out of purposes and filenames. |
| Public ledger | TestNet exposes the sender, transaction ID and note. The note includes record identifiers and a digest. Revocation or deletion cannot erase a recorded transaction. |
| Signing | Pera handles approval. The API checks the transaction, sender, recipient, amount and note. Never paste a recovery phrase into the application. |

### What the consent hash covers

The [consent route](backend/app/api/routes/consent.py) hashes the organisation ID, subject hash, consent category and grant timestamp. The purpose, expiry and optional document digest are separate database fields. The transaction alone cannot prove their contents. A reviewer’s [transaction lookup](backend/app/api/routes/compliance.py) checks confirmation and matches visible records.

## Development and testing

Run these from the repository root after installing the native dependencies and activating the backend environment.

```bash
python -m pip install -r backend/requirements-test.txt
(cd backend && python -m pytest -q)
node frontend/tests/pera.mjs
(cd frontend && npx tsc --noEmit && npm run build)
```

The [API suite](backend/tests/test_api.py) uses in-memory SQLite and simulated network responses. It covers role boundaries, account switching, transaction mismatches, evidence generation and revocation. The [offline Pera check](frontend/tests/pera.mjs) uses a temporary account to test encoding and signing. A phone approval and TestNet submission require a separate manual test.

## Deployment

| Project | Root | Configuration |
|---|---|---|
| [Web](https://ciphertrust.vercel.app) | `frontend/` | Next.js on Vercel. Set `NEXT_PUBLIC_API_URL` to the API origin, then rebuild. |
| [API](https://ciphertrust-api.vercel.app/docs) | `backend/` | FastAPI on Vercel in London. Configure database access, a private signing secret and the exact allowed frontend origin. |
| Database | Neon PostgreSQL | Use the intended branch and a restricted runtime login. Keep the URL in the API environment. |

Deploy the API first. Check its [health endpoint](https://ciphertrust-api.vercel.app/api/v1/health), then deploy the frontend and test sign-in, organisation creation and the dashboard. The two Vercel projects deploy independently.

### Contract and circuit work

The [contract sources](contracts/) and [ARC-56 specifications](contracts/arc56/) cover identity, consent, proof verification and certificates. The [Circom circuit](zk-circuits/circuits/consent_compliance.circom) and [proof service](backend/app/services/zk_service.py) are separate development paths. The hosted wallet walkthrough uses TestNet payment notes and requires no contract deployment.

## Roadmap

- [x] Organisation and reviewer workspaces
- [x] Pera signing from different accounts across devices
- [x] Linked proof records, PDF certificates and analytics
- [x] Vercel frontend and API with Neon PostgreSQL
- [ ] Validate the full circuit and verifier path with reproducible test vectors
- [ ] Add automated end-to-end tests for the deployed browser workflow
- [ ] Document a tested backup and restore procedure for hosted data

## Contributing

Open an [issue](https://github.com/Premkumar1845/CipherTrust/issues) with steps to reproduce the problem. For a pull request, describe the affected workflow, include relevant tests and use fictional data in screenshots.

## License

The project identifies its license as MIT. A standalone license file is not included in this checkout.

## Team

<div align="center">

**BlockVeritas** · [CipherTrust contributors](https://github.com/Premkumar1845/CipherTrust/graphs/contributors)

[Live application](https://ciphertrust.vercel.app) · [API documentation](https://ciphertrust-api.vercel.app/docs) · [Back to top](#ciphertrust)

© BlockVeritas · CipherTrust

</div>
