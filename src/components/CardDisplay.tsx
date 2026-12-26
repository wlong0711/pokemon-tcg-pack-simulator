import { useState } from 'react';
import type { Card, CardVariant } from '../types/card.ts';
import { getCardImageUrl } from '../services/cardCatalog.ts';
import { VARIANT_LABELS } from '../data/variantPolicies.ts';
import { RARITY_LABELS } from '../data/rarityMap.ts';

interface CardDisplayProps {
  card: Card;
  variant: CardVariant;
  quality?: 'low' | 'high';
  isNew?: boolean;
  ownedCount?: number;
  dimmed?: boolean;
  onClick?: () => void;
  showMetaRow?: boolean;
  interactive3D?: boolean;
  neutralFrame?: boolean;
}

export function CardDisplay({
  card,
  variant,
  quality = 'low',
  isNew = false,
  ownedCount,
  dimmed = false,
  onClick,
  showMetaRow = true,
  interactive3D = false,
  neutralFrame = false,
}: CardDisplayProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [usePngFallback, setUsePngFallback] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const primaryUrl = getCardImageUrl(card, quality);
  const imageUrl =
    usePngFallback && primaryUrl.endsWith('.webp')
      ? `${primaryUrl.slice(0, -5)}.png`
      : primaryUrl;
  const effectiveSrc = retryKey > 0 ? `${imageUrl}?retry=${retryKey}` : imageUrl;
  const variantInfo = VARIANT_LABELS[variant];
  const rarityInfo = RARITY_LABELS[card.rarity];

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFailed(false);
    setLoaded(false);
    setUsePngFallback(false);
    setRetryKey((k) => k + 1);
  };

  const handleImageError = () => {
    if (!usePngFallback && primaryUrl.endsWith('.webp')) {
      setUsePngFallback(true);
      setLoaded(false);
      return;
    }
    setFailed(true);
  };

  return (
    <div className="tcg-card-wrap">
      <div
        className={`tcg-card-frame ${neutralFrame ? 'neutral-frame' : `rarity-${card.rarity} variant-${variant}`} ${dimmed ? 'dimmed' : ''} ${onClick ? 'clickable' : ''} ${interactive3D ? 'interactive-3d' : ''}`}
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
        aria-label={`${card.name} #${card.localId} (${rarityInfo.short} · ${variantInfo.label})`}
      >
        {!loaded && !failed && (
          <div className="tcg-card-skeleton" aria-hidden="true">
            <img src="./assets/card-back.svg" alt="" />
          </div>
        )}

        {!failed ? (
          <img
            key={`${retryKey}-${usePngFallback ? 'png' : 'webp'}`}
            src={effectiveSrc}
            alt={`${card.name} (#${card.localId})`}
            className="tcg-card-img"
            draggable={false}
            loading={quality === 'low' ? 'lazy' : 'eager'}
            onLoad={() => setLoaded(true)}
            onError={handleImageError}
          />
        ) : (
          <div className="tcg-card-fallback">
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                {card.setId.toUpperCase()} · #{card.localId}
              </div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', marginTop: '0.25rem' }}>
                {card.name}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-soft)', marginTop: '0.25rem' }}>
                {card.category} · {rarityInfo.en} ({rarityInfo.short})
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--accent)', marginTop: '0.2rem' }}>
                {variantInfo.label}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleRetry}
              style={{ width: '100%' }}
            >
              Retry Image
            </button>
          </div>
        )}

        {!neutralFrame && <div className="foil-sheen" aria-hidden="true" />}
        {interactive3D && !neutralFrame && <div className="holo-glare-layer" aria-hidden="true" />}

        {!neutralFrame && (
          <div className="card-corner-badges">
            <span className={`variant-badge v-${variant}`}>{variantInfo.short}</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              {isNew && <span className="tag tag-new">NEW</span>}
              {typeof ownedCount === 'number' && ownedCount > 0 && (
                <span className="variant-badge">×{ownedCount}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {showMetaRow && (
        <div>
          <div className="card-name" title={card.name}>
            {card.name}
          </div>
          <div className="card-meta-row" style={{ color: 'var(--text-muted)' }}>
            <span>#{card.localId}</span>
            <span>
              {rarityInfo.short} · {variantInfo.short}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
