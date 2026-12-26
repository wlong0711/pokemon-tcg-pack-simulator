import { useState } from 'react';
import type { PackRule } from '../types/product.ts';
import type { CustomPackRuleConfig } from '../types/storage.ts';
import { RARITY_LABELS } from '../data/rarityMap.ts';
import { VARIANT_LABELS } from '../data/variantPolicies.ts';

interface CustomOddsModalProps {
  baseRule: PackRule;
  existingConfig?: CustomPackRuleConfig;
  setName: string;
  onSave: (config: CustomPackRuleConfig) => void;
  onDisable: () => void;
  onClose: () => void;
}

function buildInitialWeights(
  baseRule: PackRule,
  existing?: CustomPackRuleConfig
): Record<string, number[]> {
  const weights: Record<string, number[]> = {};
  for (const slot of baseRule.slots) {
    const saved = existing?.slotWeights[slot.slotId];
    if (saved && saved.length === slot.outcomes.length) {
      weights[slot.slotId] = [...saved];
    } else {
      weights[slot.slotId] = slot.outcomes.map((o) => o.weight);
    }
  }
  return weights;
}

export function CustomOddsModal({
  baseRule,
  existingConfig,
  setName,
  onSave,
  onDisable,
  onClose,
}: CustomOddsModalProps) {
  const [slotWeights, setSlotWeights] = useState<Record<string, number[]>>(() =>
    buildInitialWeights(baseRule, existingConfig)
  );
  const [godPackPct, setGodPackPct] = useState<string>(() => {
    if (!baseRule.godPack) return '0';
    const chance = existingConfig?.godPackChance ?? baseRule.godPack.chance;
    return String(Number((chance * 100).toFixed(4)));
  });
  const [allowRelaxation, setAllowRelaxation] = useState<boolean>(
    Boolean(existingConfig?.allowDedupeRelaxation)
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleWeightChange = (slotId: string, idx: number, raw: string) => {
    const num = raw === '' ? 0 : Number.parseFloat(raw);
    const clean = Number.isFinite(num) && num >= 0 ? num : 0;
    setSlotWeights((prev) => ({
      ...prev,
      [slotId]: prev[slotId].map((w, i) => (i === idx ? clean : w)),
    }));
    setValidationError(null);
  };

  const handleResetToStandard = () => {
    setSlotWeights(buildInitialWeights(baseRule));
    if (baseRule.godPack) {
      setGodPackPct(String(Number((baseRule.godPack.chance * 100).toFixed(4))));
    }
    setAllowRelaxation(false);
    setValidationError(null);
  };

  const handleSave = () => {
    for (const slot of baseRule.slots) {
      const weights = slotWeights[slot.slotId] ?? [];
      const sum = weights.reduce((s, n) => s + n, 0);
      if (sum <= 0) {
        setValidationError(`Slot "${slot.slotId}" must have at least one positive weight.`);
        return;
      }
    }

    let parsedGodChance: number | undefined;
    if (baseRule.godPack) {
      const pct = Number.parseFloat(godPackPct);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        setValidationError('God Pack chance must be between 0% and 100%.');
        return;
      }
      parsedGodChance = pct / 100;
    }

    onSave({
      packId: baseRule.packId,
      slotWeights,
      allowDedupeRelaxation: allowRelaxation,
      godPackChance: parsedGodChance,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Custom odds editor for ${setName}`}
    >
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.85rem',
            gap: '0.75rem',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Custom Odds Mode — {setName}</h2>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Pack Rule: {baseRule.packId}
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="notice-banner" style={{ marginBottom: '0.9rem' }}>
          <strong>Custom Mode Notice:</strong> Custom weights are stored separately and{' '}
          <strong>never modify Standard Mode</strong>. Pulls opened under Custom Mode are tagged{' '}
          <code>CUSTOM</code> in Opening History and Statistics.
        </div>

        {validationError && (
          <div
            className="panel"
            style={{
              borderColor: 'var(--red)',
              background: 'rgba(239, 68, 68, 0.14)',
              color: '#fecaca',
              padding: '0.6rem 0.85rem',
              marginBottom: '0.85rem',
              fontSize: '0.85rem',
            }}
          >
            {validationError}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {baseRule.slots.map((slot) => {
            const weights = slotWeights[slot.slotId] ?? [];
            const totalW = weights.reduce((s, n) => s + n, 0);
            return (
              <div
                key={slot.slotId}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.75rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    marginBottom: '0.5rem',
                  }}
                >
                  <span>
                    {slot.slotId} (×{slot.count})
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                    dedupe: {slot.dedupeScope}
                  </span>
                </div>

                <div className="custom-odds-grid">
                  {slot.outcomes.map((outcome, idx) => {
                    const weight = weights[idx] ?? 0;
                    const pct = totalW > 0 ? (weight / totalW) * 100 : 0;
                    return (
                      <label key={idx} className="custom-odds-row">
                        <span style={{ fontSize: '0.82rem' }}>
                          <strong>{RARITY_LABELS[outcome.rarity].short}</strong> ·{' '}
                          {VARIANT_LABELS[outcome.variant].short}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            className="input"
                            style={{ width: '82px', padding: '0.28rem 0.45rem', textAlign: 'right' }}
                            value={weight}
                            onChange={(e) => handleWeightChange(slot.slotId, idx, e.target.value)}
                          />
                          <span
                            style={{
                              width: '54px',
                              fontSize: '0.76rem',
                              color: 'var(--text-muted)',
                              textAlign: 'right',
                            }}
                          >
                            {pct.toFixed(1)}%
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {baseRule.godPack && (
            <div
              style={{
                background: 'rgba(234, 179, 8, 0.08)',
                border: '1px solid rgba(234, 179, 8, 0.35)',
                borderRadius: 'var(--radius-sm)',
                padding: '0.75rem',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.6rem',
              }}
            >
              <label htmlFor="god-pack-pct" style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                God / Demi-God Pack Chance (%)
              </label>
              <input
                id="god-pack-pct"
                type="number"
                min={0}
                max={100}
                step="0.01"
                className="input"
                style={{ width: '110px', textAlign: 'right' }}
                value={godPackPct}
                onChange={(e) => {
                  setGodPackPct(e.target.value);
                  setValidationError(null);
                }}
              />
            </div>
          )}

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.84rem',
              color: 'var(--text-soft)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={allowRelaxation}
              onChange={(e) => setAllowRelaxation(e.target.checked)}
            />
            Allow dedupe relaxation if a custom slot exhausts unique cards (emits warning)
          </label>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '0.6rem',
            marginTop: '1.1rem',
          }}
        >
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={handleResetToStandard}>
              Reset to Standard Weights
            </button>
            {existingConfig && (
              <button type="button" className="btn btn-danger btn-sm" onClick={onDisable}>
                Disable Custom Mode
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-gold" onClick={handleSave}>
              Save &amp; Activate Custom Mode
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
