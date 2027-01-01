# Deployment Runbook

How to get `my-app`, `apps/api` and `apps/worker` from localhost into production.

_Written 2027-01-01. Supersedes [`../legacy-v1/DEPLOYMENT_GUIDE.md`](../legacy-v1/DEPLOYMENT_GUIDE.md),
which targets Vercel + Neon + Railway with NextAuth and does not describe this system._

> **Nothing is deployed yet.** Everything below is the plan, not a record. Two things in the
> repo must be fixed before a deploy can succeed — see [Blockers](#blockers-fix-these-first).

---

## 1. Target topology

```
                    Browser
                       │
                       ▼
        ┌──────────────────────────────┐
        │  Vercel  ·  my-app (Next 16) │   NEXT_PUBLIC_API_URL
        └──────────────┬───────────────┘
                       │ HTTPS
                       ▼
        ┌──────────────────────────────┐        ┌─────────────────────┐
        │  Railway · apps/api (Docker) │───────►│ Supabase Postgres   │
        └──────────────┬───────────────┘        │ (api schema)        │
                       │                        └─────────▲───────────┘
                       │ rediss://                        │
                       ▼                                  │
        ┌──────────────────────────────┐                  │
        │  Upstash Redis (BullMQ)      │                  │
        └──────────────┬───────────────┘                  │
                       │                                  │
                       ▼                                  │
        ┌──────────────────────────────┐                  │
        │ Railway · apps/worker (Docker)│─────────────────┘
        │ ffmpeg baked into the image   │
        └──────────────┬───────────────┘
                       │
                       ▼
        ┌──────────────────────────────┐
        │ Cloudflare R2 ──► HLS to the browser, direct
        └──────────────────────────────┘
```

**One repo, three deploy targets.** Each host points at a different directory. Do **not** split
into three repositories — you would lose atomic commits across the API contract and its consumer,
for no benefit at this team size.

| Service | Host | Why |
|---|---|---|
| `my-app` | **Vercel** | Built by the same people as Next.js. Zero config, preview deploys per PR. **Which Vercel account** is a separate decision — see [`HOSTING.md`](./HOSTING.md). |
| `apps/api` | **Railway** (Docker) | Stateless Express. Container is simpler than serverless because of the Prisma connection pool. |
| `apps/worker` | **Railway** (Docker) | **Must** be a long-running container — ffmpeg needs minutes of CPU and temp disk. Serverless cannot do this. |
| Postgres | Supabase | ✅ already running |
| Redis | Upstash | ✅ already running |
| Storage | Cloudflare R2 | ✅ already running |

The worker needs **no public URL and no inbound ports** — it only pulls jobs from Redis. Keep it
that way.

### Alternatives

- **Render** — comparable to Railway. Free web services sleep when idle, and there is no free
  always-on worker, so a paid tier is required. _Pricing not verified; check their page._
- **Fly.io** — good fit for the worker (fast machines, scale-to-zero). More ops knowledge needed.
- **Single VPS** (Hetzner ~€5/mo) running both containers under Docker Compose. Cheapest at scale,
  but you own patching, restarts, TLS and monitoring. Not worth it until cost actually hurts.

---

## 2. Cost

_Checked 2027-01-01. Prices change — confirm on the provider's own pricing page before committing._

| Provider | Plan | Cost |
|---|---|---|
| **Vercel** | Hobby | **$0** — but **personal, non-commercial use only**. 100 GB/month data transfer. |
| | Pro | **$20/mo**, includes $20 usage credit, 1 TB transfer |
| **Railway** | Free | $0, small monthly usage credit (sources disagree: $1 vs $5), plus a one-time $5 trial grant for 30 days |
| | Hobby | **$5/mo**, includes $5 of usage; overage billed at standard rates |
| | Pro | $20/mo |
| **Supabase** | Free | $0 — current |
| **Upstash** | Free | $0 — **500k commands/month** |
| **Cloudflare R2** | Pay-as-you-go | ~$0.015/GB-month stored, **no egress fees** (the big win for video) |

**Realistic starting cost: ~$5–15/month**, almost all of it Railway, driven by how much the worker
transcodes.

Two cost traps:

1. **Vercel Hobby is non-commercial.** The moment the site earns money — ads, subscriptions,
   anything — you need Pro at $20/mo. Read their terms before launch.
2. **Upstash's 500k commands/month is not generous for an always-on worker.** BullMQ polls Redis
   while idle, so the worker burns commands doing nothing. Measure this in the first week. If it
   is a problem, raise BullMQ's polling interval or move Redis onto the same Railway project.

---

## 3. Blockers — fix these first

### 3.1 The worker cannot build its Prisma client ⛔

`apps/worker` declares `@prisma/client` as a dependency but has:

- **no `prisma/schema.prisma`** of its own
- **no `prisma` devDependency**, so it cannot run `prisma generate`

`apps/worker/src/lib/db.ts` admits it: _"Uses the client generated from apps/api's schema (shared
via node_modules)."_ Locally this works because `prisma generate` in `apps/api` writes to the
hoisted root `node_modules/.prisma/client`.

**In a standalone worker container, `@prisma/client` is an ungenerated stub.** The container starts
fine and then throws on the first database call — you would discover it when the first upload
silently fails to transcode.

**Fix used in this runbook:** build the worker image from the **repo root** and run
`prisma generate` against the API's schema. The Dockerfile below does this.

**Proper fix (later):** extract `packages/database` — schema plus generated client as a workspace
package both apps depend on. The root `package.json` already declares `packages/*`. See
[`IMPROVEMENTS.md`](./IMPROVEMENTS.md) §5. Deployment is the concrete reason that item exists.

### 3.2 The existing `apps/worker/Dockerfile` is wrong ⛔

It was written as if the worker were its own repository:

```dockerfile
COPY package.json package-lock.json ./   # ← apps/worker has NO package-lock.json
RUN npm ci                                # ← fails
```

The only lockfiles are `./package-lock.json` (root, covering `apps/*`) and
`./my-app/package-lock.json`. It also never runs `prisma generate`. **Replace it** with the version
in §4.

### 3.3 Secrets are dev placeholders

`apps/api/.env` says so in a comment: _"dev-only secrets, replace in production."_ Generate fresh
`JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` for production:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Rotating these invalidates every existing session. Do it before you have users, not after.

---

## 4. Dockerfiles

Both are built with the **repo root as build context**, because the lockfile and the Prisma schema
live outside each app's folder.

> ✅ **These files now exist and both images build.** The real files are authoritative:
> [`apps/api/Dockerfile`](../../apps/api/Dockerfile) and
> [`apps/worker/Dockerfile`](../../apps/worker/Dockerfile), plus
> [`.dockerignore`](../../.dockerignore) at the repo root. Built and verified 2027-01-01 —
> `skb-api` 791 MB, `skb-worker` 1.43 GB.
>
> **The drafts below were missing one thing**, found only by building them: `node:22-bookworm-slim`
> ships **no libssl at all**, so `prisma generate` could not detect the OpenSSL version and silently
> baked in the `debian-openssl-1.1.x` query engine. Bookworm is OpenSSL 3.x. The container starts
> fine, answers `/health`, and then throws on the **first database query**.
>
> Both real Dockerfiles therefore install `openssl ca-certificates` **in the build stage before
> `prisma generate`, and again in the runtime stage** (the engine links against libssl at run time,
> not just at generate time). Verified afterwards:
> `libquery_engine-debian-openssl-3.0.x.so.node` in both images.
>
> **Known trade-off, deliberately not fixed:** both runtime stages copy the entire root
> `node_modules`, devDependencies included — hence the image sizes. `npm prune --omit=dev` would cut
> them, but would also strip the `prisma` CLI that the API image keeps for `migrate deploy`.
> Railway does not bill image storage, so this costs deploy time, not money.

### `apps/api/Dockerfile`

```dockerfile
# Build from the REPO ROOT:
#   docker build -f apps/api/Dockerfile -t skb-api .
FROM node:22-bookworm-slim AS build
WORKDIR /repo

# Lockfile + every workspace manifest, so npm can resolve the workspace graph
# before any source is copied (keeps this layer cached across code changes).
COPY package.json package-lock.json ./
COPY apps/api/package.json    apps/api/
COPY apps/worker/package.json apps/worker/
RUN npm ci

COPY apps/api ./apps/api
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma
RUN npm run build -w api

FROM node:22-bookworm-slim AS runtime
WORKDIR /repo
ENV NODE_ENV=production
COPY --from=build /repo/node_modules          ./node_modules
COPY --from=build /repo/package.json          ./
COPY --from=build /repo/apps/api/package.json ./apps/api/
COPY --from=build /repo/apps/api/dist         ./apps/api/dist
COPY --from=build /repo/apps/api/prisma       ./apps/api/prisma
EXPOSE 3001
CMD ["node", "apps/api/dist/index.js"]
```

`prisma/` is copied into the runtime image because `prisma migrate deploy` is run from there
(see §7).

### `apps/worker/Dockerfile` — replaces the current file

```dockerfile
# Build from the REPO ROOT:
#   docker build -f apps/worker/Dockerfile -t skb-worker .
FROM node:22-bookworm-slim AS build
WORKDIR /repo

COPY package.json package-lock.json ./
COPY apps/api/package.json    apps/api/
COPY apps/worker/package.json apps/worker/
RUN npm ci

# The worker has no schema of its own — generate the client from the API's.
# This is the workaround for blocker 3.1.
COPY apps/api/prisma ./apps/api/prisma
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma

COPY apps/worker ./apps/worker
RUN npm run build -w worker

FROM node:22-bookworm-slim AS runtime
# FFmpeg is a hard dependency and is baked in.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
ENV NODE_ENV=production
COPY --from=build /repo/node_modules             ./node_modules
COPY --from=build /repo/package.json             ./
COPY --from=build /repo/apps/worker/package.json ./apps/worker/
COPY --from=build /repo/apps/worker/dist         ./apps/worker/dist
EXPOSE 3002
CMD ["node", "apps/worker/dist/index.js"]
```

### `.dockerignore` (repo root)

```
node_modules
**/node_modules
**/dist
.next
**/.next
.git
.env
**/.env
*.log
my-app
docs
```

`my-app` is excluded because neither container needs it, and it is the largest directory in the
repo.

---

## 5. Environment variables

### `my-app` → Vercel

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://<your-api-domain>/api/v1` |

That is the **only** one. The frontend holds no database, storage or auth credentials.

> ⚠️ `NEXT_PUBLIC_*` variables are **inlined into the client bundle at build time**, not read at
> runtime. Changing this requires a **redeploy**, not just an environment-variable edit.

### `apps/api` → Railway

| Variable | Value | Note |
|---|---|---|
| `NODE_ENV` | `production` | |
| `PORT` | provided by Railway | read it, do not hardcode 3001 |
| `CORS_ORIGINS` | `https://<your-vercel-domain>` | **currently `http://localhost:3000` — every browser call fails if you forget** |
| `DATABASE_URL` | Supabase **pooled** `:6543`, `?pgbouncer=true&schema=api` | |
| `DIRECT_URL` | Supabase **direct** `:5432`, `?schema=api` | migrations only |
| `JWT_ACCESS_SECRET` | newly generated | see §3.3 |
| `JWT_REFRESH_SECRET` | newly generated | must differ from the access secret |
| `REDIS_URL` | `rediss://…upstash.io:6379` | **`rediss://`, not `redis://`** |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_NAME` / `R2_PUBLIC_URL` | from Cloudflare | |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE` | **leave unset** | only for local MinIO; setting them breaks R2 |

### `apps/worker` → Railway

Same `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL` and all five `R2_*` values as the API, plus:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `HEALTH_PORT` | provided by Railway |
| `WORKER_CONCURRENCY` | start at `2`; raise only with CPU headroom |

The worker needs **no** JWT secrets and **no** `CORS_ORIGINS` — it serves no authenticated traffic.

---

## 6. Cloudflare R2 CORS ⚠️

**The single most likely thing to break silently.** The browser uploads directly to R2, so R2 —
not your API — must allow your production origin. Without this, the whole site works and only
uploads fail.

In the Cloudflare dashboard → R2 → your bucket → Settings → CORS policy:

```json
[
  {
    "AllowedOrigins": [
      "https://<your-vercel-domain>",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["content-type"],
    "ExposeHeaders": ["etag"],
    "MaxAgeSeconds": 3600
  }
]
```

> `curl` does not send a CORS preflight, so **a passing curl test proves nothing here.** This was
> learned the hard way: the end-to-end curl test passed while browser uploads were still broken.
> Verify with a real browser upload.

---

## 7. Deploy order

Deploy back-to-front, so each piece has something working to point at.

**1. Database migrations** — from your machine, against production:

```bash
cd apps/api
DATABASE_URL="<prod pooled>" DIRECT_URL="<prod direct>" npx prisma migrate deploy
```

Use `migrate deploy`, never `migrate dev` — the latter wants a shadow database that Supabase
will not give you.

**2. API on Railway**
- New project → Deploy from GitHub repo → select this repo
- **Root directory:** `/` (repo root, not `apps/api` — the Dockerfile needs root context)
- **Dockerfile path:** `apps/api/Dockerfile`
- Add the environment variables from §5
- Generate a public domain; note it

**3. Worker on Railway** — same project, **new service**
- Root directory `/`, Dockerfile path `apps/worker/Dockerfile`
- Environment variables from §5
- **No public domain.** It needs no inbound traffic.

**4. R2 CORS** — add the Vercel domain (§6). Do this before step 5 so the first upload works.

**5. Frontend on Vercel**
- Import the repo, **Root Directory: `my-app`**
- Vercel auto-detects Next.js; no Dockerfile needed
- Set `NEXT_PUBLIC_API_URL` to the API domain from step 2
- Deploy

**6. Update `CORS_ORIGINS`** on the API to the real Vercel domain, and redeploy the API.

---

## 8. Post-deploy verification

Run these in order. Each one isolates a different link in the chain.

```bash
# 1. API is alive
curl https://<api-domain>/api/v1/health
# → {"success":true,"data":{"status":"ok","uptime":...}}

# 2. API can reach Postgres (returns real rows)
curl https://<api-domain>/api/v1/categories

# 3. API can read the video table
curl "https://<api-domain>/api/v1/videos?limit=3"
```

Then in a **real browser**, not curl:

4. Load the Vercel URL — videos and thumbnails render (proves frontend → API → Supabase → R2)
5. Log in (proves JWT secrets and `CORS_ORIGINS`)
6. **Upload a short video at `/studio/upload`** — this is the real test. It exercises presign →
   browser PUT to R2 (CORS) → complete → Redis → worker → ffmpeg → R2 → status `READY`.
7. Watch the worker logs. A success logs `rungs:[...]` and `READY`.
8. Play the video — confirms HLS streaming from R2.

If step 6 fails at the PUT, it is R2 CORS. If it uploads but never becomes `READY`, check the
worker logs for the Prisma stub error described in §3.1 — `GET :<worker>/health` returning
`running: true` only proves BullMQ connected, because **BullMQ connects lazily**.

---

## 9. Before going public

From [`IMPROVEMENTS.md`](./IMPROVEMENTS.md), in priority order:

- [ ] **Rate limiting on `/auth/*`** (§2). Unlimited bcrypt-cost-12 attempts is a DoS vector
      against your own API, not just a credential-stuffing risk. _Do this one._
- [ ] **Fix the Prisma packaging properly** (§5) — §3.1 above is a workaround, not a fix
- [ ] **CI** (§8) — at minimum typecheck + build on push, so a broken build cannot reach production
- [ ] **Refresh-token pruning** (§3) — the table grows forever
- [ ] **Worker failure alerts** (§8) — today a video goes `FAILED` and nobody is told
- [ ] **Scrape `/api/v1/metrics`** (§8) — Prometheus metrics are already exposed and unread

---

## 10. Operations notes

- **Rollback:** Railway keeps previous deployments — redeploy the prior one. Vercel keeps every
  build; promote an earlier one instantly. Database migrations do **not** roll back; write them
  additively.
- **Scaling:** the worker scales by running more instances (transcode throughput), the API by
  running more instances behind Railway's load balancer (request volume). They scale
  independently, which is the main reason they are separate services.
- **Logs:** both services use `pino` structured JSON, which Railway's log viewer parses.
- **Zero-downtime:** the API is stateless, so rolling restarts are safe. The worker is not — a
  restart mid-transcode loses that job, but BullMQ retries it.
