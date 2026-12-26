/**
 * Empirically inspect ALL variants_detailed combinations across the 4 MVP sets
 * (JA SV9, JA SV2a, EN sv08, EN sv03.5) to verify Issue 2 with real data.
 */

const SETS = [
  { lang: 'ja', id: 'SV9' },
  { lang: 'ja', id: 'SV2a' },
  { lang: 'en', id: 'sv08' },
  { lang: 'en', id: 'sv03.5' },
];

async function mapConcurrent(items, limit, fn) {
  const res = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      res[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return res;
}

async function main() {
  for (const s of SETS) {
    const setRes = await (await fetch(`https://api.tcgdex.net/v2/${s.lang}/sets/${encodeURIComponent(s.id)}`)).json();
    const cards = await mapConcurrent(setRes.cards, 10, async (c) => {
      const r = await fetch(`https://api.tcgdex.net/v2/${s.lang}/cards/${encodeURIComponent(c.id)}`);
      return r.json();
    });

    const combos = new Map();
    const examples = new Map();
    let cardsWithOnlyNonStandard = [];

    for (const c of cards) {
      const vds = c.variants_detailed || [];
      let hasStandard = false;
      for (const vd of vds) {
        const key = JSON.stringify({
          type: vd.type ?? null,
          foil: vd.foil ?? null,
          stamp: vd.stamp ?? null,
          subtype: vd.subtype ?? null,
          size: vd.size ?? null,
        });
        combos.set(key, (combos.get(key) || 0) + 1);
        if (!examples.has(key)) {
          examples.set(key, `${c.id} (${c.name}, rarity=${c.rarity})`);
        }
        // check if standard-looking
        if (!vd.stamp && vd.foil !== 'cosmos' && vd.size === 'standard') {
          hasStandard = true;
        }
      }
      if (!hasStandard) {
        cardsWithOnlyNonStandard.push({ id: c.id, name: c.name, rarity: c.rarity, vds: vds.map((v) => ({ type: v.type, foil: v.foil, stamp: v.stamp, size: v.size })) });
      }
    }

    console.log(`\n=== [${s.lang.toUpperCase()}] ${s.id} (${cards.length} cards) ===`);
    for (const [k, count] of [...combos.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${String(count).padStart(4)}x | ${k} | ex: ${examples.get(k)}`);
    }
    console.log(`  Cards with ZERO non-stamp/non-cosmos/standard variants: ${cardsWithOnlyNonStandard.length}`);
    if (cardsWithOnlyNonStandard.length > 0) {
      console.log('   Samples:', JSON.stringify(cardsWithOnlyNonStandard.slice(0, 5)));
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
