# MONOLENZ

**Write once. Publish everywhere.** One source of truth for your professional identity.

Monolenz is an open-source profile builder for job seekers: keep one structured professional profile, publish it at `/{username}`, and turn it into tailored resumes and cover letters.

## What works today

- **Account**: email signup and login, email confirmation, password reset, change of password and email, sign out everywhere, download of all data, account deletion
- **Profile**: 8 types of entries (work, education, skills, projects, certifications, languages, volunteer, awards), hidden entries, themes, full version history with preview and restore
- **Import**: PDF, Word, text (needs AI) or JSON Resume (does not), always reviewed before saving; export as JSON Resume
- **Resumes**: four templates, server-side PDF, summary, keyword check against a job post, public share links that can be turned off
- **AI** (optional): resume tailoring, cover letter drafts, resume import
- **Cover letters**: written by hand or drafted, exported as PDF with the resume's header
- **Applications**: tracker linked to resumes, follow-up dates with email reminders, CSV export
- **Insights**: visits to the public page and shared resumes, without cookies
- **Plans** (optional): Free and Pro through Stripe. Until Stripe is configured, everyone has the Pro limits.

Limits per plan are `PLAN_LIMITS` in `packages/types/src/entities/billing.ts`; prices are read from Stripe.

## Known limits

- Resume PDFs cover Latin, Cyrillic, Greek and Arabic letters. Hebrew, Chinese, Japanese, Korean, Thai and Indic scripts are missing. The page layout is always left to right and section headings are in English.
- Scanned PDFs cannot be imported, because there is no text recognition.
- Accounts, billing, sharing, insights, import and cover letters exist only in the Next.js API (`apps/web/lib/server-api`), not in the local Express server.
- Not built: sign-in with Google and the like, several public pages, custom domains.

## Tech Stack

- **Frontend**: Next.js 15, React 19, TypeScript on Cloudflare Workers via OpenNext (the Worker also serves `/api/v1`)
- **Backend**: Express.js, TypeScript (local development)
- **Database**: Neon PostgreSQL with Prisma ORM
- **Authentication**: Email/password + JWT (own `users` table)
- **Styling**: Tailwind CSS v4, shadcn/ui
- **Package Manager**: pnpm
- **Monorepo**: Turborepo

## Project Structure

```text
monolenz/
├── apps/
│   ├── web/                    # Next.js frontend application
│   │   ├── app/               # App router pages and layouts
│   │   ├── public/            # Static assets
│   │   └── package.json
│   └── api/                   # Express.js backend API
│       ├── src/
│       │   ├── config/        # Configuration
│       │   ├── controllers/   # HTTP request/response handling
│       │   ├── database/      # Database Schema
│       │   ├── middleware/    # Express middleware
│       │   ├── repositories/  # Data access layer
│       │   ├── routes/        # HTTP route definitions
│       │   ├── services/      # Business logic layer
│       │   │   ├── domain/    # Internal business logic
│       │   │   ├── external/  # Third-party integrations
│       │   │   ├── infrastructure/ # Technical services
│       │   │   └── shared/    # Cross-cutting concerns
│       │   └── types/         # TypeScript type definitions
│       │   ├── utils/         # Helper utilities
│       ├── prisma/
│       │   ├── migrations/    # Database migrations
│       │   └── seed/          # Database seeding
│       ├── tests/             # Vitest, against a throwaway Postgres
│       └── package.json
├── packages/
│   ├── eslint-config/         # Shared ESLint configurations
│   ├── typescript-config/     # Shared TypeScript configurations
│   ├── types/                 # Shared TypeScript types and interfaces
│   ├── resume-pdf/            # Resume and cover letter PDFs (@react-pdf)
│   └── shared/                # Shared utilities and configurations
├── tools/                     # Build tools and scripts
├── docs/                      # Documentation
├── turbo.json                 # Turborepo configuration
├── pnpm-workspace.yaml        # pnpm workspace configuration
└── package.json               # Root package.json
```

## Prerequisites

- **Node.js**: >=18.0.0
- **pnpm**: >=9.0.0
- **PostgreSQL**: >=14.0
- **Git**

## Local setup

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

The database is Neon project `restless-tooth-10203696` (see `.neon` / `neon.ts`). `neon env pull` writes `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct, used by Prisma Migrate) to `.env.local`; copy them into `apps/api/.env` and `apps/web/.env.local`, along with a shared `AUTH_SECRET` (32+ characters). Leave `NEXT_PUBLIC_API_URL` empty to use Next.js `/api/v1` against Neon, or set `http://localhost:4000` to use local Express. Optional: `RESEND_API_KEY` for password-reset emails.

```bash
pnpm --filter api db:generate
pnpm --filter api db:migrate   # prisma migrate deploy (direct URL)
pnpm --filter api db:seed      # link platforms
pnpm --filter @monolenz/types build
pnpm dev
```

- Web: [http://localhost:3000](http://localhost:3000)
- Public demo: [https://monolenz.sherlemious.com](https://monolenz.sherlemious.com)
- API: [http://localhost:4000](http://localhost:4000)

## Deployment (Cloudflare Workers)

`apps/web` is built with [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare) and deployed as the `monolenz` Worker (`apps/web/wrangler.jsonc`). Postgres is reached through the `HYPERDRIVE` binding (Cloudflare Hyperdrive in front of Neon) with `pg` + `@prisma/adapter-pg`, and a Prisma client is created per request.

- **CI:** `.github/workflows/deploy-cloudflare.yml` runs the database migrations and then deploys, on every push to `main`. It needs the repo secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and the `NEXT_PUBLIC_*` variables.
- **Runtime secrets** live on the Worker: `pnpm --filter web exec wrangler secret put AUTH_SECRET`. The others are listed under [Going live](#going-live).
- **Never put secrets in `.env*` files for a Worker build** — OpenNext embeds every `.env*` file in the bundle. `pnpm build:worker` refuses to run while it finds any; deploy from CI or move local env files aside.
- **Windows:** the build needs symlinks — use `apps/web/scripts/docker-build.sh` (Docker; usage in its header), WSL, or CI.
- Local Worker run: `cp apps/web/.dev.vars.example apps/web/.dev.vars`, set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`, then `pnpm --filter web preview`.

### Going live

Everything below is optional for running the app, and each feature stays hidden until it is configured. To sell it you need all of it.

| What                                                  | Worker secret (`wrangler secret put`)                                                                                                   | Without it                                                                |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Email ([Resend](https://resend.com), verified domain) | `RESEND_API_KEY`, `AUTH_FROM_EMAIL`                                                                                                     | No password reset, confirmation or reminders                              |
| AI (OpenAI-compatible)                                | `AI_API_KEY`, optional `AI_BASE_URL`, `AI_MODEL`                                                                                        | No tailoring, drafts, or PDF and Word import                              |
| Payments                                              | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY` and/or `STRIPE_PRICE_YEARLY`, optional `STRIPE_AUTOMATIC_TAX=true` | Everyone has Pro limits                                                   |
| Daily job (cron in `wrangler.jsonc`)                  | `CRON_SECRET` (any long random text)                                                                                                    | No reminders; old visits are not deleted, which the privacy page promises |

Public settings are **build** variables (GitHub repository variables), because they end up in the pages:

- `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_LEGAL_ADDRESS`: shown to visitors. `/privacy`, `/terms` and `/imprint` exist only when all three are set. **The texts are drafts: have them reviewed by a lawyer before you charge anyone.**
- `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`: optional analytics, without cookies.

Stripe setup:

1. Create a product with a monthly and/or yearly recurring price, and turn on the customer portal (cancelling, invoices, payment methods).
2. Add a webhook to `https://YOUR_DOMAIN/api/v1/billing/webhook` with the events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`.
3. Try it with test keys first: subscribe, cancel in the portal, delete an account that has a subscription.
4. Selling to consumers in the EU means charging their country's VAT: use Stripe Tax and register, or sell through a merchant of record instead.

Commands from the repo root:

```bash
pnpm lint
pnpm check-types
pnpm format
pnpm build
```

## Architecture

### Block-Based Versioning

Monolenz uses a **block-based versioning system** inspired by Git, where professional information is stored as immutable content blocks. This enables:

- **Complete version history** of profile changes
- **Structural sharing** for storage efficiency
- **Point-in-time reconstruction** of any profile version
- **Content deduplication** across users

### Data Flow

1. **Profile Data** → Immutable blocks in PostgreSQL
2. **Versions** → Snapshots referencing specific blocks
3. **Resumes/Portfolios** → Compositions of versioned blocks
4. **Export** → HTML generation → PDF conversion (resumes) or static site (portfolios)

### Authentication

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                               ARCHITECTURE                                  │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────┐                    ┌─────────────────┐
│   Next.js App   │     Prisma         │  Neon Postgres  │
│ • Login/Signup  │───────────────────►│ • users         │
│ • Session cookie│                    │ • profiles      │
│ • /api/v1 routes│                    │ • versions      │
│ • Route Guards  │                    │ • blocks        │
└─────────────────┘                    └─────────────────┘

Local optional: set NEXT_PUBLIC_API_URL=http://localhost:4000 to use Express
instead of the Next.js /api/v1 route handlers.
```

## Versioning and Blocks (Profile Pages)

This system models profile content as immutable blocks and versioned snapshots.

- Blocks are immutable content blobs, deduplicated by `content_hash`.
- A `version` is a snapshot of a profile at a point in time.
- The `version_blocks` junction ties blocks to a version and stores lineage plus presentation details.
- Block schemas are managed centrally via `block_types` and `block_properties`.

### Data model overview

```mermaid
classDiagram
  class profiles {
    +string id
    +string username
  }
  class versions {
    +int id
    +string profile_id
    +int parent_version_id
    +string metadata
    +datetime created_at
  }
  class version_blocks {
    +int version_id
    +int block_id
    +int previous_version_id
    +int previous_block_id
    +bool is_visible
    +string section_name
    +int sort_order
    +datetime created_at
  }
  class blocks {
    +int id
    +int block_type_id
    +string data
    +string content_hash
    +datetime created_at
  }
  class block_types {
    +int id
    +string name
    +string display_name
  }
  class block_properties {
    +int id
    +int block_type_id
    +string property_name
    +string property_type
    +bool is_required
  }
  class block_property_values {
    +int block_id
    +int property_id
    +string value
    +bool is_public
  }

  profiles "1" --> "many" versions
  versions "1" --> "many" version_blocks
  blocks "1" --> "many" version_blocks
  block_types "1" --> "many" blocks
  block_types "1" --> "many" block_properties
  blocks "1" --> "many" block_property_values
  block_properties "1" --> "many" block_property_values
```

Key points:

- Blocks are immutable. To change content, create a new block and attach it to a new or target version.
- Lineage is version-scoped: `version_blocks.previous_block_id` links a block to the one it supersedes in that chain.
- Visibility is immutable per version: changing visibility creates a new version with the desired `is_visible` state.
- Property-level privacy is enforced via `block_property_values.is_public` on reads for public users.

### Version update (batch) sequence

```mermaid
sequenceDiagram
  autonumber
  participant C as Client (UI)
  participant API as API Controller
  participant S as ProfileBlockService
  participant Rb as BlocksRepo
  participant Rc as CatalogRepo
  participant Rv as VersionsRepo
  participant Rvb as VersionBlocksRepo

  Note over C: POST /profiles/me/versions/:versionId/update
  C->>API: { creations[], updates[], deletions[] }
  API->>S: applyVersionUpdate(payload)
  S->>Rb: begin transaction
  S->>Rv: getVersionById(currentVersionId)
  S->>Rv: listVersionBlockIds(currentVersionId)
  S->>S: compute sets: unmentioned = current - (updates.parents ∪ deletions)

  loop create blocks for creations
    S->>Rc: load properties for block_type
    S->>S: validate data
    S->>Rb: compute hash, dedupe or create block
  end

  loop create new blocks for updates
    S->>Rc: load properties for target block_type
    S->>S: validate data
    S->>Rb: compute hash, dedupe or create new block
  end

  S->>Rv: createVersion({ parent_version_id: currentVersionId })

  par attach unchanged (unmentioned)
    loop
      S->>Rvb: attachBlockToVersion({ version_id: newVersion.id, block_id })
    end
  and attach creations
    loop
      S->>Rvb: attachBlockToVersion({ version_id: newVersion.id, block_id })
    end
  and attach updates (with lineage)
    loop for each update
      S->>Rvb: attachBlockToVersion({ version_id: newVersion.id, block_id: newId, previous_block_id: parentId })
    end
  end

  S->>Rb: commit transaction
  S->>API: { versionId: newVersion.id }
  API->>C: 200 OK
```

Note: Deletions are part of the batch version update (they are omitted from the new version). There is no separate delete flow endpoint.

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) for branch naming, commit conventions, PR workflow, and review expectations.

### Branching and Releases

`main` is the only long-lived branch and is what runs in production. CI runs the quality checks and tests on it, then migrates the database and deploys.

## License

MIT. See [LICENSE](./LICENSE).
