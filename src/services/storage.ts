import type { Card, CardVariant, Language } from '../types/card.ts';
import type { GeneratedPack, GeneratedPackCard, PackDefinition, ProductContainer } from '../types/product.ts';
import type {
  ActiveBoxSession,
  BackupPayload,
  CollectionEntry,
  CustomPackRuleConfig,
  OpeningRecord,
  PulledCardRef,
  SerializedBoxPack,
  UserSettings,
} from '../types/storage.ts';

export const STORAGE_KEY = 'ptcg_pack_sim_state_v1';
export const MAX_HISTORY_RECORDS = 500;

const VALID_VARIANTS = new Set<CardVariant>([
  'normal',
  'holo',
  'reverse',
  'reverse_pokeball',
  'reverse_masterball',
]);

const VALID_LANGUAGES = new Set<Language>(['ja', 'en']);

export interface AppStorageState {
  collection: Record<string, CollectionEntry>;
  history: OpeningRecord[];
  settings: UserSettings;
  completedBoxes: number;
  activeBox: ActiveBoxSession | null;
  customRules: Record<string, CustomPackRuleConfig>;
}

export function makeCollectionKey(cardId: string, variant: CardVariant): string {
  return `${cardId}::${variant}`;
}

export function getDefaultSettings(): UserSettings {
  let prefersReduced = false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return {
    reduceMotion: prefersReduced,
    preferredLanguage: 'en',
    dailyPackLimit: null,
  };
}

export function createEmptyState(settings?: Partial<UserSettings>): AppStorageState {
  return {
    collection: {},
    history: [],
    settings: {
      ...getDefaultSettings(),
      ...settings,
    },
    completedBoxes: 0,
    activeBox: null,
    customRules: {},
  };
}

function sanitizeDailyLimit(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 9999) {
    return value;
  }
  return null;
}

function sanitizeCustomRules(raw: unknown): Record<string, CustomPackRuleConfig> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, CustomPackRuleConfig> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const obj = val as Record<string, unknown>;
    if (typeof obj.packId !== 'string' || !obj.slotWeights || typeof obj.slotWeights !== 'object') {
      continue;
    }
    const cleanWeights: Record<string, number[]> = {};
    for (const [slotId, arr] of Object.entries(obj.slotWeights as Record<string, unknown>)) {
      if (!Array.isArray(arr)) continue;
      cleanWeights[slotId] = arr.map((n) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0));
    }
    result[key] = {
      packId: obj.packId,
      slotWeights: cleanWeights,
      allowDedupeRelaxation: Boolean(obj.allowDedupeRelaxation),
      godPackChance:
        typeof obj.godPackChance === 'number' &&
        Number.isFinite(obj.godPackChance) &&
        obj.godPackChance >= 0 &&
        obj.godPackChance <= 1
          ? obj.godPackChance
          : undefined,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    };
  }
  return result;
}

function sanitizeActiveBox(
  raw: unknown,
  isKnownVariant?: (cardId: string, variant: CardVariant) => boolean
): ActiveBoxSession | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.boxId !== 'string' ||
    typeof obj.productId !== 'string' ||
    typeof obj.packId !== 'string' ||
    typeof obj.setId !== 'string' ||
    !VALID_LANGUAGES.has(obj.language as Language) ||
    typeof obj.label !== 'string' ||
    (obj.mode !== 'standard' && obj.mode !== 'custom') ||
    typeof obj.totalPacks !== 'number' ||
    !Array.isArray(obj.remainingPacks)
  ) {
    return null;
  }

  const remainingPacks: SerializedBoxPack[] = [];
  for (const rawPack of obj.remainingPacks) {
    if (!rawPack || typeof rawPack !== 'object' || Array.isArray(rawPack)) continue;
    const p = rawPack as Record<string, unknown>;
    if (!Array.isArray(p.cards)) continue;
    const cards = [];
    let allValid = true;
    for (const rawCard of p.cards) {
      if (!rawCard || typeof rawCard !== 'object' || Array.isArray(rawCard)) {
        allValid = false;
        break;
      }
      const c = rawCard as Record<string, unknown>;
      const cardId = typeof c.cardId === 'string' ? c.cardId : '';
      const variant = typeof c.variant === 'string' ? (c.variant as CardVariant) : null;
      if (
        !cardId ||
        !variant ||
        !VALID_VARIANTS.has(variant) ||
        (isKnownVariant && !isKnownVariant(cardId, variant))
      ) {
        allValid = false;
        break;
      }
      cards.push({
        slotId: typeof c.slotId === 'string' ? c.slotId : '',
        position: typeof c.position === 'number' ? c.position : cards.length,
        cardId,
        variant,
        isFallback: Boolean(c.isFallback),
        isDedupeRelaxed: Boolean(c.isDedupeRelaxed),
      });
    }
    if (allValid && cards.length > 0) {
      remainingPacks.push({
        isGodPack: Boolean(p.isGodPack),
        cards,
      });
    }
  }

  if (remainingPacks.length === 0) return null;

  const openedPulls: PulledCardRef[] = [];
  if (Array.isArray(obj.openedPulls)) {
    for (const rp of obj.openedPulls) {
      if (!rp || typeof rp !== 'object' || Array.isArray(rp)) continue;
      const r = rp as Record<string, unknown>;
      const cardId = typeof r.cardId === 'string' ? r.cardId : '';
      const variant = typeof r.variant === 'string' ? (r.variant as CardVariant) : null;
      if (!cardId || !variant || !VALID_VARIANTS.has(variant)) continue;
      if (isKnownVariant && !isKnownVariant(cardId, variant)) continue;
      openedPulls.push({ cardId, variant, isNew: Boolean(r.isNew) });
    }
  }

  return {
    boxId: obj.boxId,
    productId: obj.productId,
    packId: obj.packId,
    setId: obj.setId,
    language: obj.language as Language,
    label: obj.label,
    mode: obj.mode,
    useBoxGuarantees: Boolean(obj.useBoxGuarantees),
    totalPacks: Math.max(remainingPacks.length, Math.floor(obj.totalPacks)),
    openedCount: typeof obj.openedCount === 'number' && obj.openedCount >= 0 ? Math.floor(obj.openedCount) : 0,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    remainingPacks,
    openedPulls,
  };
}

export function loadAppState(storage: Storage | undefined = getSafeLocalStorage()): AppStorageState {
  if (!storage) return createEmptyState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<AppStorageState>;
    if (!parsed || typeof parsed !== 'object') {
      return createEmptyState();
    }
    const defaults = getDefaultSettings();
    const settings: UserSettings = {
      reduceMotion:
        typeof parsed.settings?.reduceMotion === 'boolean'
          ? parsed.settings.reduceMotion
          : defaults.reduceMotion,
      preferredLanguage:
        parsed.settings?.preferredLanguage && VALID_LANGUAGES.has(parsed.settings.preferredLanguage)
          ? parsed.settings.preferredLanguage
          : defaults.preferredLanguage,
      dailyPackLimit: sanitizeDailyLimit(parsed.settings?.dailyPackLimit),
    };
    const collection =
      parsed.collection && typeof parsed.collection === 'object' ? parsed.collection : {};
    const history = Array.isArray(parsed.history)
      ? parsed.history.slice(0, MAX_HISTORY_RECORDS)
      : [];
    const completedBoxes =
      typeof parsed.completedBoxes === 'number' && Number.isInteger(parsed.completedBoxes) && parsed.completedBoxes >= 0
        ? parsed.completedBoxes
        : 0;
    const activeBox = sanitizeActiveBox(parsed.activeBox);
    const customRules = sanitizeCustomRules(parsed.customRules);

    return { collection, history, settings, completedBoxes, activeBox, customRules };
  } catch {
    return createEmptyState();
  }
}

export function saveAppState(
  state: AppStorageState,
  storage: Storage | undefined = getSafeLocalStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetAppState(
  keepSettings?: UserSettings,
  storage: Storage | undefined = getSafeLocalStorage()
): AppStorageState {
  const next = createEmptyState(keepSettings);
  saveAppState(next, storage);
  return next;
}

export function updateUserSettings(
  state: AppStorageState,
  patch: Partial<UserSettings>,
  storage: Storage | undefined = getSafeLocalStorage()
): AppStorageState {
  const next: AppStorageState = {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
      dailyPackLimit:
        patch.dailyPackLimit !== undefined
          ? sanitizeDailyLimit(patch.dailyPackLimit)
          : state.settings.dailyPackLimit ?? null,
    },
  };
  saveAppState(next, storage);
  return next;
}

export function saveCustomRule(
  state: AppStorageState,
  packId: string,
  config: CustomPackRuleConfig,
  storage: Storage | undefined = getSafeLocalStorage()
): AppStorageState {
  const next: AppStorageState = {
    ...state,
    customRules: {
      ...state.customRules,
      [packId]: config,
    },
  };
  saveAppState(next, storage);
  return next;
}

export function deleteCustomRule(
  state: AppStorageState,
  packId: string,
  storage: Storage | undefined = getSafeLocalStorage()
): AppStorageState {
  const nextCustomRules = { ...state.customRules };
  delete nextCustomRules[packId];
  const next: AppStorageState = {
    ...state,
    customRules: nextCustomRules,
  };
  saveAppState(next, storage);
  return next;
}

function getSafeLocalStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface RecordOpeningResult {
  nextState: AppStorageState;
  record: OpeningRecord;
  newCount: number;
  duplicateCount: number;
}

export interface RecordMultipleOpeningsResult {
  nextState: AppStorageState;
  records: OpeningRecord[];
  totalNewCount: number;
  totalDuplicateCount: number;
}

export function recordPackOpening(
  state: AppStorageState,
  params: {
    pack: GeneratedPack;
    productId: string;
    timestamp?: string;
    openingId?: string;
  },
  storage: Storage | undefined = getSafeLocalStorage()
): RecordOpeningResult {
  const multi = recordMultiplePackOpenings(
    state,
    {
      packs: [params.pack],
      productId: params.productId,
      timestamp: params.timestamp,
      openingIds: params.openingId ? [params.openingId] : undefined,
    },
    storage
  );
  return {
    nextState: multi.nextState,
    record: multi.records[0],
    newCount: multi.totalNewCount,
    duplicateCount: multi.totalDuplicateCount,
  };
}

export function recordMultiplePackOpenings(
  state: AppStorageState,
  params: {
    packs: readonly GeneratedPack[];
    productId: string;
    timestamp?: string;
    openingIds?: readonly string[];
  },
  storage: Storage | undefined = getSafeLocalStorage()
): RecordMultipleOpeningsResult {
  const timestamp = params.timestamp ?? new Date().toISOString();
  const nextCollection: Record<string, CollectionEntry> = { ...state.collection };
  const createdRecords: OpeningRecord[] = [];
  let totalNewCount = 0;
  let totalDuplicateCount = 0;

  for (let pIdx = 0; pIdx < params.packs.length; pIdx++) {
    const pack = params.packs[pIdx];
    const pulls: PulledCardRef[] = [];

    for (const item of pack.cards) {
      const key = makeCollectionKey(item.card.cardId, item.variant);
      const existing = nextCollection[key];
      const isNew = !existing;
      if (isNew) {
        totalNewCount += 1;
        nextCollection[key] = {
          cardId: item.card.cardId,
          variant: item.variant,
          quantity: 1,
          firstObtainedAt: timestamp,
        };
      } else {
        totalDuplicateCount += 1;
        nextCollection[key] = {
          ...existing,
          quantity: existing.quantity + 1,
        };
      }
      pulls.push({
        cardId: item.card.cardId,
        variant: item.variant,
        isNew,
      });
    }

    createdRecords.push({
      openingId: params.openingIds?.[pIdx] ?? generateId('open'),
      timestamp,
      language: pack.language,
      setId: pack.setId,
      productId: params.productId,
      mode: pack.mode,
      isGodPack: pack.isGodPack,
      pulls,
    });
  }

  // Newest record goes to index 0
  const nextHistory = [...[...createdRecords].reverse(), ...state.history].slice(
    0,
    MAX_HISTORY_RECORDS
  );
  const nextState: AppStorageState = {
    ...state,
    collection: nextCollection,
    history: nextHistory,
  };

  saveAppState(nextState, storage);
  return {
    nextState,
    records: createdRecords,
    totalNewCount,
    totalDuplicateCount,
  };
}

export function serializeBoxPack(pack: GeneratedPack): SerializedBoxPack {
  return {
    isGodPack: pack.isGodPack,
    cards: pack.cards.map((item) => ({
      slotId: item.slotId,
      position: item.position,
      cardId: item.card.cardId,
      variant: item.variant,
      isFallback: item.isFallback,
      isDedupeRelaxed: item.isDedupeRelaxed,
    })),
  };
}

export function rehydrateBoxPack(
  serialized: SerializedBoxPack,
  packDef: PackDefinition,
  packRuleId: string,
  mode: 'standard' | 'custom',
  lookupCard: (cardId: string) => Card | undefined
): GeneratedPack | null {
  const cards: GeneratedPackCard[] = [];
  for (const c of serialized.cards) {
    const card = lookupCard(c.cardId);
    if (!card) return null;
    cards.push({
      slotId: c.slotId,
      position: c.position,
      card,
      variant: c.variant,
      isFallback: c.isFallback,
      isDedupeRelaxed: c.isDedupeRelaxed,
    });
  }
  return {
    packId: packDef.packId,
    packRuleId,
    setId: packDef.setId,
    language: packDef.language,
    mode,
    isGodPack: serialized.isGodPack,
    cards,
  };
}

export function startBoxSession(
  state: AppStorageState,
  params: {
    container: ProductContainer;
    packDef: PackDefinition;
    mode: 'standard' | 'custom';
    useBoxGuarantees: boolean;
    packs: readonly GeneratedPack[];
    timestamp?: string;
    boxId?: string;
  },
  storage: Storage | undefined = getSafeLocalStorage()
): { nextState: AppStorageState; session: ActiveBoxSession } {
  const session: ActiveBoxSession = {
    boxId: params.boxId ?? generateId('box'),
    productId: params.container.productId,
    packId: params.packDef.packId,
    setId: params.packDef.setId,
    language: params.packDef.language,
    label: params.container.label,
    mode: params.mode,
    useBoxGuarantees: params.useBoxGuarantees,
    totalPacks: params.packs.length,
    openedCount: 0,
    createdAt: params.timestamp ?? new Date().toISOString(),
    remainingPacks: params.packs.map(serializeBoxPack),
    openedPulls: [],
  };
  const nextState: AppStorageState = {
    ...state,
    activeBox: session,
  };
  saveAppState(nextState, storage);
  return { nextState, session };
}

export interface ConsumeBoxPacksResult {
  nextState: AppStorageState;
  openedPacks: GeneratedPack[];
  records: OpeningRecord[];
  totalNewCount: number;
  totalDuplicateCount: number;
  boxCompleted: boolean;
}

export function consumeBoxPacks(
  state: AppStorageState,
  count: number,
  packDef: PackDefinition,
  lookupCard: (cardId: string) => Card | undefined,
  timestamp?: string,
  storage: Storage | undefined = getSafeLocalStorage()
): ConsumeBoxPacksResult | null {
  const box = state.activeBox;
  if (!box || box.remainingPacks.length === 0 || count < 1) return null;

  const actualCount = Math.min(count, box.remainingPacks.length);
  const toOpenSerialized = box.remainingPacks.slice(0, actualCount);
  const remainingAfter = box.remainingPacks.slice(actualCount);

  const openedPacks: GeneratedPack[] = [];
  for (const sp of toOpenSerialized) {
    const pack = rehydrateBoxPack(sp, packDef, packDef.defaultRuleId, box.mode, lookupCard);
    if (!pack) return null;
    openedPacks.push(pack);
  }

  const batchResult = recordMultiplePackOpenings(
    state,
    {
      packs: openedPacks,
      productId: box.productId,
      timestamp,
    },
    undefined
  );

  const newlyOpenedPulls = batchResult.records.flatMap((r) => r.pulls);
  const boxCompleted = remainingAfter.length === 0;
  const nextActiveBox: ActiveBoxSession | null = boxCompleted
    ? null
    : {
        ...box,
        openedCount: box.openedCount + actualCount,
        remainingPacks: remainingAfter,
        openedPulls: [...box.openedPulls, ...newlyOpenedPulls],
      };

  const nextState: AppStorageState = {
    ...batchResult.nextState,
    completedBoxes: boxCompleted ? state.completedBoxes + 1 : state.completedBoxes,
    activeBox: nextActiveBox,
  };

  saveAppState(nextState, storage);
  return {
    nextState,
    openedPacks,
    records: batchResult.records,
    totalNewCount: batchResult.totalNewCount,
    totalDuplicateCount: batchResult.totalDuplicateCount,
    boxCompleted,
  };
}

export function abandonActiveBox(
  state: AppStorageState,
  storage: Storage | undefined = getSafeLocalStorage()
): AppStorageState {
  const nextState: AppStorageState = {
    ...state,
    activeBox: null,
  };
  saveAppState(nextState, storage);
  return nextState;
}

export function createBackupPayload(
  state: AppStorageState,
  exportedAt = new Date().toISOString()
): BackupPayload {
  return {
    schemaVersion: 1,
    exportedAt,
    collection: state.collection,
    history: state.history.slice(0, MAX_HISTORY_RECORDS),
    settings: state.settings,
    completedBoxes: state.completedBoxes,
    activeBox: state.activeBox,
    customRules: state.customRules,
  };
}

export function serializeBackup(
  state: AppStorageState,
  exportedAt?: string
): string {
  return `${JSON.stringify(createBackupPayload(state, exportedAt), null, 2)}\n`;
}

export interface BackupImportStats {
  importedCollectionEntries: number;
  importedHistoryRecords: number;
  skippedCollectionEntries: number;
  skippedHistoryPulls: number;
  exportedAt: string;
}

export type BackupImportValidationResult =
  | { ok: true; sanitizedState: AppStorageState; stats: BackupImportStats }
  | { ok: false; error: string };

export function validateAndPrepareBackupImport(
  jsonText: string,
  isKnownVariant: (cardId: string, variant: CardVariant) => boolean
): BackupImportValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid backup file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported schemaVersion "${String(obj.schemaVersion)}". Expected schemaVersion: 1.`,
    };
  }

  if (!obj.collection || typeof obj.collection !== 'object' || Array.isArray(obj.collection)) {
    return { ok: false, error: 'Backup is missing a valid "collection" object.' };
  }

  if (!Array.isArray(obj.history)) {
    return { ok: false, error: 'Backup is missing a valid "history" array.' };
  }

  if (!obj.settings || typeof obj.settings !== 'object' || Array.isArray(obj.settings)) {
    return { ok: false, error: 'Backup is missing a valid "settings" object.' };
  }

  const defaults = getDefaultSettings();
  const rawSettings = obj.settings as Record<string, unknown>;
  const settings: UserSettings = {
    reduceMotion:
      typeof rawSettings.reduceMotion === 'boolean'
        ? rawSettings.reduceMotion
        : defaults.reduceMotion,
    preferredLanguage:
      typeof rawSettings.preferredLanguage === 'string' &&
      VALID_LANGUAGES.has(rawSettings.preferredLanguage as Language)
        ? (rawSettings.preferredLanguage as Language)
        : defaults.preferredLanguage,
    dailyPackLimit: sanitizeDailyLimit(rawSettings.dailyPackLimit),
  };

  const sanitizedCollection: Record<string, CollectionEntry> = {};
  let skippedCollectionEntries = 0;

  for (const [, rawEntry] of Object.entries(obj.collection as Record<string, unknown>)) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      skippedCollectionEntries++;
      continue;
    }
    const e = rawEntry as Record<string, unknown>;
    const cardId = typeof e.cardId === 'string' ? e.cardId : '';
    const variant = typeof e.variant === 'string' ? (e.variant as CardVariant) : null;
    const quantity = typeof e.quantity === 'number' && Number.isInteger(e.quantity) ? e.quantity : 0;
    const firstObtainedAt =
      typeof e.firstObtainedAt === 'string' && e.firstObtainedAt
        ? e.firstObtainedAt
        : new Date().toISOString();

    if (
      !cardId ||
      !variant ||
      !VALID_VARIANTS.has(variant) ||
      quantity < 1 ||
      !isKnownVariant(cardId, variant)
    ) {
      skippedCollectionEntries++;
      continue;
    }

    const canonicalKey = makeCollectionKey(cardId, variant);
    sanitizedCollection[canonicalKey] = {
      cardId,
      variant,
      quantity,
      firstObtainedAt,
    };
  }

  const sanitizedHistory: OpeningRecord[] = [];
  let skippedHistoryPulls = 0;

  for (const rawRec of obj.history.slice(0, MAX_HISTORY_RECORDS)) {
    if (!rawRec || typeof rawRec !== 'object' || Array.isArray(rawRec)) continue;
    const r = rawRec as Record<string, unknown>;
    if (
      typeof r.openingId !== 'string' ||
      typeof r.timestamp !== 'string' ||
      typeof r.setId !== 'string' ||
      typeof r.productId !== 'string' ||
      !VALID_LANGUAGES.has(r.language as Language) ||
      (r.mode !== 'standard' && r.mode !== 'custom') ||
      !Array.isArray(r.pulls)
    ) {
      continue;
    }

    const validPulls: PulledCardRef[] = [];
    for (const rawPull of r.pulls) {
      if (!rawPull || typeof rawPull !== 'object' || Array.isArray(rawPull)) {
        skippedHistoryPulls++;
        continue;
      }
      const p = rawPull as Record<string, unknown>;
      const cardId = typeof p.cardId === 'string' ? p.cardId : '';
      const variant = typeof p.variant === 'string' ? (p.variant as CardVariant) : null;
      if (!cardId || !variant || !VALID_VARIANTS.has(variant) || !isKnownVariant(cardId, variant)) {
        skippedHistoryPulls++;
        continue;
      }
      validPulls.push({
        cardId,
        variant,
        isNew: Boolean(p.isNew),
      });
    }

    sanitizedHistory.push({
      openingId: r.openingId,
      timestamp: r.timestamp,
      language: r.language as Language,
      setId: r.setId,
      productId: r.productId,
      mode: r.mode,
      isGodPack: Boolean(r.isGodPack),
      pulls: validPulls,
    });
  }

  const completedBoxes =
    typeof obj.completedBoxes === 'number' && Number.isInteger(obj.completedBoxes) && obj.completedBoxes >= 0
      ? obj.completedBoxes
      : 0;
  const activeBox = sanitizeActiveBox(obj.activeBox, isKnownVariant);
  const customRules = sanitizeCustomRules(obj.customRules);

  return {
    ok: true,
    sanitizedState: {
      collection: sanitizedCollection,
      history: sanitizedHistory,
      settings,
      completedBoxes,
      activeBox,
      customRules,
    },
    stats: {
      importedCollectionEntries: Object.keys(sanitizedCollection).length,
      importedHistoryRecords: sanitizedHistory.length,
      skippedCollectionEntries,
      skippedHistoryPulls,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : 'unknown',
    },
  };
}
