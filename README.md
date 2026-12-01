# BugQuest AI

> **Debug Smarter. Build Skills. Prove Your Progress.**

BugQuest AI is an AI-native production debugging gymnasium and coding assessment platform engineered to bridge the gap between passive coding tutorials and verifiable software engineering mastery. Learners investigate and patch **22+ realistic single-file and multi-file production defects** (plus custom GitHub issues imported via our BYOB AI Secret Sanitizer) inside an isolated Monaco IDE equipped with distributed tracing, visual state graphs, time-travel debugging, chaos mutation testing, bilingual voice-first Socratic AI coaching, and consent-controlled workforce-readiness reports.

---

## Key Highlights

- **Isolated Multi-File Code Judge & Offline Worker Engine**: Built-in multi-provider judge adapter supporting isolated subprocess sandboxes, Piston, Judge0, and a Client-Side Web Worker offline execution fallback (`wasmEngine.ts`) with strict timeouts, memory caps, and confidential hidden boundary test suites.
- **5-Agent Socratic AI Coaching Pipeline & Contextual Hybrid RAG**: FastAPI + Pydantic v2 microservice orchestrating `GuardrailAgent -> DiagnosticASTAgent -> KnowledgeRetrieverAgent (BM25 + 128-d Vector + HyDE + CRAG) -> SocraticCoachAgent -> PedagogicalCriticAgent` across 4 strict pedagogical tiers:
  1. `nudge`: High-level Socratic nudge with zero code leakage.
  2. `direction`: Relevant data structures, invariants, and algorithmic direction.
  3. `debugging_guidance`: Root-cause edge-case and state-defect diagnosis.
  4. `detailed_explanation`: Full post-attempt architectural walkthrough.
- **Bilingual (English & Bangla) Voice-First Coach**: Native Web Speech API voice synthesis and speech recognition (`en-US` & `bn-BD`) synchronized with backend LLM response language.
- **Production Observability & Diagnostics Suite**:
  - **OpenTelemetry APM Trace Waterfall Viewer** (`ApmTraceViewer`)
  - **Interactive Visual Memory & State Topology Graph** (`StateGraphExplorer`)
  - **Time-Travel Step Debugger** (`TimeTravelDebugger`)
  - **Chaos Monkey Adversarial Mutation Engine** (`POST /api/submissions/{id}/chaos-test`)
- **Incident Post-Mortem RCA Studio & BYOB GitHub Importer**: Grade root-cause analysis write-ups across Root Cause Depth, Remediation, and Communication (`/api/v1/post-mortem/grade`), and import real GitHub issues through an AI Secret Sanitizer (`/api/v1/byob/sanitize-import`).
- **Live Collaborative Pair Debugging Interviews**: Real-time interview rooms (`/interviews/BQ-INT-XXXXXX`) with multi-file Monaco editing, live sandbox test execution, and interviewer-authenticated Evaluator Scorecards.
- **Model Context Protocol (MCP) Server**: Dual-transport MCP server (`bugquest-ai-mcp-server v2.0.0`, stdio + HTTP JSON-RPC 2.0 at `/mcp`) exposing 4 tools, 3 resources, and versioned prompts.
- **Keystroke Dynamics Anti-Cheat & Consent-Controlled Readiness Dossiers**: Organic authorship scoring (`is_verified_organic`), empirical skill tracking, Educator & Admin governance portals, live `/docs` architecture whitepaper, and 64-character cryptographically signed shareable reports with instant revocation.

---

## Monorepo Architecture

```
BugQuestAI/
├── frontend/             # React 18, TypeScript (Strict), Vite, Tailwind CSS, Monaco Editor, Three.js
├── backend/              # Laravel 12 REST API, Sanctum Auth, Isolated Sandbox Judge, Educator/Admin Panels
├── ai-service/           # FastAPI, Pydantic v2, 5-Agent Pipeline, Hybrid RAG, MCP Server, Multi-LLM Adapters
├── infrastructure/       # Dockerfiles for backend, ai-service, and frontend (Nginx SPA + API proxy)
├── tests/                # System-level E2E integration verification suites
├── docs/                 # Technical documentation (ARCHITECTURE, DATABASE, API, AI, SECURITY, TESTING, DEPLOYMENT)
├── docker-compose.yml    # Multi-container orchestration (PostgreSQL, Redis, Backend, AI, Frontend)
└── .agents/skills/       # Custom Agent Skills for BugQuest engineering & UI standards
```

---

## Quickstart Guide

### Prerequisites
- **Node.js**: v18+ and `npm`
- **PHP**: 8.2+ with `pdo_mysql` / `pdo_sqlite` and Composer
- **Python**: 3.10+ with `uv` or `pip`
- **Database**: SQLite (default for local quickstart), MySQL 8, or PostgreSQL 15+

### Option A: Local Development

#### 1. Repository Setup
```bash
git clone https://github.com/tafhimul-islam-github/BugQuestAI.git
cd BugQuestAI
cp .env.example .env
```

#### 2. Backend Setup (Laravel 12)
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed
php artisan serve --port=8000
```
*Seeded Demo Accounts (also available via One-Click Demo Login on `/login`):*
- **Learner**: `learner@bugquest.ai` / `password123`
- **Educator**: `educator@bugquest.ai` / `password123`
- **Admin**: `admin@bugquest.ai` / `password123`

#### 3. AI & MCP Service Setup (FastAPI)
```bash
cd ../ai-service
uv venv .venv
source .venv/bin/activate  # On Windows: .\.venv\Scripts\activate
uv pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8001
```
*(Set `AI_PROVIDER=gemini` and `GEMINI_API_KEY=...` in `.env` for live Gemini inference, or `AI_PROVIDER=ollama` for local models; defaults to `fallback_simulated` for offline/zero-key resilience.)*

#### 4. Frontend Setup (React 18 + Vite)
```bash
cd ../frontend
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) (and explore `/docs` for the live technical whitepaper).

### Option B: Docker Compose
```bash
cp .env.example .env
docker compose up --build
```

---

## Automated Test Suites

```bash
# Backend Feature & Unit Tests
cd backend
php artisan test

# AI Coaching, RAG, MCP, RCA & BYOB Unit Tests
cd ../ai-service
pytest tests

# Frontend TypeScript Strict Check & Production Bundle
cd ../frontend
npx tsc --noEmit && npm run build

# Live System E2E Integration Verification
cd ..
python tests/verify_e2e_learner_flow.py
```

---

## Ethical Disclosure & Disclaimers

BugQuest AI is dedicated to transparent, evidence-based skill measurement:
- **No Employment Guarantee**: Scores reflect problem-solving ability on algorithmic and production debugging benchmarks. They do not constitute a guarantee of commercial employment.
- **Judge Is Authority**: The automated code judge is the sole determinant of code correctness; AI coaching feedback is purely advisory.
- **Hidden Tests Confidentiality**: Private test cases and boundary conditions are never transmitted to student browsers or external AI prompts.

---

## License

Proprietary & Confidential. Built for workforce readiness assessment and educational skill acceleration.
