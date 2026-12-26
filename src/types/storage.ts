import type { CardVariant, Language } from './card.ts';

export interface CollectionEntry {
  cardId: string;
  variant: CardVariant;
  quantity: number;
  firstObtainedAt: string;
}

export interface PulledCardRef {
  cardId: string;
  variant: CardVariant;
  isNew: boolean;
}

export interface OpeningRecord {
  openingId: string;
  timestamp: string;
  language: Language;
  setId: string;
  productId: string;
  mode: 'standard' | 'custom';
  isGodPack: boolean;
  pulls: PulledCardRef[];
}

export interface UserSettings {
  reduceMotion: boolean;
  preferredLanguage: Language;
  dailyPackLimit?: number | null;
}

export interface CustomPackRuleConfig {
  packId: string;
  slotWeights: Record<string, number[]>;
  allowDedupeRelaxation?: boolean;
  godPackChance?: number;
  updatedAt: string;
}

export interface SerializedBoxPackCard {
  slotId: string;
  position: number;
  cardId: string;
  variant: CardVariant;
  isFallback: boolean;
  isDedupeRelaxed: boolean;
}

export interface SerializedBoxPack {
  isGodPack: boolean;
  cards: SerializedBoxPackCard[];
}

export interface ActiveBoxSession {
  boxId: string;
  productId: string;
  packId: string;
  setId: string;
  language: Language;
  label: string;
  mode: 'standard' | 'custom';
  useBoxGuarantees: boolean;
  totalPacks: number;
  openedCount: number;
  createdAt: string;
  remainingPacks: SerializedBoxPack[];
  openedPulls: PulledCardRef[];
}

export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  collection: Record<string, CollectionEntry>;
  history: OpeningRecord[];
  settings: UserSettings;
  completedBoxes?: number;
  activeBox?: ActiveBoxSession | null;
  customRules?: Record<string, CustomPackRuleConfig>;
}
