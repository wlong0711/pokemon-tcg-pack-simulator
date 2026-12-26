# Pokémon TCG Pack Simulator — Technical & User Documentation (EN / 中文)

> **Unofficial Fan Project Disclaimer / 非官方粉丝项目声明**
>
> **EN:** This is a free, non-commercial personal fan project built strictly for entertainment and engineering demonstration. It is **not** affiliated with, endorsed, sponsored, or approved by Nintendo, Creatures Inc., GAME FREAK inc., or The Pokémon Company. No real-money payments, purchases, or trading are involved. Pack layouts reflect official product specifications, while pull weights use community-estimated approximations (not official published rates).
>
> **中文：** 本项目为免费、非商业性质的个人娱乐与工程实践项目，**与 Nintendo、Creatures Inc.、GAME FREAK inc. 及 The Pokémon Company 无任何关联或授权关系**。不涉及真实交易、充值或付费。卡包结构遵循官方产品规格，抽卡权重为社区统计近似估算（非官方公开爆率）。

- **Live Site / 线上地址：** <https://wlong0711.github.io/pokemon-tcg-pack-simulator/>
- **Repository / 代码仓库：** <https://github.com/wlong0711/pokemon-tcg-pack-simulator>
- **Version / 版本：** v1.1（6 Verified Sets · 1,073 Cards · 1,964 Master Variants）
- **Last Verified / 资料核实日期：** 2026-12-26

---

## Table of Contents / 目录

1. [Overview & Technology Stack / 项目概述与技术选型](#1-overview--technology-stack--项目概述与技术选型)
2. [System Architecture & Design Principles / 系统架构与设计原则](#2-system-architecture--design-principles--系统架构与设计原则)
3. [Module Breakdown / 模块全景拆解](#3-module-breakdown--模块全景拆解)
4. [Core Simulation Engine & Probability Model / 核心抽卡引擎与概率模型](#4-core-simulation-engine--probability-model--核心抽卡引擎与概率模型)
5. [Data Pipeline, Integrity Auditing & Image Resilience / 数据管道、完整性审计与卡图容错](#5-data-pipeline-integrity-auditing--image-resilience--数据管道完整性审计与卡图容错)
6. [Data Models, Local Persistence & Backup Compatibility / 数据模型、持久化与备份兼容](#6-data-models-local-persistence--backup-compatibility--数据模型持久化与备份兼容)
7. [TCGP Opening Flow, Visual Effects & Accessibility / TCGP 开包交互、特效矩阵与无障碍设计](#7-tcgp-opening-flow-visual-effects--accessibility--tcgp-开包交互特效矩阵与无障碍设计)
8. [Detailed User Guide & Developer Guide / 详细使用指南（用户与开发者）](#8-detailed-user-guide--developer-guide--详细使用指南用户与开发者)
9. [Testing Strategy & CI/CD Deployment / 测试策略与自动化部署](#9-testing-strategy--cicd-deployment--测试策略与自动化部署)
10. [Maintenance Runbook: Adding a New Set / 维护指南：如何扩充新系列](#10-maintenance-runbook-adding-a-new-set--维护指南如何扩充新系列)
11. [Transparency, IP Compliance, Limitations & FAQ / 合规说明、已知限制与常见问题](#11-transparency-ip-compliance-limitations--faq--合规说明已知限制与常见问题)

---

## 1. Overview & Technology Stack / 项目概述与技术选型

**EN:** Pokémon TCG Pack Simulator is a pure-frontend static web application that recreates the authentic pack-opening experience of both Japanese (`ja`) and English (`en`) Pokémon TCG sets—complete with realistic slot structures, finish-level variant tracking, sealed booster boxes/bundles, TCGP-inspired swipe animations, pull statistics, and versioned local backups.

**中文：** 本项目是一个纯前端静态网站，用于还原日版（`ja`）与英文版（`en`）Pokémon TCG 的真实开包体验，覆盖真实卡包槽位结构、工艺变体独立收集、整盒与 Bundle 进度持久化、参考 Pokémon TCG Pocket 的撕包与滑动开卡动画、抽卡统计以及带版本校验的 JSON 备份恢复。

| Layer / 层级 | Technology / 技术 | Version / 版本 | Rationale / 选型原因 |
|---|---|---|---|
| **UI Framework / 前端框架** | React | `^19.0.0` | Component composition with minimal runtime overhead / 现代化组件模型与轻量运行时 |
| **Build Tool / 构建工具** | Vite (`@vitejs/plugin-react`) | `^6.0.0` | Fast HMR, relative `base: './'` static output / 极速热更新与 GitHub Pages 子路径兼容 |
| **Language / 开发语言** | TypeScript (`strict`, `verbatimModuleSyntax`) | `~5.7.0` | Erasable types shared directly by Node v24 sync scripts and browser app / 严格类型安全，且纯可擦除类型可被 Node v24 直接导入复用 |
| **Styling & Motion / 样式与动画** | Native CSS Variables, Keyframes & Pointer Events | — | Zero CSS/animation library bloat; 60fps CSS-var 3D holo tilt + full `prefers-reduced-motion` support / 零额外依赖，原生 CSS 变量驱动 3D 光泽与减动效适配 |
| **Routing / 路由策略** | Custom Hash Router (`window.location.hash`) | — | Zero server rewrite needed; prevents 404 on GitHub Pages refresh / 无需后端重写，彻底避免静态托管刷新 404 |
| **Testing / 自动化测试** | Vitest + `jsdom` | `^3.0.0` / `^26.0.0` | Native Vite integration for unit, integrity, Monte Carlo, and React DOM fallback tests / 原生集成 Vite，支持单测、数据回归、蒙特卡洛与 DOM 容错测试 |
| **Persistence / 本地持久化** | Browser `localStorage` + JSON Backup (`schemaVersion: 1`) | — | Zero backend required; portable export/import with backward compatibility / 无后端零成本，支持跨浏览器导出/恢复 |
| **Data Source / 数据源** | TCGdex REST API v2 (offline sync) + `assets.tcgdex.net` | v2 | MIT-licensed structured card index; zero runtime API latency / MIT 许可结构化索引，运行时零 API 等待 |
| **CI/CD & Hosting / 部署** | GitHub Actions + GitHub Pages | — | Automated `npm ci` → `npm test` → `npm run build` → Pages deploy on push to `main` / 推代码自动跑全套测试、构建并上线 |
| **Sync Runtime / 同步脚本** | Node.js (tested on `v24.12.0`, CI uses `22`) | `>= 22` | Native TS type-stripping allows `scripts/sync-mvp-data.mjs` to import `src/data/*.ts` directly / 直接复用业务侧归一化与白名单逻辑 |

> **Intentional Non-Dependencies / 刻意不引入的依赖：** No Redux/Zustand, no Tailwind/UI kit, no React Router, no Axios, no IndexedDB wrapper (unnecessary for 1,073 cards, ~127 KB gzipped total bundle). / 不引入重型状态管理、组件库、路由库或 IndexedDB（6 系列共 1,073 张卡打包后 gzip 仅约 127 KB，无需过度设计）。

---

## 2. System Architecture & Design Principles / 系统架构与设计原则

```mermaid
flowchart TD
    API["TCGdex REST API v2"] --> SYNC["scripts/sync-mvp-data.mjs<br/>Throttle <= 8, Retry x3, HEAD Audit"]
    POLICY["src/data/rarityMap.ts<br/>src/data/variantPolicies.ts"] --> SYNC
    SYNC --> CARDS["src/data/cards/*.json<br/>6 Sets / 1,073 Minimal Cards"]
    SYNC --> REPORT["scripts/reports/mvp-verify.json<br/>Audit Snapshot"]
    CONFIG["src/data/{sets,packs,products}.json<br/>src/data/packRules/*.json"] --> CAT["src/services/cardCatalog.ts"]
    CARDS --> CAT
    CAT --> ENG["src/engine/packSimulator.ts<br/>src/engine/rng.ts (Pure TS)"]
    CAT --> STATS["src/services/statistics.ts"]
    ENG --> UI["React 19 Hash SPA<br/>Home / PackShop / OpenPack / Collection / Stats"]
    STATS --> UI
    FX["src/utils/rarityEffects.ts"] --> UI
    CDN["assets.tcgdex.net<br/>low.webp & high.webp (.png fallback)"] -. "Runtime Image Loading" .-> UI
    UI --> STORE["src/services/storage.ts<br/>localStorage + JSON Backup v1"]
```

### Core Architectural Principles / 核心架构原则

1. **Verified Real Data First / 真实系列优先、稳定数据先行：** Only sets verified via script for complete card lists, mapped rarities, whitelisted variants, and HTTP 200 images enter production. / 仅上线经全量脚本验证「字段完整、变体合法、卡图可用」的真实系列。
2. **Data-Driven Rules / 规则由配置驱动：** Product specs, slot structures, weights, dedupe scopes, craft variants, and box guarantees live strictly in declarative config files (`src/data/`), never hard-coded inside React components. / 卡包规格、槽位权重、去重策略与盒规全部配置化，绝不硬编码在 UI 组件中。
3. **Strict Language Decoupling / 语言版本彻底解耦：** `ja` and `en` are completely separate datasets with independent `setId`, `cardId`, `packId`, and `productId` values—never merged by name translation. / 日版与英文版数据集完全独立，绝不按名称翻译做一对一合并。
4. **Pack-Pullable Finishes as First-Class Citizens / 工艺变体一等公民：** Collection tracking keys are `${cardId}::${variant}`. Non-pack promos (stamped, metal, jumbo, galaxy, cosmos, preconstructed non-holo Rares) are excluded Fail-Closed. / 以「卡号 + 工艺」作为独立收藏项，并显式过滤非卡包产出的推广/礼盒变体。
5. **Pure Engine Isolation / 纯逻辑引擎解耦：** `src/engine/` and `src/utils/rarityEffects.ts` contain zero React or DOM imports, enabling deterministic Vitest testing. / 抽卡引擎与特效映射保持零 React/DOM 依赖，确保测试快速且确定。
6. **Zero Runtime Metadata Latency / 运行时零元数据请求：** All 1,073 minimal card records ship as static JSON inside the Vite bundle; only card artwork is fetched lazily/on-demand from `assets.tcgdex.net`. / 所有卡牌元数据静态打包，开包与图鉴筛选 0ms 响应。

---

## 3. Module Breakdown / 模块全景拆解

```text
pokemon-tcg-pack-simulator/
├── .github/workflows/
│   └── deploy.yml                   # CI/CD: npm ci -> npm test -> vite build -> Pages deploy
├── docs/
│   └── DOCUMENTATION.md             # This bilingual technical & user documentation
├── public/assets/
│   └── card-back.svg                # Custom geometric SVG card back (63:88, non-trademark)
├── scripts/
│   ├── sync-mvp-data.mjs            # Offline TCGdex sync, Fail-Closed audit & full HEAD check
│   ├── audit-variants.mjs           # Phase 0 variant combination explorer
│   ├── scan-ja-sets.mjs             # Phase 0 Japanese set health scanner
│   ├── test-tcgdex.mjs              # Phase 0 REST API probe
│   ├── test-tcgdex-graphql.mjs      # Phase 0 GraphQL probe (confirmed unsuitable)
│   └── reports/
│       └── mvp-verify.json          # Reproducible 1,073-card audit & image verification snapshot
├── src/
│   ├── types/                       # Erasable TypeScript contracts (shared with Node sync)
│   │   ├── card.ts                  # Language, NormalizedRarity, CardVariant, Card, SetVariantPolicy
│   │   ├── product.ts               # SetConfig, PackDefinition, ProductContainer, PackRule, Results
│   │   └── storage.ts               # CollectionEntry, OpeningRecord, ActiveBoxSession, CustomRule, BackupPayload
│   ├── data/
│   │   ├── rarityMap.ts             # Fail-Fast raw rarity -> NormalizedRarity mapper
│   │   ├── variantPolicies.ts       # Per-set Fail-Closed pack-variant whitelists
│   │   ├── sets.json                # 6 verified set definitions
│   │   ├── packs.json               # 6 pack layout definitions (decoupled from retail containers)
│   │   ├── products.json            # 12 retail SKU containers (single packs, boxes, bundles)
│   │   ├── cards/*.json             # Synced minimal card metadata (6 files, 1,073 cards)
│   │   └── packRules/*.json         # Standard slot weights, dedupe scopes & optional godPack configs
│   ├── engine/
│   │   ├── rng.ts                   # RngFn interface, Mulberry32 + FNV-1a PRNG, boundary/sequence RNGs
│   │   └── packSimulator.ts         # Static precheck, generatePack, generateBox, validatePackResult
│   ├── services/
│   │   ├── cardCatalog.ts           # Static JSON loader, (rarity, variant) pool indexer, image URL builder
│   │   ├── storage.ts               # localStorage CRUD, box sessions, custom rules, backup v1 validator
│   │   └── statistics.ts            # Theoretical rates, observed stats, virtual spend, daily quota, custom rule builder
│   ├── utils/
│   │   └── rarityEffects.ts         # Pure 7-tier visual effect resolver & golden-angle particle generator
│   ├── components/
│   │   ├── CardDisplay.tsx          # 63:88 card frame, foil sheen, 3D glare, .webp->.png->text fallback
│   │   ├── CardDetailModal.tsx      # HD inspection modal with per-variant ownership status
│   │   ├── CardReveal.tsx           # Stage 3 staggered full-pack summary grid
│   │   ├── CardStackReveal.tsx      # Stage 2 swipeable 3D face-up card stack & rarity burst stage
│   │   ├── PackTearStage.tsx        # Stage 1 interactive horizontal foil-seam swipe tear sleeve
│   │   ├── PackCard.tsx             # Shop card with artwork/logo, specs, transparency badge & Slot Odds modal
│   │   ├── MultiPackSummary.tsx     # 10x multi-open & box batch summary (Highlights + Pack #1..#N tabs)
│   │   └── CustomOddsModal.tsx      # Isolated per-slot custom probability weight editor
│   ├── pages/
│   │   ├── Home.tsx                 # Dashboard, active box resume banner, 6-set dual progress cards
│   │   ├── PackShop.tsx             # Filterable store (language + pack type) across 6 sets & containers
│   │   ├── OpenPack.tsx             # Orchestrates single pack, 10x, sealed box/bundle, custom mode & quota
│   │   ├── Collection.tsx           # Merged binder (Master/Collected/Missing/Duplicates), dual bars & JSON backup
│   │   └── Statistics.tsx           # Virtual budget, daily limit, theoretical-vs-observed tables & 500-entry history
│   ├── App.tsx                      # Hash router shell, global nav, JA/EN toggle, Reduce Motion toggle
│   ├── index.css                    # Collector theme, 3D holo shaders, TCGP keyframes, mobile breakpoints
│   └── main.tsx                     # React 19 root mount
├── tests/                           # 7 Vitest suites (28 tests)
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── README.md
├── THIRD_PARTY_NOTICES.md
└── PLAN.md
```

---

## 4. Core Simulation Engine & Probability Model / 核心抽卡引擎与概率模型

The simulation core lives in [`src/engine/packSimulator.ts`](../src/engine/packSimulator.ts) and [`src/engine/rng.ts`](../src/engine/rng.ts).

### 4.1 Pipeline Stages / 流水线阶段

1. **Static Precheck — `validateRuleAgainstPool(pool, packDef, rule)`**
   - Verifies `rule.packId === packDef.packId`, `rule.gameCardsPerPack === packDef.gameCardsPerPack`, and `sum(slot.count) === rule.gameCardsPerPack` (for both standard `slots` and optional `godPack.slots`).
   - Enforces `RELAXATION_FORBIDDEN_IN_STANDARD`: `allowDedupeRelaxation: true` is rejected whenever `rule.mode === 'standard'`.
   - Verifies every positive-weight outcome points to a non-empty `(rarity, variant)` subpool and checks **worst-case dedupe capacity** across competing prior slots (`INVALID_RULE_CONFIG`).

2. **Filter-then-Sample Without Replacement — `generatePack(pool, packDef, rule, rng)`**
   - Checks `godPack` first (`rng() < rule.godPack.chance`); if triggered, replaces `slots` with `rule.godPack.slots` and flags `isGodPack: true`.
   - For each slot draw, selects a weighted `(rarity, variant)` outcome, **filters** legal `candidates` by `dedupeScope`, and performs a **single random index pick**—**never using a `while` retry loop**, eliminating infinite-loop bugs by construction.
   - Deterministic exhaustion order when `candidates.length === 0`:
     1. Attempt explicit `fallbackOutcomes` (still honoring `dedupeScope`).
     2. Only when `rule.mode === 'custom' && slot.allowDedupeRelaxation === true`, relax dedupe and push a message to `warnings`.
     3. Otherwise return `{ ok: false, error: { code: 'POOL_EXHAUSTED', ... } }` immediately.

3. **Box-level Slot Reservation — `generateBox(pool, packDef, rule, container, rng, useBoxGuarantees)`**
   - When `useBoxGuarantees === false` (or `container.boxGuarantees` is absent), calls independent `generatePack` `packsPerContainer` times.
   - When `useBoxGuarantees === true`, performs **without-replacement pack-index reservation**:
     - Fisher-Yates shuffles indices `0 .. packsPerContainer - 1` per reserved `slotId`.
     - Assigns exact `guaranteedCountPerBox` packs to `reservation.outcomes`.
     - Assigns all **remaining** unreserved packs in that slot to `reservation.nonHitFallbackOutcomes` (preventing double-counting hit rates on top of independent single-pack odds!).
     - Disables `godPack` on reserved-ratio boxes so guaranteed slot counts remain exact.

4. **Post-Generation Validation — `validatePackResult(pack, packDef, rule)`**
   - Asserts pack length, slot ordering, variant legality (`card.availableVariants.includes(variant)`), allowed outcome membership, and `dedupeScope` invariants (accounting for `isGodPack` branches).

### 4.2 Deduplication Scopes / 去重作用域

| `DedupeScope` | Behavior / 行为 | Typical Usage / 典型场景 |
|---|---|---|
| `'card-id'` | Excludes any `cardId` already pulled in the pack / 排除本包已抽出的同卡号卡牌 | Common & Uncommon base slots (`C`/`U`) |
| `'card-and-variant'` | Excludes only exact `${cardId}::${variant}` pairs / 仅排除同卡号且同工艺的重复项 | EN Reverse Holo slots (allows same card as `normal` + `reverse` in one pack!) |
| `'none'` | No deduplication / 不去重 | Custom experimental rules |

### 4.3 Injectable PRNG / 可注入随机数生成器

[`src/engine/rng.ts`](../src/engine/rng.ts) exposes `RngFn = () => number`:
- `defaultRng`: wraps `Math.random()` for live play.
- `createSeededRng(seed)`: deterministic **Mulberry32** PRNG with **FNV-1a** string hashing for reproducible simulations & Monte Carlo testing.
- `createConstantRng(val)` / `createSequenceRng(vals)`: boundary helpers for deterministic God Pack & exhaustion unit tests.

---

## 5. Data Pipeline, Integrity Auditing & Image Resilience / 数据管道、完整性审计与卡图容错

### 5.1 Why Offline Sync Replaced Live Client API Calls / 为何采用离线同步

- **EN:** Phase 0 probes confirmed TCGdex GraphQL lacks Japanese locale support and fails on `set.cards`, while browser-side N+1 fetches for ~180–250 cards per set caused `ConnectTimeoutError`. Scrydex requires a private API key unsuitable for static frontends. Therefore, [`scripts/sync-mvp-data.mjs`](../scripts/sync-mvp-data.mjs) syncs minimal structured fields (`cardId`, `sourceCardId`, `localId`, `name`, `category`, `rawRarity`, `rarity`, `availableVariants`, `imageBaseUrl`, plus optional `highImageExt`/`lowImageExt`) offline at concurrency `<= 8` with exponential retry backoff (`350ms * attempt`, max 3 retries). Rules/attack descriptions and pricing are intentionally stripped.
- **中文：** 实测确认 TCGdex GraphQL 不支持日版且存在字段报错；前端直连高并发拉取单系列 180–250 张卡会超时；Scrydex 需要私密 API Key 无法放在纯前端。因此改用离线脚本限流（并发 ≤ 8 + 指数退避重试）拉取极简结构化字段，剥离长文本技能描述与价格信息，彻底消除运行时超时风险。

### 5.2 Fail-Fast Rarity Normalization / 稀有度归一化 Fail-Fast 校验

[`src/data/rarityMap.ts`](../src/data/rarityMap.ts) maps 11 raw TCGdex strings (case-insensitive, trimmed) to 9 canonical `NormalizedRarity` values. Empty, `"None"`, or unknown strings immediately throw an exception to block corrupted syncs:

| Raw TCGdex String(s) | `NormalizedRarity` | Meaning / 含义 |
|---|---|---|
| `Common` | `C` | Common / 普通 |
| `Uncommon` | `U` | Uncommon / 罕见 |
| `Rare` | `R` | Rare (EN Holo Rare / JA R) / 稀有 |
| `Double rare` | `RR` | Double Rare (`ex`) / 双稀有 |
| `ACE SPEC Rare` | `ACE` | ACE SPEC Rare |
| `Illustration rare` | `AR` | Illustration Rare (JA AR / EN IR) / 插画稀有 |
| `Ultra Rare` | `SR` | Ultra Rare (JA SR / EN UR) / 超稀有 |
| `Special illustration rare` | `SAR` | Special Illustration Rare (JA SAR / EN SIR) / 特殊插画稀有 |
| `Hyper rare`, `Mega Hyper Rare`, `Secret Rare` | `UR` | Hyper Rare / Gold / 金卡 |

### 5.3 Fail-Closed `SetVariantPolicy` Whitelist / 变体白名单审计

TCGdex's `variants_detailed` tracks secondary-market printings rather than pull source. [`src/data/variantPolicies.ts`](../src/data/variantPolicies.ts) uses an explicit per-set **whitelist (`allowedPackVariants`, optionally gated by `allowedRarities`) + explicit ignore list (`ignoredNonPackVariants`)**. Any unknown combination or card with zero allowed variants fails the sync immediately (`unknownVariantCount === 0` and `zeroVariantCards === 0`).

Examples of filtered non-pack printings:
- `en-sv08`: preconstructed-deck non-holo `Rare` (e.g., `sv08-014` Rabsca), `cosmos` holo promos, stamped promos, `jumbo` cards (while retaining `sv08-247` gold `UR` as `holo`).
- `en-sv03.5`: `metal` Mew ex (`sv03.5-205` UPC), `galaxy` Gengar (`sv03.5-094`), `jumbo`, `cosmos`, and retailer-stamped promos (deduplicating standard `holo` + gold `holo` into a single `['holo']`).
- `en-sv08.5`: `cosmos`, `jumbo`, and stamped promos (`snowflake`, `set-logo`, `30th-pokeday`) while retaining `reverse`, `reverse_pokeball`, and `reverse_masterball`.

### 5.4 Verified 6-Set Catalog Snapshot / 已核验 6 系列统计

From [`scripts/reports/mvp-verify.json`](../scripts/reports/mvp-verify.json) (verified `2026-12-26T06:00:06.515Z`):

| `setId` | Lang | Official Name | Cards / 卡数 | Master Variants / 工艺总数 | `high` Image Check | `low` Image Check |
|---|---|---|---:|---:|---|---|
| `ja-sv9` | `ja` | バトルパートナーズ (Battle Partners) | 132 | 132 | 132/132 `.webp` | 132/132 `.webp` |
| `ja-sv9a` | `ja` | 熱風のアリーナ (Hot Wind Arena) | 92 | 92 | 92/92 `.webp` | 92/92 `.webp` |
| `ja-sv2a` | `ja` | ポケモンカード151 (Pokémon Card 151) | 210 | 516 | 210/210 `.webp` | 210/210 `.webp` |
| `en-sv08` | `en` | Scarlet & Violet—Surging Sparks | 252 | 417 | 252/252 `.webp` | 252/252 `.webp` |
| `en-sv08.5` | `en` | Scarlet & Violet—Prismatic Evolutions | 180 | 447 | 180/180 `.webp` | 180/180 `.webp` |
| `en-sv03.5` | `en` | Scarlet & Violet—151 | 207 | 360 | 206 `.webp` + 1 `.png` | 207/207 `.webp` |
| **Total** | — | **6 Verified Sets** | **1,073** | **1,964** | **1,073/1,073 (100%)** | **1,073/1,073 (100%)** |

### 5.5 Triple-Layer Image Resilience / 三层卡图容错机制

1. **Offline Sync Probe:** `sync-mvp-data.mjs` runs `HEAD` checks on `high.webp` and `low.webp` for all 1,073 cards; when `.webp` returns 404 (currently only `en-sv03.5-163` *Leftovers* `high.webp`), it probes `.png`, verifies HTTP 200, and stores `highImageExt: "png"` so the browser avoids unnecessary 404 requests.
2. **Runtime Format Fallback:** If any `.webp` fails to load at runtime in [`CardDisplay.tsx`](../src/components/CardDisplay.tsx), it automatically retries once with `.png`.
3. **Text Card Fallback:** If both formats fail (e.g., offline/CDN outage), the card displays a structured fallback face with set ID, `#localId`, card name, category, rarity, finish, and a `Retry Image` button—never blank or crashed.

---

## 6. Data Models, Local Persistence & Backup Compatibility / 数据模型、持久化与备份兼容

### 6.1 Decoupled Domain Model / 四层解耦数据模型

```mermaid
erDiagram
    SET_CONFIG ||--o{ CARD : contains
    SET_CONFIG ||--|| PACK_DEFINITION : defines
    PACK_DEFINITION ||--o{ PRODUCT_CONTAINER : packaged_in
    PACK_DEFINITION ||--o{ PACK_RULE : simulated_by
    CARD ||--o{ COLLECTION_ENTRY : tracked_as
    PRODUCT_CONTAINER ||--o{ OPENING_RECORD : produces
    PRODUCT_CONTAINER ||--o| ACTIVE_BOX_SESSION : saves_progress
```

- **`SetConfig`:** Stable internal `setId`, TCGdex `sourceSetId`, `language`, English display `name`, `officialName`, `releaseDate`, `officialCount`, `totalCount`, `logoUrl`, `specSourceUrl`.
- **`PackDefinition`:** Single source of truth for `gameCardsPerPack` (5 / 7 / 10), `energyCardsPerPack`, `codeCardsPerPack`, `simulateEnergySlot` (`false`), and `defaultRuleId`—shared across single packs, boxes, and bundles.
- **`ProductContainer`:** Retail SKUs (`single-pack`, `booster-box`, `booster-bundle`), `packsPerContainer`, `virtualPrice` (`JPY` or `USD`), and optional `boxGuarantees` (attached **only** to JA booster box containers).
- **`PackRule`:** `mode` (`'standard' | 'custom'`), `specSource`, `oddsSource`, `slots[]`, and optional `godPack`.

### 6.2 `localStorage` Schema (`ptcg_pack_sim_state_v1`)

| Field / 字段 | Structure / 结构 | Purpose / 用途 |
|---|---|---|
| `collection` | `Record<"${cardId}::${variant}", CollectionEntry>` | Tracks `{ cardId, variant, quantity, firstObtainedAt }` per finish |
| `history` | `OpeningRecord[]` (capped at `500`, newest first) | Lightweight pull references `{ cardId, variant, isNew }` powering History & Stats |
| `settings` | `{ reduceMotion, preferredLanguage, dailyPackLimit }` | UI preferences & optional daily cap (`null` = disabled) |
| `completedBoxes` | `number` | Total booster boxes / bundles fully opened |
| `activeBox` | `ActiveBoxSession \| null` | Serializes remaining pre-rolled box packs by `cardId` only (survives page reload) |
| `customRules` | `Record<packId, CustomPackRuleConfig>` | User-defined weights isolated from standard `packRules/*.json` |

### 6.3 Backup Format & Backward Compatibility / 备份格式与向后兼容

`BackupPayload` uses `schemaVersion: 1`. When importing via `validateAndPrepareBackupImport`:
- Invalid JSON syntax or mismatched `schemaVersion` returns a structured error without modifying local data.
- v1.1 fields (`completedBoxes`, `activeBox`, `customRules`, `settings.dailyPackLimit`) are optional so **legacy v1.0 backups import seamlessly**.
- Unknown or retired `cardId` entries and disallowed `(cardId, variant)` pairs are silently skipped and counted in the confirmation modal (`skippedCollectionEntries`).

---

## 7. TCGP Opening Flow, Visual Effects & Accessibility / TCGP 开包交互、特效矩阵与无障碍设计

### 7.1 Opening State Machine / 开包交互状态机

```mermaid
stateDiagram-v2
    [*] --> Sealed: Select Single Pack / Box Pack
    [*] --> BoxReady: Select Unstarted Box or Bundle
    BoxReady --> Sealed: Start Sealed Box / Bundle
    Sealed --> Tearing: Swipe >= 65% across seam (or click "Tear Open")
    Sealed --> Summary: Click "Instant Reveal"
    Sealed --> MultiSummary: Click "Open 10 Packs (10x)"
    Tearing --> Stack: Generate, persist & preload HD images (~520ms)
    Stack --> Stack: Swipe / flick / Arrow keys (fire card FX)
    Stack --> Summary: Final card swiped or "Skip to Summary"
    BoxReady --> MultiSummary: Batch open 10 or all remaining
    Summary --> Sealed: Open Another / Tear Next Box Pack
    MultiSummary --> Sealed: Back / Tear Next Box Pack
```

### 7.2 Interactive Gestures & Full Surprise / 手势物理与全程零剧透

- **Horizontal Foil Seam Tear ([`PackTearStage.tsx`](../src/components/PackTearStage.tsx)):** Top crimp seam supports both **LTR and RTL** pointer-captured drags (`touch-action: none`). Releasing below `65%` springs back cleanly; crossing `65%` fires a **neutral white slice flash** (100% identical regardless of hits), detaches the top foil flap (`520ms`), commits/records the pack, and preloads all `high` artwork during the transition.
- **1-by-1 3D Card Stack ([`CardStackReveal.tsx`](../src/components/CardStackReveal.tsx)):** Active card tracks pointer movement via CSS variables (`--tilt-x`, `--tilt-y`, `--glare-x`, `--glare-y`, `--holo-angle`) for 60fps 3D perspective tilt without React re-renders. Drag distance `>= 85px` or flick velocity `>= 0.45 px/ms` (or `ArrowLeft`/`ArrowRight`/`ArrowUp`) dismisses the card and triggers the next card's effect burst.
- **Full Surprise Guarantee / 零剧透设计:** Upcoming card `activeIndex + 1` renders with `neutralFrame={true}` (no border glow or badges), progress dots remain neutral slate until revealed, and the God Pack banner triggers **only** when swiping onto an exclusive God Pack slot (`isGodPackExclusiveSlot`).

### 7.3 7-Tier Rarity & Finish Effect Matrix / 七档稀有度与工艺特效矩阵

Resolved purely by [`src/utils/rarityEffects.ts`](../src/utils/rarityEffects.ts):

| Tier | Trigger / 触发条件 | Theme / 主题色 | Callout Pill / 提示标语 | Shockwave | Light Rays | Impact Shake | Particles | Max Tilt |
|---|---|---|---|:-:|:-:|:-:|---:|---:|
| **0** | `C`, `U` (`normal`) | `neutral` | — | — | — | — | 0 | `8°` |
| **1** | `reverse` or `R` (`holo`) | `cyan-holo` | `REVERSE HOLO` / `HOLO RARE` | — | — | — | 6 | `10°` |
| **2** | `reverse_pokeball` | `pokeball-crimson` | `POKÉ BALL MIRROR` | Yes | — | — | 12 | `10°` |
| **3** | `RR` (`holo`) | `ex-indigo` | `DOUBLE RARE ex` | Yes | — | — | 14 | `11°` |
| **4** | `ACE`, `AR`, `reverse_masterball` | `ace-magenta` / `ar-aurora` / `masterball-violet` | `ACE SPEC RARE` / `ILLUSTRATION RARE` / `MASTER BALL MIRROR` | Yes | — | — | 20 | `12°` |
| **5** | `SR` / `SAR` (`holo`) | `sr-platinum` / `sar-prismatic` | `ULTRA RARE` / `SPECIAL ILLUSTRATION RARE` | Yes | Yes | `SAR` only | 24 / 28 | `12°` / `13°` |
| **6** | `UR` (`holo` gold) | `ur-gold` | `HYPER RARE` | Yes | Yes | Yes | 36 | `14°` |

### 7.4 Accessibility & Responsive Design / 无障碍与多端适配

- Strict `63 / 88` card aspect ratio with `object-fit: contain` (never crops card numbers or rarity symbols).
- Honors OS `prefers-reduced-motion: reduce` and provides a persistent top-bar **`Motion: On / Reduced`** toggle disabling tilt, shake, shockwaves, rays, and particle bursts.
- Keyboard accessible (`Enter`/`Space` to tear or zoom, arrow keys to advance cards).
- Verified responsive layout down to **`390×844`** mobile viewports with scrollable table wrappers (`overflow-x: auto`) and zero document-level horizontal overflow.

---

## 8. Detailed User Guide & Developer Guide / 详细使用指南（用户与开发者）

### 8.1 End-User Guide / 用户操作指南

1. **Home (`#/`):** View overall progress (packs opened, boxes completed, unique base cards `/ 1,073`, master variants `/ 1,964`, estimated `JPY`/`USD` virtual spend), resume any unfinished box via the yellow banner, or jump straight to any of the 6 set binders.
2. **Pack Shop (`#/shop`):** Filter by language (`All` / `Japanese (JA)` / `English (EN)`) and pack type (`Standard Booster` / `Enhanced Booster` / `Special Set`). Click **`Slot Odds`** to inspect exact per-slot outcome weights and God Pack chances; click **`Open Pack`**, **`Box (N)`**, or **`Bundle (6)`**.
3. **Open Pack — Single & 10× (`#/open/{productId}`):**
   - Drag horizontally across the top crimped seam (`>= 65%`) or click **`Tear Open Pack`** to open 1 pack through the TCGP swipe stack.
   - Click the active card (or **`Zoom HD`**) to open the high-res detail modal showing ownership across all pack-pullable finishes of that card.
   - Use **`Instant Reveal`** to skip directly to the pack summary grid, or **`Open 10 Packs at Once (10×)`** to open a batch and inspect ranked **`Highlights`** plus **`Pack #1`–`#10`** tabs.
4. **Booster Box / Bundle Mode (`#/open/ja-sv2a-box`, `en-sv08-box`, etc.):**
   - On Japanese SV boxes (`ja-sv9-box`, `ja-sv9a-box`, `ja-sv2a-box`), choose between **Community-Estimated Box Ratios (Slot Reservation)** and **Pure Independent Random**.
   - Click **`Open Sealed Box / Bundle`**. Progress saves automatically in `localStorage`—you can tear packs 1-by-1, click **`Open Next 10 Packs`**, click **`Open All Remaining`**, refresh and resume anytime, or click **`Abandon Box`** (already-opened cards remain safely in your collection).
5. **Custom Odds Mode:** Click **`Custom Odds Mode`** on the Open Pack page to edit per-slot weights, God Pack chance (`%`), and optional dedupe relaxation. Custom mode is clearly flagged (`CUSTOM ODDS ACTIVE` / `CUSTOM` history badge) and can be toggled off anytime with **`Switch Back to Standard`**.
6. **Collection & Set Binder (`#/collection`):**
   - Switch among **`Master Set (All)`**, **`Collected`**, **`Missing`**, and **`Duplicates (2+)`**.
   - Filter by language, set, rarity (`C`–`UR`), craft finish (`Normal`–`Master Ball`), and search by card name or `#localId`.
   - Monitor both **Base Set Completion** (by `cardId`) and **Master Variant Completion** (by `cardId::variant`).
   - Use **`Export JSON Backup`** to download `ptcg-pack-simulator-backup-YYYY-MM-DD.json`, **`Import JSON Backup`** (shows preview + overwrite confirmation + skipped-card count), or **`Reset Local Data`**.
7. **Pull Statistics, History & Virtual Budget (`#/stats`):**
   - View simulated spend separately in **`JPY`** and **`USD`** (never artificially converted), completed box count, and today's opened pack count.
   - Optionally configure a **Daily Pack Limit** (`Disabled` by default; clear or click `Disable` to remove).
   - Compare **Your Avg / Pack** vs **Configured / Pack (Est.)** for any selected set (defaults to **`Standard Mode Only`** so custom pulls do not skew baseline comparisons).
   - Switch to **`Opening History`**, filter by language/set/mode/God Pack, and click any entry to expand real card names, rarities, finishes, and clickable thumbnails.

### 8.2 Developer Quick Start / 开发者本地运行

- **Prerequisites / 环境要求：** Node.js `>= 22` (tested on `v24.12.0`).

```bash
# Install dependencies / 安装依赖
npm install

# Start Vite dev server / 启动本地开发服务器
npm run dev

# Run all 7 Vitest test suites (28 tests) / 运行全部自动化测试
npm test

# Watch tests interactively / 监听模式运行测试
npm run test:watch

# Typecheck (tsc -b) + production build (dist/) / 类型检查与生产构建
npm run build

# Preview production build locally / 本地预览生产构建
npm run preview

# Re-sync all 6 sets from TCGdex & regenerate scripts/reports/mvp-verify.json
npm run sync:data
```

> **Windows PowerShell Note / PowerShell 提示：** If PowerShell ExecutionPolicy blocks `npm.ps1` / `npx.ps1`, invoke `npm.cmd` and `npx.cmd` instead (e.g., `npm.cmd test`, `npm.cmd run build`). / 若本机策略拦截 `.ps1`，请改用 `npm.cmd` 与 `npx.cmd`。

---

## 9. Testing Strategy & CI/CD Deployment / 测试策略与自动化部署

### 9.1 Vitest Test Suites (7 Files · 28 Tests)

| Test File / 测试文件 | Tests | Coverage Focus / 覆盖重点 |
|---|---:|---|
| [`rarityMap.test.ts`](../tests/rarityMap.test.ts) | 3 | All 11 raw rarity mappings, case/whitespace trimming, Fail-Fast errors on `None`/unknown |
| [`catalogIntegrity.test.ts`](../tests/catalogIntegrity.test.ts) | 4 | All 1,073 cards metadata hygiene, 9 boundary card regressions (`sv08-247`, `sv08-014`, `sv03.5-205`, `sv03.5-094`, `SV2a-001`, `sv08.5-001`, `sv08.5-176`, `sv08.5-082`, `SV9a-090`), 6 pack rules precheck, `mvp-verify.json` assertion (`sv03.5-163` `.png`) |
| [`packSimulator.test.ts`](../tests/packSimulator.test.ts) | 7 | Precheck errors, `card-id` vs `card-and-variant` dedupe, `POOL_EXHAUSTED`, `fallbackOutcomes`, custom relaxation warnings, seeded reproducibility, **10,000-pack fixed-seed Monte Carlo convergence**, boundary-RNG God Pack checks, Box-level Slot Reservation |
| [`rarityEffects.test.ts`](../tests/rarityEffects.test.ts) | 5 | All 7 effect tiers, finish overrides (Poké Ball / Master Ball), God Pack exclusive slot filter, deterministic particle specs |
| [`storage.test.ts`](../tests/storage.test.ts) | 5 | `cardId::variant` counting & `firstObtainedAt`, 500-entry rolling cap, v1.0→v1.1 backup round-trip & unknown-ID skipping, `ActiveBoxSession` persistence & completion, custom rule isolation & 10-pack batch recording |
| [`statistics.test.ts`](../tests/statistics.test.ts) | 3 | Immutable `buildEffectivePackRule`, theoretical per-pack expectations matching pack size (incl. `en-sv08.5` 0 AR), separate `JPY`/`USD` virtual spend, Standard vs Custom separation, local-day quota count |
| [`cardDisplay.test.ts`](../tests/cardDisplay.test.ts) | 1 | React DOM test verifying `.webp` → `.png` → text fallback card face → `Retry Image` recovery |

**Anti-Flaky Design / 防偶发失败策略：** High-frequency odds (1%–50%) use fixed-seed (`createSeededRng(42)`) 10,000-pack Monte Carlo bounds; ultra-rare events like God Packs use deterministic boundary RNGs (`createConstantRng(0.0001)` vs `0.9999`), ensuring CI stays 100% deterministic.

### 9.2 GitHub Actions & GitHub Pages Pipeline

[`/.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) runs on every push to `main` (and manual `workflow_dispatch`):
1. `actions/checkout@v4` → `actions/setup-node@v4` (`node-version: 22`, npm cache)
2. `npm ci` → `npm test` → `npm run build`
3. `actions/configure-pages@v5` → `actions/upload-pages-artifact@v3` (`./dist`)
4. `actions/deploy-pages@v4` → publishes to `https://wlong0711.github.io/pokemon-tcg-pack-simulator/`

Static hosting compatibility is guaranteed by `base: './'` in [`vite.config.ts`](../vite.config.ts) combined with hash routing (`#/...`).

---

## 10. Maintenance Runbook: Adding a New Set / 维护指南：如何扩充新系列

Follow these 7 steps to onboard a new verified TCGdex set (e.g., `ja-sv6` or `en-sv09`):

1. **Inspect upstream data first:** Run a quick fetch script (patterned after `scripts/audit-variants.mjs`) to verify zero missing images, valid non-`"None"` rarities, and list every `variants_detailed` combination.
2. **Add Fail-Fast mappings (if needed):** If a new raw rarity appears, add it to `src/data/rarityMap.ts`. Add the set's explicit whitelist and ignored promo rules in `src/data/variantPolicies.ts`.
3. **Register and sync:** Append `{ setId, language, sourceSetId }` to `TARGET_SETS` in `scripts/sync-mvp-data.mjs` and run `npm run sync:data`. Confirm exit code `0`, `unknownVariantCount: 0`, `zeroVariantCards: 0`, and 100% resolved `high`/`low` images in `scripts/reports/mvp-verify.json`.
4. **Add static configs:** Add entries to `src/data/sets.json`, `src/data/packs.json`, `src/data/products.json` (single pack + box/bundle container), and create `src/data/packRules/{setId}-standard.json`.
5. **Register in catalog loader:** Import the new card JSON and pack rule JSON in `src/services/cardCatalog.ts`.
6. **Add pack cover gradient:** Add `.pack-artwork.set-{setId}` styling in `src/index.css` (CSS escapes dots, e.g., `sv08\.5`).
7. **Update integrity tests & verify:** Update expected set/card counts and add boundary regression assertions in `tests/catalogIntegrity.test.ts` (and `tests/statistics.test.ts` if checking all pack IDs), then run `npm test && npm run build`.

---

## 11. Transparency, IP Compliance, Limitations & FAQ / 合规说明、已知限制与常见问题

### 11.1 Information Source Layering & IP Notices

- **Strict Source Labeling:** Every set explicitly distinguishes `specSource: 'official-catalog'` (card counts, pack size, release dates verified via Pokémon official catalogs), `oddsSource: 'community-estimate'` (approximate pull weights, never official rates), and `oddsSource: 'custom'` (user-modified weights).
- **MIT Data Attribution & IP Boundaries:** Structured metadata (`src/data/cards/*.json`) is derived from `tcgdex/cards-database` under the **MIT License** (full text in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)). Card images are hot-linked from `assets.tcgdex.net` rather than committed as binaries. Pokémon trademarks and artwork remain the property of Nintendo / Creatures Inc. / GAME FREAK inc. / The Pokémon Company; public hosting carries inherent third-party CDN and takedown considerations.

### 11.2 Known Limitations / 已知限制

- **Single-device storage:** Progress lives in browser `localStorage` without cloud sync; use **Export JSON Backup** when switching devices or clearing browser data.
- **Rolling 500-pack history:** `OpeningRecord` history retains the most recent 500 packs to stay well below browser `localStorage` (~5 MB) limits; collection counts (`collection`) are **never** capped or evicted.
- **Non-simulated filler cards:** English Basic Energy and TCG Live Code Cards are noted transparently on Pack Shop & Open Pack pages (`simulateEnergySlot: false`).
- **Bundle chunk size notice:** Vite currently outputs a single JS bundle (~658 KB raw / ~127 KB gzipped) because all 6 static card JSONs load eagerly for 0ms search. If expanding beyond ~20 sets, adopt Vite dynamic `import()` per set (and optional IndexedDB caching).
- **Third-party CDN availability:** Card images depend on `assets.tcgdex.net` uptime; offline or blocked environments display the text-card fallback cleanly.

### 11.3 FAQ & Troubleshooting / 常见问题

- **Q: Why did my Japanese pack only have 5 or 7 cards while English packs have 10?**  
  **A:** Official Japanese Scarlet & Violet boosters (`SV9`, `SV9a`) contain 5 cards/pack and `SV2a` (151) contains 7 cards/pack; English boosters contain 10 game cards (+1 Energy +1 Code Card, not simulated).
- **Q: Why did `npm test` fail on Windows PowerShell with `running scripts is disabled`?**  
  **A:** Use `npm.cmd test` / `npm.cmd run dev` / `npm.cmd run build` to bypass PowerShell's `.ps1` execution policy.
- **Q: Why didn't my Custom Mode pulls affect the `Configured / Pack (Est.)` comparison on `#/stats`?**  
  **A:** By default, Pull Statistics filters to **`Standard Mode Only`** and isolates Custom Mode runs under the `CUSTOM` badge so your baseline comparisons stay accurate.
- **Q: Do I lose my pulled cards if I close the tab mid-swipe?**  
  **A:** No. Cards are generated and saved to `localStorage` immediately when the foil tear commits (before you swipe the card stack), and unfinished booster boxes resume right where you left off.
