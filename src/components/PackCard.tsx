import { useState } from 'react';
import type {
  PackDefinition,
  PackRule,
  ProductContainer,
  SetConfig,
} from '../types/product.ts';
import { RARITY_LABELS } from '../data/rarityMap.ts';
import { VARIANT_LABELS } from '../data/variantPolicies.ts';

interface PackCardProps {
  setConfig: SetConfig;
  packDef: PackDefinition;
  rule: PackRule;
  singleProduct: ProductContainer;
  multiContainer?: ProductContainer;
  onOpenSingle: (productId: string) => void;
  onViewCollection: (setId: string) => void;
}

const PACK_TYPE_LABELS: Record<PackDefinition['packType'], string> = {
  'standard-booster': 'Standard Booster',
  'enhanced-booster': 'Enhanced Booster',
  'special-set': 'Special Set',
};

function formatPrice(price?: { amount: number; currency: 'JPY' | 'USD' }): string {
  if (!price) return '';
  return price.currency === 'JPY'
    ? `¥${price.amount.toLocaleString()}`
    : `$${price.amount.toFixed(2)}`;
}

export function PackCard({
  setConfig,
  packDef,
  rule,
  singleProduct,
  multiContainer,
  onOpenSingle,
  onViewCollection,
}: PackCardProps) {
  const [logoError, setLogoError] = useState(false);
  const [showOddsModal, setShowOddsModal] = useState(false);

  return (
    <article className="pack-card">
      <div className={`pack-artwork set-${setConfig.setId}`}>
        {setConfig.logoUrl && !logoError ? (
          <img
            src={setConfig.logoUrl}
            alt={setConfig.name}
            className="pack-logo-img"
            onError={() => setLogoError(true)}
          />
        ) : (
          <div className="pack-ja-emblem">
            <span className="pack-ja-code">
              {setConfig.language.toUpperCase()} · {setConfig.sourceSetId}
            </span>
            <div className="pack-ja-title">{setConfig.officialName}</div>
            <div className="pack-ja-sub">{setConfig.name}</div>
          </div>
        )}
      </div>

      <div className="pack-body">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          <span className={`tag tag-${setConfig.language}`}>
            {setConfig.language === 'ja' ? 'Japanese' : 'English'}
          </span>
          <span className="tag">{PACK_TYPE_LABELS[packDef.packType]}</span>
          <span className="tag">{setConfig.sourceSetId}</span>
        </div>

        <div>
          <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{setConfig.name}</h3>
          {setConfig.officialName !== setConfig.name && (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              {setConfig.officialName}
            </div>
          )}
        </div>

        <ul
          style={{
            margin: 0,
            paddingLeft: '1.15rem',
            fontSize: '0.84rem',
            color: 'var(--text-soft)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
          }}
        >
          <li>
            <strong>Release Date:</strong> {setConfig.releaseDate} · {setConfig.officialCount} base
            ({setConfig.totalCount} total)
          </li>
          <li>
            <strong>Pack Contents:</strong> {packDef.gameCardsPerPack} game cards
            {packDef.energyCardsPerPack > 0 || packDef.codeCardsPerPack > 0
              ? ` (+ ${packDef.energyCardsPerPack} Basic Energy & ${packDef.codeCardsPerPack} Code Card — not simulated)`
              : ''}
          </li>
          {multiContainer && (
            <li>
              <strong>Retail Container:</strong> {multiContainer.label}
              {singleProduct.virtualPrice ? ` · MSRP ${formatPrice(singleProduct.virtualPrice)}/pack` : ''}
            </li>
          )}
        </ul>

        <div className="transparency-bar" style={{ fontSize: '0.78rem', padding: '0.45rem 0.7rem' }}>
          <span>
            <strong>Spec:</strong> Official Catalog · <strong>Odds:</strong> Community Estimate
            (Unofficial)
          </span>
        </div>

        <div
          style={{
            marginTop: 'auto',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.5rem',
            paddingTop: '0.35rem',
          }}
        >
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => onOpenSingle(singleProduct.productId)}
          >
            Open Pack
          </button>
          {multiContainer && (
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => onOpenSingle(multiContainer.productId)}
            >
              {multiContainer.containerType === 'booster-box'
                ? `Box (${multiContainer.packsPerContainer})`
                : `Bundle (${multiContainer.packsPerContainer})`}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowOddsModal(true)}
          >
            Slot Odds
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onViewCollection(setConfig.setId)}
          >
            Binder
          </button>
        </div>
      </div>

      {showOddsModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowOddsModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${setConfig.name} slot odds`}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.85rem',
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>{setConfig.name} — Pack Rule &amp; Odds</h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Rule ID: {rule.packRuleId} · Spec: {rule.specSource} · Odds: {rule.oddsSource}
                </div>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setShowOddsModal(false)}>
                Close
              </button>
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-soft)', marginTop: 0 }}>
              {rule.oddsMeta.notes}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {rule.slots.map((slot) => {
                const totalW = slot.outcomes.reduce((s, o) => s + o.weight, 0);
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
                        marginBottom: '0.4rem',
                      }}
                    >
                      <span>
                        {slot.slotId} (×{slot.count})
                      </span>
                      <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                        dedupe: {slot.dedupeScope}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {slot.outcomes.map((o, idx) => (
                        <span key={idx} className="tag">
                          {RARITY_LABELS[o.rarity].short} · {VARIANT_LABELS[o.variant].short}:{' '}
                          {((o.weight / totalW) * 100).toFixed(2)}%
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}

              {rule.godPack && (
                <div
                  style={{
                    background: 'rgba(234, 179, 8, 0.1)',
                    border: '1px solid rgba(234, 179, 8, 0.45)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.75rem',
                    fontSize: '0.84rem',
                  }}
                >
                  <strong>Special God / Demi-God Pack Event:</strong>{' '}
                  {(rule.godPack.chance * 100).toFixed(2)}% chance per pack (~1 in{' '}
                  {Math.round(1 / rule.godPack.chance)}).
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
