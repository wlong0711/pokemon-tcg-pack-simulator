# Pokémon TCG Pack Simulator (v1.1)

> **Unofficial Fan Simulator Disclaimer:** This is a free, non-commercial personal fan project built for entertainment only. It is **not** affiliated with, endorsed, sponsored, or approved by Nintendo, Creatures Inc., GAME FREAK inc., or The Pokémon Company. No real money, purchases, or commercial activity are involved. Pack slot structures follow official product specifications, while pull weights are community-estimated approximations (not official published pull rates).

- **Live Demo:** <https://wlong0711.github.io/pokemon-tcg-pack-simulator/>
- **Full Documentation (EN / 中文):** [docs/DOCUMENTATION.md](./docs/DOCUMENTATION.md)

A pure-frontend **React 19 + Vite + TypeScript + Vitest** simulator for opening realistic Japanese (`ja`) and English (`en`) Pokémon TCG booster packs, sealed booster boxes, and bundles with TCGP-style tear & swipe animations, finish-level collection tracking, pull statistics, and versioned JSON backup/restore.

## Verified Sets (6 Sets · 1,073 Cards)

| Language | TCGdex ID | Set Name | Release Date | Cards | Pack Layout | Retail Container |
|---|---|---|---|---:|---|---|
| `ja` | `SV9` | Battle Partners (`バトルパートナーズ`) | 2025-01-24 | 132 | 5 game cards / pack | 30 packs / box |
| `ja` | `SV9a` | Hot Wind Arena (`熱風のアリーナ`) | 2025-03-14 | 92 | 5 game cards / pack | 30 packs / box |
| `ja` | `SV2a` | Pokémon Card 151 (`ポケモンカード151`) | 2023-06-16 | 210 | 7 game cards / pack (incl. Poké Ball / Master Ball mirror & rare God Pack) | 20 packs / box |
| `en` | `sv08` | Scarlet & Violet—Surging Sparks | 2024-11-08 | 252 | 10 game cards (+ 1 Basic Energy & 1 Code Card, not simulated) | 36 packs / box |
| `en` | `sv08.5` | Scarlet & Violet—Prismatic Evolutions | 2025-01-17 | 180 | 10 game cards (+ Energy/Code not simulated; Poké Ball / Master Ball mirror & rare God Pack) | 6 packs / Booster Bundle |
| `en` | `sv03.5` | Scarlet & Violet—151 | 2023-09-22 | 207 | 10 game cards (+ Energy/Code not simulated; rare Demi-God Pack) | 6 packs / Booster Bundle |

## Features (v1.0 + v1.1)

- **TCGP-Style Pack Opening**: Horizontal foil-seam swipe tear → 1-by-1 swipeable 3D face-up card stack with pointer-tracked holo glare and 7-tier rarity & craft effects (zero pre-reveal spoilers) → staggered Pack Summary Grid, plus `Instant Reveal` and `Motion: Reduced`.
- **Booster Box / Bundle Mode**: Open full 30/20/36-pack boxes or 6-pack bundles with persistent mid-box progress, cumulative hit counters, batch opening (`Open Next 10` / `Open All Remaining`), and toggleable **Community-Estimated Box Ratios (Box-level Slot Reservation)** vs **Independent Single-Pack Random**.
- **10-Pack Multi-Open (10×) & Custom Odds Mode**: Open 10 packs at once with a ranked Highlights shelf; configure isolated per-slot custom probability weights (clearly marked `CUSTOM` and separated from Standard Mode stats).
- **Pull Statistics, Opening History & Virtual Budget (`#/stats`)**: Simulated MSRP spend tracked separately in `JPY` and `USD`, optional daily pack limit (default off), configured-vs-observed rate comparison table per set, and expandable rolling 500-entry history restoring real card names and thumbnails.
- **Collection & Set Binder (`#/collection`)**: Merged `Master Set (All)` / `Collected` / `Missing` / `Duplicates` views, dual completion bars (`Base Card Completion` vs `Master Variant Completion`), search & filters, and backward-compatible `schemaVersion: 1` JSON export/import.
- **Resilient Data & Rendering**: Strictly isolated `ja` / `en` datasets, Fail-Closed `SetVariantPolicy` promo filtering (`unknownVariantCount === 0`), locked `63:88` card frames, `low/high.webp` (with verified `.png` fallback for `en-sv03.5-163`), and full text-card fallback with retry on image error.

## Scripts

```bash
# Install dependencies
npm install

# Run local dev server
npm run dev

# Run full Vitest test suite (rarity map, 1,073-card integrity, Monte Carlo, statistics, storage, rarity effects)
npm test

# Typecheck and build production static site
npm run build

# Preview production build locally
npm run preview

# Re-sync all 6 verified sets from TCGdex REST API v2 and regenerate scripts/reports/mvp-verify.json
npm run sync:data
```

## GitHub Pages Deployment

This repository is preconfigured for static GitHub Pages hosting:

- `vite.config.ts` uses `base: './'` alongside hash-based routing (`#/shop`, `#/open/...`, `#/collection`, `#/stats`) so sub-paths work with zero 404s.
- `.github/workflows/deploy.yml` runs `npm ci` → `npm test` → `npm run build` → deploys `./dist` to GitHub Pages on pushes to `main`.

## License & Attribution

See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for TCGdex MIT License attribution and intellectual property notices.
