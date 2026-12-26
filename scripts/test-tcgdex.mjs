/**
 * Phase 0 Research Script: Verify TCGdex REST API v2 coverage, data quality,
 * rarity/variant fields, image availability, and latency for JA & EN sets.
 *
 * Usage: node scripts/test-tcgdex.mjs
 */

const BASE_URL = 'https://api.tcgdex.net/v2';

async function fetchJson(url) {
  const start = performance.now();
  const res = await fetch(url);
  const ms = Math.round(performance.now() - start);
  if (!res.ok) {
    return { ok: false, status: res.status, ms, data: null, url };
  }
  const data = await res.json();
  return { ok: true, status: res.status, ms, data, url };
}

async function checkHead(url) {
  if (!url) return { ok: false, status: 0, url };
  try {
    const start = performance.now();
    const res = await fetch(url, { method: 'HEAD' });
    const ms = Math.round(performance.now() - start);
    return {
      ok: res.ok,
      status: res.status,
      contentType: res.headers.get('content-type'),
      contentLength: res.headers.get('content-length'),
      ms,
      url,
    };
  } catch (err) {
    return { ok: false, status: -1, error: err.message, url };
  }
}

async function mapConcurrent(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current], current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function isModernSet(setObj) {
  const id = (setObj.id || '').toLowerCase();
  // Match Scarlet & Violet (sv*), Mega / 2025-2026 (me*, m*, etc.) or recent sets
  return (
    id.startsWith('sv') ||
    id.startsWith('me') ||
    id.startsWith('m1') ||
    id.startsWith('m2') ||
    id.startsWith('m3') ||
    id.startsWith('mc') ||
    /202[3-6]/.test(setObj.releaseDate || '')
  );
}

async function inspectSet(lang, setId, options = { fullCardScan: false }) {
  console.log(`\n============================================================`);
  console.log(`Inspecting [${lang.toUpperCase()}] Set: ${setId}`);
  console.log(`============================================================`);

  const setRes = await fetchJson(`${BASE_URL}/${lang}/sets/${encodeURIComponent(setId)}`);
  if (!setRes.ok) {
    console.log(`  [FAIL] Could not fetch set: HTTP ${setRes.status} (${setRes.url})`);
    return null;
  }

  const s = setRes.data;
  const cards = Array.isArray(s.cards) ? s.cards : [];
  const cardsWithImageField = cards.filter((c) => Boolean(c.image)).length;

  console.log(`  Name:         ${s.name}`);
  console.log(`  ID:           ${s.id}`);
  console.log(`  Release Date: ${s.releaseDate || '(missing)'}`);
  console.log(`  Serie:        ${s.serie ? `${s.serie.name} (${s.serie.id})` : '(missing)'}`);
  console.log(`  Card Count:   official=${s.cardCount?.official ?? '?'}, total=${s.cardCount?.total ?? '?'}, cards[]=${cards.length}`);
  console.log(`  Has Image?:   ${cardsWithImageField}/${cards.length} cards have "image" property`);
  console.log(`  Logo URL:     ${s.logo || '(missing)'}`);
  console.log(`  Symbol URL:   ${s.symbol || '(missing)'}`);
  console.log(`  Boosters:     ${s.boosters ? JSON.stringify(s.boosters) : '(none)'}`);
  console.log(`  Fetch Time:   ${setRes.ms} ms`);

  // Test logo / symbol asset availability
  if (s.logo) {
    const logoWebp = await checkHead(`${s.logo}.webp`);
    const logoPng = await checkHead(`${s.logo}.png`);
    console.log(`  Logo Check:   .webp=${logoWebp.status} (${logoWebp.ms}ms), .png=${logoPng.status} (${logoPng.ms}ms)`);
  }

  if (cards.length === 0) {
    console.log(`  [WARN] Set has 0 cards!`);
    return { lang, setId, name: s.name, cardCount: 0 };
  }

  // Decide which cards to fetch in full detail
  let targetCards;
  if (options.fullCardScan) {
    targetCards = cards;
  } else {
    // Stratified sample: first 5, middle 5, last 8 (secret rares / AR / SR / SAR / UR)
    const indices = new Set();
    for (let i = 0; i < Math.min(5, cards.length); i++) indices.add(i);
    const mid = Math.floor(cards.length / 2);
    for (let i = Math.max(0, mid - 2); i < Math.min(cards.length, mid + 3); i++) indices.add(i);
    for (let i = Math.max(0, cards.length - 8); i < cards.length; i++) indices.add(i);
    targetCards = [...indices].sort((a, b) => a - b).map((i) => cards[i]);
  }

  const scanStart = performance.now();
  const detailed = await mapConcurrent(targetCards, 12, async (c) => {
    const r = await fetchJson(`${BASE_URL}/${lang}/cards/${encodeURIComponent(c.id)}`);
    return r.ok ? r.data : { _error: r.status, id: c.id };
  });
  const scanMs = Math.round(performance.now() - scanStart);

  const validCards = detailed.filter((c) => !c._error);
  const failedCards = detailed.filter((c) => c._error);

  // Tally rarities, categories, variant keys, and missing fields
  const rarityCounts = {};
  const categoryCounts = {};
  const variantFlags = {};
  const detailedVariantExamples = [];
  let missingRarity = 0;
  let missingImage = 0;
  let hasVariantsDetailed = 0;

  for (const c of validCards) {
    const rar = c.rarity || '(MISSING)';
    rarityCounts[rar] = (rarityCounts[rar] || 0) + 1;
    if (!c.rarity) missingRarity++;
    if (!c.image) missingImage++;

    const cat = c.category || '(MISSING)';
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

    if (c.variants && typeof c.variants === 'object') {
      for (const [k, v] of Object.entries(c.variants)) {
        if (v) variantFlags[k] = (variantFlags[k] || 0) + 1;
      }
    }
    if (Array.isArray(c.variants_detailed) && c.variants_detailed.length > 0) {
      hasVariantsDetailed++;
      if (detailedVariantExamples.length < 3) {
        detailedVariantExamples.push({
          id: c.id,
          localId: c.localId,
          name: c.name,
          variants_detailed: c.variants_detailed,
        });
      }
    }
  }

  console.log(`\n  Card Detail Scan (${options.fullCardScan ? 'FULL' : 'SAMPLE'}: ${validCards.length}/${targetCards.length} ok, ${failedCards.length} failed, ${scanMs} ms):`);
  console.log(`    Missing rarity: ${missingRarity}/${validCards.length}`);
  console.log(`    Missing image:  ${missingImage}/${validCards.length}`);
  console.log(`    Categories:     ${JSON.stringify(categoryCounts)}`);
  console.log(`    Rarities:       ${JSON.stringify(rarityCounts)}`);
  console.log(`    Variants (true):${JSON.stringify(variantFlags)}`);
  console.log(`    variants_detailed present: ${hasVariantsDetailed}/${validCards.length}`);
  if (detailedVariantExamples.length > 0) {
    console.log(`    variants_detailed sample: ${JSON.stringify(detailedVariantExamples[0])}`);
  }

  // Print 3 representative card payloads (compact)
  const sampleToShow = [validCards[0], validCards[Math.floor(validCards.length / 2)], validCards[validCards.length - 1]].filter(Boolean);
  console.log(`\n  Sample Cards (first / mid / last):`);
  for (const c of sampleToShow) {
    console.log(
      `    - #${c.localId} (${c.id}) | ${c.name} | cat=${c.category} | rarity=${c.rarity || '(none)'} | variants=${JSON.stringify(c.variants)} | img=${c.image ? 'yes' : 'no'}`
    );
  }

  // Verify actual image HTTP 200 on 6 cards (first 2, mid 2, last 2 with image)
  const cardsWithImg = validCards.filter((c) => c.image);
  const imgSample = [
    cardsWithImg[0],
    cardsWithImg[1],
    cardsWithImg[Math.floor(cardsWithImg.length / 2)],
    cardsWithImg[cardsWithImg.length - 2],
    cardsWithImg[cardsWithImg.length - 1],
  ].filter(Boolean);

  const imgChecks = await mapConcurrent(imgSample, 5, async (c) => {
    const highWebp = await checkHead(`${c.image}/high.webp`);
    const lowWebp = await checkHead(`${c.image}/low.webp`);
    return { id: c.id, localId: c.localId, highWebp, lowWebp };
  });

  const highOk = imgChecks.filter((x) => x.highWebp.ok).length;
  const lowOk = imgChecks.filter((x) => x.lowWebp.ok).length;
  console.log(`\n  Image HTTP HEAD Check (${imgChecks.length} sampled):`);
  console.log(`    high.webp OK: ${highOk}/${imgChecks.length} | low.webp OK: ${lowOk}/${imgChecks.length}`);
  for (const chk of imgChecks) {
    console.log(
      `    - #${chk.localId} (${chk.id}): high.webp=${chk.highWebp.status} (${chk.highWebp.contentLength || '?'}B, ${chk.highWebp.ms}ms) | low.webp=${chk.lowWebp.status} (${chk.lowWebp.contentLength || '?'}B)`
    );
  }

  return {
    lang,
    setId: s.id,
    name: s.name,
    releaseDate: s.releaseDate,
    officialCount: s.cardCount?.official,
    totalCount: s.cardCount?.total,
    listedCards: cards.length,
    cardsWithImageField,
    rarityCounts,
    variantFlags,
    hasVariantsDetailed,
    imgHighOk: `${highOk}/${imgChecks.length}`,
  };
}

async function main() {
  console.log('=== TCGdex REST API v2 Verification ===');
  console.log(`Timestamp: ${new Date().toISOString()}\n`);

  // 1. Fetch all sets for EN and JA
  const [enSetsRes, jaSetsRes] = await Promise.all([
    fetchJson(`${BASE_URL}/en/sets`),
    fetchJson(`${BASE_URL}/ja/sets`),
  ]);

  if (!enSetsRes.ok || !jaSetsRes.ok) {
    console.error('Failed to fetch set lists:', { en: enSetsRes.status, ja: jaSetsRes.status });
    process.exit(1);
  }

  console.log(`Total sets in TCGdex: EN=${enSetsRes.data.length} (${enSetsRes.ms}ms), JA=${jaSetsRes.data.length} (${jaSetsRes.ms}ms)`);

  // Filter recent sets (SV and newer) - show the last 35 sets in each language
  const enRecent = enSetsRes.data.slice(-35);
  const jaRecent = jaSetsRes.data.slice(-45);

  console.log('\n--- EN Recent Sets (last 35 in API order) ---');
  for (const s of enRecent) {
    console.log(`  ${s.id.padEnd(14)} | total=${String(s.cardCount?.total ?? '?').padStart(3)} | official=${String(s.cardCount?.official ?? '?').padStart(3)} | logo=${s.logo ? 'Y' : 'N'} | ${s.name}`);
  }

  console.log('\n--- JA Recent Sets (last 45 in API order) ---');
  for (const s of jaRecent) {
    console.log(`  ${s.id.padEnd(14)} | total=${String(s.cardCount?.total ?? '?').padStart(3)} | official=${String(s.cardCount?.official ?? '?').padStart(3)} | logo=${s.logo ? 'Y' : 'N'} | ${s.name}`);
  }

  // Also test if query filtering on /cards?set.id=... works (to see if we can fetch full card objects in 1 call)
  console.log('\n--- Testing Bulk Card Query Endpoint ---');
  const bulkTest = await fetchJson(`${BASE_URL}/en/cards?set.id=sv03.5`);
  if (bulkTest.ok && Array.isArray(bulkTest.data)) {
    console.log(`  /en/cards?set.id=sv03.5 => OK (${bulkTest.data.length} items, ${bulkTest.ms}ms)`);
    console.log(`  First item keys: ${Object.keys(bulkTest.data[0] || {}).join(', ')}`);
  } else {
    console.log(`  /en/cards?set.id=sv03.5 => status ${bulkTest.status}`);
  }

  // Helper to find set ID by exact id or case-insensitive match
  const findId = (list, candidates) => {
    for (const cand of candidates) {
      const found = list.find((s) => s.id.toLowerCase() === cand.toLowerCase());
      if (found) return found.id;
    }
    return null;
  };

  // Pick sets to inspect:
  // Original 4 MVP candidates + 2 standard booster box sets (1 JA + 1 EN)
  const jaTargets = [
    { label: 'JA 151 (MVP candidate)', id: findId(jaSetsRes.data, ['sv2a', 'SV2a']), fullCardScan: true },
    { label: 'JA Terastal Festival ex (MVP candidate)', id: findId(jaSetsRes.data, ['sv8a', 'SV8a']), fullCardScan: false },
    { label: 'JA Super Electric Breaker (Standard candidate)', id: findId(jaSetsRes.data, ['sv8', 'SV8', 'sv08']), fullCardScan: true },
    { label: 'JA Ruler of the Black Flame (Standard alt)', id: findId(jaSetsRes.data, ['sv3', 'SV3', 'sv03']), fullCardScan: false },
  ];

  const enTargets = [
    { label: 'EN 151 (MVP candidate)', id: findId(enSetsRes.data, ['sv03.5', 'sv3.5']), fullCardScan: true },
    { label: 'EN Prismatic Evolutions (MVP candidate)', id: findId(enSetsRes.data, ['sv08.5', 'sv8.5']), fullCardScan: false },
    { label: 'EN Surging Sparks (Standard candidate)', id: findId(enSetsRes.data, ['sv08', 'sv8']), fullCardScan: true },
    { label: 'EN Paradox Rift (Standard alt)', id: findId(enSetsRes.data, ['sv04', 'sv4']), fullCardScan: false },
  ];

  console.log('\n--- Target Set ID Resolution ---');
  for (const t of [...jaTargets, ...enTargets]) {
    console.log(`  ${t.label.padEnd(48)} => ${t.id || 'NOT FOUND'}`);
  }

  const summaries = [];
  for (const t of jaTargets) {
    if (t.id) {
      const res = await inspectSet('ja', t.id, { fullCardScan: t.fullCardScan });
      if (res) summaries.push(res);
    }
  }
  for (const t of enTargets) {
    if (t.id) {
      const res = await inspectSet('en', t.id, { fullCardScan: t.fullCardScan });
      if (res) summaries.push(res);
    }
  }

  console.log('\n============================================================');
  console.log('SUMMARY TABLE');
  console.log('============================================================');
  for (const s of summaries) {
    console.log(
      `[${s.lang.toUpperCase()}] ${s.setId.padEnd(8)} | ${String(s.name).slice(0, 26).padEnd(26)} | rel=${String(s.releaseDate || '?').padEnd(10)} | cards=${s.listedCards}/${s.totalCount} | imgField=${s.cardsWithImageField}/${s.listedCards} | img200=${s.imgHighOk} | varDet=${s.hasVariantsDetailed}`
    );
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
