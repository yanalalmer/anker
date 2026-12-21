# Fidacta ai — Compliance & Claim Review Workbench

An integrated, human-in-the-loop **agentic review workbench** for European regulated compliance workflows. Rather than a passive chatbot sidebar, the AI agent runs typed, Zod-validated tools directly inside a split-pane dossier review workspace: surfacing inline pending diffs, grounding every claim in clickable verbatim source quotes, and logging every AI proposal and human decision in an immutable append-only audit trail.

**Core invariant:** The AI agent **never** silently mutates finalized state or overwrites form values.

---

## Quick Start

```bash
pnpm install
cp .env.example .env.local   # Add your OPENROUTER_API_KEY
pnpm dev
```

Open `http://localhost:3000`.

### Server-Side Model & Endpoint Configuration (Zero Vendor Lock-In)

All LLM configuration lives in `.env.local` (never prefixed with `VITE_`, so secrets never enter the client bundle) and is validated via Zod in [`src/core/ai/config.ts`](src/core/ai/config.ts):

```env
# Required: server-side API key for OpenRouter or compatible gateway.
OPENROUTER_API_KEY=your_openrouter_api_key_here

# Swap models purely via env — zero hardcoded model names in app code.
OPENROUTER_MODEL=openai/gpt-4o-mini

# Point to OpenRouter or any sovereign EU OpenAI-compatible inference gateway.
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1

AI_TEMPERATURE=0.1
```

Only safe public runtime metadata (`model`, `baseUrlHost`, `configured`) is exposed via `GET /api/ai/runtime` so the UI visibly records which configured model produced each proposal without ever leaking credentials.

### Verification & Quality Commands

```bash
pnpm check           # Biome + Ultracite lint & format verification
pnpm format          # Auto-format with Ultracite/Biome
pnpm typecheck       # Strict TypeScript check (tsc --noEmit)
pnpm test:coverage   # Vitest + React Testing Library + v8 coverage
pnpm build           # Production client + server build
```

---

## Architecture

Generic, reusable agent infrastructure is separated cleanly from the compliance domain:

```text
src/
├── core/
│   ├── ai/
│   │   ├── config.ts          # Zod-validated server env loader & safe public metadata
│   │   ├── tools.ts           # Strict Zod contracts & TanStack AI tool definitions
│   │   ├── types.ts           # AgentProvider contract & streaming event union
│   │   ├── provider.ts        # Isolated @tanstack/ai + @tanstack/ai-openrouter adapter
│   │   ├── orchestrator.ts    # Zod re-validation, model tagging & UUID run tracking
│   │   ├── security.ts        # Sliding-window rate limiter, 64 KiB body cap & optional bearer auth
│   │   └── client.ts          # Client-side NDJSON stream consumer (zero LLM SDK imports)
│   ├── audit/
│   │   ├── actions.ts         # Typed review action union
│   │   ├── types.ts           # Immutable audit entries, proposals, discrepancies, provenance
│   │   ├── guardrail.ts       # Finalization guardrail computation
│   │   ├── handlers/          # Focused reducers (proposals, discrepancies, drafts, finalization)
│   │   └── reducer.ts         # Thin top-level state machine dispatcher
│   └── grounding/
│       └── highlight.ts       # Exact + whitespace-normalized source quote matcher
├── domain/
│   └── dossiers/              # Compliance schemas, 7 pre-seeded dossiers (DOS-2026-0142..0176), local repo & Query hooks
├── features/
│   ├── queue/                 # TanStack Table v9 queue with URL-synced filters & AI triage badges
│   └── workspace/             # Split-pane workbench (Evidence Viewer, TanStack Form, Agent Panel)
└── routes/                    # TanStack Start UI routes & server API routes (/api/ai/*)
```

### Key Design Decisions

1. **Zero Vendor Lock-In:** All `@tanstack/ai` and `@tanstack/ai-openrouter` calls are isolated inside `src/core/ai/provider.ts` behind the `AgentProvider` interface. Switching models or pointing to a sovereign EU OpenAI-compatible gateway requires only updating `.env.local`.
2. **Human-in-the-Loop State Machine:** `reviewStateReducer` enforces immutability and guarantees `APPLY_AI_PROPOSAL` never mutates `state.fields`. Only explicit human actions (`APPROVE_PROPOSAL`, `EDIT_PROPOSAL`, `MANUAL_EDIT_FIELD`) update committed values and mark fields `Human Verified`.
3. **Finalization Guardrail:** `computeFinalizationGuardrail` blocks dossier finalization (both in the UI and inside the reducer) until all pending AI field proposals and open high-severity discrepancies are explicitly resolved.
4. **Source Grounding:** Every discrepancy and proposal carries a required non-empty `sourceQuote` and `sourceDocumentId`. Clicking any finding switches to and highlights the exact substring in the Evidence Pane, with a safe non-crashing fallback when a quote cannot be matched verbatim.
5. **Typed Agent Tools:** All agent outputs are strictly validated via Zod (`flag_discrepancy`, `propose_field_update`, `draft_follow_up`), both at tool definition time and again inside `orchestrator.ts` before streaming to the client.
6. **Endpoint Hardening:** `POST /api/ai/analyze` enforces an in-memory sliding-window rate limiter (`20 req / 60s` per client IP with `X-RateLimit-*` and `Retry-After` headers), a strict `64 KiB` streaming payload byte cap (`413 Payload Too Large`), bounded Zod document/field limits, and optional constant-time bearer token auth (`AI_API_TOKEN`).
7. **Quality Guardrails:** Strict TypeScript (`strict`, `noUncheckedIndexedAccess`, zero `any`), Biome + Ultracite preset with Lefthook pre-commit verification, and high-signal Vitest + React Testing Library tests excluding generated Shadcn UI primitives (`src/components/ui/**`).

---

## Trade-offs & Production Hardening Roadmap

Given the 3–4 hour timebox, the following conscious trade-offs were made:

- **Persistence:** Uses in-memory + `localStorage` with a `Reset Dossiers` action. _Next:_ PostgreSQL with append-only audit tables and server-side optimistic concurrency (`ETag` / version checks).
- **Theme Tokens:** Uses a light monochrome OKLCH token palette in `src/styles/app.css` with restrained semantic accents reserved strictly for agentic state (`AI Proposed`, `Human Verified`, `High Severity`).
- **Auth & RBAC:** Single reviewer identity (`Compliance Reviewer`). _Next:_ SSO/OIDC authentication, four-eyes approval policy for high-value invoices, and tenant-scoped policy repositories.
- **Protocol & E2E Hardening:** Uses newline-delimited JSON (`application/x-ndjson`) streaming from TanStack Start server routes. _Next:_ Full AG-UI / MCP connector integration, server-side quote verification retries, and Playwright E2E regression tests in CI.
