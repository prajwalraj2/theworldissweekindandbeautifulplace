# Hosting — final discussion and decisions

Where each of the three services gets hosted, what it costs, and why. A record of the
discussion so the reasoning is not lost and each decision can be revisited deliberately.

_Discussed and decided 2027-01-01. **Nothing is deployed yet.**_

> **These are development-phase decisions, chosen to get the system live and visible.** They are
> not the permanent hosting plan. Each section says what should trigger a rethink.

Companion to [`DEPLOYMENT.md`](./DEPLOYMENT.md), which is the mechanical runbook — Dockerfiles,
environment variables, deploy order.

---

## Summary

| Service | Host | Account | Plan | Status |
|---|---|---|---|---|
| `my-app` (frontend) | Vercel | **a friend's** | Hobby (free) | decided, not executed |
| `apps/api` | Railway | own | Free | decided, not executed |
| `apps/worker` | Railway | own, same project | Free, **paused between uploads** | decided, not executed |
| Postgres | Supabase | own | Free | ✅ running |
| Redis | Upstash | own | Free (500k commands/mo) | ✅ running |
| Storage | Cloudflare R2 | own | pay-as-you-go | ✅ running |

**Open alternative:** [Part 5](#part-5--the-split-option-cloud-run-api--railway-worker--vercel-frontend)
records a second option discussed later — **API on Google Cloud Run** (permanent free allowance)
with only the **worker on Railway**. Not yet chosen.

---

# Part 1 — Frontend (`my-app`) → Vercel, on a friend's account

## The decision

Deploy to Vercel **from a friend's GitHub + Vercel account**, to avoid consuming the Hobby-tier
quota already used by an existing Next.js project on the owner's own Vercel account.

### Steps, as agreed

1. The friend creates a **new empty repository** in his GitHub account.
2. Add it as a second remote in this local clone.
3. Set this repository's git identity to **his** name and email — **repo-local, not global**.
4. Push the codebase to his repository.
5. He imports it into **his** Vercel account, **Root Directory: `my-app`**.
6. Vercel builds and deploys from there.

## Why the identity change is actually required

Not cosmetic. Vercel's docs state that on the Hobby plan, deployment requires the **commit author
to match the Hobby team's owner**, verified through their linked Git login. A commit authored by
anyone else is refused with *"commit author does not have contributing access"*.

The same page: **"the Hobby Plan does not support collaboration for private repositories."**

> [Vercel — troubleshoot project collaboration](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)

### Identity is not authentication

| | What it does | How it is set |
|---|---|---|
| **Git author** | The name/email stamped *on the commit*. What Vercel checks. | `git config user.email` |
| **Push credentials** | Who GitHub lets write to the repo. | His login, or a collaborator invite |

Setting his email does **not** let you push to his repo. Cleanest arrangement: **he adds you as a
collaborator on the GitHub repository**, so you push with your own GitHub login while commits are
*authored* as him. Vercel only inspects the author.

### Commands

Run **inside this repository**, no `--global`:

```bash
git config user.name  "His Name"
git config user.email "his-github-email@example.com"

git remote add friend https://github.com/<his-username>/<repo>.git
git push friend <branch>
```

Verify before pushing:

```bash
git config --show-origin --get user.email   # must point at .git/config, not ~/.gitconfig
```

> ⚠️ Affects **future** commits only. Existing history is authored as
> `Prajwal Raj <prajwalraj2709@gmail.com>`. **The commit at the tip of the deployed branch must be
> authored as him**, or the first deploy is refused.

> ⚠️ With two remotes, always be explicit: `git push origin …` vs `git push friend …`.

## CI/CD — nothing to build

Vercel redeploys on every push to the connected branch; other branches get preview deployments.
With Root Directory set to `my-app`, changes confined to `apps/` normally skip the frontend build.
No GitHub Actions needed.

## What this costs — accepted knowingly

| Cost | Detail |
|---|---|
| **Authorship** | Every commit permanently attributed to him. No GitHub contribution history for your own work here. |
| **No Vercel access** | If his repo is private, Hobby allows no collaborators — you cannot see logs, env vars or settings. |
| **Dependency** | Domain, env vars, plan changes all go through him. |
| **Non-commercial** | Vercel Hobby forbids commercial use. Revenue means moving, or Pro at $20/mo. |

Accepted because the project is in development, with no users, revenue or domain.

## The alternative that was recommended instead

**Use your own Vercel account** and watch the Usage tab. The quota fear is probably overstated:
Hobby allows 100 GB/month of data transfer across the account, and **video bytes never pass
through Vercel** — R2 serves thumbnails and HLS straight to the browser, with no egress charge.
Vercel only serves the Next shell (HTML/JS/CSS), a few hundred KB per visit. Reaching 100 GB takes
hundreds of thousands of page views across both projects.

If the accounts must stay separate, **Cloudflare Pages** is a cleaner fallback than a friend's
account: your own account, no commit-author rule, same company already serving your video bytes.

**Revisit when:** a real domain, the first real users, or any revenue.

---

# Part 2 — API and Worker → Railway

## The decision

**One Railway account (your own), Free plan, one project, both services.** Deploy both, verify the
system end to end, then **keep the worker paused and resume it only when uploading**.

Rejected: using two Railway accounts (yours + a friend's) to double the credit. Railway's terms
limit users to one account each, and it would add a second dependency for a very small gain.

## What Railway actually charges for — verified

| | |
|---|---|
| **Builds are free** | Railway does not charge for build CPU, build memory, base-image downloads, image exports or image storage |
| **Running containers are metered** | CPU **$0.00000772** per vCPU-second · memory **$0.00000386** per GB-second · plus outbound traffic |
| **Idle still costs** | Memory keeps accruing while a service sits idle. A running service bills whether or not it is handling requests. |

> [Railway — pricing](https://railway.com/pricing) · [Railway — plans](https://docs.railway.com/pricing/plans)

**This settles the build question.** It does not matter whether Railway builds the image or GitHub
Actions builds it and pushes to a registry — **build time is free either way**, so letting Railway
build from the Dockerfile is strictly simpler. Revisit the GitHub Actions route only when you want
tests gating deploys, which is a CI question, not a cost one.

## Free plan limits — verified

| | |
|---|---|
| Projects / services | **1 project, up to 3 services** — the API and worker fit |
| Per service | up to 1 vCPU, **0.5 GB RAM**, 0.5 GB volume |
| Monthly credit | **$1** of usage (current docs; some older pages say $5 — check before relying on it) |
| Sleeping | Services go idle after ~5–10 min with **no outbound traffic**, and wake on the next request |
| Custom domains | **Not included** — `*.up.railway.app` only |
| Running out | Services stop until the next billing cycle |

> [Railway — free plan](https://docs.railway.com/pricing/free-plan)

### ⚠️ The $1 credit does not cover an always-on service

Working from Railway's published rates, one service at 0.5 GB, **memory alone**:

```
0.5 GB × $0.00000386 /GB/s  =  $0.00000193 /s
                            =  $0.167 /day
$1 ÷ $0.167                 ≈  6 days
```

So **one always-awake service exhausts the free credit in under a week**, before counting CPU or
egress. Two always-awake services, about three days.

This is survivable only because of how the two services differ:

- **The API sleeps.** With no traffic it idles after ~5–10 minutes and stops billing. For a
  development deployment nobody is hitting, it costs very little. The price is a cold start on the
  first request.
- **The worker does not sleep.** BullMQ polls Redis continuously, and **polling is outbound
  traffic**, which is exactly what keeps a service awake. A deployed worker would stay up 24/7 and
  burn the credit in days.

And worse: **even if the worker did sleep, a job landing in Redis would not wake it.** Railway
wakes a service on an *inbound request*, and the worker has no inbound traffic — it pulls from
Redis. A sleeping worker would simply never notice the job.

**Hence the pause/resume plan**, which is the right conclusion.

## Pause and resume the worker

In the Railway dashboard, remove the worker service's active deployment to stop it; redeploy when
you need it. A stopped service is not billed. Jobs pushed to Redis while it is stopped **wait
safely in the queue** and are processed when it starts — BullMQ persists them.

> Even simpler for development: **don't deploy the worker at all.** Run it on your laptop
> (`npm run dev -w worker`) only while uploading. It uses the same Supabase, Upstash and R2, so it
> behaves identically, costs nothing, and you watch the logs directly.

## CI/CD for the API and worker

Connect the GitHub repo to each Railway service, pick the branch, and set **watch paths** so each
service only rebuilds when its own code changes:

| Service | Watch paths |
|---|---|
| `apps/api` | `apps/api/**` |
| `apps/worker` | `apps/worker/**` **and `apps/api/prisma/**`** |

> ⚠️ The worker's second watch path is not optional. The worker has no Prisma schema of its own and
> generates its client from the API's — see [`DEPLOYMENT.md`](./DEPLOYMENT.md) §3.1. Without it, a
> schema change rebuilds only the API and leaves the worker running against a stale client.
> This disappears once `packages/database` is extracted
> ([`IMPROVEMENTS.md`](./IMPROVEMENTS.md) §5).

## Does the API depend on the worker?

**No.** The API is fully standalone — it writes to Postgres and pushes jobs to Redis, and does not
care whether anything consumes them. Without a worker, uploads simply stay `UPLOADED` and never
become `READY`.

The dependency runs the other way, and only at build time: the worker borrows the Prisma client
generated from the API's schema.

**Revisit when:** the first real users arrive, or the worker needs to be always-on. At that point
Hobby at $5/mo (including $5 of usage) is the obvious step — it also unlocks custom domains.

---

# Part 3 — Is Railway actually the cheapest? Compared

Researched 2027-01-01 against each provider's own pages. **Caveat up front: almost nothing
returned 2027-dated pricing.** Most figures are the latest published, several providers'
own pages contradict each other, and two options have materially worse terms than their
reputation suggests. Treat every number as "confirm in the dashboard before relying on it".

## What the two workloads actually need

| | API (`apps/api`) | Worker (`apps/worker`) |
|---|---|---|
| Shape | small Node container, bursty, low traffic | ffmpeg, CPU-heavy in bursts, **polls Redis continuously** |
| Tolerates sleeping? | **Yes** — a cold start in dev is fine | **No** — polling keeps it awake, and nothing inbound can wake it |
| Needed right now? | yes, always | only while uploading |

That second column is what disqualifies most "free" tiers. A queue poller is the worst possible
fit for scale-to-zero billing.

## The options

| Provider | Free tier | Paid entry | Fits the API? | Fits the worker? |
|---|---|---|---|---|
| **Railway** | 1 project / 3 services, 0.5 GB each, **$1/mo credit** (docs conflict: some say $5) | Hobby **$5/mo** incl. $5 usage | ✅ sleeps when idle | ⚠️ only if paused between uploads |
| **Render** | 750 h/mo web services, spins down after **15 min**, ~1 min wake | Starter ~**$7/mo** per service | ✅ good | ❌ **no free background workers at all** |
| **Google Cloud Run** | **240k vCPU-s + 450k GiB-s/mo** (CPU always allocated), or 180k + 360k request-based; **2M requests** | pay-per-use beyond free | ✅ excellent — true scale-to-zero | ❌ poor — a poller defeats scale-to-zero |
| **Fly.io** | **none found** — the old 3×256 MB allowance appears gone | `shared-cpu-1x` 256 MB ≈ **$1.94–2.19/mo** (their own pages disagree) | ✅ | ✅ cheapest always-on container |
| **Oracle Always Free** | A1 ARM: docs say 3,000 OCPU-h + 18,000 GB-h/mo, but **reportedly halved mid-2026** to 1,500/9,000 with a 2 OCPU / 12 GB cap | — | ✅ | ✅ but see risks |
| **Hetzner** | none | CPX11 2 vCPU / 2 GB ≈ **€4.15/mo**, 20 TB traffic (EU) | ✅ | ✅ both on one box |
| **DigitalOcean** | **static sites only** — 3 apps, 1 GiB transfer each | resource-based; Basic/Pro tiers **removed** | ❌ no free container | ❌ no free worker |
| **AWS** | **$100 credit, expires in 6 months** — a trial, not a free tier | pay-as-you-go | ⚠️ only while credits last | ⚠️ same |

## The decisive findings

**Render is out for the worker.** Render has **no free plan for background workers** — not a small
allowance, none. Cron jobs and private services too. So the "750 free hours" headline does not
apply to the half of your system that actually needs compute.

**Cloud Run has the most generous free tier by far** — 240,000 vCPU-seconds and 450,000 GiB-seconds
a month dwarfs Railway's ~$1. For the **API** it is genuinely excellent: true scale-to-zero, wakes
on request, 2M free requests. For the **worker** it is a bad match: Cloud Run's model is
request-driven, and a process that sits polling Redis is precisely what it is not built for. It
also requires a card at signup. The free tier is aggregated per billing account and resets monthly.

**Fly.io's free allowance looks gone.** The "3 free VMs" figure circulating online traces to a 2022
archived page. Current pages show no free plan. At ~$2/month per 256 MB machine it is still the
cheapest *always-on* container of anything here — but it is paid, not free. Stopped machines still
bill $0.15/GB of root filesystem per month.

**Oracle Always Free is the riskiest "free".** Oracle's own docs still advertise 3,000 OCPU-hours
and 18,000 GB-hours monthly, but multiple 2026 reports say the A1 allowance was **quietly halved**
with no announcement, and community threads describe instances being disabled under a new
2 OCPU / 12 GB cap. Oracle also **reclaims idle instances** — low CPU/memory over a 7-day window —
which is a strange hazard for a worker that is deliberately idle most of the time. Great value when
it works; not something to depend on.

**DigitalOcean App Platform has no free container tier.** Its free offering is **static sites
only** — three apps, 1 GiB outbound transfer each. Neither your API nor your worker qualifies.
DigitalOcean's own FAQ also says the Basic and Professional tiers were **removed** in favour of
resource-based pricing, so the "$5/month" figure still quoted on review sites is stale. A plain
**Droplet** (their VPS) is the realistic DigitalOcean route, which puts it in the same category as
Hetzner but more expensive.

**AWS no longer has a free tier in the sense people mean.** Since the 2025 change, a new account
gets **$100 in credits** (up to $100 more for completing activities), and the free plan **expires
after 6 months or when the credits run out, whichever comes first**. That is a trial. The free plan
also blocks services that would burn credits quickly. Sources disagree on whether expiry is 6 or 12
months. There are ~30 "always free" service allowances (Lambda among them), but nothing that gives
you a free always-on container. For this project AWS means real bills plus far more setup than
Railway — the worst of both.

**Hetzner is the cheapest predictable always-on option.** ~€4/month buys 2 vCPU / 2 GB running
*both* containers with 20 TB of traffic. No sleeping, no credit to exhaust, no reclamation. The
cost is that you own the OS: patching, restarts, TLS, monitoring. Note their 2026 price rises and
that CX22 may no longer be orderable — confirm current plans.

> Worth knowing: a single Hetzner box running both containers under Docker Compose is exactly what
> the deleted `docker-compose.yml` was shaped for. It is recoverable:
> `git show 3d0d829:docker-compose.yml > docker-compose.yml`

## Ranked: which free tier is actually best

"Cheapest free" splits by workload, because the worker is what breaks every free tier.

### For the API — plenty of good free options

| Rank | | Why |
|---|---|---|
| **1** | **Google Cloud Run** | By a wide margin the most generous: 240k vCPU-s + 450k GiB-s + 2M requests **every month, permanently**. Not a trial. Scales to zero, wakes on request — exactly an API's shape. Cost: needs a card, and GCP is more setup than the others. |
| **2** | **Render** | 750 h/month, free indefinitely, genuinely simple. Spins down after 15 min; ~1 min cold start is the price. |
| **3** | **Railway** | Smallest allowance ($1/mo), but it sleeps when idle and is the easiest thing here to set up. |

### For the worker — almost nothing is free

| | |
|---|---|
| **Oracle Always Free** | The **only** provider that can run an always-on worker at genuinely $0. But the A1 allowance was reportedly halved in 2026, and Oracle **reclaims idle instances** — a bad fit for something idle by design. |
| **Railway, paused** | $1/mo credit stretches fine if the service is only up while you upload. Manual, but predictable. |
| Render | ❌ **no free background workers.** Not a small allowance — none. |
| Cloud Run | ❌ request-driven billing vs. a queue poller. Wrong shape. |
| Fly.io / DigitalOcean / AWS | ❌ no free always-on container (AWS's is a 6-month credit trial). |

### The genuinely cheapest answer

**Don't host the worker at all yet.** Run it on your laptop (`npm run dev -w worker`) while
uploading. It connects to the same Supabase, Upstash and R2, so it behaves identically — and you
watch the logs directly instead of through a dashboard.

That leaves only the API needing a host, and **Cloud Run's free tier covers an API like this
indefinitely**. Total: **$0/month, permanently**, with no credit to exhaust and nothing to pause.

The trade-off is honest: videos only transcode when your laptop is on and the worker is running.
Given that today you are the only uploader, that is barely a constraint — and it stops being
acceptable the moment anyone else uploads, which is also when Part 4 becomes urgent.

## Verdict

**Railway remains the right choice for now, and not because it is cheapest — it is not.** It is the
fastest path to seeing the system live, which is the stated goal. With the worker paused between
uploads, the $1 credit is plausibly enough for an API that sleeps.

The comparison only starts to matter **when the worker must be always-on**, i.e. when people other
than you upload. At that point:

| If you want… | Choose |
|---|---|
| Least effort, stay put | Railway **Hobby $5/mo** — also unlocks custom domains |
| Cheapest always-on, still managed | **Fly.io** ≈ $2/mo per machine |
| Cheapest overall, predictable, happy to run a server | **Hetzner** ≈ €4/mo for both containers |
| Best free tier for the API *specifically* | **Cloud Run** — and keep the worker elsewhere |

A defensible split later: **API on Cloud Run** (free, scales to zero, perfect fit) and **worker on
Fly.io or Hetzner** (always-on, cheap). That is more moving parts than is worth it today.

**Sources** (all checked 2027-01-01): [Railway pricing](https://railway.com/pricing) ·
[Railway free plan](https://docs.railway.com/pricing/free-plan) ·
[Render free tier](https://docs.render.com/free) ·
[Render pricing](https://render.com/pricing) ·
[Cloud Run pricing](https://cloud.google.com/run/pricing) ·
[Fly.io pricing](https://fly.io/docs/pricing/) ·
[Oracle Always Free resources](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm) ·
[Hetzner cloud](https://www.hetzner.com/cloud/regular-performance) ·
[DigitalOcean App Platform pricing](https://docs.digitalocean.com/products/app-platform/details/pricing) ·
[AWS Free Tier FAQs](https://aws.amazon.com/free/faqs/)

---

# Part 4 — ⚠️ A premise of the worker plan does not hold

The pause/resume plan rests on "only the admin uploads videos, so the worker is needed rarely."
**That is not what the code does.** Checked 2027-01-01:

| | |
|---|---|
| `POST /api/v1/auth/register` | **public** — anyone can create an account |
| `POST /api/v1/videos/uploads/presign` | `requireAuth` **only — no role check** |
| `video.service.ts:111` | `const moderation = role === 'USER' ? 'PENDING' : 'NONE';` |

So **any person who registers can upload a video**, and that upload enqueues a transcode job. The
`USER` role does not block uploading — it only marks the result `moderation: PENDING` so it is not
published.

**Moderation protects publication, not compute.** A stranger cannot get a video onto the site, but
they *can* make your worker transcode it, consuming Railway credit, Upstash commands and R2 storage.

While the deployment is unlisted and nobody knows the URL, this is theoretical. It stops being
theoretical the moment the site is shared. Options, in increasing order of effort:

1. **Restrict presign to trusted roles** — add `requireRole('ADMIN', 'CREATOR', 'MODERATOR')` to
   the two upload routes. One line, and it matches the stated product intent that only the admin
   uploads for now.
2. **Close registration** while in development.
3. **Rate-limit uploads per user** — related to the missing rate limiting in
   [`IMPROVEMENTS.md`](./IMPROVEMENTS.md) §2.

Option 1 is the one that makes the worker pause/resume plan actually true.

---

# Part 5 — The split option: Cloud Run (API) + Railway (worker) + Vercel (frontend)

*Discussed 2027-01-01, after the provider research in Part 3. This is an **alternative** to Part 2's
"both on Railway", not a replacement for it — both are recorded so the choice stays visible.*

## The shape

| Service | Host | Plan | Billing shape |
|---|---|---|---|
| `my-app` (frontend) | **Vercel** (friend's account) | Hobby | free, non-commercial |
| `apps/api` | **Google Cloud Run** | pay-per-use, inside free allowance | per request + per vCPU-second |
| `apps/worker` | **Railway** (own account) | Free, paused between uploads | per second of uptime |
| Postgres / Redis / Storage | Supabase / Upstash / R2 | free tiers | unchanged |

## Why it works at all

**The API and the worker never talk to each other directly.** Verified in the code: there is no
`WORKER_URL`, no service-to-service HTTP call, no shared port. The only link is the BullMQ queue —
`apps/api/src/lib/queue.ts` enqueues, `apps/worker/src/queue/worker.ts` consumes — plus the shared
Postgres row and the shared R2 bucket.

```
browser ──> Vercel (frontend) ──> Cloud Run (API) ──┬──> Supabase (Postgres)
                                                    ├──> Upstash (Redis queue) ──> Railway (worker)
                                                    └──> R2 (presigned PUT)            │
                                                                                       └──> R2 + Postgres
```

So the two can sit on different hosts with no code change at all, **provided both point at the same
Postgres, the same Redis and the same bucket**. `DATABASE_URL`, `REDIS_URL` and the five `R2_*`
variables must be identical in both environments — that is the whole integration contract.

## What it costs

**Cloud Run (API) — $0 while inside the allowance.** Per month, permanently, not a trial:

| | CPU always allocated | Request-based billing |
|---|---|---|
| vCPU-seconds | 240,000 | 180,000 |
| GiB-seconds | 450,000 | 360,000 |
| Requests | 2,000,000 | 2,000,000 |

Those two columns are why the figures quoted online disagree — they are two billing modes, not two
sources contradicting each other. Confirm against
[Cloud Run pricing](https://cloud.google.com/run/pricing) before relying on either number.

**Railway (worker) — the $1 credit now covers twice as long.** Moving the API off Railway leaves the
whole monthly credit to one service:

```
0.5 GB × $0.00000386/GB-s × 86,400 s  =  $0.167/day
$1 credit ÷ $0.167                    ≈  6 days of continuous uptime
```

With both services on Railway that runway was roughly **3 days**. On its own the worker gets **~6**.
That is a real gain, but it does **not** remove the need to pause it — see below.

**Vercel (frontend) — $0.** Unchanged from Part 1, with the same ToS caveat.

## Cloud Run: what was asked, and the honest answer

> *"Cloud Run doesn't have any services limit, right? We can run any services and we won't be
> paying unless we go out of that free thing?"*

**Roughly yes, with three qualifications.**

1. **Not a per-service limit.** The free allowance is a monthly pool of compute and requests
   **aggregated across the whole billing account**. It is not tied to a service count, so the number
   of services you deploy is not itself what costs money — total usage is.
2. **Past the pool you are billed, and a card is on file.** Cloud Run requires billing enabled at
   signup. There is no hard stop by default. **Set a budget alert** (Billing → Budgets & alerts) —
   this is the one setup step that should not be skipped.
3. **The allowance resets monthly and is permanent** — it is not the 90-day / $300 GCP trial credit.
   The trial credit is separate and does expire.

## Why the worker still can't go on Cloud Run

Cloud Run bills per request and scales to zero. A BullMQ worker does the opposite: it holds a
long-lived blocking connection to Redis and waits. Under request-based billing there is no request
to attach that time to; under always-allocated CPU it would consume the allowance around the clock.
A queue consumer is simply not the shape Cloud Run is built for — which is exactly why the worker
needs a different home in this plan.

## What this setup costs you in effort

| | |
|---|---|
| **Two dashboards** | Cloud Run and Railway, instead of one Railway project. Two sets of env vars to keep in sync. |
| **Two build pipelines from one repo** | Railway watches `apps/worker/**` — but the worker's image **also** depends on `apps/api/prisma/schema.prisma`, because the worker has no schema of its own (`apps/worker/src/lib/db.ts`: *"Uses the client generated from apps/api's schema"*). **Add `apps/api/prisma/**` to the worker's watch paths**, or a schema change ships to the API and silently not to the worker. |
| **More GCP setup** | Artifact Registry, a service account, `gcloud` or a GitHub Action. Railway is click-to-deploy; Cloud Run is not. |
| **Worker still needs pausing** | Railway free sleeps a service after ~5–10 min with no traffic, but the worker polls Redis continuously — that is outbound traffic, so **it never sleeps on its own**. Six days of credit, then it stops. Pause it between uploads exactly as in Part 2. |
| **CORS moves** | `CORS_ORIGINS` on the API becomes the Vercel domain; the R2 bucket policy needs that origin too. The worker needs no CORS at all. |

## When this option is the right one

**Choose the split if** you want the API on a free tier that will not run out — Cloud Run's
allowance is permanent, so the API keeps working in month two, month six and month twelve without
topping anything up. The $1 Railway credit does not.

**Stay with Part 2 (both on Railway) if** the goal is to get the system live quickly and learn one
deployment well. Two hosts means two things to debug the first time something fails.

**The cheapest of all three** is still Part 3's answer: API on Cloud Run, worker on your laptop,
$0/month permanently — at the cost of videos only transcoding while your laptop is running it.

A reasonable path: deploy this way, **but leave the worker off Railway at first** and run it locally.
If the laptop-worker becomes annoying, add the Railway service then — nothing else changes, because
the worker's only contract is Redis + Postgres + R2.
---

## Status

**Frontend**
- [x] Decided: friend's Vercel account, development phase
- [ ] Friend creates the repository and adds you as a collaborator
- [ ] Local git identity set (repo-scoped)
- [ ] Code pushed to his remote
- [ ] Vercel project created, Root Directory `my-app`
- [ ] `NEXT_PUBLIC_API_URL` pointed at the deployed API

**API + Worker**
- [x] Decided: one Railway account, Free plan, both services, worker paused between uploads
- [x] Settled: let Railway build the images — build time is not billed
- [ ] **Open:** Part 2 (both on Railway) vs. Part 5 (API on Cloud Run, worker on Railway) — undecided
- [ ] Dockerfiles created and test-built locally (they exist only inside `DEPLOYMENT.md`)
- [ ] Railway project created, both services connected with watch paths
- [ ] `CORS_ORIGINS` updated from localhost to the Vercel domain
- [ ] R2 CORS policy updated with the Vercel origin
- [ ] End-to-end verified, then the worker paused

**Before sharing the URL with anyone**
- [ ] Restrict upload presign to trusted roles (Part 4)
- [ ] Rate limiting on `/auth/*` ([`IMPROVEMENTS.md`](./IMPROVEMENTS.md) §2)
