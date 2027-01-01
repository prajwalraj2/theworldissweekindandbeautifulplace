# Documentation

**TheWorldIsSweetKindAndBeautifulPlace** — a video platform for short, inspiring videos
organised into deeply nested categories.

The name is three pillars: **Kind** (animals helping animals, humans helping without
expectation), **Sweet** (real motivation, never-give-up stories), **Beautiful** (beautiful
places, country → state → location).

_Index rewritten 2027-01-01. Every status below was checked against the code, not assumed._

---

## The system as it actually runs

```
Next.js :3000  →  API :3001  →  Supabase Postgres (api schema)
 (my-app)         (apps/api)         ↑
                      ↓              │
              Upstash Redis (TLS)    │
                      ↓              │
                 Worker :3002  ──────┘
                (apps/worker)
                      ↓  ffmpeg
              Cloudflare R2  →  HLS playback
```

| Service | Stack | Responsibility |
|---|---|---|
| `my-app` | Next.js 16, React 19, Tailwind 4, shadcn | All UI. **No database access.** Talks only to the API. |
| `apps/api` | Express 5, Prisma 6, Zod | Auth, business logic, REST at `/api/v1/*`, enqueues jobs |
| `apps/worker` | BullMQ, ffmpeg, Prisma | Transcodes to a 4-rung HLS ladder (1080/720/480/360), thumbnails |

A **Flutter mobile app** is planned as a second client of the same API. That is why auth uses
bearer tokens rather than cookies — see
[`planning/IMPROVEMENTS.md`](./planning/IMPROVEMENTS.md) §1.

---

## Start here

| If you want to… | Read |
|---|---|
| Understand the product | [`product/REQUIREMENTS.md`](./product/REQUIREMENTS.md) |
| Understand the architecture | [`architecture/TARGET_ARCHITECTURE.md`](./architecture/TARGET_ARCHITECTURE.md) |
| Learn how video streaming works | [`product/VIDEO_TECHNICAL_GUIDE.md`](./product/VIDEO_TECHNICAL_GUIDE.md) |
| Know what is left to build | [`planning/MIGRATION_PLAN.md`](./planning/MIGRATION_PLAN.md) |
| Know the known weaknesses | [`planning/IMPROVEMENTS.md`](./planning/IMPROVEMENTS.md) |
| Deploy it | [`planning/DEPLOYMENT.md`](./planning/DEPLOYMENT.md) |
| Know where things get hosted, and why | [`planning/HOSTING.md`](./planning/HOSTING.md) |
| Know exactly what is left before deploying | [`planning/LAST_STAGE_HOSTING_WORK.md`](./planning/LAST_STAGE_HOSTING_WORK.md) |
| Find the real API surface | `apps/api/src/modules/*/*.routes.ts` — **not** any document here |
| Find the real DB schema | `apps/api/prisma/schema.prisma` — **not** any document here |

---

## What is in this folder

### `product/` — what we are building

| Doc | Status |
|---|---|
| `REQUIREMENTS.md` | **Product content current.** Tech-stack and project-structure sections are v1 and wrong. |
| `VIDEO_TECHNICAL_GUIDE.md` | **Current and durable.** HLS, codecs, ffmpeg, CDN — mostly not project-specific, so it does not rot. |

### `architecture/` — how it is designed _(was `my-app/docs/`)_

Written ~July 2026, **before** `apps/api` and `apps/worker` were built. They are the reasoning
behind the system, not a spec to implement. Each carries its own banner.

| Doc | Status |
|---|---|
| `TARGET_ARCHITECTURE.md` | Largely realised. `packages/` extraction and Docker were not done. |
| `BACKEND_DESIGN.md` | The design `apps/api` was built from. `packages/database` + pnpm never adopted. |
| `WORKER_DESIGN.md` | The design `apps/worker` was built from. Accurate on the HLS ladder. |
| `UI_PAGES.md` | Still broadly matches the shipped routes. |
| `FRONTEND_PLAN.md` | Mostly built; superseded by `planning/MIGRATION_PLAN.md`. |
| `ARCHITECTURE.md` | ⚠️ Titled "As-Built" but describes **v1**. Do not trust it for current code. |
| `TESTING.md` | ⚠️ Step 1 (`docker compose up`) no longer works — that file was deleted. Rest is fine. |
| `FIXES.md` | Snapshot checklist from 2026-07-20; much is fixed. |
| `README.md` | Index for this subfolder. |

### `planning/` — live trackers

| Doc | Status |
|---|---|
| `MIGRATION_PLAN.md` | **Current.** Remaining work + hard-won gotchas. |
| `IMPROVEMENTS.md` | **Current.** Deferred decisions with reasoning — auth, rate limiting, caching, tests. |
| `DEPLOYMENT.md` | **Current.** How to ship it: topology, Dockerfiles, env vars, R2 CORS, deploy order. Nothing is deployed yet. |
| `HOSTING.md` | **Current.** Decision record: where all three services get hosted, what it costs, and why. Development-phase decisions. |
| `LAST_STAGE_HOSTING_WORK.md` | **Current, actively worked.** The numbered step list from here to a live deploy — code fixes (Part A), then accounts and first deploy (Part B). Verified against the code 2027-01-01. |

### `BEST_PRACTICES.md`

Mixed. General engineering standards still hold; the Next-API-route and NextAuth examples are v1.

### `legacy-v1/` — ⚠️ do not trust

The March 2026 documentation for the **Next.js monolith** that this project no longer is.
Kept as history. Three of these are actively misleading, which is why each has a warning:

| Doc | Why it is wrong |
|---|---|
| `API_DOCUMENTATION.md` | Documents Next `app/api` route handlers. The API is Express under `/api/v1/*`. |
| `DATABASE_SCHEMA.md` | Says status is `draft/published` and roles are `admin/user`. Both wrong. |
| `FRONTEND_ARCHITECTURE.md` | Its design system (`--brand-kind`, Cal Sans) was **never implemented**. |
| `TECHNICAL_ARCHITECTURE.md` | The v1 monolith on Vercel. |
| `DEPLOYMENT_GUIDE.md` | Vercel + Neon + Railway. None are used; nothing is deployed yet. |
| `README.md` | The v1 index. |

---

## Not in this folder

- **`my-app/AGENTS.md`** — stays in `my-app/`, where tooling looks for it. It warns that Next 16
  differs from training data and that `node_modules/next/dist/docs/` must be read before writing
  Next code. Still accurate and still load-bearing.
- **`apps/api/postman/`** — two Postman collections, the closest thing to live API documentation.
