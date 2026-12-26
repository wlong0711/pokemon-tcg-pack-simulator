import { describe, expect, it } from 'vitest';
import type { Card } from '../src/types/card.ts';
import type { PackDefinition, PackRule } from '../src/types/product.ts';
import {
  buildCardPool,
  generateBox,
  generatePack,
  validatePackResult,
  validateRuleAgainstPool,
} from '../src/engine/packSimulator.ts';
import { createConstantRng, createSeededRng } from '../src/engine/rng.ts';
import {
  getCardPoolForSet,
  getPackById,
  getPackRuleById,
  getProductById,
  PACKS,
} from '../src/services/cardCatalog.ts';

function makeSyntheticCard(
  localId: string,
  rarity: Card['rarity'],
  availableVariants: Card['availableVariants']
): Card {
  return {
    cardId: `test-set-${localId}`,
    sourceCardId: `TEST-${localId}`,
    setId: 'test-set',
    language: 'en',
    localId,
    name: `Card ${localId}`,
    category: 'Pokemon',
    rawRarity: rarity,
    rarity,
    availableVariants,
    imageBaseUrl: `https://assets.tcgdex.net/en/test/test/${localId}`,
  };
}

const SYNTHETIC_PACK_DEF: PackDefinition = {
  packId: 'test-pack',
  setId: 'test-set',
  language: 'en',
  packType: 'standard-booster',
  gameCardsPerPack: 2,
  energyCardsPerPack: 0,
  codeCardsPerPack: 0,
  simulateEnergySlot: false,
  defaultRuleId: 'test-rule',
};

describe('packSimulator static precheck, dedupe, and error handling', () => {
  it('blocks empty pools, mismatched slot counts, insufficient dedupe capacity, and standard relaxation', () => {
    const smallPool = buildCardPool([
      makeSyntheticCard('001', 'C', ['normal', 'reverse']),
      makeSyntheticCard('002', 'C', ['normal', 'reverse']),
    ]);

    // Mismatched slot count sum
    const badCountRule: PackRule = {
      packRuleId: 'bad-count',
      packId: 'test-pack',
      mode: 'standard',
      gameCardsPerPack: 2,
      specSource: 'official-catalog',
      oddsSource: 'placeholder',
      oddsMeta: { updatedAt: '2026-12-21', notes: 'test' },
      slots: [
        {
          slotId: 's1',
          count: 3,
          dedupeScope: 'none',
          outcomes: [{ rarity: 'C', variant: 'normal', weight: 100 }],
        },
      ],
    };
    const countRes = validateRuleAgainstPool(smallPool, SYNTHETIC_PACK_DEF, badCountRule);
    expect(countRes.ok).toBe(false);
    if (!countRes.ok) expect(countRes.error.code).toBe('INVALID_RULE_CONFIG');

    // Empty subpool
    const emptyPoolRule: PackRule = {
      ...badCountRule,
      slots: [
        {
          slotId: 's1',
          count: 2,
          dedupeScope: 'none',
          outcomes: [{ rarity: 'UR', variant: 'holo', weight: 100 }],
        },
      ],
    };
    const emptyRes = validateRuleAgainstPool(smallPool, SYNTHETIC_PACK_DEF, emptyPoolRule);
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.error.code).toBe('INVALID_RULE_CONFIG');

    // Standard mode forbids allowDedupeRelaxation
    const relaxStdRule: PackRule = {
      ...badCountRule,
      slots: [
        {
          slotId: 's1',
          count: 2,
          dedupeScope: 'card-id',
          allowDedupeRelaxation: true,
          outcomes: [{ rarity: 'C', variant: 'normal', weight: 100 }],
        },
      ],
    };
    const relaxRes = validateRuleAgainstPool(smallPool, SYNTHETIC_PACK_DEF, relaxStdRule);
    expect(relaxRes.ok).toBe(false);
    if (!relaxRes.ok) expect(relaxRes.error.code).toBe('RELAXATION_FORBIDDEN_IN_STANDARD');

    // Insufficient dedupe capacity (3 card-id draws from 2-card pool)
    const threePackDef: PackDefinition = { ...SYNTHETIC_PACK_DEF, gameCardsPerPack: 3 };
    const overCapacityRule: PackRule = {
      ...badCountRule,
      gameCardsPerPack: 3,
      slots: [
        {
          slotId: 's1',
          count: 3,
          dedupeScope: 'card-id',
          outcomes: [{ rarity: 'C', variant: 'normal', weight: 100 }],
        },
      ],
    };
    const capRes = validateRuleAgainstPool(smallPool, threePackDef, overCapacityRule);
    expect(capRes.ok).toBe(false);
    if (!capRes.ok) expect(capRes.error.code).toBe('INVALID_RULE_CONFIG');
  });

  it('allows same cardId as normal + reverse under card-and-variant dedupe while blocking exact duplicates', () => {
    const oneCardPool = buildCardPool([
      makeSyntheticCard('001', 'C', ['normal', 'reverse']),
    ]);

    const rule: PackRule = {
      packRuleId: 'en-dedupe-test',
      packId: 'test-pack',
      mode: 'standard',
      gameCardsPerPack: 2,
      specSource: 'official-catalog',
      oddsSource: 'placeholder',
      oddsMeta: { updatedAt: '2026-12-21', notes: 'test' },
      slots: [
        {
          slotId: 'normal-slot',
          count: 1,
          dedupeScope: 'card-id',
          outcomes: [{ rarity: 'C', variant: 'normal', weight: 100 }],
        },
        {
          slotId: 'reverse-slot',
          count: 1,
          dedupeScope: 'card-and-variant',
          outcomes: [{ rarity: 'C', variant: 'reverse', weight: 100 }],
        },
      ],
    };

    const res = generatePack(oneCardPool, SYNTHETIC_PACK_DEF, rule, createSeededRng(123));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pack.cards).toHaveLength(2);
      expect(res.pack.cards[0].card.cardId).toBe('test-set-001');
      expect(res.pack.cards[0].variant).toBe('normal');
      expect(res.pack.cards[1].card.cardId).toBe('test-set-001');
      expect(res.pack.cards[1].variant).toBe('reverse');
      expect(validatePackResult(res.pack, SYNTHETIC_PACK_DEF, rule)).toEqual({
        ok: true,
        errors: [],
      });
    }
  });

  it('returns deterministic POOL_EXHAUSTED in standard mode, supports fallbackOutcomes, and allows relaxation only in custom mode', () => {
    const tightPool = buildCardPool([
      makeSyntheticCard('001', 'C', ['normal']),
      makeSyntheticCard('002', 'U', ['normal']),
    ]);

    // 1. Standard mode POOL_EXHAUSTED (bypassing static precheck to test runtime exhaustion guard)
    const exhaustedRule: PackRule = {
      packRuleId: 'exhaust-std',
      packId: 'test-pack',
      mode: 'standard',
      gameCardsPerPack: 2,
      specSource: 'official-catalog',
      oddsSource: 'placeholder',
      oddsMeta: { updatedAt: '2026-12-21', notes: 'test' },
      slots: [
        {
          slotId: 's1',
          count: 2,
          dedupeScope: 'card-id',
          outcomes: [{ rarity: 'C', variant: 'normal', weight: 100 }],
        },
      ],
    };
    const exhaustRes = generatePack(tightPool, SYNTHETIC_PACK_DEF, exhaustedRule, createSeededRng(1), {
      skipStaticCapacityPrecheck: true,
    });
    expect(exhaustRes.ok).toBe(false);
    if (!exhaustRes.ok) {
      expect(exhaustRes.error.code).toBe('POOL_EXHAUSTED');
      expect(exhaustRes.error.slotId).toBe('s1');
    }

    // 2. Explicit fallbackOutcomes succeeds while preserving dedupeScope
    const fallbackRule: PackRule = {
      ...exhaustedRule,
      packRuleId: 'fallback-std',
      slots: [
        {
          slotId: 's1',
          count: 2,
          dedupeScope: 'card-id',
          outcomes: [{ rarity: 'C', variant: 'normal', weight: 100 }],
          fallbackOutcomes: [{ rarity: 'U', variant: 'normal', weight: 100 }],
        },
      ],
    };
    const fbRes = generatePack(tightPool, SYNTHETIC_PACK_DEF, fallbackRule, createSeededRng(1));
    expect(fbRes.ok).toBe(true);
    if (fbRes.ok) {
      expect(fbRes.pack.cards[0].card.rarity).toBe('C');
      expect(fbRes.pack.cards[1].card.rarity).toBe('U');
      expect(fbRes.pack.cards[1].isFallback).toBe(true);
      expect(fbRes.warnings).toHaveLength(0);
    }

    // 3. Custom mode with allowDedupeRelaxation relaxes dedupe and emits warnings
    const customRelaxRule: PackRule = {
      ...exhaustedRule,
      packRuleId: 'relax-custom',
      mode: 'custom',
      slots: [
        {
          slotId: 's1',
          count: 2,
          dedupeScope: 'card-id',
          allowDedupeRelaxation: true,
          outcomes: [{ rarity: 'C', variant: 'normal', weight: 100 }],
        },
      ],
    };
    const customRes = generatePack(tightPool, SYNTHETIC_PACK_DEF, customRelaxRule, createSeededRng(1));
    expect(customRes.ok).toBe(true);
    if (customRes.ok) {
      expect(customRes.pack.cards[1].isDedupeRelaxed).toBe(true);
      expect(customRes.warnings.length).toBeGreaterThan(0);
      expect(validatePackResult(customRes.pack, SYNTHETIC_PACK_DEF, customRelaxRule).ok).toBe(true);
    }
  });
});

describe('packSimulator reproducibility, Monte Carlo convergence, God Packs, and Box Guarantees', () => {
  it('produces identical packs across two seeded runs for all 4 MVP sets and passes validatePackResult', () => {
    for (const packDef of PACKS) {
      const pool = getCardPoolForSet(packDef.setId);
      const rule = getPackRuleById(packDef.defaultRuleId)!;

      const r1 = generatePack(pool, packDef, rule, createSeededRng('seed-20261221'));
      const r2 = generatePack(pool, packDef, rule, createSeededRng('seed-20261221'));

      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      if (r1.ok && r2.ok) {
        expect(r1.pack).toEqual(r2.pack);
        expect(validatePackResult(r1.pack, packDef, rule)).toEqual({ ok: true, errors: [] });
      }
    }
  });

  it('converges to configured rates in fixed-seed 10,000-pack Monte Carlo runs', () => {
    const TRIALS = 10_000;

    // JA SV2a: 5.0% Master Ball Mirror, 15.0% AR in slot-uncommon-or-ar
    const sv2aPack = getPackById('ja-sv2a-pack')!;
    const sv2aRule = getPackRuleById(sv2aPack.defaultRuleId)!;
    const sv2aPool = getCardPoolForSet('ja-sv2a');
    const sv2aRng = createSeededRng(42);

    let masterBalls = 0;
    let arHits = 0;
    let normalPacks = 0;
    for (let i = 0; i < TRIALS; i++) {
      const res = generatePack(sv2aPool, sv2aPack, sv2aRule, sv2aRng);
      expect(res.ok).toBe(true);
      if (res.ok && !res.pack.isGodPack) {
        normalPacks++;
        if (res.pack.cards.some((c) => c.variant === 'reverse_masterball')) masterBalls++;
        if (res.pack.cards.some((c) => c.slotId === 'slot-uncommon-or-ar' && c.card.rarity === 'AR')) {
          arHits++;
        }
      }
    }
    expect(masterBalls / normalPacks).toBeGreaterThan(0.042);
    expect(masterBalls / normalPacks).toBeLessThan(0.058);
    expect(arHits / normalPacks).toBeGreaterThan(0.138);
    expect(arHits / normalPacks).toBeLessThan(0.162);

    // EN sv08: 5.0% ACE SPEC in slot-reverse-1, 14.5% RR in slot-holo-rare
    const sv08Pack = getPackById('en-sv08-pack')!;
    const sv08Rule = getPackRuleById(sv08Pack.defaultRuleId)!;
    const sv08Pool = getCardPoolForSet('en-sv08');
    const sv08Rng = createSeededRng(42);

    let aceHits = 0;
    let rrHits = 0;
    for (let i = 0; i < TRIALS; i++) {
      const res = generatePack(sv08Pool, sv08Pack, sv08Rule, sv08Rng);
      expect(res.ok).toBe(true);
      if (res.ok) {
        if (res.pack.cards.some((c) => c.card.rarity === 'ACE')) aceHits++;
        if (res.pack.cards.some((c) => c.slotId === 'slot-holo-rare' && c.card.rarity === 'RR')) {
          rrHits++;
        }
      }
    }
    expect(aceHits / TRIALS).toBeGreaterThan(0.042);
    expect(aceHits / TRIALS).toBeLessThan(0.058);
    expect(rrHits / TRIALS).toBeGreaterThan(0.133);
    expect(rrHits / TRIALS).toBeLessThan(0.157);
  });

  it('deterministically triggers and validates God Packs using boundary RNG', () => {
    const sv2aPack = getPackById('ja-sv2a-pack')!;
    const sv2aRule = getPackRuleById(sv2aPack.defaultRuleId)!;
    const sv2aPool = getCardPoolForSet('ja-sv2a');

    const godRes = generatePack(sv2aPool, sv2aPack, sv2aRule, createConstantRng(0.0001));
    expect(godRes.ok).toBe(true);
    if (godRes.ok) {
      expect(godRes.pack.isGodPack).toBe(true);
      expect(godRes.pack.cards).toHaveLength(7);
      expect(godRes.pack.cards.filter((c) => c.card.rarity === 'AR')).toHaveLength(4);
      expect(godRes.pack.cards.filter((c) => c.card.rarity === 'SAR')).toHaveLength(2);
      expect(validatePackResult(godRes.pack, sv2aPack, sv2aRule)).toEqual({ ok: true, errors: [] });
    }

    const normalRes = generatePack(sv2aPool, sv2aPack, sv2aRule, createConstantRng(0.9999));
    expect(normalRes.ok).toBe(true);
    if (normalRes.ok) {
      expect(normalRes.pack.isGodPack).toBe(false);
      expect(validatePackResult(normalRes.pack, sv2aPack, sv2aRule)).toEqual({
        ok: true,
        errors: [],
      });
    }
  });

  it('enforces exact Box-level Slot Reservation without double-counting when useBoxGuarantees is true', () => {
    const sv2aPack = getPackById('ja-sv2a-pack')!;
    const sv2aRule = getPackRuleById(sv2aPack.defaultRuleId)!;
    const sv2aPool = getCardPoolForSet('ja-sv2a');
    const sv2aBox = getProductById('ja-sv2a-box')!;

    for (let seed = 1; seed <= 10; seed++) {
      const boxRes = generateBox(
        sv2aPool,
        sv2aPack,
        sv2aRule,
        sv2aBox,
        createSeededRng(seed),
        true
      );
      expect(boxRes.ok).toBe(true);
      if (boxRes.ok) {
        expect(boxRes.packs).toHaveLength(20);
        const masterBallCount = boxRes.packs.filter((p) =>
          p.cards.some((c) => c.slotId === 'slot-ball-mirror' && c.variant === 'reverse_masterball')
        ).length;
        const arCount = boxRes.packs.filter((p) =>
          p.cards.some((c) => c.slotId === 'slot-uncommon-or-ar' && c.card.rarity === 'AR')
        ).length;
        const secretHitCount = boxRes.packs.filter((p) =>
          p.cards.some(
            (c) =>
              c.slotId === 'slot-holo-hit' &&
              (c.card.rarity === 'SR' || c.card.rarity === 'SAR' || c.card.rarity === 'UR')
          )
        ).length;

        expect(masterBallCount).toBe(1);
        expect(arCount).toBe(3);
        expect(secretHitCount).toBe(1);
      }
    }
  });
});
