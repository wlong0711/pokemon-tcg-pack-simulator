import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeRarity } from '../src/data/rarityMap.ts';
import {
  ALL_CARDS,
  getCardBySourceId,
  getCardImageUrl,
  getCardPoolForSet,
  getCardsBySet,
  getPackById,
  getPackRuleById,
  getProductsForPack,
  PACKS,
  SETS,
} from '../src/services/cardCatalog.ts';
import { validateRuleAgainstPool } from '../src/engine/packSimulator.ts';

describe('Catalog Integrity & Variant Policy Regression (6 Verified Sets)', () => {
  it('loads all 6 verified sets totaling 1,073 cards with complete minimal metadata', () => {
    expect(SETS).toHaveLength(6);
    expect(getCardsBySet('ja-sv9')).toHaveLength(132);
    expect(getCardsBySet('ja-sv9a')).toHaveLength(92);
    expect(getCardsBySet('ja-sv2a')).toHaveLength(210);
    expect(getCardsBySet('en-sv08')).toHaveLength(252);
    expect(getCardsBySet('en-sv08.5')).toHaveLength(180);
    expect(getCardsBySet('en-sv03.5')).toHaveLength(207);
    expect(ALL_CARDS).toHaveLength(1073);

    const seenIds = new Set<string>();
    for (const card of ALL_CARDS) {
      expect(seenIds.has(card.cardId)).toBe(false);
      seenIds.add(card.cardId);

      expect(card.availableVariants.length).toBeGreaterThanOrEqual(1);
      expect(new Set(card.availableVariants).size).toBe(card.availableVariants.length);
      expect(card.imageBaseUrl).toMatch(/^https:\/\/assets\.tcgdex\.net\//);
      expect(normalizeRarity(card.rawRarity)).toBe(card.rarity);

      // Ensure no long-form rules/attacks/pricing leaked into committed metadata
      const rawObj = card as unknown as Record<string, unknown>;
      expect(rawObj.attacks).toBeUndefined();
      expect(rawObj.abilities).toBeUndefined();
      expect(rawObj.pricing).toBeUndefined();
    }
  });

  it('passes regression assertions for known variant boundary cards across MVP & expansion sets', () => {
    const sv08Gold = getCardBySourceId('sv08-247');
    expect(sv08Gold).toBeDefined();
    expect(sv08Gold!.rarity).toBe('UR');
    expect(sv08Gold!.availableVariants).toEqual(['holo']);

    const sv08DeckRare = getCardBySourceId('sv08-014');
    expect(sv08DeckRare).toBeDefined();
    expect(sv08DeckRare!.rarity).toBe('R');
    expect(sv08DeckRare!.availableVariants).toEqual(['holo', 'reverse']);
    expect(sv08DeckRare!.availableVariants).not.toContain('normal');

    const sv035Mew = getCardBySourceId('sv03.5-205');
    expect(sv035Mew).toBeDefined();
    expect(sv035Mew!.rarity).toBe('UR');
    expect(sv035Mew!.availableVariants).toEqual(['holo']);

    const sv035Gengar = getCardBySourceId('sv03.5-094');
    expect(sv035Gengar).toBeDefined();
    expect(sv035Gengar!.rarity).toBe('R');
    expect(sv035Gengar!.availableVariants).toEqual(['holo', 'reverse']);

    const sv2aBulbasaur = getCardBySourceId('SV2a-001');
    expect(sv2aBulbasaur).toBeDefined();
    expect(sv2aBulbasaur!.rarity).toBe('C');
    expect(sv2aBulbasaur!.availableVariants).toEqual([
      'normal',
      'reverse_pokeball',
      'reverse_masterball',
    ]);

    // EN sv08.5 (Prismatic Evolutions) boundary checks
    const sv085Exeggcute = getCardBySourceId('sv08.5-001');
    expect(sv085Exeggcute).toBeDefined();
    expect(sv085Exeggcute!.rarity).toBe('C');
    expect(sv085Exeggcute!.availableVariants).toEqual([
      'normal',
      'reverse',
      'reverse_pokeball',
      'reverse_masterball',
    ]);

    const sv085Gold = getCardBySourceId('sv08.5-176');
    expect(sv085Gold).toBeDefined();
    expect(sv085Gold!.rarity).toBe('UR');
    expect(sv085Gold!.availableVariants).toEqual(['holo']);

    const sv085Stamped = getCardBySourceId('sv08.5-082');
    expect(sv085Stamped).toBeDefined();
    expect(sv085Stamped!.rarity).toBe('RR');
    expect(sv085Stamped!.availableVariants).toEqual(['holo']);

    // JA SV9a (Hot Wind Arena) Secret Rare -> UR check
    const sv9aGold = getCardBySourceId('SV9a-090');
    expect(sv9aGold).toBeDefined();
    expect(sv9aGold!.rarity).toBe('UR');
    expect(sv9aGold!.availableVariants).toEqual(['holo']);
  });

  it('validates every PackDefinition and PackRule against its set pool and verifies container reuse', () => {
    expect(PACKS).toHaveLength(6);
    for (const packDef of PACKS) {
      const rule = getPackRuleById(packDef.defaultRuleId);
      expect(rule).toBeDefined();
      const pool = getCardPoolForSet(packDef.setId);
      const validation = validateRuleAgainstPool(pool, packDef, rule!);
      expect(validation).toEqual({ ok: true });

      const slotSum = rule!.slots.reduce((sum, s) => sum + s.count, 0);
      expect(slotSum).toBe(packDef.gameCardsPerPack);
      expect(rule!.gameCardsPerPack).toBe(packDef.gameCardsPerPack);

      // Each pack must be shared by at least single-pack + one multi-pack container
      const containers = getProductsForPack(packDef.packId);
      expect(containers.some((c) => c.containerType === 'single-pack')).toBe(true);
      expect(containers.some((c) => c.containerType !== 'single-pack')).toBe(true);
      expect(getPackById(packDef.packId)).toEqual(packDef);
    }
  });

  it('has a green scripts/reports/mvp-verify.json audit report for all 1,073 cards', () => {
    const reportPath = path.resolve(process.cwd(), 'scripts', 'reports', 'mvp-verify.json');
    expect(fs.existsSync(reportPath)).toBe(true);

    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    expect(report.totalSets).toBe(6);
    expect(report.totalCards).toBe(1073);
    expect(report.summary.allPassed).toBe(true);
    expect(report.summary.unknownVariantCount).toBe(0);
    expect(report.summary.zeroVariantCards).toBe(0);
    expect(report.summary.highResolvedOk).toBe(1073);
    expect(report.summary.highWebpOk + report.summary.highPngFallbackOk).toBe(1073);
    expect(report.summary.lowResolvedOk).toBe(1073);
    expect(report.summary.failedImageCount).toBe(0);

    // Regression: sv03.5-163 lacks high.webp upstream and resolves to verified high.png
    const leftovers = getCardBySourceId('sv03.5-163');
    expect(leftovers).toBeDefined();
    expect(getCardImageUrl(leftovers!, 'high')).toMatch(/\/high\.png$/);
    expect(getCardImageUrl(leftovers!, 'low')).toMatch(/\/low\.webp$/);
  });
});
