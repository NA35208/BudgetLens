# BudgetLens — Shared Household & Group Expense Management Platform

BudgetLens is a full-stack Fintech SaaS platform for roommates, families, and travel groups to manage shared expenses, calculate deterministic balances, record settlements, and leverage AI for natural-language split suggestions, anomaly detection, and monthly financial digests.

## Architecture

- **`frontend/`**: Next.js 16 (App Router, TypeScript, Tailwind CSS v4, Framer Motion, Recharts, React Hook Form, Zod)
- **`backend/`**: Node.js + Express 5 + TypeScript + MongoDB/Mongoose + JWT + bcryptjs + Zod
- **`ai-service/`**: Python Flask AI Microservice (`POST /ai/suggest-split`, `POST /ai/detect-anomaly`, `POST /ai/monthly-digest`) with OpenAI-compatible LLM support and deterministic rule-based fallbacks.

## Running Locally

### 1. Start Flask AI Service (`http://localhost:5001`)
```bash
cd ai-service
pip install -r requirements.txt
python app.py
```

### 2. Start Express Backend (`http://localhost:5000`)
Configure `backend/.env` (see `backend/.env.example`), then:
```bash
cd backend
npm install
npm run dev
```
> **Note**: In `development`, if `MONGODB_URI` (e.g., MongoDB Atlas) is unreachable due to IP whitelist restrictions, the server logs a warning and falls back to `mongodb-memory-server` automatically, seeding realistic demo data on first start. Set `USE_MEMORY_DB=true` to explicitly force the in-memory database.

### 3. Start Next.js Frontend (`http://localhost:3000`)
```bash
cd frontend
npm install
npm run dev
```

## Demo Credentials (Auto-Seeded)

- **Admin / Group Lead**: `nadia@budgetlens.app` / `BudgetLens2026!`
- **Member**: `karim@budgetlens.app` / `BudgetLens2026!`
- **Member**: `sara@budgetlens.app` / `BudgetLens2026!`
- **Member**: `youssef@budgetlens.app` / `BudgetLens2026!`
- **Member**: `lina@budgetlens.app` / `BudgetLens2026!`
