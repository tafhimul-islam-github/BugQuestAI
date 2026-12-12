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

### Google and GitHub sign-in

The login and registration pages support OAuth sign-in. New social accounts are created as learners. A provider identity is linked to an existing account only when the provider supplies a verified matching email. Password login remains available.

Each clone or deployment must use OAuth credentials owned by its operator. The repository intentionally contains no shared client secrets; OAuth will remain unavailable until each provider is configured.

#### Local development

1. Create OAuth credentials in Google Cloud Console and GitHub Developer Settings. Register these callback URLs:
   - Google: `http://localhost:8000/api/auth/google/callback`
   - GitHub: `http://localhost:8000/api/auth/github/callback`
2. Put the client IDs and secrets in `backend/.env` (never in frontend variables or source control):
   ```dotenv
   FRONTEND_URL=http://localhost:5173
   GOOGLE_CLIENT_ID=your-google-client-id
   GOOGLE_CLIENT_SECRET=your-google-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback
   GITHUB_CLIENT_ID=your-github-client-id
   GITHUB_CLIENT_SECRET=your-github-client-secret
   GITHUB_REDIRECT_URI=http://localhost:8000/api/auth/github/callback
   ```
   GitHub OAuth requests the `read:user` and `user:email` scopes so it can use a verified email address.
3. Run database migrations and clear cached Laravel configuration:
   ```bash
   cd backend
   php artisan migrate
   php artisan config:clear
   ```
4. Open the frontend at `http://localhost:5173`. Keep the hostname consistent across the frontend and callback URLs (`localhost` vs `127.0.0.1`), because OAuth state is validated using the backend session cookie.

#### Production deployment

Use your deployment's HTTPS application URL consistently. With the recommended same-origin deployment (frontend served at the domain and `/api` reverse-proxied to Laravel), configure the provider callback URLs and backend `backend/.env` like this:

```dotenv
APP_URL=https://app.example.com
FRONTEND_URL=https://app.example.com
GOOGLE_REDIRECT_URI=https://app.example.com/api/auth/google/callback
GITHUB_REDIRECT_URI=https://app.example.com/api/auth/github/callback
```

Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET` from OAuth applications owned by the deployment operator. Register each exact HTTPS callback URL in the corresponding provider console, keep all secrets server-side, then run `php artisan migrate --force` and `php artisan config:cache` in the backend deployment. Local and production callback URLs can coexist in a provider application only if that provider's console explicitly lists both; the URL sent by the app must exactly match one of them.

The OAuth code is environment-configured, so another person can clone the repository, install dependencies, create their own provider applications, and configure their own `.env`. The same-origin `/api` proxy must be available in production, as it is in the Vite development server.

Provider links are stored in the separate `social_accounts` table, and provider access tokens are not saved. The OAuth change is kept on its own Git branch so it can be removed with `git revert <oauth-commit>` or by returning to the previous branch. Before rolling back the database migration, decide how to handle social-only accounts: those accounts have generated passwords and will need a password recovery or migration plan to retain access.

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
