import type { Card, CardVariant, Language, NormalizedRarity } from './card.ts';

export interface SetConfig {
  setId: string;
  sourceSetId: string;
  language: Language;
  name: string;
  officialName: string;
  releaseDate: string;
  officialCount: number;
  totalCount: number;
  dataSource: 'tcgdex';
  verifiedAt: string;
  specSourceUrl: string;
  logoUrl?: string | null;
  symbolUrl?: string | null;
}

export type PackType = 'standard-booster' | 'enhanced-booster' | 'special-set';

export interface PackDefinition {
  packId: string;
  setId: string;
  language: Language;
  packType: PackType;
  gameCardsPerPack: number;
  energyCardsPerPack: number;
  codeCardsPerPack: number;
  simulateEnergySlot: boolean;
  defaultRuleId: string;
}

export type ContainerType = 'single-pack' | 'booster-box' | 'booster-bundle';

export interface BoxGuaranteeRule {
  slotId: string;
  guaranteedCountPerBox: number;
  outcomes: SlotOutcome[];
  nonHitFallbackOutcomes: SlotOutcome[];
}

export interface ProductContainer {
  productId: string;
  packId: string;
  containerType: ContainerType;
  packsPerContainer: number;
  label: string;
  virtualPrice?: { amount: number; currency: 'JPY' | 'USD' };
  boxGuarantees?: {
    source: 'community-estimate';
    notes: string;
    reservations: BoxGuaranteeRule[];
  };
}

export type DedupeScope = 'card-id' | 'card-and-variant' | 'none';

export interface SlotOutcome {
  rarity: NormalizedRarity;
  variant: CardVariant;
  weight: number;
}

export interface SlotRule {
  slotId: string;
  count: number;
  dedupeScope: DedupeScope;
  outcomes: SlotOutcome[];
  fallbackOutcomes?: SlotOutcome[];
  allowDedupeRelaxation?: boolean;
}

export interface PackRule {
  packRuleId: string;
  packId: string;
  mode: 'standard' | 'custom';
  gameCardsPerPack: number;
  specSource: 'official-catalog' | 'community-verified';
  oddsSource: 'community-estimate' | 'custom' | 'placeholder';
  oddsMeta: {
    sampleSize?: number;
    referenceUrl?: string;
    updatedAt: string;
    notes: string;
  };
  slots: SlotRule[];
  godPack?: {
    chance: number;
    slots: SlotRule[];
  };
}

export interface GeneratedPackCard {
  slotId: string;
  position: number;
  card: Card;
  variant: CardVariant;
  isFallback: boolean;
  isDedupeRelaxed: boolean;
}

export interface GeneratedPack {
  packId: string;
  packRuleId: string;
  setId: string;
  language: Language;
  mode: 'standard' | 'custom';
  isGodPack: boolean;
  cards: GeneratedPackCard[];
}

export type PackErrorCode =
  | 'INVALID_RULE_CONFIG'
  | 'POOL_EXHAUSTED'
  | 'RELAXATION_FORBIDDEN_IN_STANDARD';

export interface PackGenerationError {
  code: PackErrorCode;
  slotId?: string;
  rarity?: NormalizedRarity;
  variant?: CardVariant;
  message: string;
}

export type PackGenerationResult =
  | { ok: true; pack: GeneratedPack; warnings: string[] }
  | { ok: false; error: PackGenerationError };

export type BoxGenerationResult =
  | { ok: true; packs: GeneratedPack[]; warnings: string[] }
  | { ok: false; error: PackGenerationError };
