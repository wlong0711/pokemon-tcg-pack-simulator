import type { Card, CardVariant } from '../types/card.ts';
import type { CollectionEntry } from '../types/storage.ts';
import { RARITY_LABELS } from '../data/rarityMap.ts';
import { VARIANT_LABELS } from '../data/variantPolicies.ts';
import { makeCollectionKey } from '../services/storage.ts';
import { getSetById } from '../services/cardCatalog.ts';
import { CardDisplay } from './CardDisplay.tsx';

interface CardDetailModalProps {
  card: Card;
  activeVariant: CardVariant;
  collection: Record<string, CollectionEntry>;
  onSelectVariant: (variant: CardVariant) => void;
  onClose: () => void;
}

export function CardDetailModal({
  card,
  activeVariant,
  collection,
  onSelectVariant,
  onClose,
}: CardDetailModalProps) {
  const setConfig = getSetById(card.setId);
  const rarityInfo = RARITY_LABELS[card.rarity];

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${card.name} details`}
    >
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
            gap: '0.75rem',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{card.name}</h2>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              {setConfig?.name ?? card.setId} · #{card.localId} ({card.sourceCardId})
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="modal-grid">
          <CardDisplay
            card={card}
            variant={activeVariant}
            quality="high"
            showMetaRow={false}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <span className={`tag tag-${card.language}`}>
                {card.language === 'ja' ? 'Japanese (JA)' : 'English (EN)'}
              </span>
              <span className="tag">
                {rarityInfo.en} ({rarityInfo.short})
              </span>
              <span className="tag">{card.category}</span>
              <span className="tag">Raw: {card.rawRarity}</span>
            </div>

            <div>
              <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem' }}>
                Pack-Pullable Finishes ({card.availableVariants.length})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {card.availableVariants.map((variant) => {
                  const key = makeCollectionKey(card.cardId, variant);
                  const entry = collection[key];
                  const isSelected = variant === activeVariant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      className="btn"
                      onClick={() => onSelectVariant(variant)}
                      style={{
                        justifyContent: 'space-between',
                        borderColor: isSelected ? 'var(--accent)' : undefined,
                        background: isSelected ? 'rgba(56, 189, 248, 0.14)' : undefined,
                      }}
                    >
                      <span>{VARIANT_LABELS[variant].label}</span>
                      <span style={{ fontSize: '0.82rem', color: entry ? '#4ade80' : 'var(--text-muted)' }}>
                        {entry
                          ? `Owned ×${entry.quantity} (first: ${entry.firstObtainedAt.slice(0, 10)})`
                          : 'Not yet collected'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
