# Migration Plan

Working tracker. Rewritten 2026-12-31 against the **verified** state of the repo —
the previous version was written against an older commit and was largely wrong.

---

## Status: the stack works end to end

Verified by a real browser upload on 2026-12-31:

```
Next.js :3000  →  API :3001  →  Supabase (api schema)
                      ↓
                 Upstash Redis (TLS)  →  Worker :3002  →  ffmpeg
                                                ↓
                                      Cloudflare R2  →  HLS playback
```

| Component | State |
|---|---|
| Supabase, `api` schema | ✅ migrated + seeded |
| `apps/api` :3001 | ✅ all modules |
| `apps/worker` :3002 | ✅ 4-rung HLS ladder |
| Upstash Redis | ✅ TLS, eviction off |
| Cloudflare R2 | ✅ token + public read + **CORS** (browser PUT confirmed) |
| `my-app` :3000 | ✅ public, auth, studio, admin |

**`my-app` no longer touches the database.** Prisma is gone from `app/` and `src/`;
NextAuth is gone. All data comes from the API.

---

## What is already built

**Public** — Server Components, no auth: `/`, `/search`, `/video/[slug]`
**Auth** — `AuthProvider`: login, signup, logout, refresh-on-401, `/login`, `/signup`
**Account** — `/account`, `/library` (saved)
**Studio** — `/studio`, `/studio/upload` (presign → PUT → complete), `/studio/videos`, `/studio/videos/[id]`
**Admin** — `/admin`, `/admin/categories`, `/admin/moderation`, `/admin/users`, `/admin/videos`, `/admin/upload`

### Auth design (decided, keeping)

```
access token  → memory (useRef)     — not persisted, dies on reload
refresh token → localStorage        — survives reload, readable by injected scripts
```

Rejected httpOnly cookies: all 14 authenticated pages are already Client Components
built on this, and the API enforces authorization server-side regardless. Revisit only
if server-rendered authenticated pages become necessary.

**Accepted consequences:**
- No SSR for authenticated pages.
- Server Components can never authenticate.
- XSS can exfiltrate a refresh token. Mitigation is the API's rotation-on-use.

---

## Open work

### 1. No server-side route protection ⬅️ **highest value**

- [ ] Add **`proxy.ts`** at `my-app/` root gating `/admin` and `/studio`

`/admin` and `/studio` ship their HTML to anyone; gating happens only after JS loads.
Data is safe (the API rejects unauthorized calls) but the routes are open.

> **Next 16:** `middleware.ts` is deprecated — the convention is now **`proxy.ts`**,
> exporting a named `proxy` or a default function, with the same `config.matcher`.
> Note the token lives in memory, not a cookie, so `proxy.ts` cannot see it.
> Real gating needs either a readable marker cookie set at login, or accepting that
> this stays a client-side concern.

### 2. Dead links

- [ ] `/about`, `/contact`, `/privacy`, `/terms` — linked from the footer, no routes exist

### 3. Consistency pass (optional)

`src/lib/api.ts` now exports `authed.*` wrappers for all 20 authenticated endpoints.
Pages still call `authFetch('/raw/path')` with inline types.

- [ ] Migrate pages to `authed.*` so paths and shapes live in one place
- [ ] Replace the inline XHR in `studio/upload` with `uploadToStorage()`
- [ ] Drop page-local type declarations in favour of the shared ones

### 4. Polish

- [ ] `loading="eager"` / `priority` on above-the-fold thumbnails (Next logs an LCP warning)
- [ ] `/video/[slug]` takes ~1s server-side per request — all uncached (`cache: 'no-store'`).
      Consider `revalidate` for public reads.

---

## Backend / infra debt

- [ ] **`packages/` does not exist** though the root `workspaces` declares it. The worker has
      no schema of its own and depends on the Prisma client generated from `apps/api` being
      hoisted. `TARGET_ARCHITECTURE.md` calls for a shared `packages/database`.
- [ ] `interactionsRouter` shares the `/api/v1/videos` prefix with `videosRouter` and works by
      falling through — breaks silently if `videosRouter` gains a conflicting `/:id/*` route.
- [ ] `my-app` is outside the root workspace (separate `npm install`). Intentional?
- [ ] No tests. `my-app` carries vitest + playwright + testing-library with zero config/files.
- [ ] Prisma warns `package.json#prisma` is deprecated → move seed config to `prisma.config.ts`
      before Prisma 7.
- [ ] Upstash free tier is 500k commands/month and the worker polls while idle — stop it when
      not testing.

---

## Done

- [x] Monorepo running: API + worker + frontend
- [x] Supabase `api` schema (keeps v1 tables in `public` intact; enum names would have collided)
- [x] Upstash over TLS, eviction disabled
- [x] R2 token regenerated, CORS policy applied, browser upload verified
- [x] `HeadObject` check in `completeUpload` — a failed upload now 400s immediately instead of
      surfacing 30s later as a worker retry
- [x] `getByIdForOwner` was dropping `hlsMasterUrl` / `renditions` / `processingError`; now reuses
      `detailSelect` so it cannot drift again
- [x] `src/lib/api.ts` consolidated: `ApiRequestError`, shared domain types, `authed.*` wrappers,
      `uploadToStorage()` with progress

---

## Gotchas learned the hard way

- `REDIS_URL` must be `rediss://` for Upstash. The API boots fine with a broken Redis because
  **BullMQ connects lazily** — `GET :3002/health` → `running: true` is the real check.
- `tsx watch` watches `src/` only; **`.env` changes need a manual restart**.
- PowerShell: use `curl.exe`, not `curl` (an alias for `Invoke-WebRequest`).
- **PowerShell 5.1 cannot pass a multi-line commit message containing double quotes to
  `git`.** It re-serializes arguments for native executables, so a `"quoted"` word inside an
  `@'...'@` here-string splits `-m` in two and the remainder is read as pathspecs
  (`error: pathspec '...' did not match any file(s)`). The here-string syntax is fine; the
  embedded quotes are not. Write the message to a file and use `git commit -F msg.txt`,
  or run the commit from Git Bash.
- Upstash **eviction must stay off** or BullMQ loses jobs.
- Access tokens last 15 minutes — a stale `$headers` in a shell gives confusing 401s.
- `?schema=api` isolates the backend from v1's `public` tables. **Enum** names (`UserRole`,
  `VideoStatus`) would have collided too, not just table names.
- `curl` does not trigger CORS preflight, so an E2E test passing by curl says nothing about
  whether browser uploads work.
- Next 16 renamed `middleware` → `proxy`, and `cookies()` is async.
