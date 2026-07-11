# The Living Gallery

An editorial, ultra-premium digital media album — photos **and** videos — with a curator-approval flow.

> _An archive of quiet moments. Every memory, reverently kept._

Public visitors browse an approved gallery and can submit photos or videos that queue for curator review. A hidden admin portal (`/admin-portal`) lets the curator batch-approve or reject submissions and publish directly. All updates propagate in real time — an approved memory fades into the public gallery without a refresh.

---

## Stack

- **Next.js 14** (App Router, TypeScript)
- **Tailwind CSS** (custom canvas / ink / gilt design tokens)
- **Framer Motion** (buttery editorial transitions)
- **Supabase** — Postgres + Storage + Realtime + Auth
- **blurhash** + **fast-average-color** — client-side placeholders and dominant-color glow
- **react-hot-toast** — the reassuring submission toast

## Media support

| Type | Formats | Max size |
| --- | --- | --- |
| Images | JPEG · PNG · WebP · AVIF · GIF | 20 MB |
| Videos | MP4 · WebM · QuickTime (MOV) | 50 MB |

**Video experience.** In the masonry grid, videos are muted, looping, and autoplay while in view (via `IntersectionObserver`). No native controls appear. In the lightbox, videos get a full-screen stage with minimal custom controls — play/pause, seek bar, current/total time, mute toggle — that fade away while playing and wake on mouse move.

## Premium features (all implemented)

- Editorial masonry with per-year sections
- **Client-side poster generation** — the first non-black frame of every video is captured to a canvas, uploaded as a JPEG poster, and used everywhere as a clean placeholder
- **Dominant-color glow** in the lightbox — for images, from the pixels; for videos, from the captured poster frame
- **Blurhash** placeholders on every card
- **Shimmer skeletons** while the gallery loads
- Floating **year timeline navigation** (smooth-scroll to any era)
- **Batch admin actions** — select many, approve all, delete all
- Realtime: approvals appear instantly in the public gallery
- Hidden admin route with Supabase Auth (`/admin-portal`)
- Grain + hairlines + champagne accents throughout

---

## Setup

### 1. Install

```powershell
npm install
```

### 2. Create a Supabase project

Grab your **project URL** and **anon key** from the Supabase dashboard →
`Project Settings → API`.

### 3. Configure environment

Copy `.env.local.example` to `.env.local` and fill in the two values:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```

### 4. Run the schema

Open the Supabase SQL editor and paste the entire contents of
[`supabase/schema.sql`](supabase/schema.sql), then run it. This:

- Creates the `media` table + `media_type_enum` + `media_status` enums
- Enables Row Level Security with the correct policies (anon can submit pending, only authenticated admins can approve/delete)
- Adds `media` to the `supabase_realtime` publication
- Creates a public `media` storage bucket with a **50 MB file-size limit** and an `allowed_mime_types` allow-list for images + videos

### 5. Create your curator account

In the Supabase dashboard → `Authentication → Users → Add user`, create a user with an email + password. That user is your admin.

> Any signed-in user is a curator, so keep this credential private. The public site never links to the login — visit `/admin-portal` directly.

### 6. Run

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- Public gallery: `/`
- Curator portal: `/admin-portal`
- Dashboard (after sign-in): `/admin-portal/dashboard`

---

## How the flow works

### Public submission
1. Visitor clicks **Submit a Memory** in the header.
2. The upload modal opens. Files may be images or videos.
3. For each file the client:
   - Loads the file locally
   - **For videos:** seeks to a first-frame-ish moment, draws it to a canvas, and captures a JPEG poster blob
   - Extracts the dominant color and blurhash from the image (or the poster frame)
4. The media file (and, for videos, the poster JPEG) is uploaded to the `media` bucket, then a row is inserted with `status = 'pending'`.
5. Toast: _"Thank you. Your memory has been submitted to the curator and is awaiting approval."_

### Curator review
1. Curator signs in at `/admin-portal`.
2. Dashboard shows the **Pending** queue in real time.
3. Curator selects one or many; clicks **Approve all** or **Delete all**.
4. On approval, the `status` flips to `approved`. Supabase Realtime pushes the update to every open gallery tab, and the memory fades in.
5. On rejection, both the media file **and** its poster are removed from storage before the row is deleted.

### Direct publish
Curator clicks **Publish** in the dashboard header. Uploads bypass approval and go live immediately.

---

## File map

```
supabase/schema.sql                    # DB + storage + RLS + realtime
src/app/layout.tsx                     # Root layout + fonts
src/app/page.tsx                       # Public gallery (server-fetched initial)
src/app/admin-portal/page.tsx          # Hidden curator sign-in
src/app/admin-portal/dashboard/        # Curator dashboard (batch actions)
src/components/Gallery.tsx             # Public gallery + realtime + timeline
src/components/MediaCard.tsx           # Masonry card — image OR autoplay-in-view video
src/components/Lightbox.tsx            # Full-screen viewer + custom video controls + color glow
src/components/UploadModal.tsx         # Drag-drop upload for images and videos
src/components/TimelineNav.tsx         # Floating vertical year nav
src/components/Header.tsx
src/components/Toast.tsx
src/components/SkeletonGrid.tsx
src/lib/image.ts                       # extractImageMeta + extractVideoMeta (poster capture)
src/lib/blurhash.ts                    # Decode helper (data URL)
src/lib/format.ts                      # Date + filename helpers
src/lib/supabase/{client,server}.ts
src/middleware.ts                      # Keeps auth cookies fresh
```

---

## Design tokens

| Token | Value | Purpose |
| --- | --- | --- |
| `canvas` | `#FBF7F0` | Base — warm cream, like sunlit paper |
| `canvas-soft` | `#F5EFE4` | Elevated surfaces (modals, cards) |
| `canvas-hairline` | `#E8DFD1` | Ultra-fine dividers |
| `ink` | `#2D251F` | Deep warm espresso body text |
| `ink-muted` | `#6E5F52` | Secondary copy |
| `gilt` | `#E89A5C` | Sunset amber accent |
| `gilt-bright` | `#C77A3F` | Emphasized on cream (buttons, active) |
| `gilt-deep` | `#A15A26` | Deepest amber (eyebrows, italics) |

Typography: **Cormorant Garamond** for display + **Inter** for UI.

---

## Notes on video autoplay

- Grid videos are `muted`, `loop`, `playsInline`, and only start playing once at least 35% of their card is visible. This keeps a page with many videos smooth and honors mobile autoplay rules.
- The lightbox tries to play with sound; if the browser blocks it (Safari, first-time interactions), it automatically retries muted so the memory still plays instantly.

---

## Deploying online (Vercel)

1. Push this folder to a GitHub repo.
2. Go to https://vercel.com and click **Add New → Project**. Import the repo.
3. On the *Configure Project* screen, expand **Environment Variables** and add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (Same values from your local `.env.local`.)
4. Click **Deploy**. Vercel auto-detects Next.js — no other config needed.
5. When it finishes, you'll get a URL like `living-gallery-xyz.vercel.app`. Share the root URL publicly; keep the `/admin-portal` URL to yourself.

### Custom domain
In Vercel → *Project* → *Settings* → *Domains*, add your own domain and follow the DNS instructions.

### One thing to add in Supabase before going live
In the Supabase dashboard → *Authentication* → *URL Configuration*, add your production URL (e.g. `https://living-gallery-xyz.vercel.app`) to **Site URL** and to **Additional Redirect URLs**. This lets the curator sign in from the deployed site.
