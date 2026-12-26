export type RngFn = () => number;

export const defaultRng: RngFn = () => Math.random();

function hashStringToUint32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic Mulberry32 PRNG returning floats in [0, 1).
 */
export function createSeededRng(seed: number | string): RngFn {
  let state =
    typeof seed === 'string'
      ? hashStringToUint32(seed)
      : (Math.floor(seed) >>> 0);

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampUnitRandom(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 0.999999999999;
  return value;
}

export function createConstantRng(value: number): RngFn {
  const clamped = clampUnitRandom(value);
  return () => clamped;
}

export function createSequenceRng(values: readonly number[], fallback = 0.5): RngFn {
  let idx = 0;
  const clampedFallback = clampUnitRandom(fallback);
  return () => {
    if (idx < values.length) {
      return clampUnitRandom(values[idx++]);
    }
    return clampedFallback;
  };
}
