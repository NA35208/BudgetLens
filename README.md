# BudgetLens — Shared Household & Group Expense Splitter

BudgetLens is a full-stack shared expense tracking and group settlement platform designed for roommates, families, and travel groups to log shared bills, compute deterministic balances, record settlements, and leverage schema-validated AI workflows for natural-language split suggestions, unusual-charge alerts, and monthly spend digests.

> **Educational Prototype Notice**: BudgetLens organizes shared expense records and deterministic balances for educational demonstration purposes. It does not execute real bank transfers, hold funds, or replace certified financial/accounting software.

## Objectives

1. **Simplify shared expense & balance tracking**: Log bills with equal, percentage, exact, custom, or excluded-member splits and view real-time simplified transfers.
2. **Automate split suggestions & monthly digests**: Use AI to propose structured splits from plain-language notes and summarize monthly group spending.
3. **Spot unusual charges early**: Detect potential duplicates, amount outliers, category spikes, and split inconsistencies with 3-tier review alerts (`info`, `watch`, `review_needed`).
4. **Keep settlement history transparent**: Track `pending`, `completed`, and `cancelled` repayments with payment methods and immutable audit logs.

## Architecture

| Component | Technology | Responsibility |
| :--- | :--- | :--- |
| **`frontend/`** | Next.js 16 (App Router, TypeScript, Tailwind CSS v4, Recharts, React Hook Form, Zod) | Group & Member Portal (`/dashboard`, `/groups`, `/expenses`, `/balances`, `/settlements`, `/alerts`, `/digest`, `/notifications`, `/settings`) and Admin Console (`/admin`). |
| **`backend/`** | Node.js + Express 5 + TypeScript + Mongoose + JWT + bcryptjs + Zod | Source of truth for authentication, RBAC (`admin`, `member`, `viewer`), group authorization, deterministic cent-level balance math, settlements, notifications, and audit logs. |
| **`ai-service/`** | Python + Flask + Pydantic/Requests | AI microservice exposing `POST /ai/suggest-split`, `POST /ai/detect-anomaly`, and `POST /ai/monthly-digest` with OpenAI-compatible LLM integration and deterministic rule-based fallbacks. |
| **Database** | MongoDB (MongoDB Atlas in production, `mongodb-memory-server` fallback in development/test) | Stores users, groups, expenses with share breakdowns, settlements, alerts, monthly digests, notifications, and audit logs. |

### Database Choice

BudgetLens uses **MongoDB** with Mongoose schemas because shared expense documents naturally embed structured per-participant share breakdowns (`shares[]`, `excludedMembers[]`), flexible group category lists, and rich monthly digest snapshots (`categoryBreakdown[]`, `topContributors[]`, `outstandingBalances[]`, `unusualExpenses[]`), while preserving indexed relational references across `Group`, `Expense`, `Settlement`, `Alert`, `Notification`, and `AuditLog`.

## Roles & Authorization

- **Platform Admin / Group Owner (`admin`)**: Configures group default split rules, categories, and lifecycle status (`active`, `paused`, `archived`), manages group members and roles, reviews all group activity, and inspects audit logs.
- **Member / Organizer (`member`)**: Creates/joins groups, logs and updates shared expenses, accepts/adjusts AI split suggestions, reviews unusual-charge alerts, and records/confirms settlements.
- **Viewer / Limited Member (`viewer`)**: Can view shared expenses, balances, alerts, digests, and settlement history; log expenses they paid; confirm pending settlements involving themselves; and update their own profile and notification preferences. Viewers cannot edit or delete expenses, review alerts, or create or cancel settlements.

All group membership and role checks are enforced on Express backend routes as well as frontend views.

## Environment Variables

### `backend/.env` (see `backend/.env.example`)

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | No | `development`, `production`, or `test` (default: `development`) |
| `PORT` | No | API server port (default: `5000`) |
| `MONGODB_URI` | Yes | MongoDB connection URI (e.g. MongoDB Atlas SRV string) |
| `JWT_SECRET` | Yes | Signing secret for JWTs (minimum 32 characters) |
| `JWT_EXPIRES_IN` | No | JWT expiration duration (default: `1d`) |
| `FRONTEND_URL` | No | Comma-separated allowed CORS origins (default: `http://localhost:3000`) |
| `AI_SERVICE_URL` | No | Base URL of the Flask AI service (default: `http://localhost:5001`) |
| `USE_MEMORY_DB` | No | Set `true` to use in-memory MongoDB with auto-seeded demo data |

### `ai-service/.env` (see `ai-service/.env.example`)

| Variable | Required | Description |
| :--- | :--- | :--- |
| `FLASK_ENV` | No | Set `development` for Flask debug mode |
| `PORT` | No | Flask server port (default: `5001`) |
| `LLM_API_KEY` | No | Optional OpenAI-compatible API key (falls back to deterministic NLP/statistics if omitted) |
| `LLM_BASE_URL` | No | OpenAI-compatible base URL (default: `https://api.openai.com/v1`) |
| `LLM_MODEL` | No | Model identifier (default: `gpt-4o-mini`) |

### `frontend/.env.local` (see `frontend/.env.example`)

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Yes | Base URL of the Express API including `/api/v1` (default: `http://localhost:5000/api/v1`) |

## Running Locally

### 1. Start Flask AI Service (`http://localhost:5001`)
```bash
cd ai-service
pip install -r requirements.txt
cp .env.example .env
python app.py
```

### 2. Start Express Backend (`http://localhost:5000`)
```bash
cd backend
npm install
cp .env.example .env
npm run dev
```
> In `development`, if `MONGODB_URI` is unreachable, the backend logs a warning and falls back to `mongodb-memory-server` automatically, seeding synthetic demo data on first boot. Set `USE_MEMORY_DB=true` to force the in-memory database.

### 3. Start Next.js Frontend (`http://localhost:3000`)
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

## AI Service Integration & Reliability

1. **Split Rule Suggestions (`POST /api/v1/ai/suggest-split` -> Flask `POST /ai/suggest-split`)**: Parses natural-language notes (e.g., `"450 MAD groceries for dinner with Karim, Sara was absent"`), validates the JSON response with Zod (`aiSuggestSplitResponseSchema`), and computes exact minor-unit shares via `calculateExpenseShares()`. Users must explicitly accept or adjust before saving.
2. **Unusual-Charge Detection (Flask `POST /ai/detect-anomaly`)**: Runs automatically when expenses are created or updated, checking for duplicates within 48h, statistical outliers, category spikes, flagged note keywords, and split inconsistencies.
3. **Monthly Group Spend Digests (`GET/POST /api/v1/digests` -> Flask `POST /ai/monthly-digest`)**: Aggregates monthly totals, month-over-month deltas, category breakdowns, top contributors, and open balances deterministically in Express before requesting structured insights/recommendations from Flask.
4. **Graceful Degradation**: If the Flask service or upstream LLM is slow, offline, or returns invalid JSON, Express seamlessly uses deterministic fallbacks so expense logging and settlements continue uninterrupted.

## Running Tests

### Backend Tests (Access Control, Balance Math, AI Integration)
```bash
cd backend
npm test
```

### AI Service Tests
```bash
cd ai-service
python -m unittest discover -s tests -p "test_*.py" -v
```

### Static Checks
```bash
cd backend && npx tsc --noEmit
cd frontend && npx tsc --noEmit && npm run lint
```

## Deployment Steps

1. **Database (MongoDB Atlas)**: Create a free M0 cluster, configure a database user, allow network access (`0.0.0.0/0` for serverless hosting), and copy the SRV URI into `MONGODB_URI`.
2. **Flask AI Service (Vercel or Railway)**: Deploy `ai-service/` with `PORT`, optional `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL`. Verify `GET /health`.
3. **Express Backend (Vercel or Railway)**: Build (`npm run build`) and deploy `backend/` with `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `FRONTEND_URL`, `AI_SERVICE_URL`, and `USE_MEMORY_DB=false`. Verify `GET /api/v1/health`.
4. **Next.js Frontend (Vercel or Railway)**: Deploy `frontend/` with `NEXT_PUBLIC_API_URL` pointing to `<backend-url>/api/v1`.

## Demo Credentials (Auto-Seeded Synthetic Data)

- **Admin / Group Owner**: `nadia@budgetlens.app` / `BudgetLens2026!`
- **Member**: `karim@budgetlens.app` / `BudgetLens2026!`
- **Member**: `sara@budgetlens.app` / `BudgetLens2026!`
- **Member**: `youssef@budgetlens.app` / `BudgetLens2026!`
- **Member**: `lina@budgetlens.app` / `BudgetLens2026!`
