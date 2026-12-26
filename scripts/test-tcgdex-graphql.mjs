/**
 * Test TCGdex GraphQL behavior (locale support, set.cards vs cards filter)
 * and run a safe throttled full REST scan on EN sv08.5 (Prismatic Evolutions).
 *
 * Usage: node scripts/test-tcgdex-graphql.mjs
 */

const GQL_URL = 'https://api.tcgdex.net/v2/graphql';

async function gql(query, headers = {}, suffix = '') {
  const t0 = performance.now();
  const res = await fetch(`${GQL_URL}${suffix}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ query }),
  });
  const ms = Math.round(performance.now() - t0);
  const json = await res.json();
  return { status: res.status, ms, json };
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
  // 1. Check GraphQL locale handling
  const qSets = '{ sets(pagination: { page: 1, itemsPerPage: 3 }) { id name } }';
  const rHeader = await gql(qSets, { 'Accept-Language': 'ja' });
  const rQuery = await gql(qSets, {}, '?lang=ja');
  const rLangHdr = await gql(qSets, { 'x-lang': 'ja' });
  console.log('GQL Accept-Language:ja =>', JSON.stringify(rHeader.json.data?.sets));
  console.log('GQL ?lang=ja           =>', JSON.stringify(rQuery.json.data?.sets));
  console.log('GQL x-lang:ja          =>', JSON.stringify(rLangHdr.json.data?.sets));

  // 2. Check why EN sv03.5 cards were null (with vs without variants_detailed)
  const qNoVd = '{ set(id: "sv03.5") { id name cards { id localId name category rarity image variants { normal reverse holo } } } }';
  const rNoVd = await gql(qNoVd);
  const cards = (rNoVd.json.data?.set?.cards || []).filter(Boolean);
  console.log(`\nGQL EN sv03.5 (without variants_detailed): ${rNoVd.ms}ms, cards=${cards.length}, errors=${JSON.stringify(rNoVd.json.errors || null)}`);
  if (cards[0]) console.log('  sample:', JSON.stringify(cards[0]));

  // Check GraphQL set(id: "SV2a") with Accept-Language: ja (without variants_detailed)
  const qJa = '{ set(id: "SV2a") { id name cards { id localId name rarity image } } }';
  const rJa = await gql(qJa, { 'Accept-Language': 'ja' });
  console.log(`GQL JA SV2a (Accept-Language:ja): ${rJa.ms}ms, set=${JSON.stringify(rJa.json.data?.set?.name || null)}, cards=${(rJa.json.data?.set?.cards || []).filter(Boolean).length}`);

  // 3. Throttled full REST scan on EN sv08.5 (Prismatic Evolutions)
  console.log('\n--- Full Throttled REST Scan: EN sv08.5 (Prismatic Evolutions) ---');
  const setRes = await (await fetch('https://api.tcgdex.net/v2/en/sets/sv08.5')).json();
  const t0 = performance.now();
  const detailed = await mapConcurrent(setRes.cards, 10, async (c) => {
    const r = await fetch(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(c.id)}`);
    return r.ok ? r.json() : { _err: r.status, id: c.id };
  });
  const ms = Math.round(performance.now() - t0);
  const rar = {};
  const foils = {};
  let missImg = 0;
  let badRar = 0;
  for (const c of detailed) {
    if (c._err) continue;
    if (!c.image) missImg++;
    if (!c.rarity || c.rarity === 'None') badRar++;
    rar[c.rarity || '(MISSING)'] = (rar[c.rarity || '(MISSING)'] || 0) + 1;
    for (const vd of c.variants_detailed || []) {
      const key = `${vd.type}${vd.foil ? ':' + vd.foil : ''}`;
      foils[key] = (foils[key] || 0) + 1;
    }
  }
  console.log(`EN sv08.5 FULL (${detailed.length} cards, ${ms}ms): missImg=${missImg}, badRar=${badRar}`);
  console.log('  Rarities:', JSON.stringify(rar));
  console.log('  VariantsDetailed:', JSON.stringify(foils));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
