import { beforeEach, describe, expect, it } from 'vitest';
import type { GeneratedPack } from '../src/types/product.ts';
import {
  consumeBoxPacks,
  createEmptyState,
  deleteCustomRule,
  loadAppState,
  makeCollectionKey,
  MAX_HISTORY_RECORDS,
  recordMultiplePackOpenings,
  recordPackOpening,
  resetAppState,
  saveAppState,
  saveCustomRule,
  serializeBackup,
  startBoxSession,
  updateUserSettings,
  validateAndPrepareBackupImport,
} from '../src/services/storage.ts';
import {
  getCardById,
  getCardBySourceId,
  getCardPoolForSet,
  getPackById,
  getPackRuleById,
  getProductById,
  isKnownCardVariant,
} from '../src/services/cardCatalog.ts';
import { generateBox } from '../src/engine/packSimulator.ts';
import { createSeededRng } from '../src/engine/rng.ts';

function makeSamplePack(): GeneratedPack {
  const bulba = getCardBySourceId('SV2a-001')!;
  const ivysaur = getCardBySourceId('SV2a-002')!;
  return {
    packId: 'ja-sv2a-pack',
    packRuleId: 'ja-sv2a-standard',
    setId: 'ja-sv2a',
    language: 'ja',
    mode: 'standard',
    isGodPack: false,
    cards: [
      {
        slotId: 'slot-common',
        position: 0,
        card: bulba,
        variant: 'normal',
        isFallback: false,
        isDedupeRelaxed: false,
      },
      {
        slotId: 'slot-ball-mirror',
        position: 1,
        card: bulba,
        variant: 'reverse_masterball',
        isFallback: false,
        isDedupeRelaxed: false,
      },
      {
        slotId: 'slot-uncommon',
        position: 2,
        card: ivysaur,
        variant: 'normal',
        isFallback: false,
        isDedupeRelaxed: false,
      },
    ],
  };
}

describe('storage service & JSON backup round-trip', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('tracks collection entries by cardId::variant, preserves firstObtainedAt, and computes isNew accurately', () => {
    const pack = makeSamplePack();
    const t1 = '2026-12-21T10:00:00.000Z';
    const t2 = '2026-12-21T10:05:00.000Z';

    const r1 = recordPackOpening(createEmptyState(), {
      pack,
      productId: 'ja-sv2a-single',
      timestamp: t1,
      openingId: 'open-1',
    });

    expect(r1.newCount).toBe(3);
    expect(r1.duplicateCount).toBe(0);
    expect(r1.record.pulls.every((p) => p.isNew)).toBe(true);

    const normalKey = makeCollectionKey('ja-sv2a-001', 'normal');
    const masterKey = makeCollectionKey('ja-sv2a-001', 'reverse_masterball');
    expect(r1.nextState.collection[normalKey].quantity).toBe(1);
    expect(r1.nextState.collection[masterKey].quantity).toBe(1);
    expect(r1.nextState.collection[normalKey].firstObtainedAt).toBe(t1);

    const r2 = recordPackOpening(r1.nextState, {
      pack,
      productId: 'ja-sv2a-single',
      timestamp: t2,
      openingId: 'open-2',
    });

    expect(r2.newCount).toBe(0);
    expect(r2.duplicateCount).toBe(3);
    expect(r2.record.pulls.every((p) => !p.isNew)).toBe(true);
    expect(r2.nextState.collection[normalKey].quantity).toBe(2);
    expect(r2.nextState.collection[normalKey].firstObtainedAt).toBe(t1);

    // Reload from localStorage
    const reloaded = loadAppState();
    expect(reloaded.collection[normalKey].quantity).toBe(2);
    expect(reloaded.history).toHaveLength(2);
    expect(reloaded.history[0].openingId).toBe('open-2');
  });

  it('enforces the rolling 500-entry cap on OpeningRecord history', () => {
    const pack = makeSamplePack();
    let state = createEmptyState();

    for (let i = 1; i <= 510; i++) {
      const res = recordPackOpening(
        state,
        {
          pack,
          productId: 'ja-sv2a-single',
          timestamp: `2026-12-21T10:00:${String(i % 60).padStart(2, '0')}.000Z`,
          openingId: `open-${i}`,
        },
        undefined
      );
      state = res.nextState;
    }

    expect(state.history).toHaveLength(MAX_HISTORY_RECORDS);
    expect(state.history[0].openingId).toBe('open-510');
    expect(state.history[MAX_HISTORY_RECORDS - 1].openingId).toBe('open-11');
  });

  it('round-trips BackupPayload (schemaVersion 1), skips unknown cardIds safely, and rejects malformed JSON', () => {
    const pack = makeSamplePack();
    const r1 = recordPackOpening(createEmptyState({ reduceMotion: true, preferredLanguage: 'ja' }), {
      pack,
      productId: 'ja-sv2a-single',
      timestamp: '2026-12-21T12:00:00.000Z',
      openingId: 'open-roundtrip',
    });

    const exportedJson = serializeBackup(r1.nextState, '2026-12-21T12:01:00.000Z');
    resetAppState();
    expect(Object.keys(loadAppState().collection)).toHaveLength(0);

    const validated = validateAndPrepareBackupImport(exportedJson, isKnownCardVariant);
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.stats.importedCollectionEntries).toBe(3);
      expect(validated.stats.skippedCollectionEntries).toBe(0);
      saveAppState(validated.sanitizedState);
      const restored = loadAppState();
      expect(Object.keys(restored.collection)).toHaveLength(3);
      expect(restored.settings.reduceMotion).toBe(true);
      expect(restored.settings.preferredLanguage).toBe('ja');
    }

    // Inject unknown/retired cardId and disallowed variant into backup JSON
    const parsed = JSON.parse(exportedJson);
    parsed.collection['retired-set-999::normal'] = {
      cardId: 'retired-set-999',
      variant: 'normal',
      quantity: 4,
      firstObtainedAt: '2026-01-01T00:00:00.000Z',
    };
    parsed.collection['en-sv08-014::normal'] = {
      cardId: 'en-sv08-014',
      variant: 'normal',
      quantity: 1,
      firstObtainedAt: '2026-01-01T00:00:00.000Z',
    };

    const withUnknown = validateAndPrepareBackupImport(JSON.stringify(parsed), isKnownCardVariant);
    expect(withUnknown.ok).toBe(true);
    if (withUnknown.ok) {
      expect(withUnknown.stats.importedCollectionEntries).toBe(3);
      expect(withUnknown.stats.skippedCollectionEntries).toBe(2);
    }

    // Malformed JSON and wrong schemaVersion
    const badJson = validateAndPrepareBackupImport('{not valid json', isKnownCardVariant);
    expect(badJson.ok).toBe(false);

    const wrongVersion = validateAndPrepareBackupImport(
      JSON.stringify({ ...parsed, schemaVersion: 99 }),
      isKnownCardVariant
    );
    expect(wrongVersion.ok).toBe(false);

    // Backward compatibility: legacy v1.0 backup missing v1.1 fields imports cleanly
    delete parsed.completedBoxes;
    delete parsed.activeBox;
    delete parsed.customRules;
    delete parsed.settings.dailyPackLimit;
    const legacyRes = validateAndPrepareBackupImport(JSON.stringify(parsed), isKnownCardVariant);
    expect(legacyRes.ok).toBe(true);
    if (legacyRes.ok) {
      expect(legacyRes.sanitizedState.completedBoxes).toBe(0);
      expect(legacyRes.sanitizedState.activeBox).toBeNull();
      expect(legacyRes.sanitizedState.customRules).toEqual({});
      expect(legacyRes.sanitizedState.settings.dailyPackLimit).toBeNull();
    }
  });

  it('persists active Booster Box sessions, consumes packs in batches, and tracks completedBoxes', () => {
    const packDef = getPackById('ja-sv2a-pack')!;
    const rule = getPackRuleById(packDef.defaultRuleId)!;
    const container = getProductById('ja-sv2a-box')!;
    const pool = getCardPoolForSet('ja-sv2a');
    const boxRes = generateBox(pool, packDef, rule, container, createSeededRng(77), true);
    expect(boxRes.ok).toBe(true);
    if (!boxRes.ok) return;

    const started = startBoxSession(createEmptyState(), {
      container,
      packDef,
      mode: 'standard',
      useBoxGuarantees: true,
      packs: boxRes.packs,
      boxId: 'box-test-1',
    });
    expect(started.nextState.activeBox?.remainingPacks).toHaveLength(20);

    // Reload from localStorage and verify activeBox persisted
    const reloaded = loadAppState();
    expect(reloaded.activeBox?.boxId).toBe('box-test-1');

    // Open 1 pack, then 10, then remaining 9
    const c1 = consumeBoxPacks(reloaded, 1, packDef, getCardById);
    expect(c1?.openedPacks).toHaveLength(1);
    expect(c1?.boxCompleted).toBe(false);
    expect(c1?.nextState.activeBox?.remainingPacks).toHaveLength(19);

    const c2 = consumeBoxPacks(c1!.nextState, 10, packDef, getCardById);
    expect(c2?.openedPacks).toHaveLength(10);
    expect(c2?.boxCompleted).toBe(false);
    expect(c2?.nextState.activeBox?.remainingPacks).toHaveLength(9);

    const c3 = consumeBoxPacks(c2!.nextState, 9, packDef, getCardById);
    expect(c3?.openedPacks).toHaveLength(9);
    expect(c3?.boxCompleted).toBe(true);
    expect(c3?.nextState.activeBox).toBeNull();
    expect(c3?.nextState.completedBoxes).toBe(1);
    expect(c3?.nextState.history).toHaveLength(20);
  });

  it('stores isolated custom rules, dailyPackLimit settings, and records 10-pack multi-opens', () => {
    const pack = makeSamplePack();
    let state = updateUserSettings(createEmptyState(), { dailyPackLimit: 15 });
    expect(loadAppState().settings.dailyPackLimit).toBe(15);

    state = saveCustomRule(state, 'ja-sv2a-pack', {
      packId: 'ja-sv2a-pack',
      slotWeights: { 'slot-ball-mirror': [50, 50] },
      allowDedupeRelaxation: true,
      godPackChance: 0.05,
      updatedAt: '2026-12-26T00:00:00.000Z',
    });
    expect(loadAppState().customRules['ja-sv2a-pack'].godPackChance).toBe(0.05);

    const multi = recordMultiplePackOpenings(state, {
      packs: Array.from({ length: 10 }, () => pack),
      productId: 'ja-sv2a-single',
    });
    expect(multi.records).toHaveLength(10);
    expect(multi.nextState.history).toHaveLength(10);
    expect(multi.totalNewCount).toBe(3);
    expect(multi.totalDuplicateCount).toBe(27);

    const cleared = deleteCustomRule(multi.nextState, 'ja-sv2a-pack');
    expect(cleared.customRules['ja-sv2a-pack']).toBeUndefined();
  });
});
