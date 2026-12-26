import { describe, expect, it } from 'vitest';
import { normalizeRarity } from '../src/data/rarityMap.ts';

describe('rarityMap.normalizeRarity', () => {
  it('maps all verified JA and EN TCGdex raw rarities to NormalizedRarity', () => {
    expect(normalizeRarity('Common')).toBe('C');
    expect(normalizeRarity('Uncommon')).toBe('U');
    expect(normalizeRarity('Rare')).toBe('R');
    expect(normalizeRarity('Double rare')).toBe('RR');
    expect(normalizeRarity('ACE SPEC Rare')).toBe('ACE');
    expect(normalizeRarity('Illustration rare')).toBe('AR');
    expect(normalizeRarity('Ultra Rare')).toBe('SR');
    expect(normalizeRarity('Special illustration rare')).toBe('SAR');
    expect(normalizeRarity('Hyper rare')).toBe('UR');
    expect(normalizeRarity('Mega Hyper Rare')).toBe('UR');
    expect(normalizeRarity('Secret Rare')).toBe('UR');
  });

  it('normalizes casing and surrounding whitespace', () => {
    expect(normalizeRarity('  hyper rare ')).toBe('UR');
    expect(normalizeRarity('DOUBLE RARE')).toBe('RR');
    expect(normalizeRarity('ace spec rare')).toBe('ACE');
  });

  it('throws fail-fast errors on missing, None, or unmapped rarities', () => {
    expect(() => normalizeRarity('')).toThrow(/Unmapped or missing/);
    expect(() => normalizeRarity('   ')).toThrow(/Unmapped or missing/);
    expect(() => normalizeRarity('None')).toThrow(/Unmapped or missing/);
    expect(() => normalizeRarity('none')).toThrow(/Unmapped or missing/);
    expect(() => normalizeRarity('Promo')).toThrow(/Unknown rawRarity/);
    expect(() => normalizeRarity('Shiny Ultra Rare')).toThrow(/Unknown rawRarity/);
  });
});
