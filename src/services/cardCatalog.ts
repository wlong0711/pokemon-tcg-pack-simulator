import type { Card, CardVariant, Language } from '../types/card.ts';
import type {
  PackDefinition,
  PackRule,
  ProductContainer,
  SetConfig,
} from '../types/product.ts';
import { buildCardPool, type CardPoolIndex } from '../engine/packSimulator.ts';

import setsJson from '../data/sets.json';
import packsJson from '../data/packs.json';
import productsJson from '../data/products.json';

import jaSv9Cards from '../data/cards/ja-sv9.json';
import jaSv9aCards from '../data/cards/ja-sv9a.json';
import jaSv2aCards from '../data/cards/ja-sv2a.json';
import enSv08Cards from '../data/cards/en-sv08.json';
import enSv085Cards from '../data/cards/en-sv08.5.json';
import enSv035Cards from '../data/cards/en-sv03.5.json';

import jaSv9Rule from '../data/packRules/ja-sv9-standard.json';
import jaSv9aRule from '../data/packRules/ja-sv9a-standard.json';
import jaSv2aRule from '../data/packRules/ja-sv2a-standard.json';
import enSv08Rule from '../data/packRules/en-sv08-standard.json';
import enSv085Rule from '../data/packRules/en-sv08.5-standard.json';
import enSv035Rule from '../data/packRules/en-sv03.5-standard.json';

export const SETS: readonly SetConfig[] = setsJson as SetConfig[];
export const PACKS: readonly PackDefinition[] = packsJson as PackDefinition[];
export const PRODUCTS: readonly ProductContainer[] = productsJson as ProductContainer[];
export const PACK_RULES: readonly PackRule[] = [
  jaSv9Rule as PackRule,
  jaSv9aRule as PackRule,
  jaSv2aRule as PackRule,
  enSv08Rule as PackRule,
  enSv085Rule as PackRule,
  enSv035Rule as PackRule,
];

const CARDS_BY_SET_MAP: Record<string, readonly Card[]> = {
  'ja-sv9': jaSv9Cards as Card[],
  'ja-sv9a': jaSv9aCards as Card[],
  'ja-sv2a': jaSv2aCards as Card[],
  'en-sv08': enSv08Cards as Card[],
  'en-sv08.5': enSv085Cards as Card[],
  'en-sv03.5': enSv035Cards as Card[],
};

export const ALL_CARDS: readonly Card[] = Object.values(CARDS_BY_SET_MAP).flat();

const setById = new Map<string, SetConfig>(SETS.map((s) => [s.setId, s]));
const packById = new Map<string, PackDefinition>(PACKS.map((p) => [p.packId, p]));
const productById = new Map<string, ProductContainer>(PRODUCTS.map((p) => [p.productId, p]));
const ruleById = new Map<string, PackRule>(PACK_RULES.map((r) => [r.packRuleId, r]));
const cardById = new Map<string, Card>(ALL_CARDS.map((c) => [c.cardId, c]));
const cardBySourceId = new Map<string, Card>(ALL_CARDS.map((c) => [c.sourceCardId, c]));
const poolBySetId = new Map<string, CardPoolIndex>();

for (const [setId, cards] of Object.entries(CARDS_BY_SET_MAP)) {
  poolBySetId.set(setId, buildCardPool(cards));
}

export function getSetsByLanguage(language: Language): SetConfig[] {
  return SETS.filter((s) => s.language === language);
}

export function getSetById(setId: string): SetConfig | undefined {
  return setById.get(setId);
}

export function getPackById(packId: string): PackDefinition | undefined {
  return packById.get(packId);
}

export function getProductById(productId: string): ProductContainer | undefined {
  return productById.get(productId);
}

export function getProductsForPack(packId: string): ProductContainer[] {
  return PRODUCTS.filter((p) => p.packId === packId);
}

export function getSinglePackProducts(): ProductContainer[] {
  return PRODUCTS.filter((p) => p.containerType === 'single-pack');
}

export function getUnitPackVirtualPrice(
  productId: string
): { amount: number; currency: 'JPY' | 'USD' } | undefined {
  const prod = productById.get(productId);
  if (!prod?.virtualPrice) return undefined;
  return {
    amount: prod.virtualPrice.amount / Math.max(1, prod.packsPerContainer),
    currency: prod.virtualPrice.currency,
  };
}

export function getPackRuleById(packRuleId: string): PackRule | undefined {
  return ruleById.get(packRuleId);
}

export function getCardsBySet(setId: string): readonly Card[] {
  return CARDS_BY_SET_MAP[setId] ?? [];
}

export function getCardPoolForSet(setId: string): CardPoolIndex {
  const pool = poolBySetId.get(setId);
  if (!pool) {
    throw new Error(`No card pool loaded for setId "${setId}"`);
  }
  return pool;
}

export function getCardById(cardId: string): Card | undefined {
  return cardById.get(cardId);
}

export function getCardBySourceId(sourceCardId: string): Card | undefined {
  return cardBySourceId.get(sourceCardId);
}

export function isKnownCardVariant(cardId: string, variant: CardVariant): boolean {
  const card = cardById.get(cardId);
  if (!card) return false;
  return card.availableVariants.includes(variant);
}

export function getTotalVariantCountForSet(setId: string): number {
  return getCardsBySet(setId).reduce((sum, card) => sum + card.availableVariants.length, 0);
}

export function getCardImageUrl(card: Card, quality: 'low' | 'high'): string {
  const ext =
    quality === 'high' ? (card.highImageExt ?? 'webp') : (card.lowImageExt ?? 'webp');
  return `${card.imageBaseUrl}/${quality}.${ext}`;
}

export { buildCardPool, type CardPoolIndex };
