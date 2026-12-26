import type {
  CardVariant,
  NormalizedRarity,
  RawVariantDetailed,
  SetVariantPolicy,
  VariantMatcher,
} from '../types/card.ts';

export const CANONICAL_VARIANT_ORDER: readonly CardVariant[] = [
  'normal',
  'holo',
  'reverse',
  'reverse_pokeball',
  'reverse_masterball',
];

export const VARIANT_LABELS: Record<CardVariant, { short: string; label: string }> = {
  normal: { short: 'Normal', label: 'Normal' },
  holo: { short: 'Holo', label: 'Holo' },
  reverse: { short: 'Reverse', label: 'Reverse Holo' },
  reverse_pokeball: { short: 'Poké Ball', label: 'Poké Ball Mirror' },
  reverse_masterball: { short: 'Master Ball', label: 'Master Ball Mirror' },
};

export const SET_VARIANT_POLICIES: Record<string, SetVariantPolicy> = {
  'ja-sv9': {
    setId: 'ja-sv9',
    allowedPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U'],
        },
        mapTo: 'normal',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['R', 'RR', 'AR', 'SR', 'SAR', 'UR'],
        },
        mapTo: 'holo',
      },
    ],
    ignoredNonPackVariants: [],
  },
  'ja-sv2a': {
    setId: 'ja-sv2a',
    allowedPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U'],
        },
        mapTo: 'normal',
      },
      {
        match: {
          type: 'reverse',
          foil: 'pokeball',
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U', 'R'],
        },
        mapTo: 'reverse_pokeball',
      },
      {
        match: {
          type: 'reverse',
          foil: 'masterball',
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U', 'R'],
        },
        mapTo: 'reverse_masterball',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['R', 'RR', 'AR', 'SR', 'SAR', 'UR'],
        },
        mapTo: 'holo',
      },
    ],
    ignoredNonPackVariants: [],
  },
  'en-sv08': {
    setId: 'en-sv08',
    allowedPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U'],
        },
        mapTo: 'normal',
      },
      {
        match: {
          type: 'reverse',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U', 'R'],
        },
        mapTo: 'reverse',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['R', 'RR', 'ACE', 'AR', 'SR', 'SAR'],
        },
        mapTo: 'holo',
      },
      {
        match: {
          type: 'holo',
          foil: 'gold',
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['UR'],
        },
        mapTo: 'holo',
      },
    ],
    ignoredNonPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['R'],
        },
        reason: 'Preconstructed deck non-holo Rare (not pullable in booster packs)',
      },
      {
        match: {
          type: 'holo',
          foil: 'cosmos',
          size: 'standard',
          hasStamp: '*',
        },
        reason: 'Blister/collection box cosmos foil promo',
      },
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: true,
        },
        reason: 'Stamped promotional variant',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: true,
        },
        reason: 'Stamped promotional holo variant',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'jumbo',
          hasStamp: '*',
        },
        reason: 'Oversized jumbo promotional card',
      },
    ],
  },
  'en-sv03.5': {
    setId: 'en-sv03.5',
    allowedPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U'],
        },
        mapTo: 'normal',
      },
      {
        match: {
          type: 'reverse',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U', 'R'],
        },
        mapTo: 'reverse',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['R', 'RR', 'AR', 'SR', 'SAR', 'UR'],
        },
        mapTo: 'holo',
      },
      {
        match: {
          type: 'holo',
          foil: 'gold',
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['UR'],
        },
        mapTo: 'holo',
      },
    ],
    ignoredNonPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: true,
        },
        reason: 'Stamped promotional variant',
      },
      {
        match: {
          type: 'reverse',
          foil: null,
          size: 'standard',
          hasStamp: true,
        },
        reason: 'Retailer-stamped reverse promo',
      },
      {
        match: {
          type: 'reverse',
          foil: 'cosmos',
          size: 'standard',
          hasStamp: '*',
        },
        reason: 'Collection box cosmos reverse promo',
      },
      {
        match: {
          type: 'holo',
          foil: 'cosmos',
          size: 'standard',
          hasStamp: '*',
        },
        reason: 'Collection box cosmos holo promo',
      },
      {
        match: {
          type: 'holo',
          foil: 'galaxy',
          size: 'standard',
          hasStamp: '*',
        },
        reason: 'Special collection galaxy foil promo',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'jumbo',
          hasStamp: '*',
        },
        reason: 'Oversized jumbo box promo',
      },
      {
        match: {
          type: 'holo',
          foil: 'gold',
          size: 'jumbo',
          hasStamp: '*',
        },
        reason: 'Oversized jumbo gold promo',
      },
      {
        match: {
          type: 'metal',
          foil: 'gold',
          size: '*',
          hasStamp: '*',
        },
        reason: 'Ultra-Premium Collection metal card',
      },
    ],
  },
  'en-sv08.5': {
    setId: 'en-sv08.5',
    allowedPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U'],
        },
        mapTo: 'normal',
      },
      {
        match: {
          type: 'reverse',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U', 'R'],
        },
        mapTo: 'reverse',
      },
      {
        match: {
          type: 'reverse',
          foil: 'pokeball',
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U', 'R'],
        },
        mapTo: 'reverse_pokeball',
      },
      {
        match: {
          type: 'reverse',
          foil: 'masterball',
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U', 'R'],
        },
        mapTo: 'reverse_masterball',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['R', 'RR', 'ACE', 'SR', 'SAR'],
        },
        mapTo: 'holo',
      },
      {
        match: {
          type: 'holo',
          foil: 'gold',
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['UR'],
        },
        mapTo: 'holo',
      },
    ],
    ignoredNonPackVariants: [
      {
        match: {
          type: 'holo',
          foil: 'cosmos',
          size: 'standard',
          hasStamp: '*',
        },
        reason: 'Blister/collection box cosmos holo promo',
      },
      {
        match: {
          type: 'reverse',
          foil: 'cosmos',
          size: 'standard',
          hasStamp: '*',
        },
        reason: 'Collection box cosmos reverse promo',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: true,
        },
        reason: 'Stamped promotional holo variant',
      },
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: true,
        },
        reason: 'Stamped promotional non-holo variant',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'jumbo',
          hasStamp: '*',
        },
        reason: 'Oversized jumbo holo promo',
      },
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'jumbo',
          hasStamp: '*',
        },
        reason: 'Oversized jumbo non-holo promo',
      },
    ],
  },
  'ja-sv9a': {
    setId: 'ja-sv9a',
    allowedPackVariants: [
      {
        match: {
          type: 'normal',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['C', 'U'],
        },
        mapTo: 'normal',
      },
      {
        match: {
          type: 'holo',
          foil: null,
          size: 'standard',
          hasStamp: false,
          allowedRarities: ['R', 'RR', 'AR', 'SR', 'SAR', 'UR'],
        },
        mapTo: 'holo',
      },
    ],
    ignoredNonPackVariants: [],
  },
};

export function matchesVariant(
  vd: RawVariantDetailed,
  cardRarity: NormalizedRarity,
  matcher: VariantMatcher
): boolean {
  if (vd.subtype) {
    return false;
  }

  const actualType = vd.type ?? null;
  if (actualType !== matcher.type) {
    return false;
  }

  const actualFoil = vd.foil ?? null;
  if (actualFoil !== matcher.foil) {
    return false;
  }

  const actualSize = vd.size ?? 'standard';
  const expectedSize = matcher.size ?? 'standard';
  if (expectedSize !== '*' && actualSize !== expectedSize) {
    return false;
  }

  const actualStamp = Array.isArray(vd.stamp) ? vd.stamp.length > 0 : Boolean(vd.stamp);
  const expectedStamp = matcher.hasStamp ?? false;
  if (expectedStamp !== '*' && actualStamp !== expectedStamp) {
    return false;
  }

  if (matcher.allowedRarities && !matcher.allowedRarities.includes(cardRarity)) {
    return false;
  }

  return true;
}

export interface VariantResolutionResult {
  allowedVariants: CardVariant[];
  matchedAllowed: number;
  matchedIgnored: Array<{ reason: string; raw: RawVariantDetailed }>;
  unknown: RawVariantDetailed[];
}

export function resolveCardVariants(
  setId: string,
  cardRarity: NormalizedRarity,
  variantsDetailed: RawVariantDetailed[]
): VariantResolutionResult {
  const policy = SET_VARIANT_POLICIES[setId];
  if (!policy) {
    throw new Error(`No SetVariantPolicy configured for setId "${setId}"`);
  }

  const allowedSet = new Set<CardVariant>();
  let matchedAllowed = 0;
  const matchedIgnored: Array<{ reason: string; raw: RawVariantDetailed }> = [];
  const unknown: RawVariantDetailed[] = [];

  for (const vd of variantsDetailed) {
    const allowedRule = policy.allowedPackVariants.find((rule) =>
      matchesVariant(vd, cardRarity, rule.match)
    );
    if (allowedRule) {
      allowedSet.add(allowedRule.mapTo);
      matchedAllowed += 1;
      continue;
    }

    const ignoredRule = policy.ignoredNonPackVariants.find((rule) =>
      matchesVariant(vd, cardRarity, rule.match)
    );
    if (ignoredRule) {
      matchedIgnored.push({ reason: ignoredRule.reason, raw: vd });
      continue;
    }

    unknown.push(vd);
  }

  const allowedVariants = CANONICAL_VARIANT_ORDER.filter((v) => allowedSet.has(v));
  return {
    allowedVariants,
    matchedAllowed,
    matchedIgnored,
    unknown,
  };
}
