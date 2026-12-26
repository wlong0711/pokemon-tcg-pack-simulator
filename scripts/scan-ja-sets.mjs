/**
 * Scan all modern Japanese (SV* and M*) sets in TCGdex to find which sets
 * have complete card images AND complete non-None rarities (especially secret rares).
 *
 * Usage: node scripts/scan-ja-sets.mjs
 */

const BASE_URL = 'https://api.tcgdex.net/v2/ja';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.json();
}

async function mapConcurrent(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function main() {
  const sets = await fetchJson(`${BASE_URL}/sets`);
  // Filter to booster-like SV and M sets (exclude decks/promos where official == total or very small)
  const targetSets = sets.filter((s) => /^(SV\d+[a-zA-Z]?|M\d+[a-zA-Z]?)$/i.test(s.id));

  console.log(`Found ${targetSets.length} JA booster-like sets (SV* / M*). Scanning...\n`);

  const rows = await mapConcurrent(targetSets, 6, async (s) => {
    const detail = await fetchJson(`${BASE_URL}/sets/${encodeURIComponent(s.id)}`);
    if (!detail || !Array.isArray(detail.cards)) return null;

    const cards = detail.cards;
    const imgCount = cards.filter((c) => Boolean(c.image)).length;

    // Sample 10 cards: first 3, middle 2, last 5 (secret rares)
    const idxs = new Set();
    for (let i = 0; i < Math.min(3, cards.length); i++) idxs.add(i);
    const mid = Math.floor(cards.length / 2);
    if (mid < cards.length) idxs.add(mid);
    if (mid + 1 < cards.length) idxs.add(mid + 1);
    for (let i = Math.max(0, cards.length - 5); i < cards.length; i++) idxs.add(i);

    const sampled = await mapConcurrent([...idxs], 5, async (i) => {
      return fetchJson(`${BASE_URL}/cards/${encodeURIComponent(cards[i].id)}`);
    });

    const valid = sampled.filter(Boolean);
    const badRarity = valid.filter((c) => !c.rarity || c.rarity === 'None').length;
    const rarities = [...new Set(valid.map((c) => c.rarity || '(MISSING)'))];
    const hasVarDetailed = valid.filter((c) => Array.isArray(c.variants_detailed) && c.variants_detailed.length > 0).length;

    return {
      id: detail.id,
      releaseDate: detail.releaseDate || '?',
      name: detail.name,
      official: detail.cardCount?.official ?? '?',
      total: detail.cardCount?.total ?? cards.length,
      imgRatio: `${imgCount}/${cards.length}`,
      imgPct: cards.length ? Math.round((imgCount / cards.length) * 100) : 0,
      badRarity: `${badRarity}/${valid.length}`,
      badRarityNum: badRarity,
      varDet: `${hasVarDetailed}/${valid.length}`,
      rarities: rarities.join(', '),
    };
  });

  const cleanRows = rows.filter(Boolean).sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));

  console.log('ID     | Release    | Cards(off/tot) | Images    | BadRar | VarDet | Name | Sampled Rarities');
  console.log('-'.repeat(130));
  for (const r of cleanRows) {
    const flag = r.imgPct === 100 && r.badRarityNum === 0 ? '✅' : r.imgPct < 100 ? '🖼️' : '⚠️';
    console.log(
      `${flag} ${r.id.padEnd(5)} | ${r.releaseDate.padEnd(10)} | ${String(r.official).padStart(3)}/${String(r.total).padEnd(10)} | ${r.imgRatio.padEnd(9)} | ${r.badRarity.padEnd(6)} | ${r.varDet.padEnd(6)} | ${r.name} | ${r.rarities}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
