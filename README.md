# Lakewood Golf Round Tracker

A mobile-first web app for tracking rounds at **Lakewood Golf & Country Club, Cabanatuan City**,
and calculating your **WHS / NGAP Handicap Index**. No GPS. You enter your stats hole by hole.

## Features

- **Tee boxes**: Gold, Blue, Silver, White and Red, with per-hole yardages, pars and handicap
  (stroke index) taken from the official scorecard.
- **Round length**: 18 holes, Front 9 or Back 9.
- **Per hole**: total strokes, putts, chip/pitch shots, and greenside bunker shots.
- **Handicap Index** using World Handicap System rules (the system NGAP uses):
  - Net Double Bogey cap per hole (par + 5 until you have an index)
  - Score Differential = 113 ÷ Slope × (Adjusted Gross Score − Course Rating)
  - Best 8 of the last 20 differentials, with the WHS table for shorter records (from 3 scores)
  - Exceptional Score Reduction, soft cap and hard cap against your 365-day Low Index
  - 9-hole rounds: combined with an expected 9-hole score once you have an index, or paired
    with another 9-hole score before that
- **Stats**: putts, chips/pitches and bunker shots per 18, greens in regulation (derived from
  strokes − putts), scrambling, sand saves, and 1-putts and 3-putts.
- Works offline after the first visit. You can add it to your phone's home screen.
- Data stays on your device (localStorage), with JSON export and import for backups.

## Course & Slope Ratings

The scorecard does not show Course Rating or Slope Rating, and the handicap formula needs both.
The app ships with **estimates** based on yardage. To get an index that matches NGAP, enter the
official values for each tee under **Settings → Course & Slope Ratings**. Ask the pro shop or
check your NGAP account. Your handicap is recalculated as soon as you save.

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

### Project layout

```
src/
  data/course.ts        Scorecard data (yardages, pars, stroke index) + default ratings
  domain/handicap.ts    WHS handicap engine (pure functions, unit tested)
  domain/stats.ts       Round and aggregate stats
  state/store.ts        localStorage-backed store (useSyncExternalStore)
  state/router.ts       Tiny hash router
  screens/              Home, New round, Play (hole entry), Round detail, History, Settings
```
