export type Language = 'ja' | 'en';

export type NormalizedRarity =
  | 'C'
  | 'U'
  | 'R'
  | 'RR'
  | 'ACE'
  | 'AR'
  | 'SR'
  | 'SAR'
  | 'UR';

export type CardVariant =
  | 'normal'
  | 'holo'
  | 'reverse'
  | 'reverse_pokeball'
  | 'reverse_masterball';

export type CardCategory = 'Pokemon' | 'Trainer' | 'Energy';

export interface Card {
  cardId: string;
  sourceCardId: string;
  setId: string;
  language: Language;
  localId: string;
  name: string;
  category: CardCategory;
  rawRarity: string;
  rarity: NormalizedRarity;
  availableVariants: CardVariant[];
  imageBaseUrl: string;
  highImageExt?: 'webp' | 'png';
  lowImageExt?: 'webp' | 'png';
}

export interface RawVariantDetailed {
  type?: string | null;
  foil?: string | null;
  size?: string | null;
  stamp?: string[] | string | null;
  subtype?: string | null;
}

export interface VariantMatcher {
  type: string;
  foil: string | null;
  size?: 'standard' | 'jumbo' | '*';
  hasStamp?: boolean | '*';
  allowedRarities?: NormalizedRarity[];
}

export interface SetVariantPolicy {
  setId: string;
  allowedPackVariants: Array<{ match: VariantMatcher; mapTo: CardVariant }>;
  ignoredNonPackVariants: Array<{ match: VariantMatcher; reason: string }>;
}
