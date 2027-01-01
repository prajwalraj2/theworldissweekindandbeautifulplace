# Improvements & Future Advancements

Known weaknesses, deferred decisions, and the reasoning behind each — so they are
chosen deliberately rather than rediscovered later.

Nothing here is a blocker. The stack works end to end. These are the things that
will matter as the project grows past one developer and one test video.

_Last updated: 2026-12-31_

---

## 1. Authentication — token storage ⚠️ the big one

### What we do today

`my-app/src/components/providers/auth-provider.tsx`:

```
access token   → React useRef (memory)   — 15 min TTL, lost on page reload
refresh token  → localStorage            — 30 day TTL, survives reload
```

On mount the provider reads the refresh token from `localStorage`, exchanges it at
`POST /auth/refresh` for a fresh pair, then loads `/auth/me`. `authFetch` attaches the
access token and, on a 401, refreshes once and retries.

The API side is solid: refresh tokens are **opaque random bytes**, only their
**HMAC-SHA256 is stored**, and every use **rotates** them — the presented token is
revoked and a new one issued.

### Why it is like this

It is the path of least resistance for a client-rendered app, and it genuinely works.
Keeping the access token in memory is a real security decision — it is the
higher-value credential and it is never persisted anywhere a script can read it later.

### The problem

**A. `localStorage` is readable by any JavaScript running on the origin.**

Any XSS — a compromised npm package, a bad third-party script, an unescaped render —
can read the refresh token and exfiltrate it. With it an attacker mints access tokens
for up to 30 days, from anywhere, with no further access to the victim's machine.

An httpOnly cookie cannot be read by JavaScript at all. That is the entire difference.

**B. There is no server-side route protection.**

`/admin` and `/studio` have no `proxy.ts` guarding them. The HTML is served to anyone
who asks; gating happens only after JavaScript loads and `useAuth` resolves.

To be clear about severity: **no data leaks.** Every API call is authorized server-side,
so an unauthenticated visitor sees an empty shell. What leaks is the existence and
structure of admin routes, and the UX is wrong — a brief flash of admin chrome before
the redirect.

**C. Authenticated pages cannot be server-rendered.**

Because the token lives in browser memory, Server Components can never see it. All 14
authenticated pages are `'use client'` by necessity. The cost: no SSR for admin/studio,
slower first paint, more JS shipped, and no server-side data fetching on those routes.

### How bad is it, honestly

| Threat | Exposure |
|---|---|
| Attacker with no access | None. API authorizes every call. |
| Stolen access token | 15 min, then useless. |
| **XSS on the origin** | **Refresh token stolen → 30 days of access.** |
| Stolen DB backup | Low. Only HMACs are stored, not tokens. |
| CSRF | None — bearer tokens, not cookies. (Note: cookies would *introduce* this, needing `sameSite`.) |

So the risk is almost entirely **conditional on an XSS**. A Next.js app with no
`dangerouslySetInnerHTML` and no third-party scripts has a small attack surface.
This is a real weakness, not an emergency.

### ⚠️ Constraint this analysis originally missed: the Flutter client

The sections above were written without reference to `my-app/docs/TARGET_ARCHITECTURE.md`,
which names **a future mobile app (Flutter)** as a first-class client of the same API, and
`my-app/docs/BACKEND_DESIGN.md` §5, which states the reason for bearer tokens outright:

> "Bearer header for web *and* Flutter — **no cookies required, so mobile works identically**."

So the current scheme is not just the path of least resistance — **it is a deliberate product
decision**, and httpOnly cookies are a browser-only mechanism a Flutter app cannot take part
in the same way.

This does not rule cookies out, but it changes the shape and the cost of every option below:

- The API must **keep** accepting bearer tokens and a refresh token in the request body,
  because that is the only thing mobile can use.
- Cookies therefore become a **web-only layer on top** (a Next BFF), not a replacement. You
  would be running and maintaining **two authentication paths**, not migrating from one to
  the other.
- That makes Options 2 and 3 meaningfully more expensive than the estimates below, which
  assumed a single path.

A normal and defensible end state is exactly that: BFF-with-cookies for the browser, bearer
for Flutter. But it should be chosen knowingly, not drifted into.

### Options

**Option 1 — keep it, reduce blast radius** _(recommended now)_
- Shorten `REFRESH_TOKEN_TTL_DAYS` from 30 to ~7. Rotation already limits replay.
- Add a Content-Security-Policy to make XSS harder to exploit.
- Add a non-httpOnly marker cookie at login (role + expiry, **not** the token) purely so
  `proxy.ts` can redirect unauthenticated users. It is forgeable, so it is UX only —
  never trust it for authorization.
- **Cost:** low. **Fixes:** B partially. **Does not fix:** A or C.

**Option 2 — httpOnly cookies via a Next BFF** _(the proper fix)_
- Route handlers in `my-app` own login/refresh/logout and set httpOnly, `secure`,
  `sameSite=lax` cookies. Server Components read the token via `cookies()`.
- **Fixes:** A, B and C completely.
- **Cost:** high. Rewrites `AuthProvider` and all 19 consumers, adds route handlers,
  needs CSRF protection (cookies are sent automatically), and client components must
  proxy through Next instead of calling the API directly.

**Option 3 — hybrid**
- Refresh token in an httpOnly cookie; access token stays in memory. A route handler
  exchanges the cookie for an access token.
- **Fixes:** A. **Partially:** B. **Does not fix:** C.
- **Cost:** medium. Touches `AuthProvider` and adds two route handlers; the 19 pages
  mostly keep working because `authFetch` keeps its shape.

### Recommendation

Take **Option 1 now** (an afternoon). It is the only option that does not fork the auth
path, and it is compatible with Flutter by construction.

Revisit Option 3 only once the Flutter client's auth flow is actually designed — deciding
the web's cookie strategy before then risks building a BFF that mobile has to work around.
Option 2 only becomes worth it if server-rendered authenticated pages are needed for SEO or
performance, which for `/admin` and `/studio` they are not.

**Trigger to act:** the first real user account, or the first third-party script added
to the frontend.

---

## 2. No rate limiting on the API

`POST /auth/login` and `/auth/register` accept unlimited attempts. `apps/api/src/server.ts`
has `helmet`, `cors`, `express.json` and `pino-http` — no limiter.

Passwords are bcrypt with cost 12, so each guess is expensive for the attacker, but
also for the server: a few hundred concurrent login attempts will saturate the event
loop and take the whole API down. That makes it a **DoS vector as much as a
credential-stuffing one**.

→ Add `express-rate-limit` on `/auth/*`: strict on login/register, looser elsewhere.
Low effort, high value. Arguably should be done before deploying anywhere public.

---

## 3. Refresh tokens accumulate forever

Every login and every refresh inserts a row into `refresh_tokens`. Nothing ever deletes
them — revoked and expired rows stay indefinitely. One active user rotating every 15
minutes produces ~96 rows a day.

→ A periodic job (or a `DELETE` on `expiresAt < now()` at login) keeps the table honest.

---

## 4. Everything is uncached

All public reads pass `cache: 'no-store'`, so `/` and `/video/[slug]` hit the API on
every request — visible as ~1s server-side render times in the dev logs.

That is the right default while data changes constantly. Once content settles:
- `revalidate` on the feed and category lists (they change rarely)
- `revalidateTag` from the admin side when a video is published
- Keep `no-store` for anything user-specific

---

## 5. No shared `packages/`

The root `package.json` declares `workspaces: ["apps/*", "packages/*"]` but `packages/`
does not exist. The worker has **no Prisma schema of its own** and depends on the client
generated from `apps/api` being hoisted into the root `node_modules`.

This works, but it is implicit and fragile: `prisma generate` must always be run from
`apps/api`, and nothing enforces that the worker's assumptions about the schema hold.
`TARGET_ARCHITECTURE.md` calls for `packages/database` shared by both.

Frontend types are hand-mirrored in `my-app/src/lib/api.ts` and can silently drift from
the API's Zod schemas — the `getByIdForOwner` bug (a field missing from a `select`) is
exactly the class of error a shared contract would prevent.

→ Extract `packages/database` (Prisma schema + client) and `packages/contracts`
(Zod schemas + inferred types) consumed by all three apps.

---

## 6. Route prefix collision waiting to happen

`apps/api/src/server.ts` mounts two routers on the same prefix:

```ts
app.use('/api/v1/videos', videosRouter);
app.use('/api/v1/videos', interactionsRouter);  // falls through
```

It works because their paths do not overlap today. The moment `videosRouter` gains a
route matching `/:id/like`, `/:id/save` or `/:id/view`, interactions break **silently** —
no error, just the wrong handler.

→ Either merge interactions into the videos router, or mount them somewhere explicit.

---

## 7. No tests

`my-app` carries `vitest`, `@playwright/test`, `@testing-library/react` and
`@testing-library/jest-dom` with **zero config files and zero test files**. The API and
worker have no test tooling at all.

Highest value first:
1. The upload state machine (`PENDING → UPLOADED → PROCESSING → READY/FAILED`)
2. Auth: rotation, revocation, expiry
3. Category tree: cycle prevention, subtree queries
4. RBAC: each role against each endpoint

---

## 8. Operational gaps

- **Metrics are exposed but unscraped.** `/api/v1/metrics` serves Prometheus; nothing reads it.
- **Worker failures are invisible.** A video goes `FAILED` with `processingError` set and
  nobody is notified.
- **No CI.** No automated typecheck, lint or build on push.
- **Upstash free tier is 500k commands/month** and the worker polls while idle. Fine for
  development; needs watching with continuous workers.
- **Orphaned R2 objects.** Deleting a video wipes its prefix, but a presign that is never
  completed leaves the original in R2 with no cleanup path.

---

## 9. Product gaps

Built in the API, absent or thin in the UI:

- Password reset and email verification do not exist anywhere
- `VideoVisibility` (PUBLIC/UNLISTED/PRIVATE) exists in the schema but no UI sets it
- `CREATOR` role can be granted (`/admin/users` → role dropdown → `PATCH /users/:id/role`),
  but nothing in the app treats a CREATOR differently from a USER — the role has no effect yet
- No pagination UI — the feed takes the first 20 and stops
- No "my likes"/"my saves" beyond `/library`
