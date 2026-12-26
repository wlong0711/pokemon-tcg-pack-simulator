# Pokémon TCG Pack Simulator — Project Plan

> **项目类型：** 个人娱乐项目 / 纯前端静态网站  
> **目标：** 模拟日版与英文版 Pokémon TCG 的真实开包体验，在不实际购买卡包的情况下享受抽卡、工艺变体收集与开盒的乐趣。  
> **技术栈：** React 19 + Vite + TypeScript + Vitest  
> **部署目标：** GitHub Pages（公开访问）或 Cloudflare Pages + Zero Trust Access（仅个人私有访问）  
> **计划版本：** MVP v1.0（附 v1.1 扩展规划）  
> **资料、API 与官方条款核实基准日：** 2026-12-21

---

## 1. 项目愿景与产品原则

这不是单纯随机展示卡牌的网页，而是一个尽可能还原真实 Pokémon TCG 开包结构、卡面工艺变体与收藏体验的个人模拟器。

### 核心原则

1. **真实系列优先，稳定数据先行：** 仅上线经脚本验证「卡表完整、卡图可用、稀有度齐全」的真实日版与英文版系列，初期不贪多，先跑通高质量闭环。
2. **规则由资料驱动：** 每个系列的产品规格、卡池、卡位升级概率、去重策略、工艺变体与盒规都由独立配置文件描述，不把规则硬编码在 React 组件里。
3. **语言版本彻底解耦：** `ja` 与 `en` 是独立的产品与卡牌数据集，绝不按名称翻译做一对一合并。
4. **工艺变体一等公民（且仅收录卡包可产出变体）：** 同一卡号的不同卡包工艺（普通 / 闪 / 镜面闪 / 精灵球闪 / 大师球闪）作为独立收藏项追踪，并显式过滤非卡包产出的店铺印章/礼盒 Promo 变体。
5. **信息来源严格分层透明：** 明确区分「官方已确认规格」「API 实测观察」「社区统计近似估算」与「用户自定义概率」，绝不把估算概率或近似盒规伪装成官方公开规则。
6. **免费、无真实付款：** 不接入支付或充值；虚拟价格仅用于记录模拟花费。
7. **区分技术可行性与知识产权授权：** 不以“非商业/个人娱乐”认定无版权风险，部署前按公开/私有形态明确风险边界。

### 非目标（暂不做）

- 真实交易、付款、充值或卡牌买卖。
- 在线多人、排行榜、好友系统。
- 用户账号与后端跨设备云同步。
- 初期收录所有 2023–2026 历史系列。
- 声称复原官方未公开的暗箱爆率。

---

## 2. 目标用户与主要使用流程

### 目标用户

主要给项目开发者自己使用；优先支持桌面浏览器，同时适配手机浏览器。

### 主要流程

1. 打开网站，选择语言（`Japanese` 或 `English`）。
2. 在卡包商店选择系列与产品（v1.0 支持单包，v1.1 扩展整盒/Bundle）。
3. 打开卡包，逐张翻牌揭晓（含高稀有度与精灵球/大师球工艺视觉提示）。
4. 查看本包结果、新增收藏与稀有卡摘要。
5. 自动更新本地收藏（按 `cardId::variant` 计数），并在底层静默写入轻量开包记录（供 v1.1 历史与统计页无缝消费）。
6. 在收藏图鉴页切换「全图鉴 / 已收集 / 未收集 / 重复卡」查看进度，并随时导出 JSON 备份。

---

## 3. 页面架构与功能分层（v1.0 vs v1.1）

将功能明确切分为 **v1.0 核心闭环** 与 **v1.1 体验增强**；同时将「我的收藏」与「系列图鉴」合并为同一个 `Collection` 页面的不同视图，减少重复代码。

### 3.1 v1.0 核心功能（先跑通）

1. **Home / 首页**
   - 项目简介、最近打开的系列、收藏进度概览、快捷进入卡包商店与图鉴。
2. **Pack Shop / 卡包商店**
   - 按语言（`ja` / `en`）与产品类型（标准扩充包 / 强化包 / 特殊系列）筛选。
   - 展示系列名、官方原名、发售日、产品内容规格（游戏卡数、是否含基础能量/码卡说明、盒装/Bundle 规格）及规则来源标注。
   - 英文版展示 API Logo（可用时）；日版因 TCGdex 缺少 Logo/Symbol，提供统一的自制系列卡片封面样式。
3. **Open Pack / 单包开包**
   - 展示卡包包装、规则透明标签（「官方卡包结构 + 社区估算概率，非官方公开爆率」）与开包按钮。
   - 逐张翻牌揭晓，按稀有度与工艺（普通闪、镜面闪、精灵球、大师球、AR/SR/SAR/UR）给予差异化视觉提示。
   - 支持「跳过动画」「全部翻开」「再开一包」以及「减少/关闭动画」开关。
   - 完成后展示本次新卡与重复卡摘要，并自动写入本地收藏与底层轻量开包记录。
4. **Collection / 收藏与系列图鉴（合并页面）**
   - 同一页面提供视图切换：**全图鉴（Master Set）** / **已收集** / **未收集** / **重复卡**。
   - 支持按语言、系列、编号、内部统一稀有度、工艺变体（Normal / Holo / Reverse / Poké Ball / Master Ball）筛选。
   - 分别展示「基础图鉴完成率（按卡号）」与「全变体完成率（按 `cardId::variant`）」。
   - 支持带 `schemaVersion` 的 **JSON 导出 / 导入** 备份与恢复（包含收藏、底层轻量历史与设置）。

### 3.2 v1.1 扩展功能（核心稳定后再加）

5. **Booster Box / Bundle Mode（整盒与多包容器模式）**
   - 按产品真实容器规格启用（如日版 30 包/20 包整盒、英文版 36 包整盒、英文 151 为 6 包 Booster Bundle）。
   - 支持保存未开完的容器进度、查看剩余包数与本盒抽卡摘要。
   - 支持切换「社区统计近似盒规（无放回槽位预约模型）」与「纯独立单包随机」，并在 UI 醒目标注规则来源。
6. **Opening History UI / 开包历史页**
   - 展示、筛选并查看 v1.0 起自动累积的轻量开包记录（每次开包还原卡名与缩略图）。
7. **Pull Statistics / 抽卡统计页**
   - 总开包/开盒数、各稀有度与工艺的实际抽出数、新卡与重复卡比例；理论配置权重与个人实测频率并列展示并明确标注差异。
8. **Virtual Budget / 虚拟预算**
   - 按产品配置虚拟价格与币种（如 180 円 / 290 円 / \$4.49 等），估算模拟花费；可选每日次数限制（默认关闭）。
9. **Custom Mode / 自定义模式 & 一键 10 连**
   - 允许调整稀有度权重，独立存储配置、不污染标准模拟模式，并在界面醒目标示「自定义概率」。

---

## 4. 语言、首批稳定系列与数据核实状态

### 4.1 语言与产品隔离原则

- 主要语言：`ja`（日版）、`en`（英文版）。
- 每个 `Set`、`Product`、`Card`、`PackRule` 均携带独立 `language`、`setId`、`productId`。
- 绝不假定日版与英文版一一对应；后续如需关联，仅通过独立映射表表达。

### 4.2 MVP 首批 4 个稳定系列（2 标准盒 + 2 特殊人气系列）

为保证信息严谨，下表严格区分 **官方已确认规格**、**API 全量字段扫描** 与 **API 抽样卡图检查**（2026-12-21 实测）：

| 语言 | TCGdex ID | 系列名称 | 官方发售日 | 官方规格（已核实） | API 全量扫描（字段） | API 卡图检查（当前状态） | 选入理由 |
|---|---|---|---|---|---|---|---|
| `ja` | `SV9` | バトルパートナーズ（Battle Partners） | 2025-01-24 | 5 张/包，30 包/盒（180 円） | 132/132 有 `image` 与 `rarity` | 待 Phase 1 全量 `HEAD` 验收 | 2025 标准日版扩充包代表 |
| `ja` | `SV2a` | ポケモンカード151（Pokémon Card 151） | 2023-06-16 | 7 张/包，20 包/盒（290 円） | 210/210 有 `image`、`rarity` 与 `pokeball/masterball` | 首轮抽样 5/5 `high/low.webp` HTTP 200；Phase 1 跑全量 `HEAD` | 经典人气强化包，验证大师球工艺 |
| `en` | `sv08` | Surging Sparks | 2024-11-08 | 10 游戏卡 + 1 基础能量 + 1 码卡；36 包/盒 | 252/252 有 `image` 与 `rarity` | 首轮抽样 5/5 HTTP 200 + `logo` 200；Phase 1 跑全量 `HEAD` | 标准英文扩充包与 36 包整盒代表（含 ACE SPEC） |
| `en` | `sv03.5` | Scarlet & Violet—151 | 2023-09-22 | 10 游戏卡 + 1 基础能量 + 1 码卡；无 36 包盒，6 包/Bundle | 207/207 有 `image` 与 `rarity` | 首轮抽样 5/5 HTTP 200 + `logo` 200；Phase 1 跑全量 `HEAD` | 与日版 151 对照，验证 Special Set 与非卡包变体过滤 |

> **说明：**
> - 4 个系列合计 **801 张卡**。首轮探索脚本仅做了「全量字段扫描 + 每系列 5 张卡图抽样 `HEAD`」；**Phase 1 同步脚本（`scripts/sync-mvp-data.mjs`）将对全部 801 张卡图执行全量 `HEAD` 体检并落盘可复现报告（`scripts/reports/mvp-verify.json`）**。
> - 原候选 `JA SV8a`（テラスタルフェスex）因实测绝大多数卡（含 UR #237）在 TCGdex 的 `rarity` 为 `"None"` 被移除；`EN sv08.5`（Prismatic Evolutions，180/180 全量字段健康且含 Poké Ball / Master Ball）列为 v1.1 第一优先扩展系列。

### 4.3 后续健康系列储备（基于 2026-12-21 实测）

- **日版可用储备（剩余 5 个健康系列）**：`SV9a`（熱風のアリーナ）、`SV6`（変幻の仮面）、`SV6a`（ナイトワンダラー）、`SV5K`（ワイルドフォース）、`SV1V`（バイオレットex）。
- **英文版可用储备**：2023–2026 共 24 个主流系列均健康（`sv01`–`sv10.5w`、`me01`–`me06`、`30th`，含 `sv08.5`）。
- **日版暂不接入 TCGdex 的受限系列**：
  - `SV11W/SV11B` 及 2025-08 之后的 `M1L`–`M6a` 在 TCGdex 上目前均为 `0` 卡图；
  - `SV8`、`SV10` 缺少全部隐藏稀有卡图片；
  - `SV1S`、`SV1a`、`SV2P`、`SV2D`、`SV3`、`SV3a`、`SV4K`、`SV4M`、`SV5a`、`SV7`、`SV7a`、`SV8a` 存在隐藏卡 `rarity` 缺失或 `"None"`。

---

## 5. 卡包结构与模拟规则设计

### 5.1 核心模拟流水线

拒绝“全系列等概率随机抽卡”。单包与整盒模拟遵循以下严谨逻辑：

1. **加载与测试期静态预检 `validateRuleAgainstPool(pool, packDef, rule)`**：
   - 校验 `sum(slot.count) === rule.gameCardsPerPack === packDef.gameCardsPerPack`。
   - 校验所有 `outcomes` 引用的 `(rarity, variant)` 卡池非空，且去重槽位在最坏情况下的需求数不超过可用唯一候选数。
   - 若 `rule.mode === 'standard'`，强制禁止开启 `allowDedupeRelaxation`。
2. **单包模拟 `generatePack(pool, packDef, rule, rng): PackGenerationResult`**：
   - 先判定是否触发极低概率的整包特殊事件（如可选 `godPack`）；若触发，直接接管整包 `slots` 并标记 `isGodPack: true`。
   - 否则按 `rule.slots` 顺序逐卡位执行**无放回筛选抽样**（先过滤合法 `candidates` 数组再单次随机索引抽取，**严禁 `while` 重试循环**，从算法根源消除死循环）：
     - 按该槽位 `outcomes` 的权重抽取目标 `(rarity, variant)`；
     - 按槽位 `dedupeScope` 过滤合法候选卡：
       - `'card-id'`：同包内已抽过该 `cardId` 的卡排除（用于 C/U 普卡位内部去重）；
       - `'card-and-variant'`：仅排除同 `cardId + variant`（**允许英文包在同一包里同时开出同一张卡的 Normal 与 Reverse Holo**）；
       - `'none'`：不去重；
     - 若 `candidates.length === 0`，按以下确定性顺序处理（**标准模式绝不静默放宽去重**）：
       1. 若该槽位显式配置了 `fallbackOutcomes`，按同 `dedupeScope` 尝试 `fallbackOutcomes`；
       2. 仅当 `rule.mode === 'custom'` 且显式配置 `allowDedupeRelaxation: true` 时，才允许放宽去重并在结果 `warnings` 中记录；
       3. 否则立即中止并返回结构化错误 `{ ok: false, error: { code: 'POOL_EXHAUSTED', ... } }`。
3. **整盒模拟 `generateBox(pool, packDef, rule, container, rng, useBoxGuarantees)`（v1.1）**：
   - 当 `useBoxGuarantees = false` 或 `container.boxGuarantees` 未配置时：直接循环调用 `container.packsPerContainer` 次独立 `generatePack`。
   - 当 `useBoxGuarantees = true` 且容器配置了 `boxGuarantees` 时：采用**无放回盒级槽位预约模型（Box-level Slot Reservation）**——先在 `0..packsPerContainer-1` 盒内包序号中无放回分配各保底 Hit/大师球到特定包与特定槽位，其余未被预约的对应槽位仅从「非保底池」抽取。**严禁在独立单包概率之上额外叠加保底，以免双重计算导致期望爆率虚高。**
4. **结果校验 `validatePackResult(pack, packDef, rule)`**：
   - 常规包校验 `pack.cards.length === packDef.gameCardsPerPack` 且满足各槽位合法性与去重规则；
   - 神包分支显式校验 `isGodPack === true` 且符合 `rule.godPack.slots` 约束。

### 5.2 规则模式与信息透明

- **Standard / Realistic Mode（标准模拟模式）**：
  - 区分 `specSource`（产品规格/卡位结构来源，如 `official-catalog`）与 `oddsSource`（稀有度权重来源，如 `community-estimate`）。
  - UI 必须清晰展示「官方卡包结构 + 社区估算概率（非官方公布爆率）」，禁止暗改概率制造“爽感”。
- **Custom Mode（自定义模式，v1.1）**：
  - 独立配置与保存，UI 醒目标记「自定义概率」。

---

## 6. 卡牌资料来源、许可核实与单一主架构

### 6.1 数据源与许可核实（2026-12-21）

| 数据源 | 许可与实测结论 |
|---|---|
| **TCGdex REST API v2** (`https://api.tcgdex.net/v2`) | **MVP 唯一数据源**。其代码与结构化文本数据集（`tcgdex/cards-database`）采用 **MIT License**（允许复制与分发元数据，需保留版权与 MIT 声明）；但卡图（`assets.tcgdex.net`）及官方规则文本的知识产权归属 The Pokémon Company / Nintendo。 |
| **TCGdex GraphQL** (`https://api.tcgdex.net/v2/graphql`) | **实测不可用，放弃**。不支持 `ja`，且 `set.cards` 因非空字段 `Card.category` 报错返回全 `null`。 |
| **Scrydex** | **不用于静态前端**。需私密 API Key 且受限流约束，无法安全放入前端代码。 |
| **官方产品目录**（`pokemon-card.com` / `pokemoncenter.com`） | 仅用于人工核实官方规格（张数、盒数、发售日），不作运行时接口。 |

### 6.2 MVP 单一主架构：预同步极简元数据 JSON（取消 v1.0 IndexedDB）

实测发现 TCGdex REST 列表接口不含 `rarity` 与 `variants`，且前端一次性高并发拉取 ~180 张卡会触发 `ConnectTimeoutError`。为避免过度设计与职责重叠，**MVP 明确采用单一主架构**：

1. **构建/维护期离线同步（`scripts/sync-mvp-data.mjs`）**：
   - 以安全并发（≤10）从 TCGdex REST v2 拉取已核验的 4 个系列，仅提取极简结构化字段（`cardId, sourceCardId, localId, name, category, rawRarity, rarity, availableVariants, imageBaseUrl`）生成 `src/data/cards/{setId}.json`（不保存官方技能描述长文本，不保存任何图片二进制文件）。
   - **按系列白名单过滤卡包可产出变体（`SetVariantPolicy`）**：TCGdex 的 `variants_detailed` 描述的是二级市场物理印制形态（并非产品来源），实测发现 `EN sv08`/`sv03.5` 中既包含合法的 `foil: "gold"`（Hyper Rare 金卡），也混入了 `type: "metal"`（UPC 金属梦幻）、无印章的 `size: "jumbo"`、`foil: "galaxy"`、各类店铺 `stamp` 以及预组专属的非闪 `Rare`（如 `sv08-014`）。因此废弃通用黑名单，改用按系列配置的 **`allowedPackVariants` 白名单（支持按 `allowedRarities` 约束）+ `ignoredNonPackVariants` 显式忽略表**；任何未知变体组合或过滤后无可用变体的卡牌一律 **Fail-Closed 报错阻断同步**，并将变体审计汇总写入报告。
   - **稀有度归一化 Fail-Fast 校验**：经 `rarityMap.ts` 将 `"Hyper rare"` / `"Mega Hyper Rare"` / `"Secret Rare"` 等原始写法统一映射为内部枚举 `NormalizedRarity`；若遇到未映射字符串直接抛出异常阻断同步，避免静默丢卡。
   - **全量卡图 `HEAD` 体检与报告落盘**：对同步出的全部 801 张卡执行 `high.webp` / `low.webp` 限流 `HEAD` 检查，结果写入 `scripts/reports/mvp-verify.json` 以便他人复现。
   - 仓库内附带 TCGdex `cards-database` 的 MIT 归属声明。
2. **运行时零 API 等待**：
   - 前端直接读取本地 `src/data/cards/{setId}.json`（4 系列共 801 卡，gzip 后仅几十 KB），开包与图鉴 0 秒瞬开，彻底消灭 N+1 请求超时；Vitest 测试直接复用同一份静态数据。
   - 卡图运行时按需加载 `assets.tcgdex.net/.../low.webp`（列表）与 `high.webp`（翻牌/详情）。
3. **未来扩展策略（P2）**：
   - 当后续收录超过 20 个系列时，通过 Vite 动态 `import()` 按系列懒加载分包，或再按需引入运行时 IndexedDB 缓存。**v1.0 不实现 IndexedDB 模块，避免死代码。**

---

## 7. 技术栈与系统架构

### 技术选型

- **前端框架**：React 19 + Vite + TypeScript
- **样式与动画**：CSS Modules / 原生 CSS Variables + CSS transitions/keyframes（低依赖，支持 `prefers-reduced-motion` 与一键关闭动画）
- **自动化测试**：Vitest
- **本地持久化**：
  - `localStorage`：统一保存用户设置、收藏字典（`cardId::variant -> CollectionEntry`）与轻量开包历史（滚动保留最近 500 条 `{ cardId, variant, isNew }` 引用，远低于 5MB 上限）。
  - **JSON 导入 / 导出**：带 `schemaVersion: 1` 的全量备份与恢复。
- **路由策略**：`HashRouter`（或单页状态路由），兼容所有静态托管环境无 404 问题。

### 架构图

```text
[Offline Sync] TCGdex REST API v2 ──(sync-mvp-data.mjs: throttle≤10, SetVariantPolicy, rarityMap, HEAD check)──> src/data/cards/*.json
                                                                                                                          │
Static Configs (sets / packs / products / packRules) ─────────────────────────────────────────────────────────────────────┼──> packSimulator.ts (Pure TS + Seeded RNG)
                                                                                                                      │            │
                                                                                                                      ▼            ▼
                                                                                                               React UI (PackShop / OpenPack / Collection)
                                                                                                                  │          │           │
                                                                                                (Images: assets.tcgdex.net)  │           ▼
                                                                                                                             │    Collection Store + Silent History (cap 500)
                                                                                                                             └──────────────────┬───────────────────────────┘
                                                                                                                                                ▼
                                                                                                                                    localStorage / JSON Backup (v1)
```

---

## 8. 推荐项目目录

```text
pokemon-pack-simulator/
├── scripts/
│   ├── sync-mvp-data.mjs        # 同步 4 系列极简元数据 + 白名单变体审计 + 801 张全量卡图 HEAD 体检
│   ├── audit-variants.mjs       # 801 张卡 variants_detailed 全量组合审计脚本（已就绪）
│   ├── test-tcgdex.mjs          # 候选系列探索脚本（已就绪）
│   ├── scan-ja-sets.mjs         # 日版健康度全扫描脚本（已就绪）
│   ├── test-tcgdex-graphql.mjs  # GraphQL 能力验证脚本（已就绪）
│   └── reports/
│       └── mvp-verify.json      # 可复现的 Phase 1 全量体检与变体审计报告快照
├── public/
│   └── assets/                  # 自制卡背、占位图、通用包装素材
├── src/
│   ├── types/
│   │   ├── card.ts              # Language, NormalizedRarity, CardVariant, Card, SetVariantPolicy
│   │   ├── product.ts           # SetConfig, PackDefinition, ProductContainer, PackRule, SlotRule
│   │   └── storage.ts           # CollectionEntry, OpeningRecord, BackupPayload
│   ├── data/
│   │   ├── sets.json            # 4 个 MVP 系列元数据
│   │   ├── packs.json           # 4 个卡包定义（gameCards / energy / code / defaultRuleId）
│   │   ├── products.json        # 零售容器定义（单包 / 整盒 / Bundle，v1.1 盒规挂于整盒容器）
│   │   ├── variantPolicies.ts   # 按系列配置的白名单与已知非卡包变体忽略表
│   │   ├── rarityMap.ts         # 原始稀有度 -> 内部枚举归一化（含 Fail-Fast）
│   │   ├── cards/               # 同步生成的极简元数据 JSON（ja-sv9 / ja-sv2a / en-sv08 / en-sv03.5）
│   │   └── packRules/           # 4 个卡包的抽卡规则配置 JSON（按 packId 关联）
│   ├── services/
│   │   ├── cardCatalog.ts       # 读取本地卡片元数据、按稀有度/变体建索引、构造图片 URL
│   │   └── storage.ts           # localStorage 读写、schemaVersion 校验与 JSON 导入导出
│   ├── engine/
│   │   ├── rng.ts               # 可注入 RNG（默认 Math.random / 测试用 Seeded & Boundary RNG）
│   │   └── packSimulator.ts     # 纯逻辑单包/整盒引擎 + 静态预检 + 结果校验器
│   ├── components/
│   │   ├── PackCard.tsx
│   │   ├── CardDisplay.tsx      # 比例锁定、low/high.webp 分级、占位图、文字降级卡面、工艺光效
│   │   └── CardReveal.tsx
│   ├── pages/
│   │   ├── Home.tsx
│   │   ├── PackShop.tsx
│   │   ├── OpenPack.tsx
│   │   ├── Collection.tsx       # 合并“我的收藏”与“系列图鉴”双视图
│   │   └── Statistics.tsx       # v1.1 历史浏览与抽卡统计页
│   ├── App.tsx
│   └── main.tsx
├── tests/
│   ├── catalogIntegrity.test.ts # 801 张卡数据完整性与变体白名单回归测试
│   ├── packSimulator.test.ts    # 静态预检、分布收敛、边界 RNG、池耗尽错误测试
│   ├── rarityMap.test.ts
│   └── storage.test.ts
├── .github/
│   └── workflows/
│       └── deploy.yml
├── THIRD_PARTY_NOTICES.md       # TCGdex MIT 归属声明与非官方免责声明
├── vite.config.ts
├── tsconfig.json
├── package.json
└── PLAN.md
```

---

## 9. 核心数据模型（TypeScript 设计）

### 9.1 统一枚举

```ts
export type Language = 'ja' | 'en';

export type NormalizedRarity =
  | 'C'     // Common
  | 'U'     // Uncommon
  | 'R'     // Rare (EN Holo Rare / JA R)
  | 'RR'    // Double Rare (ex)
  | 'ACE'   // ACE SPEC Rare
  | 'AR'    // Illustration Rare (JA AR / EN IR)
  | 'SR'    // Ultra Rare (JA SR / EN UR)
  | 'SAR'   // Special Illustration Rare (JA SAR / EN SIR)
  | 'UR';   // Hyper Rare / Gold (JA UR / EN HR)

// 仅收录经 SetVariantPolicy 白名单核准的卡包可产出工艺
export type CardVariant =
  | 'normal'
  | 'holo'
  | 'reverse'
  | 'reverse_pokeball'
  | 'reverse_masterball';
```

### 9.2 SetConfig、PackDefinition 与 ProductContainer（卡包与容器解耦）

```ts
export interface SetConfig {
  setId: string;               // 内部稳定 ID，如 "ja-sv2a", "en-sv08"
  sourceSetId: string;         // TCGdex 原始 ID，如 "SV2a", "sv08"
  language: Language;
  name: string;                // 展示名，如 "Pokémon Card 151"
  officialName: string;        // 官方原文，如 "ポケモンカード151"
  releaseDate: string;         // YYYY-MM-DD
  officialCount: number;       // 正编张数
  totalCount: number;          // 含隐藏总张数
  dataSource: 'tcgdex';
  verifiedAt: string;          // 2026-12-21
  specSourceUrl: string;       // 官方规格核实参考链接
}

// 卡包本身定义（与零售容器解耦；同一系列的单包、整盒、Bundle 共用同一份 PackDefinition）
export interface PackDefinition {
  packId: string;              // 如 "ja-sv9-pack", "en-sv08-pack"
  setId: string;
  language: Language;
  packType: 'standard-booster' | 'enhanced-booster' | 'special-set';
  gameCardsPerPack: number;    // 实际进入抽卡与图鉴的游戏卡张数（JA SV9=5, SV2a=7, EN=10）
  energyCardsPerPack: number;  // 英文版通常为 1，日版常规包为 0
  codeCardsPerPack: number;    // 英文版通常为 1，日版为 0
  simulateEnergySlot: boolean; // v1.0 固定 false，清晰告知用户不模拟基础能量与码卡
  defaultRuleId: string;       // 指向该卡包的标准 PackRule
}

export type ContainerType = 'single-pack' | 'booster-box' | 'booster-bundle';

// 零售产品容器（盒级预约规则仅挂在对应整盒容器上，不污染单包与 Bundle）
export interface ProductContainer {
  productId: string;           // 如 "en-sv08-single", "en-sv08-box", "en-sv03.5-bundle"
  packId: string;              // 关联 PackDefinition
  containerType: ContainerType;
  packsPerContainer: number;   // 1 / 6 / 20 / 30 / 36
  label: string;               // 如 "Single Booster Pack", "Booster Box (36 Packs)"
  virtualPrice?: { amount: number; currency: 'JPY' | 'USD' };
  boxGuarantees?: {            // 仅整盒容器可选配置（v1.1 启用）
    source: 'community-estimate';
    notes: string;
    reservations: BoxGuaranteeRule[];
  };
}
```

### 9.3 Card 与 SetVariantPolicy（极简元数据 + 显式变体白名单）

```ts
export interface Card {
  cardId: string;                  // 内部稳定 ID，如 "ja-sv2a-001"
  sourceCardId: string;            // TCGdex ID，如 "SV2a-001"
  setId: string;
  language: Language;
  localId: string;                 // 印刷编号，如 "001"
  name: string;
  category: 'Pokemon' | 'Trainer' | 'Energy';
  rawRarity: string;               // API 原始字段，便于审计排错
  rarity: NormalizedRarity;        // 归一化内部稀有度
  availableVariants: CardVariant[]; // 经 SetVariantPolicy 白名单核准的合法变体（已去重）
  imageBaseUrl: string;            // 如 "https://assets.tcgdex.net/ja/SV/SV2a/001"
}

export interface VariantMatcher {
  type: string;                        // "normal" | "holo" | "reverse" | "metal" ...
  foil: string | null;                 // null | "gold" | "pokeball" | "masterball" | "cosmos" ...
  size?: 'standard' | 'jumbo' | '*';   // 默认仅匹配 'standard'
  hasStamp?: boolean | '*';            // 默认 false（即 stamp 为空）
  allowedRarities?: NormalizedRarity[];// 例如 EN SV 中 normal 仅限 ['C', 'U']，排除预组非闪 Rare
}

export interface SetVariantPolicy {
  setId: string;
  allowedPackVariants: Array<{ match: VariantMatcher; mapTo: CardVariant }>;
  ignoredNonPackVariants: Array<{ match: VariantMatcher; reason: string }>;
}
```

### 9.4 PackRule 与 PackGenerationResult（关联 `packId`，确定性错误返回）

```ts
export type DedupeScope = 'card-id' | 'card-and-variant' | 'none';

export interface SlotOutcome {
  rarity: NormalizedRarity;
  variant: CardVariant;
  weight: number;
}

export interface SlotRule {
  slotId: string;
  count: number;
  dedupeScope: DedupeScope;        // 普卡槽位用 'card-id'，英文 Reverse 槽位用 'card-and-variant'
  outcomes: SlotOutcome[];         // 支持卡位升级概率
  fallbackOutcomes?: SlotOutcome[];// 可选显式兜底结果（仍遵守 dedupeScope）
  allowDedupeRelaxation?: boolean; // 仅 mode === 'custom' 可开启；standard 模式预检强制禁止
}

export interface BoxGuaranteeRule {
  slotId: string;                  // 预约替换该包内的哪一个槽位
  guaranteedCountPerBox: number;   // 每盒预约包数（例如 151 一盒 1 张大师球）
  outcomes: SlotOutcome[];         // 预约命中时的目标稀有度/变体分布
  nonHitFallbackOutcomes: SlotOutcome[]; // 其余未预约包在该槽位使用的非 Hit 分布（防止双重计算）
}

export interface PackRule {
  packRuleId: string;
  packId: string;                  // 关联 PackDefinition，单包/整盒/Bundle 共用同一规则
  mode: 'standard' | 'custom';
  gameCardsPerPack: number;        // 必须等于 sum(slots.count) 与 PackDefinition.gameCardsPerPack
  specSource: 'official-catalog' | 'community-verified';
  oddsSource: 'community-estimate' | 'custom' | 'placeholder';
  oddsMeta: {
    sampleSize?: number;
    referenceUrl?: string;
    updatedAt: string;
    notes: string;
  };
  slots: SlotRule[];
  godPack?: {
    chance: number;
    slots: SlotRule[];
  };
}

export type PackErrorCode =
  | 'INVALID_RULE_CONFIG'
  | 'POOL_EXHAUSTED'
  | 'RELAXATION_FORBIDDEN_IN_STANDARD';

export type PackGenerationResult =
  | { ok: true; pack: GeneratedPack; warnings: string[] }
  | {
      ok: false;
      error: {
        code: PackErrorCode;
        slotId?: string;
        rarity?: NormalizedRarity;
        variant?: CardVariant;
        message: string;
      };
    };
```

### 9.5 Collection、OpeningRecord 与 BackupPayload

```ts
// Collection key 固定为 `${cardId}::${variant}`
export interface CollectionEntry {
  cardId: string;
  variant: CardVariant;
  quantity: number;
  firstObtainedAt: string;
}

export interface PulledCardRef {
  cardId: string;
  variant: CardVariant;
  isNew: boolean;
}

export interface OpeningRecord {
  openingId: string;
  timestamp: string;
  language: Language;
  setId: string;
  productId: string;
  mode: 'standard' | 'custom';
  isGodPack: boolean;
  pulls: PulledCardRef[];          // 仅存轻量引用，滚动保留最近 500 条
}

export interface UserSettings {
  reduceMotion: boolean;
  preferredLanguage: Language;
}

export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  collection: Record<string, CollectionEntry>;
  history: OpeningRecord[];
  settings: UserSettings;
}
```

> **导入容错规则**：导入 JSON 时校验 `schemaVersion` 与基本字段类型；对已下线或未知的 `cardId` 静默跳过并提示跳过条数，绝不崩溃；MVP 采用「覆盖导入 + 二次确认对话框」。

---

## 10. 抽卡引擎与 Vitest 测试要求

`src/engine/packSimulator.ts` 保持纯 TypeScript、零 React/DOM 依赖，测试覆盖以下 5 类场景：

1. **数据完整性与变体白名单回归（`catalogIntegrity.test.ts`）**：
   - 验证 4 系列全部 801 张卡均存在至少 1 个合法 `availableVariants`，且所有 `PackRule` 的 `SlotOutcome` 均命中非空卡池。
   - 回归断言关键边界卡：`sv08-247`（Hyper Rare `foil: "gold"`）保留 `holo`、`sv08-014`（Rare）剔除预组 `normal`、`sv03.5-205` 剔除 `metal`/`jumbo`、`sv03.5-094` 剔除 `galaxy`、`SV2a-001` 保留 `normal`/`reverse_pokeball`/`reverse_masterball`。
2. **结构校验、静态预检与容器复用**：
   - 验证 `sum(slot.count) === rule.gameCardsPerPack === packDef.gameCardsPerPack`，且同一 `PackRule` 可被单包与整盒容器共用。
   - 验证 `validateRuleAgainstPool` 拦截空卡池、`standard` 模式非法开启 `allowDedupeRelaxation`、以及去重容量不足的配置。
3. **去重边界与确定性错误处理**：
   - `'card-id'` 槽位内无重复 `cardId`；英文 Reverse 槽位（`'card-and-variant'`）允许与同包 Normal 槽位同 `cardId` 但不同 `variant`。
   - 标准模式卡池耗尽时，验证立即返回 `{ ok: false, error: { code: 'POOL_EXHAUSTED' } }`（绝不静默放宽、绝不死循环）；验证显式 `fallbackOutcomes` 正常生效；验证仅 `custom` 模式显式开启 `allowDedupeRelaxation: true` 时允许放宽并产出 `warnings`。
4. **可复现与统计收敛（防 Flaky Test）**：
   - 注入固定 Seeded RNG，两次执行结果完全一致。
   - 对 1%–50% 的常见稀有度/变体槽位跑 **固定 Seed 的 10,000 次蒙特卡洛测试**，验证频率落在合理容差内。
   - 对极低概率事件（如 God Pack、特定稀有分支）改用**注入边界 RNG（`() => 0.0001` / `() => 0.9999`）的确定性单测**，保证 CI 100% 稳定。
5. **整盒槽位预约不失真（v1.1）与持久化备份往返**：
   - 启用容器级 `boxGuarantees` 时，验证每盒命中数严格符合预约数且不出现概率双重叠加。
   - `storage.ts` 覆盖收藏递增、历史 500 条滚动上限裁剪、`BackupPayload` 导出/导入往返及畸形 JSON 报错处理。

---

## 11. UI / UX 原则

- 卡牌保持标准 PTCG 比例（`63:88`），不裁切编号与稀有度角标；图鉴列表用 `low.webp`，翻牌揭晓与放大详情用 `high.webp`。
- 工艺变体（Reverse / Poké Ball / Master Ball）通过清晰的文字角标 + 轻量 CSS 光泽效果区分。
- 卡图加载时展示自制卡背/骨架屏；加载失败展示文字降级卡面（名称 + 编号 + 稀有度 + 工艺 + 重试按钮），绝不白屏崩溃。
- 提供「减少/关闭动画」开关与「跳过动画」按钮；桌面端与移动端响应式可用。

---

## 12. 部署策略与访问控制（核实后修正）

### 访问控制事实核查（2026-12-21，GitHub Docs）

- **GitHub Free**：不支持私有仓库发布 GitHub Pages。
- **GitHub Pro / Team**：允许私有仓库构建 GitHub Pages，但**发布后的网页本身对公网所有人完全公开**（私有仓库 ≠ 私有网站）。
- **GitHub Enterprise Cloud**：仅此企业版才支持私有 GitHub Pages 访问控制。

### 推荐部署方案（二选一）

1. **方案 1：仅个人私密使用（推荐用于规避公开版权风险）**
   - 直接本地运行（`npm run dev` / `npm run preview`），或部署到 **Cloudflare Pages + Cloudflare Zero Trust Access**（免费层支持仅允许本人邮箱验证码或 GitHub 账号登录访问）。
2. **方案 2：公开静态网站（GitHub Pages）**
   - 必须按**完全公开网站**评估合规与下架风险。
   - 在 `vite.config.ts` 正确配置 `base: '/<repo-name>/'`，使用 `HashRouter` 避免子路径刷新 404，并通过 `.github/workflows/deploy.yml` 自动运行 `npm ci` → `npm test` → `npm run build` → 部署。
   - 不提交任何私密 API Key。

---

## 13. 知识产权与素材风险分级

明确区分**技术可行性**与**法律授权**，不以“个人非商业用途”作为无版权风险依据：

| 行为层级 | 风险特征与应对原则 |
|---|---|
| **1. 纯本地个人使用** | 风险最低，但仍不代表获得官方商业或公开传播授权。 |
| **2. 仓库提交极简元数据 JSON** | TCGdex `cards-database` 采用 **MIT License**，保留 `THIRD_PARTY_NOTICES.md` 中的 MIT 声明即可合规分发结构化索引；不存储官方长段规则/技能文案，进一步降低文本版权风险。 |
| **3. 前端热链接 `assets.tcgdex.net` 卡图** | 仓库内不囤积官方卡图二进制文件，避免了直接再分发图片文件；但向公网展示受版权保护的卡图仍存在版权方 DMCA 下架风险与第三方 CDN 可用性依赖。 |
| **4. 公开 GitHub Pages 托管** | 若选择公开部署，必须在首页与 README 显眼标注「非官方粉丝娱乐模拟器、与 Nintendo / The Pokémon Company 无关、无盈利」并接受潜在下架可能；若希望彻底零公网风险，请采用第 12 节的方案 1（本地或 Cloudflare Access 私有访问）。 |

---

## 14. 开发路线图

### Phase 0 — Research & API 摸底（✅ 已完成，2026-12-21）

- [x] 实测 TCGdex REST v2 与 GraphQL，排除 GraphQL 与 Scrydex 前端直连。
- [x] 全量扫描 34 个日版与 25 个英文版系列，筛选出健康系列并识别缺图/缺稀有度与 Promo 变体陷阱。
- [x] 核实官方产品规格、TCGdex MIT 许可边界与 GitHub Pages 访问控制限制。
- [x] 确定首批 4 个稳定系列：`JA SV9`、`JA SV2a`、`EN sv08`、`EN sv03.5`。

### Phase 1 — 脚手架、全量数据同步验收与纯逻辑抽卡引擎（✅ 已完成）

- [x] 初始化 `React 19 + Vite + TypeScript + Vitest` 工程（保留现有 `scripts/`）。
- [x] 定义 `src/types/`（`card.ts` / `product.ts` / `storage.ts`）、`src/data/variantPolicies.ts` 与 `src/data/rarityMap.ts`（双 Fail-Fast）。
- [x] 编写并运行 `scripts/sync-mvp-data.mjs`：
  - 限流（≤10）同步 4 系列 801 张卡极简元数据到 `src/data/cards/*.json`（后已扩展至 6 系列 1,073 张卡）；
  - 按 `SetVariantPolicy` 白名单核准卡包工艺并显式记录忽略的非卡包变体（断言 `unknownVariantCount === 0` 且 `zeroVariantCards === 0`）；
  - 执行全部 **1,073 张卡图的全量 `HEAD` 体检**（含 `en-sv03.5-163` 的 `.png` 回退验证），连同 `variantAudit` 汇总输出至 `scripts/reports/mvp-verify.json`。
- [x] 编写 `sets.json`、`packs.json`、`products.json` 与 `packRules/*.json`（卡包与容器解耦、拆分 `specSource`/`oddsSource`、配置槽位级 `dedupeScope`）。
- [x] 实现 `src/engine/packSimulator.ts`（含静态可行性预检、无放回筛选抽样与 `PackGenerationResult` 错误处理）与 `src/services/storage.ts`，跑通全套 Vitest 单测（含 `catalogIntegrity.test.ts`）。

**阶段完成标准：** `scripts/reports/mvp-verify.json` 全绿且 `npm test` 100% 通过。

### Phase 2 — v1.0 核心 UI 闭环（选包 → 开包 → 图鉴 → 备份）（✅ 已完成）

- [x] 实现 `PackShop`（语言切换、6 系列卡片、产品规格与概率来源透明标签）。
- [x] 实现 `OpenPack`（TCGP 风格撕包 + 逐张滑动 3D 卡堆、7 档稀有度与精灵球/大师球视觉区分、跳过与关闭动画、自动落库收藏与底层轻量历史）。
- [x] 实现 `Collection`（全图鉴 / 已收集 / 未收集 / 重复卡视图、稀有度与变体筛选、双维度完成率、带 `schemaVersion` 的 JSON 导入/导出）。
- [x] 实现 `Home` 与全局导航（Hash 路由）、卡图 `low/high.webp`（含 `.png` 回退）分级加载与文字降级卡面。

**阶段完成标准（v1.0 可用里程碑）：** 桌面与手机浏览器均可流畅完成开包、变体收集、刷新不丢数据与 JSON 备份恢复。

### Phase 3 — v1.1 整盒模式与统计增强（✅ 已完成）

- [x] 实现 `Booster Box / Bundle Mode`（盒进度持久化 + 无放回盒级槽位预约模型 + 切换纯独立随机）。
- [x] 实现 `Opening History` 浏览页与 `Pull Statistics` 统计页（直接读取 v1.0 累积的轻量记录）。
- [x] 实现 `Virtual Budget`、一键开 10 包与 `Custom Mode`。

### Phase 4 — 部署与后续扩充

- [x] 按第 12 节确定部署形态（已上线公开 GitHub Pages：<https://wlong0711.github.io/pokemon-tcg-pack-simulator/>）。
- [x] 配置 CI（`npm test` + `npm run build`）并补全 `README.md` 与 `THIRD_PARTY_NOTICES.md`。
- [x] 按需扩充储备健康系列（已接入 `EN sv08.5`、`JA SV9a`；超过 20 系列时再评估按系列动态 `import()` 分包或 IndexedDB 缓存）。

---

## 15. MVP v1.0 验收清单

- [x] 可切换 `Japanese` 与 `English`，展示 6 个经全量验收的系列（`SV9`、`SV9a`、`SV2a`、`sv08`、`sv08.5`、`sv03.5`）。
- [x] `scripts/reports/mvp-verify.json` 记录全部 1,073 张卡的字段、稀有度映射、`variantAudit` 白名单审计与卡图可用性结果（`unknownVariantCount === 0` 且 `zeroVariantCards === 0`）。
- [x] 单包张数、合法卡池、槽位去重策略与工艺变体 100% 符合 `PackRule`；英文包可同包开出同卡号的 Normal 与 Reverse，且不会混入 `metal`/`jumbo`/`galaxy`/店铺印章或预组非闪 Rare；标准模式卡池耗尽返回 `POOL_EXHAUSTED` 而不静默放宽去重。
- [x] UI 明确区分官方规格与社区估算概率，绝不标榜官方爆率。
- [x] 刷新页面后收藏、底层轻量历史与设置完整保留；清空存储后可通过导出的 JSON 备份恢复。
- [x] 任意卡图加载失败或断网时不崩溃，显示文字降级卡面。
- [x] `npm test` 全部通过且无随机偶发失败（flaky tests）。

---

## 16. 参考链接

- TCGdex REST API v2：<https://tcgdex.dev/>
- TCGdex Cards Database（MIT License）：<https://github.com/tcgdex/cards-database>
- 日本 Pokémon Card Game 商品目录：<https://www.pokemon-card.com/products/index.html>
- Pokémon Center 官方产品页：<https://www.pokemoncenter.com/>
- GitHub Pages 官方文档与访问控制说明：<https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages>
- Vite Static Deployment：<https://vite.dev/guide/static-deploy>
- Pokémon 官方知识产权说明：<https://support.pokemon.com/hc/en-us/articles/360000634094-Can-I-use-Pok%C3%A9mon-images-or-materials>
