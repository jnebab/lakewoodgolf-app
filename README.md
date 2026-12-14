# Lakewood Golf Round Tracker

A mobile-first web app for tracking rounds at **Lakewood Golf & Country Club, Cabanatuan City**,
and calculating your **WHS / NGAP Handicap Index**. No GPS. You enter your stats hole by hole.

## Features

- **Tee boxes**: Gold, Blue, Silver, White and Red, with per-hole yardages, pars and handicap
  (stroke index) taken from the official scorecard.
- **Round length**: 18 holes, Front 9 or Back 9.
- **Per hole**: total strokes, putts, chip/pitch shots, greenside bunker shots, penalty strokes, and
  fairway hit / missed left / missed right on par 4s and 5s.
- **Practice rounds**: mark a round as practice, when you start it or later. Its stats are kept,
  but it never counts toward your handicap.
- **Delete** a round from its summary screen, or while you are playing it.
- **Handicap Index** using World Handicap System rules (the system NGAP uses):
  - Net Double Bogey cap per hole (par + 5 until you have an index)
  - Score Differential = 113 ÷ Slope × (Adjusted Gross Score − Course Rating)
  - Best 8 of the last 20 differentials, with the WHS table for shorter records (from 3 scores)
  - Exceptional Score Reduction, soft cap and hard cap against your 365-day Low Index
  - 9-hole rounds: combined with an expected 9-hole score once you have an index, or paired
    with another 9-hole score before that
- **Stats**: fairways hit (with left/right misses), putts, chips/pitches and bunker shots per 18, greens in regulation (derived from
  strokes − putts), scrambling, sand saves, and 1-putts and 3-putts.
- **Made for phones**: the hole-entry screen fits on one screen, even on an iPhone SE or a 320px
  Android. Its Prev/Next bar stays fixed at the bottom, and buttons are at least 44px tall.
  Tapping + quickly never zooms the page, and landscape mode is supported.
- **Installable PWA**: add it to your Home Screen and it opens full screen like an app. Android
  shows an **Install app** button, and on iPhone the app explains Share → Add to Home Screen.
  It opens instantly and works fully offline on the course. An update banner appears when a new
  version is deployed, and long-pressing the icon on Android offers a "New round" shortcut.
- Data is saved on the device first (localStorage), so scoring works with no signal.
- **Cloud backup & sync (optional)**: sign in with Google to back up every round to Supabase and
  keep Safari, the Home Screen app and other devices in sync. Setup: [`supabase/SETUP.md`](supabase/SETUP.md).
- JSON backup file (share sheet on phones) and import. On iPhone the Home Screen app has its own
  storage: removing its icon deletes its rounds unless you're signed in or have a backup.

## Course & Slope Ratings

| Tee | Yards | Course Rating | Slope | Source |
|---|---|---|---|---|
| Gold | 6,687 | 73.1 | 125 | NGAP (listed there as "Blue 6687") |
| Blue | 6,240 | 71.6 | 121 | NGAP (listed there as "Gold 6240") |
| Silver | 6,052 | 70.8 | 120 | Estimated between Blue & White by yardage |
| White | 5,661 | 69.0 | 118 | NGAP |
| Red | 4,877 | 67.1 | 115 | NGAP |

Tees are matched by yardage, because NGAP's names for the two back tees are swapped compared
with the club scorecard. 9-hole ratings are not published, so each nine uses half the 18-hole
Course Rating and the same Slope. All values can be changed under **Settings**.

## Live app (GitHub Pages)

https://jnebab.github.io/lakewoodgolf-app/

The site is served from the prebuilt `docs/` folder. After changing the code, run
`npm run build:pages` and commit `docs/`.

One-time setup: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
then pick the branch and the **/docs** folder and click **Save**.

## Development

```bash
npm install
npm run dev      # start the dev server
npm test         # unit tests (Vitest)
npm run lint     # oxlint
npm run build    # type-check + production build to dist/
```

The build uses a relative base path, so you can host `dist/` on any static host
(GitHub Pages, Netlify, Vercel, etc.).

### PWA

`pwa/sw.template.js` is turned into `sw.js` at build time by a small Vite plugin in
`vite.config.ts`. The plugin fills in the list of built files to pre-cache and a version hash,
so every deploy updates the app on phones automatically.

### Cloud backup

Optional. Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` the app runs
device-only and hides sign-in. See [`supabase/SETUP.md`](supabase/SETUP.md) and `.env.example`.

### Project layout

```
src/
  data/course.ts        Scorecard data (yardages, pars, stroke index) + default ratings
  domain/handicap.ts    WHS handicap engine (pure functions, unit tested)
  domain/stats.ts       Round and aggregate stats
  state/store.ts        localStorage-backed store (useSyncExternalStore)
  state/router.ts       Tiny hash router
  sync/engine.ts        Cloud sync: merge + upload, backend-agnostic (unit tested)
  sync/cloud.ts         Google sign-in (Supabase Auth) and background sync
  screens/              Home, New round, Play (hole entry), Round detail, History, Settings
supabase/               Database schema (tables + row-level security) and setup guide
```
