import type { Card, CardVariant, NormalizedRarity } from '../types/card.ts';
import type {
  BoxGenerationResult,
  BoxGuaranteeRule,
  DedupeScope,
  GeneratedPack,
  GeneratedPackCard,
  PackDefinition,
  PackGenerationError,
  PackGenerationResult,
  PackRule,
  ProductContainer,
  SlotOutcome,
  SlotRule,
} from '../types/product.ts';
import { clampUnitRandom, defaultRng, type RngFn } from './rng.ts';

export interface CardPoolIndex {
  getCards(rarity: NormalizedRarity, variant: CardVariant): readonly Card[];
  getAllCards(): readonly Card[];
}

function makeSubpoolKey(rarity: NormalizedRarity, variant: CardVariant): string {
  return `${rarity}::${variant}`;
}

function compareCardsDeterministic(a: Card, b: Card): number {
  const numA = Number.parseInt(a.localId, 10);
  const numB = Number.parseInt(b.localId, 10);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.cardId.localeCompare(b.cardId, 'en');
}

export function buildCardPool(cards: readonly Card[]): CardPoolIndex {
  const sortedAll = [...cards].sort(compareCardsDeterministic);
  const subpools = new Map<string, Card[]>();

  for (const card of sortedAll) {
    for (const variant of card.availableVariants) {
      const key = makeSubpoolKey(card.rarity, variant);
      let list = subpools.get(key);
      if (!list) {
        list = [];
        subpools.set(key, list);
      }
      list.push(card);
    }
  }

  return {
    getCards(rarity: NormalizedRarity, variant: CardVariant): readonly Card[] {
      return subpools.get(makeSubpoolKey(rarity, variant)) ?? [];
    },
    getAllCards(): readonly Card[] {
      return sortedAll;
    },
  };
}

function pickWeightedOutcome(outcomes: readonly SlotOutcome[], rng: RngFn): SlotOutcome {
  let totalWeight = 0;
  for (const o of outcomes) {
    totalWeight += o.weight;
  }
  const roll = clampUnitRandom(rng()) * totalWeight;
  let cumulative = 0;
  for (const o of outcomes) {
    cumulative += o.weight;
    if (roll < cumulative) {
      return o;
    }
  }
  return outcomes[outcomes.length - 1];
}

function filterCandidatesByDedupe(
  subpool: readonly Card[],
  variant: CardVariant,
  dedupeScope: DedupeScope,
  pulledCardIds: ReadonlySet<string>,
  pulledCardVariants: ReadonlySet<string>
): Card[] {
  if (dedupeScope === 'none') {
    return [...subpool];
  }
  if (dedupeScope === 'card-id') {
    return subpool.filter((c) => !pulledCardIds.has(c.cardId));
  }
  return subpool.filter((c) => !pulledCardVariants.has(`${c.cardId}::${variant}`));
}

export type RuleValidationResult =
  | { ok: true }
  | { ok: false; error: PackGenerationError };

function validateOutcomesList(
  pool: CardPoolIndex,
  slotId: string,
  outcomes: readonly SlotOutcome[],
  label: string
): RuleValidationResult {
  if (!Array.isArray(outcomes) || outcomes.length === 0) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        slotId,
        message: `Slot "${slotId}" must define non-empty ${label}.`,
      },
    };
  }

  let totalWeight = 0;
  for (const outcome of outcomes) {
    if (!Number.isFinite(outcome.weight) || outcome.weight < 0) {
      return {
        ok: false,
        error: {
          code: 'INVALID_RULE_CONFIG',
          slotId,
          rarity: outcome.rarity,
          variant: outcome.variant,
          message: `Slot "${slotId}" has invalid weight (${outcome.weight}) for ${outcome.rarity}/${outcome.variant}.`,
        },
      };
    }
    totalWeight += outcome.weight;

    if (outcome.weight > 0) {
      const subpool = pool.getCards(outcome.rarity, outcome.variant);
      if (subpool.length === 0) {
        return {
          ok: false,
          error: {
            code: 'INVALID_RULE_CONFIG',
            slotId,
            rarity: outcome.rarity,
            variant: outcome.variant,
            message: `Slot "${slotId}" references empty pool for (${outcome.rarity}, ${outcome.variant}).`,
          },
        };
      }
    }
  }

  if (totalWeight <= 0) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        slotId,
        message: `Slot "${slotId}" ${label} must have positive total weight.`,
      },
    };
  }

  return { ok: true };
}

function validateSlotSequence(
  pool: CardPoolIndex,
  rule: PackRule,
  slots: readonly SlotRule[],
  branchLabel: string
): RuleValidationResult {
  if (!Array.isArray(slots) || slots.length === 0) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        message: `Rule "${rule.packRuleId}" (${branchLabel}) must define at least one slot.`,
      },
    };
  }

  let totalCards = 0;
  for (const slot of slots) {
    if (!Number.isInteger(slot.count) || slot.count < 1) {
      return {
        ok: false,
        error: {
          code: 'INVALID_RULE_CONFIG',
          slotId: slot.slotId,
          message: `Slot "${slot.slotId}" count must be a positive integer.`,
        },
      };
    }
    totalCards += slot.count;

    if (rule.mode === 'standard' && slot.allowDedupeRelaxation === true) {
      return {
        ok: false,
        error: {
          code: 'RELAXATION_FORBIDDEN_IN_STANDARD',
          slotId: slot.slotId,
          message: `Slot "${slot.slotId}" cannot enable allowDedupeRelaxation in standard mode.`,
        },
      };
    }

    const outCheck = validateOutcomesList(pool, slot.slotId, slot.outcomes, 'outcomes');
    if (!outCheck.ok) return outCheck;

    if (slot.fallbackOutcomes && slot.fallbackOutcomes.length > 0) {
      const fbCheck = validateOutcomesList(
        pool,
        slot.slotId,
        slot.fallbackOutcomes,
        'fallbackOutcomes'
      );
      if (!fbCheck.ok) return fbCheck;
    }
  }

  if (totalCards !== rule.gameCardsPerPack) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        message: `Rule "${rule.packRuleId}" (${branchLabel}) slot counts sum to ${totalCards}, expected ${rule.gameCardsPerPack}.`,
      },
    };
  }

  // Worst-case dedupe capacity precheck for slots without fallbackOutcomes / custom relaxation
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (slot.dedupeScope === 'none') continue;
    if (slot.fallbackOutcomes && slot.fallbackOutcomes.length > 0) continue;
    if (rule.mode === 'custom' && slot.allowDedupeRelaxation === true) continue;

    for (const outcome of slot.outcomes) {
      if (outcome.weight <= 0) continue;
      const targetCards = pool.getCards(outcome.rarity, outcome.variant);
      if (slot.dedupeScope === 'card-id') {
        const targetIds = new Set(targetCards.map((c) => c.cardId));
        let maxCompetingDraws = 0;
        for (let k = 0; k <= i; k++) {
          const priorSlot = slots[k];
          const priorOutcomes = [
            ...priorSlot.outcomes,
            ...(priorSlot.fallbackOutcomes ?? []),
          ];
          const overlaps = priorOutcomes.some(
            (po) =>
              po.weight > 0 &&
              pool.getCards(po.rarity, po.variant).some((c) => targetIds.has(c.cardId))
          );
          if (overlaps) {
            maxCompetingDraws += priorSlot.count;
          }
        }
        if (targetIds.size < maxCompetingDraws) {
          return {
            ok: false,
            error: {
              code: 'INVALID_RULE_CONFIG',
              slotId: slot.slotId,
              rarity: outcome.rarity,
              variant: outcome.variant,
              message: `Slot "${slot.slotId}" requires up to ${maxCompetingDraws} unique card IDs for (${outcome.rarity}, ${outcome.variant}), but pool only has ${targetIds.size}.`,
            },
          };
        }
      } else if (slot.dedupeScope === 'card-and-variant') {
        let maxSamePairDraws = 0;
        for (let k = 0; k <= i; k++) {
          const priorSlot = slots[k];
          const priorOutcomes = [
            ...priorSlot.outcomes,
            ...(priorSlot.fallbackOutcomes ?? []),
          ];
          const overlaps = priorOutcomes.some(
            (po) =>
              po.weight > 0 &&
              po.rarity === outcome.rarity &&
              po.variant === outcome.variant
          );
          if (overlaps) {
            maxSamePairDraws += priorSlot.count;
          }
        }
        if (targetCards.length < maxSamePairDraws) {
          return {
            ok: false,
            error: {
              code: 'INVALID_RULE_CONFIG',
              slotId: slot.slotId,
              rarity: outcome.rarity,
              variant: outcome.variant,
              message: `Slot "${slot.slotId}" requires up to ${maxSamePairDraws} unique (${outcome.rarity}, ${outcome.variant}) cards, but pool only has ${targetCards.length}.`,
            },
          };
        }
      }
    }
  }

  return { ok: true };
}

export function validateRuleAgainstPool(
  pool: CardPoolIndex,
  packDef: PackDefinition,
  rule: PackRule
): RuleValidationResult {
  if (rule.packId !== packDef.packId) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        message: `Rule packId "${rule.packId}" does not match PackDefinition "${packDef.packId}".`,
      },
    };
  }

  if (rule.gameCardsPerPack !== packDef.gameCardsPerPack) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        message: `Rule gameCardsPerPack (${rule.gameCardsPerPack}) does not match PackDefinition (${packDef.gameCardsPerPack}).`,
      },
    };
  }

  const mainCheck = validateSlotSequence(pool, rule, rule.slots, 'standard-slots');
  if (!mainCheck.ok) return mainCheck;

  if (rule.godPack) {
    if (
      !Number.isFinite(rule.godPack.chance) ||
      rule.godPack.chance < 0 ||
      rule.godPack.chance > 1
    ) {
      return {
        ok: false,
        error: {
          code: 'INVALID_RULE_CONFIG',
          message: `Rule "${rule.packRuleId}" godPack.chance must be in [0, 1].`,
        },
      };
    }
    const godCheck = validateSlotSequence(pool, rule, rule.godPack.slots, 'godPack-slots');
    if (!godCheck.ok) return godCheck;
  }

  return { ok: true };
}

export function generatePack(
  pool: CardPoolIndex,
  packDef: PackDefinition,
  rule: PackRule,
  rng: RngFn = defaultRng,
  options?: { skipStaticCapacityPrecheck?: boolean }
): PackGenerationResult {
  if (!options?.skipStaticCapacityPrecheck) {
    const precheck = validateRuleAgainstPool(pool, packDef, rule);
    if (!precheck.ok) {
      return precheck;
    }
  } else {
    // Still enforce standard-mode relaxation ban and basic card count integrity
    if (rule.mode === 'standard') {
      const badSlot = [...rule.slots, ...(rule.godPack?.slots ?? [])].find(
        (s) => s.allowDedupeRelaxation === true
      );
      if (badSlot) {
        return {
          ok: false,
          error: {
            code: 'RELAXATION_FORBIDDEN_IN_STANDARD',
            slotId: badSlot.slotId,
            message: `Slot "${badSlot.slotId}" cannot enable allowDedupeRelaxation in standard mode.`,
          },
        };
      }
    }
  }

  const isGodPack = Boolean(
    rule.godPack && rule.godPack.chance > 0 && clampUnitRandom(rng()) < rule.godPack.chance
  );
  const activeSlots = isGodPack && rule.godPack ? rule.godPack.slots : rule.slots;

  const pulledCardIds = new Set<string>();
  const pulledCardVariants = new Set<string>();
  const cards: GeneratedPackCard[] = [];
  const warnings: string[] = [];

  for (const slot of activeSlots) {
    const positiveOutcomes = slot.outcomes.filter((o) => o.weight > 0);
    for (let drawIdx = 0; drawIdx < slot.count; drawIdx++) {
      const targetOutcome = pickWeightedOutcome(positiveOutcomes, rng);
      const subpool = pool.getCards(targetOutcome.rarity, targetOutcome.variant);

      let candidates = filterCandidatesByDedupe(
        subpool,
        targetOutcome.variant,
        slot.dedupeScope,
        pulledCardIds,
        pulledCardVariants
      );
      let chosenOutcome = targetOutcome;
      let isFallback = false;
      let isDedupeRelaxed = false;

      if (candidates.length === 0) {
        // 1. Try explicit fallbackOutcomes under the same dedupeScope
        if (slot.fallbackOutcomes && slot.fallbackOutcomes.length > 0) {
          const viableFallbacks = slot.fallbackOutcomes
            .filter((o) => o.weight > 0)
            .map((o) => ({
              outcome: o,
              candidates: filterCandidatesByDedupe(
                pool.getCards(o.rarity, o.variant),
                o.variant,
                slot.dedupeScope,
                pulledCardIds,
                pulledCardVariants
              ),
            }))
            .filter((entry) => entry.candidates.length > 0);

          if (viableFallbacks.length > 0) {
            const pickedFallback = pickWeightedOutcome(
              viableFallbacks.map((v) => v.outcome),
              rng
            );
            const matched = viableFallbacks.find((v) => v.outcome === pickedFallback)!;
            chosenOutcome = matched.outcome;
            candidates = matched.candidates;
            isFallback = true;
          }
        }
      }

      if (candidates.length === 0) {
        // 2. Only custom mode with explicit allowDedupeRelaxation may relax dedupe
        if (rule.mode === 'custom' && slot.allowDedupeRelaxation === true && subpool.length > 0) {
          candidates = [...subpool];
          isDedupeRelaxed = true;
          warnings.push(
            `Dedupe relaxed for slot "${slot.slotId}" (${chosenOutcome.rarity}/${chosenOutcome.variant}) in custom mode.`
          );
        } else {
          // 3. Deterministic fail-fast POOL_EXHAUSTED (no retry loop, no silent relaxation)
          return {
            ok: false,
            error: {
              code: 'POOL_EXHAUSTED',
              slotId: slot.slotId,
              rarity: chosenOutcome.rarity,
              variant: chosenOutcome.variant,
              message: `Pool exhausted in slot "${slot.slotId}" for (${chosenOutcome.rarity}, ${chosenOutcome.variant}) under dedupeScope "${slot.dedupeScope}".`,
            },
          };
        }
      }

      const pickedIdx = Math.min(
        candidates.length - 1,
        Math.floor(clampUnitRandom(rng()) * candidates.length)
      );
      const pickedCard = candidates[pickedIdx];

      pulledCardIds.add(pickedCard.cardId);
      pulledCardVariants.add(`${pickedCard.cardId}::${chosenOutcome.variant}`);

      cards.push({
        slotId: slot.slotId,
        position: cards.length,
        card: pickedCard,
        variant: chosenOutcome.variant,
        isFallback,
        isDedupeRelaxed,
      });
    }
  }

  return {
    ok: true,
    pack: {
      packId: packDef.packId,
      packRuleId: rule.packRuleId,
      setId: packDef.setId,
      language: packDef.language,
      mode: rule.mode,
      isGodPack,
      cards,
    },
    warnings,
  };
}

function shuffleInPlace<T>(items: T[], rng: RngFn): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(clampUnitRandom(rng()) * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

/**
 * Generates a full retail container (booster box or bundle).
 * When useBoxGuarantees is enabled and boxGuarantees are configured,
 * uses Box-level Slot Reservation without replacement so guaranteed hits
 * are never double-counted on top of independent single-pack odds.
 */
export function generateBox(
  pool: CardPoolIndex,
  packDef: PackDefinition,
  rule: PackRule,
  container: ProductContainer,
  rng: RngFn = defaultRng,
  useBoxGuarantees = false
): BoxGenerationResult {
  if (container.packId !== packDef.packId) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        message: `Container "${container.productId}" packId "${container.packId}" does not match PackDefinition "${packDef.packId}".`,
      },
    };
  }

  if (!Number.isInteger(container.packsPerContainer) || container.packsPerContainer < 1) {
    return {
      ok: false,
      error: {
        code: 'INVALID_RULE_CONFIG',
        message: `Container "${container.productId}" packsPerContainer must be a positive integer.`,
      },
    };
  }

  const baseCheck = validateRuleAgainstPool(pool, packDef, rule);
  if (!baseCheck.ok) {
    return baseCheck;
  }

  const packs: GeneratedPack[] = [];
  const warnings: string[] = [];

  if (!useBoxGuarantees || !container.boxGuarantees || container.boxGuarantees.reservations.length === 0) {
    for (let i = 0; i < container.packsPerContainer; i++) {
      const res = generatePack(pool, packDef, rule, rng);
      if (!res.ok) return res;
      packs.push(res.pack);
      warnings.push(...res.warnings);
    }
    return { ok: true, packs, warnings };
  }

  // Group reservations by slotId and allocate pack indices without replacement
  const reservationsBySlot = new Map<string, BoxGuaranteeRule[]>();
  for (const r of container.boxGuarantees.reservations) {
    const list = reservationsBySlot.get(r.slotId) ?? [];
    list.push(r);
    reservationsBySlot.set(r.slotId, list);
  }

  // Map: packIndex -> Map<slotId, SlotOutcome[]>
  const perPackSlotOverrides = new Map<number, Map<string, SlotOutcome[]>>();
  for (let p = 0; p < container.packsPerContainer; p++) {
    perPackSlotOverrides.set(p, new Map());
  }

  for (const [slotId, slotReservations] of reservationsBySlot.entries()) {
    const baseSlot = rule.slots.find((s) => s.slotId === slotId);
    if (!baseSlot) {
      return {
        ok: false,
        error: {
          code: 'INVALID_RULE_CONFIG',
          slotId,
          message: `BoxGuaranteeRule references unknown slotId "${slotId}".`,
        },
      };
    }

    const totalReserved = slotReservations.reduce((sum, r) => sum + r.guaranteedCountPerBox, 0);
    if (totalReserved > container.packsPerContainer) {
      return {
        ok: false,
        error: {
          code: 'INVALID_RULE_CONFIG',
          slotId,
          message: `Box reservations for slot "${slotId}" (${totalReserved}) exceed packsPerContainer (${container.packsPerContainer}).`,
        },
      };
    }

    const packIndices = Array.from({ length: container.packsPerContainer }, (_, idx) => idx);
    shuffleInPlace(packIndices, rng);

    let cursor = 0;
    for (const reservation of slotReservations) {
      for (let k = 0; k < reservation.guaranteedCountPerBox; k++) {
        const packIdx = packIndices[cursor++];
        perPackSlotOverrides.get(packIdx)!.set(slotId, reservation.outcomes);
      }
    }

    // Remaining unreserved packs in this box use nonHitFallbackOutcomes (no double-counting!)
    const nonHitOutcomes = slotReservations[0].nonHitFallbackOutcomes;
    while (cursor < packIndices.length) {
      const packIdx = packIndices[cursor++];
      perPackSlotOverrides.get(packIdx)!.set(slotId, nonHitOutcomes);
    }
  }

  for (let packIdx = 0; packIdx < container.packsPerContainer; packIdx++) {
    const overrides = perPackSlotOverrides.get(packIdx)!;
    const overriddenRule: PackRule = {
      ...rule,
      godPack: undefined,
      slots: rule.slots.map((slot) => {
        const overrideOutcomes = overrides.get(slot.slotId);
        return overrideOutcomes ? { ...slot, outcomes: overrideOutcomes } : slot;
      }),
    };

    const res = generatePack(pool, packDef, overriddenRule, rng);
    if (!res.ok) return res;
    packs.push(res.pack);
    warnings.push(...res.warnings);
  }

  return { ok: true, packs, warnings };
}

export interface PackResultValidation {
  ok: boolean;
  errors: string[];
}

export function validatePackResult(
  pack: GeneratedPack,
  packDef: PackDefinition,
  rule: PackRule
): PackResultValidation {
  const errors: string[] = [];

  if (pack.cards.length !== packDef.gameCardsPerPack) {
    errors.push(
      `Expected ${packDef.gameCardsPerPack} cards in pack, got ${pack.cards.length}.`
    );
  }

  const expectedSlots = pack.isGodPack ? rule.godPack?.slots : rule.slots;
  if (!expectedSlots) {
    errors.push('Pack has isGodPack=true, but PackRule has no godPack definition.');
    return { ok: false, errors };
  }

  const expectedSlotOrder: SlotRule[] = [];
  for (const slot of expectedSlots) {
    for (let i = 0; i < slot.count; i++) {
      expectedSlotOrder.push(slot);
    }
  }

  const seenCardIds = new Set<string>();
  const seenCardVariants = new Set<string>();

  for (let i = 0; i < pack.cards.length; i++) {
    const pulled = pack.cards[i];
    const slot = expectedSlotOrder[i];
    if (!slot) {
      errors.push(`Unexpected extra card at position ${i}.`);
      continue;
    }

    if (pulled.slotId !== slot.slotId) {
      errors.push(`Position ${i}: expected slot "${slot.slotId}", got "${pulled.slotId}".`);
    }

    if (!pulled.card.availableVariants.includes(pulled.variant)) {
      errors.push(
        `Card "${pulled.card.cardId}" pulled with disallowed variant "${pulled.variant}".`
      );
    }

    const allowedOutcomes = [
      ...slot.outcomes,
      ...(slot.fallbackOutcomes ?? []),
    ];
    const outcomeValid = allowedOutcomes.some(
      (o) => o.rarity === pulled.card.rarity && o.variant === pulled.variant
    );
    if (!outcomeValid) {
      errors.push(
        `Position ${i} (${slot.slotId}): (${pulled.card.rarity}, ${pulled.variant}) is not in allowed outcomes.`
      );
    }

    const relaxedAllowed =
      pulled.isDedupeRelaxed &&
      rule.mode === 'custom' &&
      slot.allowDedupeRelaxation === true;

    const cvKey = `${pulled.card.cardId}::${pulled.variant}`;
    if (!relaxedAllowed) {
      if (slot.dedupeScope === 'card-id' && seenCardIds.has(pulled.card.cardId)) {
        errors.push(`Duplicate cardId "${pulled.card.cardId}" violated card-id dedupe in slot "${slot.slotId}".`);
      }
      if (slot.dedupeScope === 'card-and-variant' && seenCardVariants.has(cvKey)) {
        errors.push(`Duplicate (${cvKey}) violated card-and-variant dedupe in slot "${slot.slotId}".`);
      }
    }

    seenCardIds.add(pulled.card.cardId);
    seenCardVariants.add(cvKey);
  }

  return { ok: errors.length === 0, errors };
}
