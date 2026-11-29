# Interview Shala

Mobile-first interview preparation, with a role-specific roadmap and a voice-practice workflow under active development.

## Current V1 status

The repository currently contains:
- A React + Vite frontend with Clerk sign-in and an authenticated preparation-plan entry point.
- A FastAPI backend with Clerk JWT verification, candidate user records, authenticated project ownership, preparation plans, practice-session records and LiveKit token issuance.
- A separate LiveKit Agents worker using Deepgram STT, OpenRouter-compatible LLM inference, Cartesia TTS, and Silero VAD. The worker receives the selected preparation round's focus topics and question target, uses them to guide contextual follow-ups and difficulty, and persists final transcript turns through private, shared-secret-authenticated API endpoints.
- An authenticated frontend voice room with server-issued LiveKit participant tokens, microphone controls, remote interviewer audio playback, session timer, and explicit session completion.
- PostgreSQL models and Alembic migrations, including normalized knowledge concepts, project knowledge maps, candidate skill profiles, ordered transcript segments, and evidence records.
- A rule-based preparation planner with optional LLM enhancement.
- Authenticated transcript segment persistence and retrieval for owned practice sessions, with sequence ordering and retry-safe writes.

**Important:** the worker implementation is now present in `apps/worker`, but it must be deployed and configured with LiveKit, Deepgram, Cartesia, OpenRouter, and the matching API worker secret before live interviews can run. The authenticated preparation dashboard can now create a practice session, request a participant token, and join a LiveKit voice room. External provider credentials and worker deployment are still required for a working interviewer conversation. Completed sessions run a server-side, evidence-grounded transcript evaluator when OpenRouter is configured. Only exact quotes from final LiveKit worker candidate segments can support an assessment; sessions without verifiable evidence are saved without a score. Browser-supplied transcript segments are unverified source material and do not count as evidence.

## Requirements

- Node.js 20+
- pnpm 10+
- Python 3.12+
- PostgreSQL 14+

## Local development

### 1. Backend

```bash
cd apps/api
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
# Set DATABASE_URL, CLERK_SECRET_KEY and CLERK_JWKS_URL
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Health: http://localhost:8000/api/v1/health  
API docs: http://localhost:8000/docs

### 2. Frontend (second terminal)

```bash
pnpm install
pnpm dev:web
```

Open http://localhost:5173. Vite loads frontend environment variables from the repository root and proxies `/api` to the local API. Set `VITE_CLERK_PUBLISHABLE_KEY` in the root `.env`. Alternatively set `VITE_API_URL` to the API origin.

### 3. Root scripts

- `pnpm dev:web` — frontend.
- `pnpm dev:api` — backend (requires the API virtual environment and dependencies).
- `pnpm build` — frontend production build.
- `pnpm lint` — frontend lint.
- `pnpm typecheck` — frontend TypeScript check.

Run the frontend and backend in separate terminals.

## Environment

See [root .env.example](.env.example) and [API .env.example](apps/api/.env.example). Never commit real credentials. The anonymous session token is currently persisted by the frontend store; use only a strong production secret and treat browser storage as bearer credentials. Moving this to secure HttpOnly cookies remains a production-hardening task.

## Candidate intelligence data foundation

The database separates reusable knowledge concepts from project-specific requirements and candidate-specific skill state. Skill proficiency and confidence remain nullable until trusted evidence exists. Transcript segments are ordered per session and evidence records can reference their source segment, session, project, and concept. Candidate-facing transcript ingestion and private LiveKit worker ingestion are separate paths: candidate-supplied segments are labelled `client_supplied`, while authenticated worker segments are labelled `livekit`. Only final candidate segments from the trusted worker path can support post-session scores and skill assessments. Each assessment observation must cite an exact quote from its source segment; client-supplied text is excluded.

## LiveKit worker

The worker is a separate Python service. See [apps/worker/README.md](apps/worker/README.md) and [apps/worker/.env.example](apps/worker/.env.example). Configure `WORKER_SHARED_SECRET` in both `apps/api/.env` and the worker's environment with the same long random value. Never expose it to the browser.

Local worker setup:

```powershell
cd apps/worker
python -m venv .venv
.venv\\Scripts\\Activate.ps1
pip install -e ".[dev]"
Copy-Item .env.example .env
# Fill LiveKit, Deepgram, Cartesia, OpenRouter and worker API settings.
python -m src.agent dev
```

The worker expects API-generated room names in the form `interview-shala-{session-uuid}`. It loads project and selected preparation-round context from the private API, starts a single interviewer agent, and persists final STT/assistant turns. The transcript writer and API client stay alive until the LiveKit job shutdown callback, where queued turns are drained. Per-turn transcription, end-of-turn, LLM first-token, TTS first-audio, and end-to-end latency values are logged when the SDK provides them. A successful CI build does not verify external provider credentials, LiveKit Cloud dispatch, or real microphone/audio quality; perform an end-to-end test after deployment.

## Private evaluation export

An authenticated owner can export a completed practice session for local evaluation:

`GET /api/v1/sessions/{session_id}/evaluation-export`

The response includes transcript segment IDs, sequence numbers, speaker, finality, and source provenance, plus the saved assessment. It does not include credentials or profile details. The endpoint enforces normal session ownership and rejects sessions that are not completed. Treat exports as sensitive candidate data: keep them local, do not commit them to Git, and obtain consent before using real interview transcripts in experiments.

## Database

```bash
cd apps/api
alembic upgrade head
```

Use a direct PostgreSQL connection for migrations if your hosted provider separates pooled runtime and direct migration URLs.

## Tests

```bash
cd apps/api
pip install -e ".[dev]"
pytest
ruff check app tests
```

From the root:

```bash
pnpm install
pnpm typecheck
pnpm lint
pnpm build
```

## Authentication

- Frontend: set `VITE_CLERK_PUBLISHABLE_KEY` in the repository-root `.env`.
- Backend: set `CLERK_SECRET_KEY` and `CLERK_JWKS_URL` in `apps/api/.env`.
- Authenticated API requests use a Clerk session JWT in the `Authorization: Bearer` header.
- `GET /api/v1/auth/me` provisions or returns the internal candidate profile for the verified Clerk user.
- Candidate data endpoints require Clerk authentication. The legacy anonymous session and migration endpoints remain only to support migration of existing anonymous preparation data.

## Deployment notes

- Deploy `apps/api` as a Python 3.12 service using its Dockerfile.
- Deploy `apps/web` as a Vite static site.
- Configure the frontend API origin and backend CORS allowlist.
- Run Alembic migrations before routing traffic.
- Configure Clerk, LiveKit, worker shared secret, Deepgram, Cartesia, and OpenRouter credentials only in the deployment secret manager.
- Deploy `apps/worker` as a separate long-running Python service. The worker must be able to reach the API's private worker endpoints.
- A deployed API and LiveKit token endpoint do not imply that the AI interviewer worker is deployed.
