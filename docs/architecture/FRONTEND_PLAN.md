# Frontend Build Plan & Progress Tracker

> ⚠️ **Historical — most of this plan is built.** The phases through Creator Studio ship
> today (see the routes under `app/`). Remaining frontend work is tracked in
> [`../planning/MIGRATION_PLAN.md`](../planning/MIGRATION_PLAN.md), which supersedes the
> tracker below.

The phased plan for building the web frontend (`my-app`) against the backend API. This is the
**"how & when & status"**; see [UI_PAGES.md](./UI_PAGES.md) for the **"what pages"** and their designs.

**Status key:** ✅ done · 🔜 next · ⬜ todo · 🔧 needs a small backend addition first
**Last updated:** 2026-07-25

---

## Current status
Public browse (Phases 1–2), auth (3), user features (4), creator studio (5), and admin panel (6) are built against the
API. NextAuth is fully removed. **Remaining: Phase 7 (polish), and a few deferred admin bits (video edit, category edit/reorder, settings).**

---

## Phase 0 — Foundation ✅
- [x] API client (`src/lib/api.ts`) — feed, categories, category videos, search, detail
- [x] `NEXT_PUBLIC_API_URL` env + `next.config.ts` image host for MinIO/R2
- [x] Home page (`/`) reads categories + feed from the API (Prisma removed from this route)
- [x] Video modal fetches HLS detail on open and plays adaptive stream

## Phase 1 — App shell & layout ✅
Design decision: **YouTube-style** — persistent nav sidebar + horizontal category pills (not a category tree in the sidebar).
- [x] `AppSidebar` — official shadcn **Sidebar** block (collapsible="icon", rail, ⌘/Ctrl+B, cookie-persisted, mobile Sheet); nav: Home / Explore / Saved / About / Admin with active state
- [x] shadcn components added: sidebar, breadcrumb, sheet, separator, avatar, tabs, table, scroll-area (+ `TooltipProvider` wired in root layout)
- [x] **Header** (`SiteHeader`) — logo, search box (→ `/search`), theme toggle, Login / Sign up
- [x] Shared layout wrapper via `app/(public)/layout.tsx` route group + `PublicShell`
- [x] Re-skinned home into the shell (old Navbar/Footer dropped; category pills kept)
- [x] Dark/light theme wired (`ThemeProvider` + `ThemeToggle`, next-themes)
- [ ] `Breadcrumbs` component → moved to Phase 2 (built with the category page)

## Phase 2 — Public browse 🔄
Design decision: **in-place category filtering on home** (YouTube-style), not a separate category page.
- [x] Category filtering on home via `/?category=slug` (swaps grid to the category subtree, stays on `/`)
- [x] Subcategory **drill-down pills** + **breadcrumb** (shadcn) for orientation
- [x] Removed the old `/category/[slug]` route + Prisma dependency
- [x] Themed + button-style pills; CSS-columns masonry (responsive, no overflow)
- [x] **Search page** `/search?q=` — results grid + empty/no-match states (header search wired to it)
- [x] **Video page** `/video/[slug]` — player + views + Share + categories + "More like this" + OG/SEO metadata + 404
- [x] Modal → full page link (+ Share). Full modal↔URL interception (parallel routes) deferred as polish.
- [ ] **Explore** `/explore` — all top-level categories as cards
- [ ] Loading states + skeletons

## Phase 3 — Auth 🔄
- [x] `AuthProvider` — access token in memory, refresh token in localStorage, refresh-on-load, `useAuth()` hook
- [x] `/login` and `/signup` pages against the JWT API
- [x] Header avatar menu (name/email, Saved, Account, Admin for staff, Log out)
- [x] CORS verified for browser → API
- [x] `authFetch` wrapper with auto-refresh on 401 (+ `refreshUser`)
- [x] Route protection for user areas (client redirect to /login on Library/Account)
- Decision: kept NextAuth for the old admin (different DB) for now; the app uses API JWT. Remove NextAuth in Phase 6.

## Phase 4 — Logged-in user features ✅
- [x] Backend: `GET /videos/:id/me`, `GET /users/me/saves`, `GET /users/me/likes` (tested)
- [x] **Library** `/library` — Saved + Liked tabs (shadcn tabs)
- [x] **Account settings** `/account` — update display name (password change still TODO)
- [x] Like / Save (`VideoActions`) on the video page + modal; Share button
- [x] View tracking on play (`POST /videos/:id/view`, via `ViewTracker`)
- [x] Route protection: Library/Account redirect to /login when signed out

## Phase 5 — Creator studio ✅
- [x] Backend: `GET /videos/mine` (creator's paginated video list, all statuses)
- [x] Backend: `GET /videos/id/:id` (owner access to their video by ID, regardless of status)
- [x] **Studio dashboard** `/studio` — stats cards + video table with publish status
- [x] **Upload** `/studio/upload` — presign → PUT (with progress) → complete (reuses admin pattern)
- [x] **My Videos gallery** `/studio/videos` — card grid view of creator's videos
- [x] **Edit** `/studio/videos/[id]` — edit title/description/categories for own video
- [x] Status surfacing (Processing / Ready / Pending review / Rejected)
- [x] Studio shell + sidebar navigation + route protection

## Phase 6 — Admin (shadcn sidebar layout) 🔄
- [x] Retired NextAuth (deleted old admin/api/middleware); admin uses the API JWT + role guard (`AdminShell`)
- [x] Backend admin module: `GET /admin/stats`, `GET /admin/videos` (all statuses)
- [x] Admin shell + sidebar + role protection (ADMIN/MODERATOR; Users is ADMIN-only)
- [x] Dashboard (counts incl. pending moderation)
- [x] Videos — list (all statuses) / publish-unpublish / delete  _(inline edit still TODO)_
- [x] Admin upload (presign → PUT w/ progress → complete)
- [x] Categories — list tree / create / delete  _(edit + reorder/nest still TODO)_
- [x] **Moderation queue** — approve / reject
- [x] Users — list / change role / delete
- [ ] Settings page (optional)
- [ ] Admin video edit; category edit/reorder

## Phase 7 — Polish & signature features ⬜
- [ ] About / Mission, Contact, Privacy, Terms pages
- [ ] SEO metadata + Open Graph on video pages
- [ ] 404 / error pages
- [ ] Signature: **Daily dose**, **Shuffle**, **TikTok-style vertical feed**, share-as-quote-card
- [ ] Accessibility pass + responsive/mobile QA
- [ ] Remove leftover Prisma/NextAuth code from `my-app` once fully on the API

---

## Backend additions this frontend will need (track alongside)
- [x] `GET /videos/mine` (creator studio — paginated list of creator's videos, all statuses)
- [x] `GET /videos/id/:id` (creator studio — fetch own video by ID for editing)
- [x] `GET /videos/:id/me`, `GET /users/me/saves`, `GET /users/me/likes`
- [ ] Password change on `PATCH /users/me` or dedicated endpoint
- [ ] Later: per-user watch history, notifications, related-videos endpoint
