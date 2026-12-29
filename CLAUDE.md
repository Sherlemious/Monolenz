# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

All commands should be run from the repo root unless noted.

### Root (orchestrates everything via Turbo)

```bash
pnpm dev              # Start all apps in dev mode
pnpm build            # Full build (pulls DB schema, generates Prisma client)
pnpm build:without-db # Build without DB (CI without DB access)
pnpm lint             # Lint all packages
pnpm check-types      # TypeScript check all packages
pnpm format           # Prettier write
pnpm format:check     # Prettier check (used in CI)
pnpm pre-commit       # format + lint + check-types (runs before commits)
```

### API (`apps/api`)

```bash
pnpm dev              # tsx watch src/server.ts
pnpm lint             # eslint src/
pnpm check-types      # tsc --noEmit
pnpm db:generate      # prisma generate
pnpm db:push          # prisma db push
pnpm db:migrate       # prisma migrate deploy
```

### Web (`apps/web`)

```bash
pnpm dev              # next dev --port 3000
pnpm check-types      # tsc --noEmit
pnpm lint             # next lint
```

### Shared Types (`packages/types`)

```bash
pnpm dev              # tsup --watch (must run when editing types used by other packages)
pnpm build            # tsup
```

### Tests

```bash
pnpm --filter api test       # Vitest: services against a real, throwaway Postgres
pnpm --filter web test       # Vitest: web unit tests
pnpm --filter web build && pnpm --filter web test:e2e   # Playwright against the production build
```

API and e2e tests start their own Postgres (`apps/api/tests/database.ts`), or use `TEST_DATABASE_URL` as CI does. They refuse any non-local database: the `.env` files point at production. Browser tests need `pnpm --filter web exec playwright install chromium` once.

## Branch Policy

- `main` is the only long-lived branch (production). Work lands on `main` directly.
- `stage` and `dev` are retired — do not target them.
- CI quality checks run on `main`.

## Architecture

### Monorepo Layout

```
apps/api        — Express.js backend
apps/web        — Next.js 15 frontend (App Router)
packages/types  — Shared TypeScript types + Zod schemas
packages/eslint-config, typescript-config, shared
```

### API (`apps/api/src`)

**Request lifecycle:**
`server.ts` → `app.ts` middleware stack → routes → controller → service → repository → Prisma

**Middleware stack (in order):** Helmet, CORS, compression, Morgan, body parser, rate limiter, `preprocessRequest` (adds `req.pagination`, `req.search`, `req.filters`), `formatResponse` (adds `res.success()`, `res.error()`, `res.paginated()`), routes, 404 handler, `handleErrors`.

**Auth middleware** (`src/middleware/auth.ts`): `authenticate` (requires Bearer JWT signed with `AUTH_SECRET`), `optionalAuth`, `authorize(roles)`, `authorizeOwnership(param)`.

**Route structure:**

```
GET  /health
/api/v1/profiles
  GET  /me                              (authenticate)
  PUT  /me                              (authenticate)
  POST /                                (authenticate)
  GET  /username/:username/availability (public)
  GET  /:identifier/versions/latest     (public)
  POST /me/versions                     (authenticate, batch block update)
```

**Repository pattern:** `src/repositories/base.repository.ts` provides base CRUD. Block repositories follow a factory pattern in `src/repositories/blocks/`. Services in `src/services/` contain domain logic; controllers in `src/controllers/` handle HTTP only.

**Production API:** `/api/v1` is served by `apps/web/lib/server-api/handle-v1.ts` and `handle-workspace.ts`, which call the services exported from `api/core`. Express is for local development only and does not have the newer endpoints (account, billing, sharing, visits, insights, import, cover letters, daily job). Add new endpoints to the Next.js handlers.

**Plans:** `PLAN_LIMITS` in `packages/types`; `billing.service.ts` decides the plan, and AI calls go through `withAiAllowance`. Without Stripe settings everyone has Pro limits. Prices are read from Stripe, never hard-coded.

**DB:** Neon PostgreSQL (project `restless-tooth-10203696`) via Prisma with `@prisma/adapter-pg`. `config/prisma.ts` exports `prisma` as a proxy onto a request-scoped client (`runWithPrisma`) — on Cloudflare Workers a client must not outlive its request. Migrations use `DATABASE_URL_UNPOOLED`. Users, sessions tokens, profiles, and blocks all live in the same database. Versions are immutable — edits always create a new version via the batch update endpoint. `blocks` table deduplicates by `content_hash`.

### Web (`apps/web`)

**Route groups:**

- `(auth)/` — login, signup (no layout chrome)
- `(marketing)/` — landing page
- `(app)/dashboard/` — authenticated app shell

**API client pattern:** All API calls go through the factory `createXxxApi(client: ApiClient)` in `lib/api/`. Components get a client via `useApiClient()` then call the factory inline:

```ts
const client = useApiClient();
const profileApi = useMemo(() => createProfileApi(client), [client]);
```

`useApiClient()` (`lib/hooks/useApiClient.ts`) calls `createBrowserApiClient()` which reads the JWT from the httpOnly session cookie via `/api/auth/session`. For server components, use `lib/api/server.ts`.

**State management:** Zustand + immer in `lib/stores/profile-editor-store.ts`. The store tracks `DraftBlock[]` with statuses `unchanged | created | modified | deleted`. `getChangeset()` returns the diff for the batch update payload. Key selectors: `useSelectedBlock()`, `useVisibleBlocks()`, `useBlocksByCategory()`, `useHasUnsavedChanges()`.

**Legal pages:** `/privacy`, `/terms` and `/imprint` render only when `LEGAL` in `lib/site.ts` is configured. The privacy page describes what the code does: update it when that changes.

**Block editor:** `BlockEditor.tsx` uses sidebar category navigation (never expose "block" terminology to users — use category names). `BlockFormFields.tsx` renders the form for each of the 8 block types.

### Shared Types (`packages/types`)

Import paths:

```ts
import type { Profile, DraftBlock, VersionBlockDetail, BlockType } from '@monolenz/types/entities';
import type { ApiResponse } from '@monolenz/types/api';
import { profileSchemas, blockSchemas } from '@monolenz/types/validation';
```

When editing `packages/types`, run `pnpm dev` there (or `pnpm build`) before the consuming apps will see the changes.

**Block system:** 8 block types (`work_experience`, `education`, `skill`, `project`, `certification`, `language`, `volunteer`, `award`). Each has a typed data interface. `TypedBlockData` is a discriminated union keyed on `block_type`.

### Error Handling

- API: `ApiError` (`lib/api/common.ts`) carries `status`, `statusText`, `method`, `path`. Use `err.is404()` / `err.isClientError()` / `err.isServerError()` for conditional handling.
- Backend: `handleErrors` middleware in `apps/api/src/middleware/request-response.ts` normalises Zod errors, Prisma P2002 (unique) / P2025 (not found), and auth errors into consistent `ApiResponse` shape.

### Deployment

Cloudflare Workers only (no Vercel, no GCP/Docker). `apps/web` builds with `@opennextjs/cloudflare` (`pnpm --filter web deploy`, config in `apps/web/wrangler.jsonc`); DB via the `HYPERDRIVE` binding. All `/api/v1` traffic, including server-side calls from pages/actions, goes through `lib/server-api/dispatch.ts` (`serverFetch` runs them in-process — never self-fetch over HTTP). The Worker entry is `apps/web/worker.mjs`, which adds the daily cron job. OpenNext bundles every `.env*` file, so runtime secrets go in `wrangler secret put`; `build:worker` enforces this.

## Key Conventions

- **No `del` method** — `ApiClient` uses `delete` (renamed from `del`).
- **Versioning is immutable** — never mutate a version; always create a new one via `POST /api/v1/profiles/me/versions`.
- **Auth** — email/password against Neon `users`; JWT cookie `ml_session`; API verifies with `AUTH_SECRET`.
- **Rate limits** — `consumeRateLimit(name, subject)` with limits in `RATE_LIMITS` (`services/infrastructure/rate-limiter.ts`). Counters live in Postgres because Workers isolates share no memory.
- **Styling** — Tailwind v4 + shadcn/ui components (`Button`, `Card`, `Input`, `Label`, `Badge` etc. from `@/components/ui/`).
- **Path alias** — `@/` maps to `apps/web/` root.
