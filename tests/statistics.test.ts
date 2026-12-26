import { describe, expect, it } from 'vitest';
import type { OpeningRecord } from '../src/types/storage.ts';
import {
  buildEffectivePackRule,
  computePullStatistics,
  computeTheoreticalPerPackRates,
  getPacksOpenedToday,
} from '../src/services/statistics.ts';
import {
  getCardById,
  getPackById,
  getPackRuleById,
  getUnitPackVirtualPrice,
} from '../src/services/cardCatalog.ts';

describe('statistics service & custom rule builder', () => {
  it('builds isolated custom PackRules without mutating the standard rule', () => {
    const baseRule = getPackRuleById('ja-sv2a-standard')!;
    const originalFirstWeight = baseRule.slots[0].outcomes[0].weight;

    const customRule = buildEffectivePackRule(baseRule, {
      packId: 'ja-sv2a-pack',
      slotWeights: {
        'slot-uncommon-or-ar': [20, 80],
      },
      allowDedupeRelaxation: true,
      godPackChance: 0.1,
      updatedAt: '2026-12-26T00:00:00.000Z',
    });

    expect(customRule.mode).toBe('custom');
    expect(customRule.oddsSource).toBe('custom');
    expect(customRule.godPack?.chance).toBe(0.1);
    const customArSlot = customRule.slots.find((s) => s.slotId === 'slot-uncommon-or-ar')!;
    expect(customArSlot.outcomes.map((o) => o.weight)).toEqual([20, 80]);
    expect(customArSlot.allowDedupeRelaxation).toBe(true);

    // Base rule remains untouched
    expect(baseRule.mode).toBe('standard');
    expect(baseRule.slots[0].outcomes[0].weight).toBe(originalFirstWeight);
    expect(baseRule.godPack?.chance).toBe(0.0014);
  });

  it('computes theoretical expected cards per pack matching pack size', () => {
    for (const packId of ['ja-sv9-pack', 'ja-sv9a-pack', 'ja-sv2a-pack', 'en-sv08-pack', 'en-sv08.5-pack', 'en-sv03.5-pack']) {
      const packDef = getPackById(packId)!;
      const rule = getPackRuleById(packDef.defaultRuleId)!;
      const theo = computeTheoreticalPerPackRates(rule);

      const raritySum = Object.values(theo.perPackRarity).reduce((s, v) => s + v, 0);
      const variantSum = Object.values(theo.perPackVariant).reduce((s, v) => s + v, 0);
      expect(raritySum).toBeCloseTo(packDef.gameCardsPerPack, 4);
      expect(variantSum).toBeCloseTo(packDef.gameCardsPerPack, 4);
    }

    // EN sv08.5 has zero AR cards
    const sv085Theo = computeTheoreticalPerPackRates(getPackRuleById('en-sv08.5-standard')!);
    expect(sv085Theo.perPackRarity.AR).toBe(0);
    expect(sv085Theo.perPackVariant.reverse_masterball).toBeGreaterThan(0.04);
  });

  it('aggregates virtual spend separately by currency and separates Standard vs Custom stats', () => {
    const history: OpeningRecord[] = [
      {
        openingId: 'r1',
        timestamp: '2026-12-26T08:00:00.000Z',
        language: 'ja',
        setId: 'ja-sv2a',
        productId: 'ja-sv2a-single',
        mode: 'standard',
        isGodPack: false,
        pulls: [
          { cardId: 'ja-sv2a-001', variant: 'normal', isNew: true },
          { cardId: 'ja-sv2a-001', variant: 'reverse_masterball', isNew: true },
        ],
      },
      {
        openingId: 'r2',
        timestamp: '2026-12-26T09:00:00.000Z',
        language: 'en',
        setId: 'en-sv08.5',
        productId: 'en-sv08.5-bundle',
        mode: 'custom',
        isGodPack: true,
        pulls: [{ cardId: 'en-sv08.5-176', variant: 'holo', isNew: false }],
      },
    ];

    const allStats = computePullStatistics(history, getCardById, getUnitPackVirtualPrice, {
      mode: 'all',
    });
    expect(allStats.totalPacks).toBe(2);
    expect(allStats.totalCards).toBe(3);
    expect(allStats.newPulls).toBe(2);
    expect(allStats.duplicatePulls).toBe(1);
    expect(allStats.godPacks).toBe(1);
    expect(allStats.variantCounts.reverse_masterball).toBe(1);
    expect(allStats.rarityCounts.UR).toBe(1);
    expect(allStats.virtualSpend.JPY).toBeCloseTo(290, 2);
    expect(allStats.virtualSpend.USD).toBeCloseTo(4.49, 2);

    const stdOnly = computePullStatistics(history, getCardById, getUnitPackVirtualPrice, {
      mode: 'standard',
    });
    expect(stdOnly.totalPacks).toBe(1);
    expect(stdOnly.godPacks).toBe(0);
    expect(stdOnly.virtualSpend.USD).toBe(0);

    expect(getPacksOpenedToday(history, new Date('2026-12-26T12:00:00.000Z'))).toBe(2);
    expect(getPacksOpenedToday(history, new Date('2026-12-27T12:00:00.000Z'))).toBe(0);
  });
});
