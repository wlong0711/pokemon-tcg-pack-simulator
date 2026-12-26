import type { CardVariant, NormalizedRarity } from '../types/card.ts';

export type EffectTier = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type EffectTheme =
  | 'neutral'
  | 'cyan-holo'
  | 'pokeball-crimson'
  | 'ex-indigo'
  | 'ace-magenta'
  | 'masterball-violet'
  | 'ar-aurora'
  | 'sr-platinum'
  | 'sar-prismatic'
  | 'ur-gold';

export interface CardEffectProfile {
  tier: EffectTier;
  theme: EffectTheme;
  calloutLabel: string | null;
  hasShockwave: boolean;
  hasLightRays: boolean;
  hasImpactShake: boolean;
  particleCount: number;
  maxTiltDeg: number;
}

export interface ParticleSpec {
  id: number;
  angleDeg: number;
  distancePx: number;
  sizePx: number;
  delayMs: number;
  durationMs: number;
}

export function getCardEffectProfile(
  rarity: NormalizedRarity,
  variant: CardVariant
): CardEffectProfile {
  if (rarity === 'UR') {
    return {
      tier: 6,
      theme: 'ur-gold',
      calloutLabel: 'HYPER RARE',
      hasShockwave: true,
      hasLightRays: true,
      hasImpactShake: true,
      particleCount: 36,
      maxTiltDeg: 14,
    };
  }

  if (rarity === 'SAR') {
    return {
      tier: 5,
      theme: 'sar-prismatic',
      calloutLabel: 'SPECIAL ILLUSTRATION RARE',
      hasShockwave: true,
      hasLightRays: true,
      hasImpactShake: true,
      particleCount: 28,
      maxTiltDeg: 13,
    };
  }

  if (rarity === 'SR') {
    return {
      tier: 5,
      theme: 'sr-platinum',
      calloutLabel: 'ULTRA RARE',
      hasShockwave: true,
      hasLightRays: true,
      hasImpactShake: false,
      particleCount: 24,
      maxTiltDeg: 12,
    };
  }

  if (variant === 'reverse_masterball') {
    return {
      tier: 4,
      theme: 'masterball-violet',
      calloutLabel: 'MASTER BALL MIRROR',
      hasShockwave: true,
      hasLightRays: false,
      hasImpactShake: false,
      particleCount: 20,
      maxTiltDeg: 12,
    };
  }

  if (rarity === 'ACE') {
    return {
      tier: 4,
      theme: 'ace-magenta',
      calloutLabel: 'ACE SPEC RARE',
      hasShockwave: true,
      hasLightRays: false,
      hasImpactShake: false,
      particleCount: 20,
      maxTiltDeg: 12,
    };
  }

  if (rarity === 'AR') {
    return {
      tier: 4,
      theme: 'ar-aurora',
      calloutLabel: 'ILLUSTRATION RARE',
      hasShockwave: true,
      hasLightRays: false,
      hasImpactShake: false,
      particleCount: 20,
      maxTiltDeg: 12,
    };
  }

  if (rarity === 'RR') {
    return {
      tier: 3,
      theme: 'ex-indigo',
      calloutLabel: 'DOUBLE RARE ex',
      hasShockwave: true,
      hasLightRays: false,
      hasImpactShake: false,
      particleCount: 14,
      maxTiltDeg: 11,
    };
  }

  if (variant === 'reverse_pokeball') {
    return {
      tier: 2,
      theme: 'pokeball-crimson',
      calloutLabel: 'POKÉ BALL MIRROR',
      hasShockwave: true,
      hasLightRays: false,
      hasImpactShake: false,
      particleCount: 12,
      maxTiltDeg: 10,
    };
  }

  if (variant === 'reverse' || rarity === 'R') {
    return {
      tier: 1,
      theme: 'cyan-holo',
      calloutLabel: variant === 'reverse' ? 'REVERSE HOLO' : 'HOLO RARE',
      hasShockwave: false,
      hasLightRays: false,
      hasImpactShake: false,
      particleCount: 6,
      maxTiltDeg: 10,
    };
  }

  return {
    tier: 0,
    theme: 'neutral',
    calloutLabel: null,
    hasShockwave: false,
    hasLightRays: false,
    hasImpactShake: false,
    particleCount: 0,
    maxTiltDeg: 8,
  };
}

export function isGodPackExclusiveSlot(slotId: string): boolean {
  return (
    slotId.startsWith('god-') &&
    slotId !== 'god-common' &&
    slotId !== 'god-uncommon' &&
    slotId !== 'god-reverse'
  );
}

const GOLDEN_ANGLE_DEG = 137.50776405;

export function getDeterministicParticles(count: number): ParticleSpec[] {
  if (count <= 0) return [];
  const specs: ParticleSpec[] = [];
  for (let i = 0; i < count; i++) {
    const angleDeg = (i * GOLDEN_ANGLE_DEG) % 360;
    const radialNorm = ((i * 7) % 10) / 10;
    const distancePx = Math.round(115 + radialNorm * 125);
    const sizePx = 4 + (i % 5) * 1.5;
    const delayMs = (i % 6) * 45;
    const durationMs = 720 + (i % 4) * 160;
    specs.push({
      id: i,
      angleDeg,
      distancePx,
      sizePx,
      delayMs,
      durationMs,
    });
  }
  return specs;
}
