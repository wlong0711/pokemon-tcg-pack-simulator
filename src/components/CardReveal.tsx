import type { GeneratedPack, GeneratedPackCard } from '../types/product.ts';
import type { PulledCardRef } from '../types/storage.ts';
import { CardDisplay } from './CardDisplay.tsx';

interface CardRevealProps {
  pack: GeneratedPack;
  pullRefs: PulledCardRef[];
  onInspectCard: (item: GeneratedPackCard) => void;
}

/**
 * Stage 3: Full Pack Summary Grid displaying all pulled cards together
 * with staggered entrance transitions and click-to-inspect high-res zoom.
 */
export function CardReveal({ pack, pullRefs, onInspectCard }: CardRevealProps) {
  return (
    <div>
      {pack.isGodPack && (
        <div className="god-pack-banner">
          GOD PACK! Every hit slot in this pack upgraded to special rarities.
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        <div style={{ fontSize: '0.92rem', color: 'var(--text-soft)' }}>
          <strong>Pack Summary</strong> — All {pack.cards.length} pulled cards (click any card to
          inspect in HD).
        </div>
      </div>

      <div className="reveal-grid">
        {pack.cards.map((item, idx) => {
          const pullRef = pullRefs[idx];
          const isNew = pullRef ? pullRef.isNew : false;

          return (
            <div
              key={`${item.card.cardId}-${idx}`}
              className="summary-card-enter"
              style={{ animationDelay: `${idx * 35}ms` }}
            >
              <CardDisplay
                card={item.card}
                variant={item.variant}
                quality="high"
                isNew={isNew}
                onClick={() => onInspectCard(item)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
