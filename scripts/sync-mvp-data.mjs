/**
 * Offline MVP Data Sync & Full Verification Script
 *
 * Fetches minimal structured card metadata for the 4 verified MVP sets
 * (JA SV9, JA SV2a, EN sv08, EN sv03.5) from TCGdex REST API v2 with bounded
 * concurrency (<=10), enforces Fail-Fast rarity normalization and Fail-Closed
 * SetVariantPolicy auditing, runs HTTP HEAD checks on high.webp & low.webp for
 * all 801 cards (+ EN set logos), and writes:
 *   - src/data/cards/{setId}.json
 *   - scripts/reports/mvp-verify.json
 *
 * Usage: node scripts/sync-mvp-data.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeRarity } from '../src/data/rarityMap.ts';
import { resolveCardVariants } from '../src/data/variantPolicies.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CARDS_DIR = path.join(ROOT_DIR, 'src', 'data', 'cards');
const REPORT_PATH = path.join(ROOT_DIR, 'scripts', 'reports', 'mvp-verify.json');

const API_BASE = 'https://api.tcgdex.net/v2';
const CONCURRENCY = 8;
const MAX_RETRIES = 3;
const VALID_CATEGORIES = new Set(['Pokemon', 'Trainer', 'Energy']);

const TARGET_SETS = [
  { setId: 'ja-sv9', language: 'ja', sourceSetId: 'SV9' },
  { setId: 'ja-sv9a', language: 'ja', sourceSetId: 'SV9a' },
  { setId: 'ja-sv2a', language: 'ja', sourceSetId: 'SV2a' },
  { setId: 'en-sv08', language: 'en', sourceSetId: 'sv08' },
  { setId: 'en-sv08.5', language: 'en', sourceSetId: 'sv08.5' },
  { setId: 'en-sv03.5', language: 'en', sourceSetId: 'sv03.5' },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status} for ${url}`);
    } catch (err) {
      lastError = err;
    }
    if (attempt < MAX_RETRIES) {
      await sleep(350 * attempt);
    }
  }
  throw lastError ?? new Error(`Request failed for ${url}`);
}

async function fetchJson(url) {
  const res = await fetchWithRetry(url);
  if (!res.ok) {
    throw new Error(`Failed GET ${url}: HTTP ${res.status}`);
  }
  return res.json();
}

async function checkHead(url) {
  try {
    const res = await fetchWithRetry(url, { method: 'HEAD' });
    return { ok: res.ok, status: res.status, url };
  } catch (err) {
    return {
      ok: false,
      status: -1,
      error: err instanceof Error ? err.message : String(err),
      url,
    };
  }
}

async function mapConcurrent(items, limit, fn) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await fn(items[current], current);
    }
  }
  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

function compareLocalId(a, b) {
  const numA = Number.parseInt(a, 10);
  const numB = Number.parseInt(b, 10);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.localeCompare(b, 'en');
}

async function syncSet(target) {
  const setUrl = `${API_BASE}/${target.language}/sets/${encodeURIComponent(target.sourceSetId)}`;
  console.log(`\n[Sync] Fetching ${target.setId} (${target.language}/${target.sourceSetId})...`);
  const setData = await fetchJson(setUrl);
  if (!Array.isArray(setData.cards) || setData.cards.length === 0) {
    throw new Error(`Set ${target.setId} returned 0 cards from ${setUrl}`);
  }

  const rawCards = await mapConcurrent(setData.cards, CONCURRENCY, async (summary) => {
    const cardUrl = `${API_BASE}/${target.language}/cards/${encodeURIComponent(summary.id)}`;
    return fetchJson(cardUrl);
  });

  const seenCardIds = new Set();
  const cards = [];
  const rarityDistribution = {};
  const categoryDistribution = {};
  const allowedByVariant = {};
  const ignoredByReason = {};
  const unknownSamples = [];
  const zeroVariantCardIds = [];
  let totalVariantEntries = 0;
  let allowedCount = 0;
  let ignoredCount = 0;
  let unknownVariantCount = 0;

  for (const raw of rawCards) {
    if (!raw.localId || typeof raw.localId !== 'string') {
      throw new Error(`Card ${raw.id} in ${target.setId} is missing localId`);
    }
    if (!raw.name || typeof raw.name !== 'string') {
      throw new Error(`Card ${raw.id} in ${target.setId} is missing name`);
    }
    if (!VALID_CATEGORIES.has(raw.category)) {
      throw new Error(`Card ${raw.id} in ${target.setId} has unexpected category "${raw.category}"`);
    }
    if (!raw.image || typeof raw.image !== 'string') {
      throw new Error(`Card ${raw.id} in ${target.setId} is missing image base URL`);
    }

    const cardId = `${target.setId}-${raw.localId}`;
    if (seenCardIds.has(cardId)) {
      throw new Error(`Duplicate cardId "${cardId}" in ${target.setId}`);
    }
    seenCardIds.add(cardId);

    const rarity = normalizeRarity(raw.rarity);
    rarityDistribution[`${raw.rarity} -> ${rarity}`] =
      (rarityDistribution[`${raw.rarity} -> ${rarity}`] ?? 0) + 1;
    categoryDistribution[raw.category] = (categoryDistribution[raw.category] ?? 0) + 1;

    const variantsDetailed = Array.isArray(raw.variants_detailed) ? raw.variants_detailed : [];
    totalVariantEntries += variantsDetailed.length;
    const resolution = resolveCardVariants(target.setId, rarity, variantsDetailed);

    allowedCount += resolution.matchedAllowed;
    ignoredCount += resolution.matchedIgnored.length;
    unknownVariantCount += resolution.unknown.length;

    for (const v of resolution.allowedVariants) {
      allowedByVariant[v] = (allowedByVariant[v] ?? 0) + 1;
    }
    for (const ig of resolution.matchedIgnored) {
      ignoredByReason[ig.reason] = (ignoredByReason[ig.reason] ?? 0) + 1;
    }
    for (const unk of resolution.unknown) {
      if (unknownSamples.length < 20) {
        unknownSamples.push({
          sourceCardId: raw.id,
          rarity: raw.rarity,
          normalizedRarity: rarity,
          variant: {
            type: unk.type ?? null,
            foil: unk.foil ?? null,
            size: unk.size ?? null,
            stamp: unk.stamp ?? null,
            subtype: unk.subtype ?? null,
          },
        });
      }
    }
    if (resolution.allowedVariants.length === 0) {
      zeroVariantCardIds.push(raw.id);
    }

    cards.push({
      cardId,
      sourceCardId: raw.id,
      setId: target.setId,
      language: target.language,
      localId: raw.localId,
      name: raw.name,
      category: raw.category,
      rawRarity: raw.rarity,
      rarity,
      availableVariants: resolution.allowedVariants,
      imageBaseUrl: raw.image,
    });
  }

  cards.sort((a, b) => compareLocalId(a.localId, b.localId));

  // Full HEAD verification on high.webp & low.webp for every card in this set (with .png fallback probe)
  console.log(`[Verify] Running HEAD checks on ${cards.length * 2} card image URLs for ${target.setId}...`);
  const headResults = await mapConcurrent(cards, CONCURRENCY, async (card) => {
    const [highWebp, lowWebp] = await Promise.all([
      checkHead(`${card.imageBaseUrl}/high.webp`),
      checkHead(`${card.imageBaseUrl}/low.webp`),
    ]);

    let highResolved = { ok: highWebp.ok, ext: 'webp', status: highWebp.status, url: highWebp.url };
    if (!highWebp.ok) {
      const highPng = await checkHead(`${card.imageBaseUrl}/high.png`);
      if (highPng.ok) {
        card.highImageExt = 'png';
        highResolved = { ok: true, ext: 'png', status: highPng.status, url: highPng.url };
      }
    }

    let lowResolved = { ok: lowWebp.ok, ext: 'webp', status: lowWebp.status, url: lowWebp.url };
    if (!lowWebp.ok) {
      const lowPng = await checkHead(`${card.imageBaseUrl}/low.png`);
      if (lowPng.ok) {
        card.lowImageExt = 'png';
        lowResolved = { ok: true, ext: 'png', status: lowPng.status, url: lowPng.url };
      }
    }

    return {
      cardId: card.cardId,
      sourceCardId: card.sourceCardId,
      highWebp,
      highResolved,
      lowWebp,
      lowResolved,
    };
  });

  let highWebpOk = 0;
  let highPngFallbackOk = 0;
  let highResolvedOk = 0;
  let lowWebpOk = 0;
  let lowPngFallbackOk = 0;
  let lowResolvedOk = 0;
  const pngFallbackCards = [];
  const imageFailures = [];

  for (const r of headResults) {
    if (r.highWebp.ok) {
      highWebpOk++;
      highResolvedOk++;
    } else if (r.highResolved.ok && r.highResolved.ext === 'png') {
      highPngFallbackOk++;
      highResolvedOk++;
      pngFallbackCards.push({
        cardId: r.cardId,
        sourceCardId: r.sourceCardId,
        quality: 'high',
        webpStatus: r.highWebp.status,
        resolvedUrl: r.highResolved.url,
      });
    } else {
      imageFailures.push({
        cardId: r.cardId,
        sourceCardId: r.sourceCardId,
        quality: 'high',
        status: r.highWebp.status,
        url: r.highWebp.url,
      });
    }

    if (r.lowWebp.ok) {
      lowWebpOk++;
      lowResolvedOk++;
    } else if (r.lowResolved.ok && r.lowResolved.ext === 'png') {
      lowPngFallbackOk++;
      lowResolvedOk++;
      pngFallbackCards.push({
        cardId: r.cardId,
        sourceCardId: r.sourceCardId,
        quality: 'low',
        webpStatus: r.lowWebp.status,
        resolvedUrl: r.lowResolved.url,
      });
    } else {
      imageFailures.push({
        cardId: r.cardId,
        sourceCardId: r.sourceCardId,
        quality: 'low',
        status: r.lowWebp.status,
        url: r.lowWebp.url,
      });
    }
  }

  let logoWebpOk = null;
  if (setData.logo) {
    const logoHead = await checkHead(`${setData.logo}.webp`);
    logoWebpOk = logoHead.ok;
    if (!logoHead.ok) {
      imageFailures.push({ cardId: `${target.setId}-logo`, sourceCardId: target.sourceSetId, quality: 'logo', status: logoHead.status, url: logoHead.url });
    }
  }

  // Write minimal metadata JSON (after resolving any .png fallback extensions)
  await fs.mkdir(CARDS_DIR, { recursive: true });
  const outPath = path.join(CARDS_DIR, `${target.setId}.json`);
  await fs.writeFile(outPath, `${JSON.stringify(cards, null, 2)}\n`, 'utf8');

  console.log(
    `[Done] ${target.setId}: ${cards.length} cards | unknownVariants=${unknownVariantCount} | zeroVariantCards=${zeroVariantCardIds.length} | high=${highResolvedOk}/${cards.length} (webp=${highWebpOk}, pngFallback=${highPngFallbackOk}) | low=${lowResolvedOk}/${cards.length}`
  );

  return {
    setId: target.setId,
    sourceSetId: target.sourceSetId,
    language: target.language,
    name: setData.name,
    releaseDate: setData.releaseDate ?? null,
    cardCount: cards.length,
    officialCount: setData.cardCount?.official ?? null,
    totalCount: setData.cardCount?.total ?? null,
    rarityDistribution,
    categoryDistribution,
    variantAudit: {
      totalVariantEntries,
      allowedCount,
      ignoredCount,
      unknownVariantCount,
      zeroVariantCards: zeroVariantCardIds.length,
      zeroVariantCardIds,
      allowedByVariant,
      ignoredByReason,
      unknownSamples,
    },
    imageAudit: {
      totalChecked: cards.length,
      highWebpOk,
      highPngFallbackOk,
      highResolvedOk,
      lowWebpOk,
      lowPngFallbackOk,
      lowResolvedOk,
      logoWebpOk,
      pngFallbackCards,
      failures: imageFailures,
    },
  };
}

async function main() {
  const startedAt = Date.now();
  const setReports = [];

  for (const target of TARGET_SETS) {
    const report = await syncSet(target);
    setReports.push(report);
  }

  const totalCards = setReports.reduce((sum, r) => sum + r.cardCount, 0);
  const unknownVariantCount = setReports.reduce((sum, r) => sum + r.variantAudit.unknownVariantCount, 0);
  const zeroVariantCards = setReports.reduce((sum, r) => sum + r.variantAudit.zeroVariantCards, 0);
  const highWebpOk = setReports.reduce((sum, r) => sum + r.imageAudit.highWebpOk, 0);
  const highPngFallbackOk = setReports.reduce((sum, r) => sum + r.imageAudit.highPngFallbackOk, 0);
  const highResolvedOk = setReports.reduce((sum, r) => sum + r.imageAudit.highResolvedOk, 0);
  const lowWebpOk = setReports.reduce((sum, r) => sum + r.imageAudit.lowWebpOk, 0);
  const lowPngFallbackOk = setReports.reduce((sum, r) => sum + r.imageAudit.lowPngFallbackOk, 0);
  const lowResolvedOk = setReports.reduce((sum, r) => sum + r.imageAudit.lowResolvedOk, 0);
  const pngFallbackCards = setReports.flatMap((r) => r.imageAudit.pngFallbackCards);
  const failedImages = setReports.flatMap((r) => r.imageAudit.failures);

  const allPassed =
    totalCards > 0 &&
    unknownVariantCount === 0 &&
    zeroVariantCards === 0 &&
    highResolvedOk === totalCards &&
    lowResolvedOk === totalCards &&
    failedImages.length === 0;

  const fullReport = {
    verifiedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    dataSource: 'tcgdex-rest-v2',
    totalSets: setReports.length,
    totalCards,
    summary: {
      allPassed,
      unknownVariantCount,
      zeroVariantCards,
      highWebpOk,
      highPngFallbackOk,
      highResolvedOk,
      lowWebpOk,
      lowPngFallbackOk,
      lowResolvedOk,
      pngFallbackCards,
      failedImageCount: failedImages.length,
      failedImages,
    },
    sets: setReports,
  };

  await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
  await fs.writeFile(REPORT_PATH, `${JSON.stringify(fullReport, null, 2)}\n`, 'utf8');

  console.log(`\n=== MVP Verification Summary ===`);
  console.log(`Total Sets:          ${fullReport.totalSets}`);
  console.log(`Total Cards:         ${fullReport.totalCards}`);
  console.log(`Unknown Variants:    ${unknownVariantCount}`);
  console.log(`Zero-Variant Cards:  ${zeroVariantCards}`);
  console.log(`high resolved 200:   ${highResolvedOk}/${totalCards} (webp=${highWebpOk}, pngFallback=${highPngFallbackOk})`);
  console.log(`low  resolved 200:   ${lowResolvedOk}/${totalCards} (webp=${lowWebpOk}, pngFallback=${lowPngFallbackOk})`);
  console.log(`Report saved to:     ${path.relative(ROOT_DIR, REPORT_PATH)}`);

  if (!allPassed) {
    console.error('\n[FAIL] Verification failed! Check scripts/reports/mvp-verify.json for details.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('\n[FATAL] sync-mvp-data failed:', err);
  process.exit(1);
});
