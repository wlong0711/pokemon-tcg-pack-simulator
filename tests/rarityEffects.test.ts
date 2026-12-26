import { describe, expect, it } from 'vitest';
import {
  getCardEffectProfile,
  getDeterministicParticles,
  isGodPackExclusiveSlot,
} from '../src/utils/rarityEffects.ts';

describe('rarityEffects.getCardEffectProfile', () => {
  it('maps standard Common and Uncommon normal cards to Tier 0 neutral', () => {
    const cNormal = getCardEffectProfile('C', 'normal');
    const uNormal = getCardEffectProfile('U', 'normal');

    expect(cNormal.tier).toBe(0);
    expect(cNormal.theme).toBe('neutral');
    expect(cNormal.calloutLabel).toBeNull();
    expect(cNormal.hasShockwave).toBe(false);
    expect(cNormal.hasLightRays).toBe(false);
    expect(cNormal.hasImpactShake).toBe(false);
    expect(cNormal.particleCount).toBe(0);
    expect(uNormal).toEqual(cNormal);
  });

  it('upgrades Common/Uncommon/Rare finish variants to their appropriate mirror tiers', () => {
    const cRev = getCardEffectProfile('C', 'reverse');
    expect(cRev.tier).toBe(1);
    expect(cRev.theme).toBe('cyan-holo');
    expect(cRev.calloutLabel).toBe('REVERSE HOLO');

    const rHolo = getCardEffectProfile('R', 'holo');
    expect(rHolo.tier).toBe(1);
    expect(rHolo.theme).toBe('cyan-holo');
    expect(rHolo.calloutLabel).toBe('HOLO RARE');

    const cPokeball = getCardEffectProfile('C', 'reverse_pokeball');
    expect(cPokeball.tier).toBe(2);
    expect(cPokeball.theme).toBe('pokeball-crimson');
    expect(cPokeball.hasShockwave).toBe(true);

    const cMasterball = getCardEffectProfile('C', 'reverse_masterball');
    expect(cMasterball.tier).toBe(4);
    expect(cMasterball.theme).toBe('masterball-violet');
    expect(cMasterball.calloutLabel).toBe('MASTER BALL MIRROR');
    expect(cMasterball.hasShockwave).toBe(true);
  });

  it('escalates RR, ACE, AR, SR, SAR, and UR monotonically through Tiers 3–6', () => {
    const rr = getCardEffectProfile('RR', 'holo');
    const ace = getCardEffectProfile('ACE', 'holo');
    const ar = getCardEffectProfile('AR', 'holo');
    const sr = getCardEffectProfile('SR', 'holo');
    const sar = getCardEffectProfile('SAR', 'holo');
    const ur = getCardEffectProfile('UR', 'holo');

    expect(rr.tier).toBe(3);
    expect(rr.theme).toBe('ex-indigo');

    expect(ace.tier).toBe(4);
    expect(ace.theme).toBe('ace-magenta');

    expect(ar.tier).toBe(4);
    expect(ar.theme).toBe('ar-aurora');

    expect(sr.tier).toBe(5);
    expect(sr.theme).toBe('sr-platinum');
    expect(sr.hasLightRays).toBe(true);
    expect(sr.hasImpactShake).toBe(false);

    expect(sar.tier).toBe(5);
    expect(sar.theme).toBe('sar-prismatic');
    expect(sar.hasLightRays).toBe(true);
    expect(sar.hasImpactShake).toBe(true);

    expect(ur.tier).toBe(6);
    expect(ur.theme).toBe('ur-gold');
    expect(ur.hasLightRays).toBe(true);
    expect(ur.hasImpactShake).toBe(true);
    expect(ur.particleCount).toBeGreaterThan(sar.particleCount);
  });

  it('identifies God-Pack exclusive hit slots without spoiling regular slots', () => {
    expect(isGodPackExclusiveSlot('god-ar')).toBe(true);
    expect(isGodPackExclusiveSlot('god-sar')).toBe(true);
    expect(isGodPackExclusiveSlot('god-sr-ur')).toBe(true);
    expect(isGodPackExclusiveSlot('god-common')).toBe(false);
    expect(isGodPackExclusiveSlot('slot-holo-rare')).toBe(false);
  });

  it('generates deterministic particle specs across repeated calls', () => {
    expect(getDeterministicParticles(0)).toEqual([]);
    const p1 = getDeterministicParticles(12);
    const p2 = getDeterministicParticles(12);
    expect(p1).toHaveLength(12);
    expect(p1).toEqual(p2);
  });
});
