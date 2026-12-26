import type { Card, CardVariant, NormalizedRarity } from '../types/card.ts';
import type { PackRule, SlotRule } from '../types/product.ts';
import type { CustomPackRuleConfig, OpeningRecord } from '../types/storage.ts';
import { CANONICAL_RARITY_ORDER } from '../data/rarityMap.ts';
import { CANONICAL_VARIANT_ORDER } from '../data/variantPolicies.ts';

/**
 * Builds an isolated Custom Mode PackRule from user-configured weights without
 * ever mutating the standard rule definition.
 */
export function buildEffectivePackRule(
  baseRule: PackRule,
  customConfig?: CustomPackRuleConfig
): PackRule {
  if (!customConfig) {
    return baseRule;
  }

  const slots: SlotRule[] = baseRule.slots.map((slot) => {
    const customWeights = customConfig.slotWeights[slot.slotId];
    const hasValidWeights =
      Array.isArray(customWeights) &&
      customWeights.length === slot.outcomes.length &&
      customWeights.some((w) => Number.isFinite(w) && w > 0);

    const outcomes = hasValidWeights
      ? slot.outcomes.map((o, idx) => ({
          ...o,
          weight: Math.max(0, Number.isFinite(customWeights[idx]) ? customWeights[idx] : 0),
        }))
      : slot.outcomes.map((o) => ({ ...o }));

    return {
      ...slot,
      outcomes,
      allowDedupeRelaxation: customConfig.allowDedupeRelaxation === true,
    };
  });

  const godPack = baseRule.godPack
    ? {
        ...baseRule.godPack,
        chance:
          customConfig.godPackChance !== undefined &&
          Number.isFinite(customConfig.godPackChance)
            ? Math.max(0, Math.min(1, customConfig.godPackChance))
            : baseRule.godPack.chance,
      }
    : undefined;

  return {
    ...baseRule,
    packRuleId: `${baseRule.packRuleId}-custom`,
    mode: 'custom',
    oddsSource: 'custom',
    oddsMeta: {
      updatedAt: customConfig.updatedAt,
      notes: 'User-configured custom probability weights (isolated from Standard Mode).',
    },
    slots,
    godPack,
  };
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPacksOpenedToday(
  history: readonly OpeningRecord[],
  now: Date = new Date()
): number {
  const todayKey = getLocalDateKey(now);
  let count = 0;
  for (const record of history) {
    const parsed = new Date(record.timestamp);
    if (!Number.isNaN(parsed.getTime()) && getLocalDateKey(parsed) === todayKey) {
      count += 1;
    }
  }
  return count;
}

export interface TheoreticalRates {
  perPackRarity: Record<NormalizedRarity, number>;
  perPackVariant: Record<CardVariant, number>;
}

function accumulateSlotRates(
  slots: readonly SlotRule[],
  multiplier: number,
  perPackRarity: Record<NormalizedRarity, number>,
  perPackVariant: Record<CardVariant, number>
): void {
  for (const slot of slots) {
    const totalWeight = slot.outcomes.reduce((s, o) => s + Math.max(0, o.weight), 0);
    if (totalWeight <= 0) continue;
    for (const o of slot.outcomes) {
      if (o.weight <= 0) continue;
      const expectedCount = (o.weight / totalWeight) * slot.count * multiplier;
      perPackRarity[o.rarity] += expectedCount;
      perPackVariant[o.variant] += expectedCount;
    }
  }
}

export function computeTheoreticalPerPackRates(rule: PackRule): TheoreticalRates {
  const perPackRarity = Object.fromEntries(
    CANONICAL_RARITY_ORDER.map((r) => [r, 0])
  ) as Record<NormalizedRarity, number>;
  const perPackVariant = Object.fromEntries(
    CANONICAL_VARIANT_ORDER.map((v) => [v, 0])
  ) as Record<CardVariant, number>;

  const godChance = rule.godPack ? Math.max(0, Math.min(1, rule.godPack.chance)) : 0;
  accumulateSlotRates(rule.slots, 1 - godChance, perPackRarity, perPackVariant);
  if (rule.godPack && godChance > 0) {
    accumulateSlotRates(rule.godPack.slots, godChance, perPackRarity, perPackVariant);
  }

  return { perPackRarity, perPackVariant };
}

export interface PullStatistics {
  totalPacks: number;
  totalCards: number;
  newPulls: number;
  duplicatePulls: number;
  godPacks: number;
  rarityCounts: Record<NormalizedRarity, number>;
  variantCounts: Record<CardVariant, number>;
  virtualSpend: { JPY: number; USD: number };
}

export function computePullStatistics(
  history: readonly OpeningRecord[],
  lookupCard: (cardId: string) => Card | undefined,
  lookupUnitPrice: (productId: string) => { amount: number; currency: 'JPY' | 'USD' } | undefined,
  options?: { setId?: string; mode?: 'all' | 'standard' | 'custom' }
): PullStatistics {
  const rarityCounts = Object.fromEntries(
    CANONICAL_RARITY_ORDER.map((r) => [r, 0])
  ) as Record<NormalizedRarity, number>;
  const variantCounts = Object.fromEntries(
    CANONICAL_VARIANT_ORDER.map((v) => [v, 0])
  ) as Record<CardVariant, number>;

  let totalPacks = 0;
  let totalCards = 0;
  let newPulls = 0;
  let duplicatePulls = 0;
  let godPacks = 0;
  const virtualSpend = { JPY: 0, USD: 0 };

  for (const record of history) {
    if (options?.setId && options.setId !== 'all' && record.setId !== options.setId) continue;
    if (options?.mode && options.mode !== 'all' && record.mode !== options.mode) continue;

    totalPacks += 1;
    if (record.isGodPack) godPacks += 1;

    const unitPrice = lookupUnitPrice(record.productId);
    if (unitPrice) {
      virtualSpend[unitPrice.currency] += unitPrice.amount;
    }

    for (const pull of record.pulls) {
      totalCards += 1;
      if (pull.isNew) newPulls += 1;
      else duplicatePulls += 1;

      variantCounts[pull.variant] += 1;
      const card = lookupCard(pull.cardId);
      if (card) {
        rarityCounts[card.rarity] += 1;
      }
    }
  }

  return {
    totalPacks,
    totalCards,
    newPulls,
    duplicatePulls,
    godPacks,
    rarityCounts,
    variantCounts,
    virtualSpend,
  };
}
