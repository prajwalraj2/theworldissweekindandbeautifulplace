# UI Pages & Information Architecture

> ℹ️ **Written before the frontend was built, and still broadly accurate.** The page map below
> mostly matches the routes that ship. Check `app/` for the authoritative list of what exists.

The complete page map for the web frontend, grouped by audience. Design philosophy: start from what
users are trying to do — **discover → watch → save/share → (later) contribute** — and let pages follow
from that.

Legend: **MVP** = build first · **Later** = post-MVP · ✅ backend ready · 🔧 needs a small API addition.
UI built with **shadcn/ui** (sidebar block for admin + creator studio).

> _Last updated: 2026-07-20_

---

## 1. Public pages (anonymous browsing allowed)

| Page | Route | Purpose | Priority | Backend |
|---|---|---|---|---|
| Home / Feed | `/` | Masonry grid of latest videos + category nav + search | **MVP** | ✅ `/videos` |
| Category | `/category/[slug]` | Videos in a category + its subtree; drill into subcategories | **MVP** | ✅ `/videos/category/:slug`, `/categories/:slug` |
| Video page | `/video/[slug]` | Dedicated watch page (shared links, SEO, refresh-safe) | **MVP** | ✅ `/videos/:slug` |
| Video modal | overlay on `/` | Pinterest-style in-place play without leaving the grid | **MVP** | ✅ same |
| Search results | `/search?q=` | Grid of matches | **MVP** | ✅ `/videos/search` |
| Explore / All categories | `/explore` | Cards for every top-level category — discovery landing | Later | ✅ `/categories?tree=true` |
| Login / Sign up | `/login`, `/signup` | Auth | **MVP** | ✅ `/auth/*` |
| About / Mission | `/about` | The "why" — fits the uplifting brand, builds trust | **MVP** (simple) | static |
| Contact | `/contact` | Contact form / email | Later | needs form handling |
| Privacy / Terms | `/privacy`, `/terms` | Legal (needed before real launch) | Later | static |
| 404 / error | — | Friendly not-found | **MVP** | — |

## 2. Logged-in user pages (in addition to public)

| Page | Route | Purpose | Priority | Backend |
|---|---|---|---|---|
| Library (Saved + Liked tabs) | `/library` | Bookmarked & liked videos | MVP-ish | 🔧 add `GET /users/me/saves` & `/likes` (toggle exists; add list endpoints) |
| Account settings | `/account` | Name, avatar, change password, delete account | **MVP** | ✅ `PATCH /users/me` (🔧 add password change) |
| Watch history | `/history` | Recently watched | Later | 🔧 per-user view tracking (today `view` is just a counter) |
| Notifications | `/notifications` | "Your upload was approved/rejected" | Later | 🔧 new |

## 3. Creator pages (once users can upload) — "Studio" (shadcn sidebar layout)

| Page | Route | Purpose | Backend |
|---|---|---|---|
| Studio dashboard | `/studio` | My uploads + status (Processing / Ready / **Pending review** / Rejected) + views/likes | 🔧 add `GET /videos/mine` |
| Upload | `/studio/upload` | presign → PUT → complete flow with progress bar | ✅ |
| Edit video | `/studio/videos/[id]` | Title / description / categories | ✅ `PATCH /videos/:id` |

## 4. Admin pages — shadcn sidebar layout

| Page | Route | Purpose | Backend |
|---|---|---|---|
| Dashboard | `/admin` | Counts: videos, users, **pending moderation**, storage | ✅ (compose from existing) |
| Videos | `/admin/videos` | List / filter / edit / publish / delete | ✅ |
| Upload | `/admin/videos/upload` | Admin upload | ✅ |
| Categories | `/admin/categories` | The **nested tree** CRUD (create / reorder / nest) | ✅ |
| Moderation queue | `/admin/moderation` | Approve / reject user uploads | ✅ `/moderation/*` |
| Users | `/admin/users` | List, change role, delete | ✅ `/users/*` |
| Settings | `/admin/settings` | Site settings (fills the old dead link) | Later |

---

## 5. Breadcrumbs — yes, but only where depth exists

- ✅ **Category pages** — the tree goes deep (`Beautiful Places › India › Rajasthan`); breadcrumbs show
  "where am I" and let users jump up. `getCategoryBySlug` already returns a `breadcrumb` array — free.
- ✅ **Admin** — standard CMS orientation.
- ❌ **Home feed / flat lists** — no breadcrumb; it's just noise.

## 6. Video player — two modes, one component

1. **Modal** (click a grid card): dimmed backdrop, grid stays behind (Pinterest feel); the URL updates
   to `/video/[slug]` so it's shareable and refresh-safe.
2. **Full page** `/video/[slug]`: what a shared link or refresh lands on.

Layout (content is vertical **9:16** short-form):

```
┌──────────────────────────────────────────────┐
│  [X]                                           │
│   ┌───────────────┐   Title                    │
│   │               │   by Creator · 1.2k views  │
│   │   9:16        │   [♡ Like] [🔖 Save] [↗ Share] │
│   │   Video.js    │   Description…              │
│   │   (HLS)       │   #Animal Love #Positivity  │
│   │               │                             │
│   └───────────────┘   ── More like this ──      │
│                       [▮][▮][▮] (same category)  │
└──────────────────────────────────────────────┘
```

Elements: HLS player (Video.js, adaptive master playlist), title, creator, view count, **Like / Save /
Share**, description, category chips, and a "More like this" rail (same-category videos).

## 7. Signature ideas that fit this brand (optional, delightful)

- **Daily dose** — one hand-picked uplifting video on the home hero each day. On-brand; a reason to return.
- **Shuffle / "Surprise me"** — a random inspirational video. Serendipity suits this content.
- **TikTok-style vertical feed** — clips are short & portrait; a full-screen swipe-up "reels" mode is an
  excellent second consumption mode, often higher engagement than the grid.
- **Share-as-quote-card** — export thumbnail + caption as an image for social sharing.
- **Collections / playlists** — admin-curated themed sets (e.g. "5-minute morning motivation") on top of
  categories.

## 8. Navigation model (de-clutter)

The early mockup had three overlapping category navigators. Pick **one** primary:
- Categories are **deeply nested**, so the **shadcn collapsible sidebar tree** is the right browse nav
  (and it's the block already chosen).
- Keep the **top bar** for **search + auth/avatar + theme toggle** only.
- Use **breadcrumbs** on category pages instead of a horizontal pill row.

## 9. Recommended MVP — 7 pages

Don't build everything. Ship:
1. Home feed
2. Category page
3. Video page + modal
4. Search
5. Login / Sign up
6. Admin shell (dashboard + videos + categories + moderation + users)
7. About

Then add **Library** and **Studio/Upload** when user uploads are turned on.

## 10. Small backend additions this UI implies (when we get there)

- `GET /videos/mine` — creator's own uploads (for Studio).
- `GET /users/me/saves` and `GET /users/me/likes` — to render the Library (toggles already exist).
- Password change on `PATCH /users/me` (or a dedicated endpoint).
- Later: per-user watch history, notifications, "related videos" (or derive client-side by category).
