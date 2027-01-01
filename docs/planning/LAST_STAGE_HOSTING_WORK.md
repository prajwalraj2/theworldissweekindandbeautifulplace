# Last-stage hosting work

The remaining work between "it runs on the laptop" and "it runs on Railway". Every item below was
verified against the code on **2027-01-01**, not carried over from an older document.

**Decision in force:** Railway for `apps/api` + `apps/worker`, Vercel (friend's account) for
`my-app`. The Cloud Run split is written up in [`HOSTING.md`](./HOSTING.md) Part 5 and was
**not** chosen — Railway first, because the goal is to see the system live.

Companion documents:
- [`HOSTING.md`](./HOSTING.md) — *where* and *why*, with pricing
- [`DEPLOYMENT.md`](./DEPLOYMENT.md) — the mechanical runbook, env tables, deploy order

---

## Where things actually stand

| | |
|---|---|
| `npm run build -w api` | ✅ exit 0, `apps/api/dist/index.js` present |
| `npm run build -w worker` | ✅ exit 0, `apps/worker/dist/index.js` present |
| `npx tsc --noEmit` | ✅ 0 errors |
| `my-app` production build | ✅ clean, 18/18 routes |
| Postgres / Redis / R2 | ✅ all three live and in use from the laptop |
| Prisma migrations | 1 — `20260720075719_init` |
| Docker images | ✅ **built and running** — `skb-api` 791 MB, `skb-worker` 1.43 GB |
| Containers end-to-end | ✅ a real video uploaded through the frontend transcoded to 4 rungs and reached `READY` |

**Steps 1–3 are done.** Both images build, both containers run against the live Supabase, Upstash
and R2, and a genuine upload was processed start to finish by the containerised worker — not a
smoke test. What remains in Part A is secrets and two small checks.

---

# Part A — Code and configuration fixes

Steps 1–7. All of these happen in this repository, before any account is created.

### 1. Create the three Docker files ✅ done 2027-01-01

| | |
|---|---|
| ✅ **Created** | [`apps/api/Dockerfile`](../../apps/api/Dockerfile) — did not exist at all |
| ✅ **Replaced** | [`apps/worker/Dockerfile`](../../apps/worker/Dockerfile) — the old one could not build |
| ✅ **Created** | [`.dockerignore`](../../.dockerignore) at the repo root |

Both images build: `skb-api` 791 MB, `skb-worker` 1.43 GB.

> **Found only by building.** `node:22-bookworm-slim` ships **no libssl**, so `prisma generate`
> could not detect the OpenSSL version and silently baked in the `debian-openssl-1.1.x` query
> engine — while Bookworm is OpenSSL 3.x. The container would start, answer `/health`, then throw on
> the first database query. Both Dockerfiles now install `openssl ca-certificates` in the build
> stage **before** `prisma generate` and again in the runtime stage. Verified:
> `libquery_engine-debian-openssl-3.0.x.so.node` in both images.

The current [`apps/worker/Dockerfile`](../../apps/worker/Dockerfile) was written as if the worker
were its own repository:

```dockerfile
COPY package.json package-lock.json ./   # apps/worker has NO package-lock.json
RUN npm ci                               # → fails immediately
```

The only lockfiles in the repo are `./package-lock.json` (root, covering `apps/*`) and
`./my-app/package-lock.json`. It also never runs `prisma generate`.

**Both images must be built with the repo root as build context**, because the lockfile *and* the
Prisma schema live outside each app's folder:

```bash
docker build -f apps/api/Dockerfile    -t skb-api    .
docker build -f apps/worker/Dockerfile -t skb-worker .
```

Full contents are drafted in [`DEPLOYMENT.md`](./DEPLOYMENT.md) §4.

**Done when:** both `docker build` commands succeed locally.

---

### 2. The worker's Prisma client ✅ verified 2027-01-02

[`apps/worker/package.json`](../../apps/worker/package.json) declares `@prisma/client` as a
dependency but has **no `prisma/schema.prisma`** and **no `prisma` devDependency**, so it cannot run
`prisma generate`. [`apps/worker/src/lib/db.ts`](../../apps/worker/src/lib/db.ts) says so directly:

> *"Uses the client generated from apps/api's schema (shared via node_modules)."*

That holds on the laptop only because `prisma generate` in `apps/api` writes to the **hoisted root**
`node_modules/.prisma/client`, which the worker then picks up.

**In a standalone worker container, `@prisma/client` is an ungenerated stub.** The nasty part is the
failure mode: the container starts cleanly, the health endpoint answers, and then the *first upload*
throws. You would find out when a video silently never transcodes.

**Fix for now:** the root-context Dockerfile runs
`npx prisma generate --schema=apps/api/prisma/schema.prisma` before building the worker. No code
change needed.

> ✅ **Proven, not assumed.** Running `prisma.category.count()` **inside the worker container**
> against live Supabase returned `categories=8 videos=2`. This matters because the worker never
> queries the database at boot — [`index.ts`](../../apps/worker/src/index.ts) only starts a health
> server and a BullMQ consumer, so `worker up` appears whether or not the database works. Also
> confirmed in the image: `ffmpeg version 5.1.9`.
>
> Run it yourself with [`docker-compose.yml`](../../docker-compose.yml): `docker compose up -d`.

**Proper fix later:** extract `packages/database` — schema plus generated client as a workspace
package both apps depend on. The root `package.json` already declares `packages/*`, and the folder
does not exist yet. See [`IMPROVEMENTS.md`](./IMPROVEMENTS.md) §5. Deployment is the concrete reason
that item exists.

**Consequence for Railway:** the worker service's watch paths must include **`apps/api/prisma/**`**
as well as `apps/worker/**`. Otherwise a schema change redeploys the API and silently not the
worker, and they drift apart.

---

### 3. Two environment variables that fail in the wrong way ✅ done 2027-01-02

Found while reading the env schemas — **not** previously written down anywhere.

**`DATABASE_URL` is optional on the API but required on the worker.**

| | |
|---|---|
| [`apps/api/src/config/env.ts:14`](../../apps/api/src/config/env.ts#L14) | `DATABASE_URL: z.string().optional()` |
| [`apps/worker/src/config/env.ts:9`](../../apps/worker/src/config/env.ts#L9) | `DATABASE_URL: z.string().min(1)` |

So if `DATABASE_URL` is missing on Railway, the **API passes validation** and then dies inside
Prisma with a much less obvious error, while the worker fails fast and tells you exactly what is
wrong. The schema's own comment explains the intent:

> *"DB / auth / R2 vars are optional for now so the server can boot with zero config; tighten them
> to `.min(1)` as each feature (DB, auth, uploads) comes online."*

The database feature **is** online. Tightening it is overdue, not speculative.

**`REDIS_URL` defaults to localhost in both apps.**

```ts
REDIS_URL: z.string().default('redis://localhost:6379')
```

Forget it in production and nothing fails fast — both apps quietly try to reach localhost inside
their own container and hang. For a queue-based system that means uploads accept and then never
process, with no error. The default is right for dev and a trap everywhere else.

**What was done:** both made **required unconditionally** — `.min(1)` with a named message — rather
than guarded only in production.

The first plan was a `NODE_ENV === 'production'` guard, to preserve the "boots with zero config"
intent in the schema comment. **That comment was already false.** `JWT_ACCESS_SECRET`,
`JWT_REFRESH_SECRET` and all five `R2_*` vars have been required for a while, so the API could not
boot without a `.env` regardless. With nothing left to protect, the unconditional version is simpler:
no `NODE_ENV` branching, no hostname regex, one rule instead of two.

| File | Change |
|---|---|
| [`apps/api/src/config/env.ts`](../../apps/api/src/config/env.ts) | `DATABASE_URL`, `DIRECT_URL` → `.min(1)`; `REDIS_URL` default removed; stale comment rewritten |
| [`apps/worker/src/config/env.ts`](../../apps/worker/src/config/env.ts) | `REDIS_URL` default removed |

`DIRECT_URL` was included because `prisma migrate deploy` needs it and it fails the same silent way.

> ✅ **Both directions verified.**
> - API with **no env at all** → `❌ Invalid environment variables:` naming `DATABASE_URL`,
>   `DIRECT_URL`, both JWT secrets and every `R2_*`, then exits.
> - Worker with the database set but **`REDIS_URL` missing** →
>   `❌ Invalid worker environment: { REDIS_URL: ... }`, then exits.
> - Both with real values → `API listening (production)`, `worker up (concurrency=2)`, both health
>   endpoints `ok`. Typecheck clean on both apps.
>
> The second case is the one that used to be worst: the worker would start, poll
> `redis://localhost:6379` inside its own container, and accept uploads that never processed, with
> no error anywhere.

**Left alone:** zod 4 deprecation hints on `z.string().url()` and `parsed.error.flatten()` in both
files. Pre-existing, on untouched lines, and hints rather than errors — worth a cleanup pass, but
not mid-deploy.

---

### 4. Replace the development secrets ⏳ deferred — do this very soon

**Decided 2027-01-02: not done yet, deliberately.** Kept as its own isolated change rather than
mixed into the Docker and env work. **It must be finished before the site is reachable by anyone
else** — it is the last thing standing between a public URL and a compromised admin account.

Three separate items, all currently dev values:

| | Where | Why it matters |
|---|---|---|
| `JWT_ACCESS_SECRET` + `JWT_REFRESH_SECRET` | [`apps/api/.env`](../../apps/api/.env) — says so itself: *"dev-only secrets, replace in production"* | Anyone with the secret can mint valid tokens for any user |
| **Upstash credential** | Upstash console | Was pasted into a chat during development |
| **Seeded admin password** | [`apps/api/prisma/seed.ts:10`](../../apps/api/prisma/seed.ts) — `admin@example.com` / `admin123` | ⚠️ **Committed in the repo**, and the live database has this exact account. Anyone who finds the URL and reads the repo is an admin. |

Generate the JWT secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Rotating them invalidates every existing session — which is free now and expensive later, so
**do it before there are users, not after.**

The admin password is the most urgent of the three, because it needs no skill to exploit: read the
public seed file, log in. Change it through the app after first login, or re-seed with a new value.

---

### 5. The worker's health port on Railway ✅ decided 2027-01-02 — no action

[`apps/worker/src/config/env.ts:6`](../../apps/worker/src/config/env.ts#L6) reads **`HEALTH_PORT`**
(default 3002). Railway injects **`PORT`**, not `HEALTH_PORT`.

**Decision: leave it as it is. Nothing to change now.** The worker is deployed as a background
service with **no public domain**, so nothing outside the container ever reaches its health port.
The mismatch is only a problem if something tries to probe it from outside — and nothing will.

> 🔁 **Come back to this if** any of these are added later:
> - a **Railway healthcheck** on the worker service
> - an uptime monitor or any external probe of the worker
> - a public domain on the worker, for any reason
>
> The fix is then one environment variable on the worker service, no code change:
>
> ```
> HEALTH_PORT=${{PORT}}
> ```
>
> Railway's `${{PORT}}` syntax resolves to the port it assigned, so the health server binds where
> Railway expects instead of hard-coded 3002.

**The API needs nothing either way:** [`apps/api/src/config/env.ts:11`](../../apps/api/src/config/env.ts#L11)
already reads `PORT` with a 3001 fallback, which is exactly what Railway injects. That is why the
API gets a public domain and works immediately, while the worker would not — the difference is the
variable name, not the code.

---

### 6. Check migrations against the live database ✅ verified 2027-01-02

There is one migration, `20260720075719_init`. The live Supabase database already holds the `api`
schema with real data, so the worry was that `prisma migrate deploy` in production would try to
re-apply it against tables that already exist and fail mid-deploy.

**Checked — it is recorded and complete.** Queried `api._prisma_migrations` from inside the worker
container:

```
rows in api._prisma_migrations: 1
  name    : 20260720075719_init
  finished: 2026-12-31T07:57:48.520Z
  steps   : 1 | rolled back: no
```

`finished_at` is set and `rolled_back_at` is null, so Prisma considers it fully applied. **Step 11
will therefore report no pending migrations and change nothing** — run it anyway as confirmation,
but expect a no-op rather than a schema change.

> Note the table lives in the **`api`** schema, not `public`, because both connection strings carry
> `?schema=api`. That is also why it survived the `public` schema being dropped. `migrate deploy`
> at step 11 uses the same connection strings, so it will find this row.

---

### 7. Upload routes restricted to ADMIN ✅ done 2027-01-02

**The problem, re-verified line by line before fixing it.** Any registered user could trigger a
transcode:

| | |
|---|---|
| `POST /api/v1/auth/register` | public — `validate(registerSchema)` and nothing else |
| `POST /api/v1/videos/uploads/presign` | `requireAuth` **only** — `video.routes.ts` did not even import `requireRole` |
| `POST /api/v1/videos/uploads/:id/complete` | same |
| [`video.service.ts:111`](../../apps/api/src/modules/videos/video.service.ts#L111) | `const moderation = role === 'USER' ? 'PENDING' : 'NONE';` |

Moderation protects **publication**, not **compute**. A stranger could not get a video onto the
site, but the row was still created, the presigned URL still issued, the file still landed in R2,
and the transcode job was still enqueued — the worker did the full ffmpeg run regardless.

**What was done:** `requireRole('ADMIN')` added to **both** upload routes in
[`video.routes.ts`](../../apps/api/src/modules/videos/video.routes.ts), using the existing
[`rbac.ts`](../../apps/api/src/middleware/rbac.ts) middleware already used by the admin, categories,
moderation and users routers.

Both routes, not just presign: `complete` is what enqueues the transcode, so gating presign alone
would still let anyone holding a presigned URL spend the worker's CPU.

> ✅ **Verified both directions** against the running container:
> ```
> ADMIN presign, valid payload  →  HTTP 201 + presigned R2 PUT URL
> USER  presign                 →  HTTP 403 {"code":"FORBIDDEN","message":"Insufficient permissions"}
> ```

**Chosen `ADMIN` only, not `ADMIN`+`CREATOR`.** Tightest option, and today only the admin uploads.
Widening to `CREATOR` is a one-word change — and is what would finally give that role behavioural
meaning, per [`IMPROVEMENTS.md`](./IMPROVEMENTS.md) §9.

> 🧹 **Test residue in the live database**, created while verifying this — harmless, delete when
> convenient:
> - user `roletest-<timestamp>@example.com` (cannot upload, which was the point)
> - video `cmydebuzf000anr0161v1pkr5` — "role check probe", `PENDING`, with no file behind it
>   (presigned URL requested, never uploaded to)

---

# Part B — Accounts, repository and first deploy

Steps 8–16. Nothing here touches the code; it is all accounts and dashboards. **Do not start Part B
until both images build locally** (step 1), or you will be debugging a Dockerfile through Railway's
build log instead of your own terminal.

## The two-remote arrangement, stated once

This trips people up, so it is worth being explicit. **Two GitHub repositories, two hosts:**

| Remote | Points at | Used by |
|---|---|---|
| `origin` | `github.com/prajwalraj2/theworldissweekindandbeautifulplace` (**yours**) | **Railway** — API + worker |
| `friend` | his new empty repository | **Vercel** — frontend only |

Both remotes hold the same code. The split exists purely because Vercel's Hobby plan checks the
commit author — see [`HOSTING.md`](./HOSTING.md) Part 1 for why.

> ⚠️ With two remotes, **always be explicit**: `git push origin …` vs `git push friend …`.
> A bare `git push` will go somewhere you did not intend.

---

### 8. Friend creates the GitHub repository

He does this in **his** account:

1. GitHub → **New repository**
2. Name it whatever you both agree on
3. **Empty** — no README, no `.gitignore`, no licence. Anything pre-filled creates a conflicting
   first commit you then have to merge around.
4. Private is fine for the repository itself.
5. **Settings → Collaborators → Add people → your GitHub username.** You accept the invite by email.

**Why the collaborator invite:** it is what lets *you* push. Setting his email as the commit author
does **not** grant push access — those are two separate things:

| | What it does | How it is set |
|---|---|---|
| **Git author** | The name/email stamped *on the commit*. What Vercel checks. | `git config user.email` |
| **Push credentials** | Who GitHub lets write to the repo. | His login, or a collaborator invite |

**Done when:** you can see his repository and have accepted the invite.

---

### 9. Set the repo-local git identity to his

Run **inside this repository**, with **no `--global`**:

```bash
git config user.name  "His Name"
git config user.email "his-github-email@example.com"
```

Verify it landed in the right place before going further:

```bash
git config --show-origin --get user.email
```

It **must** print `file:.git/config`. If it prints `file:C:/Users/prajw/.gitconfig`, the `--global`
config is still winning and the deploy will be refused.

> ⚠️ This affects **future commits only**. Existing history is authored as
> `Prajwal Raj <prajwalraj2709@gmail.com>`, which is fine — but **the commit at the tip of the
> branch you deploy must be authored as him**, or Vercel refuses the first deploy with
> *"commit author does not have contributing access"*.

So after setting the identity, make at least one commit (the Part A work will do) so the tip is
authored as him.

**Done when:** `git log -1 --format='%an <%ae>'` shows his name and email.

---

### 10. Push the code to his repository

```bash
git remote add friend https://github.com/<his-username>/<repo>.git
git push friend <branch>
```

**Done when:** the code is visible in his repository on GitHub, and `git log -1` on GitHub's web view
shows **him** as the author of the tip commit.

---

### 11. Database migrations — before any service is deployed

From your machine, against the production database:

```bash
cd apps/api
DATABASE_URL="<prod pooled>" DIRECT_URL="<prod direct>" npx prisma migrate deploy
```

Use **`migrate deploy`**, never `migrate dev` — the latter wants a shadow database that Supabase
will not give you.

See step 6 first: confirm `20260720075719_init` is already recorded in `_prisma_migrations`, since
the live database already has the tables.

**Done when:** the command reports no pending migrations.

---

### 12. Create the Railway account and deploy the API

This is **your own** account, not your friend's.

1. [railway.com](https://railway.com) → sign up **with GitHub** (simplest — it is how Railway reads
   your repositories).
2. **New Project → Deploy from GitHub repo →** select
   `prajwalraj2/theworldissweekindandbeautifulplace` (`origin`, **not** his repo).
3. Configure the service:

| Setting | Value | Why |
|---|---|---|
| **Root directory** | `/` | **Not `apps/api`** — the Dockerfile needs repo-root context for the lockfile and schema |
| **Dockerfile path** | `apps/api/Dockerfile` | |
| **Watch paths** | `apps/api/**` | so worker-only changes don't redeploy it |

4. Add the environment variables from [`DEPLOYMENT.md`](./DEPLOYMENT.md) §5 — including the **fresh**
   JWT secrets from step 4, not the dev ones.
5. **Generate a public domain** and write it down. The frontend needs it.

**Done when:** `https://<your-api>.up.railway.app/api/v1/health` returns `{"success":true,...}`.

---

### 13. Add the worker as a second Railway service

**Same project**, new service — not a new project. The Free plan allows 3 services in 1 project.

| Setting | Value |
|---|---|
| **Root directory** | `/` |
| **Dockerfile path** | `apps/worker/Dockerfile` |
| **Watch paths** | `apps/worker/**` **and `apps/api/prisma/**`** — see step 2 |
| **Public domain** | **none.** The worker takes no inbound traffic. |

Environment variables from §5. `DATABASE_URL`, `REDIS_URL` and all five `R2_*` values must be
**identical** to the API's — that is the entire contract between the two services.

**Done when:** the deploy log shows `worker up (concurrency=…)`.

---

### 14. Cloudflare R2 CORS

Add the Vercel domain to the bucket's CORS policy ([`DEPLOYMENT.md`](./DEPLOYMENT.md) §6).

**Do this before step 15**, so the very first upload from the deployed frontend works instead of
failing with an opaque browser CORS error.

---

### 15. Friend creates the Vercel account and imports the repo

He does this, signed in as himself:

1. [vercel.com](https://vercel.com) → **Sign up with GitHub**, using the account that owns the
   repository from step 8.
2. **Add New → Project → Import** his repository.
3. **Root Directory: `my-app`** — this is the one setting that is easy to miss and breaks the build
   if wrong. The repo root is a monorepo; Vercel must be pointed at the Next.js app inside it.
4. Framework preset: Vercel auto-detects Next.js. No Dockerfile, no build command override.
5. Environment variable: `NEXT_PUBLIC_API_URL` = the Railway API domain from step 12, with the
   `/api/v1` suffix.
6. Deploy.

> ⚠️ `NEXT_PUBLIC_*` variables are **inlined into the client bundle at build time**, not read at
> runtime. Changing `NEXT_PUBLIC_API_URL` later requires a **redeploy**, not just a restart.

**Done when:** the Vercel URL loads the site and the video feed renders — which proves the browser
reached the Railway API.

---

### 16. Close the loop on CORS, then verify and pause

1. Set `CORS_ORIGINS` on the **API** service to the real Vercel domain (it is still
   `http://localhost:3000`) and **redeploy the API**.
2. Run the end-to-end check from [`DEPLOYMENT.md`](./DEPLOYMENT.md) §8: register, log in, upload a
   short clip, watch the worker log pick up the job, confirm the renditions land in R2 and the video
   plays.
3. **Pause the worker service** in Railway. It polls Redis continuously, so it never sleeps on its
   own and would drain the $1 credit in about six days. Resume it when you next upload.

**Done when:** a video uploaded through the deployed frontend plays back from the deployed frontend.

---

## Settled — no action needed

| | |
|---|---|
| `dist/` in git | ✅ ignored by the root `.gitignore` **and** each app's own — nothing leaks |
| Railway build costs | ✅ builds are not billed; only running containers are |
| `my-app` Dockerfile | ✅ not needed — Vercel builds it from source |
| `docker-compose.yml` | ⚠️ **re-added 2027-01-02, for a different purpose.** The deleted v1 file ran Postgres, Redis and MinIO locally; those are managed services now. The new [`docker-compose.yml`](../../docker-compose.yml) runs only the **two built images** against the real services, to verify them before Railway. Secrets stay in the `.env` files via `env_file:`, never in the tracked YAML. |
| `packages/*` | ✅ declared in the root workspaces but does not exist; only relevant to item 2's *proper* fix, not to this deploy |

---

## Checklist

**Part A — in this repository**

- [x] 1. `apps/api/Dockerfile` created
- [x] 1. `apps/worker/Dockerfile` replaced
- [x] 1. root `.dockerignore` created
- [x] 1. **both images build locally** — `skb-api` 791 MB, `skb-worker` 1.43 GB (2027-01-01)
- [x] 1. Prisma engine verified as `debian-openssl-3.0.x` in both images
- [x] 2. worker container proven to reach the database (not just to start) — `categories=8 videos=2`
- [x] 3. `DATABASE_URL`, `DIRECT_URL` and `REDIS_URL` required — fail-fast verified both ways
- [ ] 4. ⏳ **deferred, do very soon** — fresh JWT secrets; Upstash credential rotated; **seeded `admin123` changed**
- [x] 5. `HEALTH_PORT` decided — **no action now**; revisit only if a Railway healthcheck or external probe is added
- [x] 6. `_prisma_migrations` checked — init recorded + finished; `migrate deploy` will be a no-op
- [x] 7. upload presign + complete restricted to `ADMIN` — 201 for admin, 403 for plain user

**Part B — accounts and deploy**

- [ ] 8. Friend creates the empty GitHub repository; you are a collaborator
- [ ] 9. Repo-local git identity set to his; `--show-origin` confirms `.git/config`
- [ ] 10. `friend` remote added; branch pushed; tip commit authored as him
- [ ] 11. `prisma migrate deploy` run against production
- [ ] 12. Railway account created; API service deployed from `origin`; `/health` answers
- [ ] 13. Worker service added to the same project; watch paths include `apps/api/prisma/**`
- [ ] 14. R2 CORS updated with the Vercel origin
- [ ] 15. Friend's Vercel account created; repo imported with **Root Directory `my-app`**
- [ ] 16. `CORS_ORIGINS` updated, API redeployed, end-to-end verified, **worker paused**

---

## Order summary

```
Part A (this repo)                    Part B (accounts)
─────────────────────                 ─────────────────
1. Docker files ──┐                   8.  friend's GitHub repo
2. (fixed by 1)   │                   9.  git identity → his
3. env hardening  ├─ build both ──>   10. push to friend
4. fresh secrets  │  images first     11. migrate deploy
5. HEALTH_PORT    │                   12. Railway → API
6. migrations     │                   13. Railway → worker
7. presign roles ─┘                   14. R2 CORS
                                      15. friend's Vercel → frontend
                                      16. CORS, verify, pause worker
```

Item 7 can technically wait until just before the URL is shared, but it is cheaper to do it in
Part A while you are already in the code.
