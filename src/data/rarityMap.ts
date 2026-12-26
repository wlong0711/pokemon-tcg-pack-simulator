import type { NormalizedRarity } from '../types/card.ts';

export const CANONICAL_RARITY_ORDER: readonly NormalizedRarity[] = [
  'C',
  'U',
  'R',
  'RR',
  'ACE',
  'AR',
  'SR',
  'SAR',
  'UR',
];

export const RARITY_LABELS: Record<
  NormalizedRarity,
  { short: string; en: string; ja: string }
> = {
  C: { short: 'C', en: 'Common', ja: 'C' },
  U: { short: 'U', en: 'Uncommon', ja: 'U' },
  R: { short: 'R', en: 'Rare', ja: 'R' },
  RR: { short: 'RR', en: 'Double Rare', ja: 'RR' },
  ACE: { short: 'ACE', en: 'ACE SPEC Rare', ja: 'ACE' },
  AR: { short: 'AR', en: 'Illustration Rare', ja: 'AR' },
  SR: { short: 'SR', en: 'Ultra Rare', ja: 'SR' },
  SAR: { short: 'SAR', en: 'Special Illustration Rare', ja: 'SAR' },
  UR: { short: 'UR', en: 'Hyper Rare / Gold', ja: 'UR' },
};

const RAW_RARITY_MAP: Record<string, NormalizedRarity> = {
  common: 'C',
  uncommon: 'U',
  rare: 'R',
  'double rare': 'RR',
  'ace spec rare': 'ACE',
  'illustration rare': 'AR',
  'ultra rare': 'SR',
  'special illustration rare': 'SAR',
  'hyper rare': 'UR',
  'mega hyper rare': 'UR',
  'secret rare': 'UR',
};

export function normalizeRarity(rawRarity: string): NormalizedRarity {
  if (typeof rawRarity !== 'string') {
    throw new Error(`Invalid rawRarity (expected string, got ${typeof rawRarity})`);
  }
  const key = rawRarity.trim().toLowerCase();
  if (!key || key === 'none') {
    throw new Error(`Unmapped or missing rawRarity: "${rawRarity}"`);
  }
  const mapped = RAW_RARITY_MAP[key];
  if (!mapped) {
    throw new Error(`Unknown rawRarity "${rawRarity}" — update src/data/rarityMap.ts`);
  }
  return mapped;
}
