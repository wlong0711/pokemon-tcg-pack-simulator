import { useState } from 'react';
import type { GeneratedPack, GeneratedPackCard } from '../types/product.ts';
import type { OpeningRecord } from '../types/storage.ts';
import { CardDisplay } from './CardDisplay.tsx';
import { getCardEffectProfile } from '../utils/rarityEffects.ts';

interface MultiPackSummaryProps {
  title: string;
  packs: GeneratedPack[];
  records: OpeningRecord[];
  totalNewCount: number;
  totalDuplicateCount: number;
  boxCompleted?: boolean;
  onInspectCard: (item: GeneratedPackCard) => void;
}

export function MultiPackSummary({
  title,
  packs,
  records,
  totalNewCount,
  totalDuplicateCount,
  boxCompleted = false,
  onInspectCard,
}: MultiPackSummaryProps) {
  const [selectedPackIdx, setSelectedPackIdx] = useState<'highlights' | number>('highlights');

  const godPackCount = packs.filter((p) => p.isGodPack).length;

  const hits = packs
    .flatMap((pack, pIdx) =>
      pack.cards.map((item, cIdx) => ({
        item,
        isNew: records[pIdx]?.pulls[cIdx]?.isNew ?? false,
        tier: getCardEffectProfile(item.card.rarity, item.variant).tier,
        packNumber: pIdx + 1,
      }))
    )
    .filter((entry) => entry.tier >= 1)
    .sort((a, b) => b.tier - a.tier || a.packNumber - b.packNumber);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {boxCompleted && (
        <div className="god-pack-banner" style={{ marginBottom: 0 }}>
          BOX COMPLETED! Every pack in this container has been opened and saved to your collection.
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{title}</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          <span className="tag">Packs: {packs.length}</span>
          <span className="tag tag-new">New Variants: {totalNewCount}</span>
          <span className="tag">Duplicates: {totalDuplicateCount}</span>
          <span className="tag">Hits (R+/Mirror): {hits.length}</span>
          {godPackCount > 0 && (
            <span className="tag" style={{ borderColor: 'var(--gold-bright)', color: 'var(--gold-bright)' }}>
              God Packs: {godPackCount}
            </span>
          )}
        </div>
      </div>

      <div className="pack-tabs-strip" role="tablist" aria-label="Multi-pack summary tabs">
        <button
          type="button"
          role="tab"
          aria-selected={selectedPackIdx === 'highlights'}
          className={`pill-btn ${selectedPackIdx === 'highlights' ? 'active' : ''}`}
          onClick={() => setSelectedPackIdx('highlights')}
        >
          Highlights ({hits.length})
        </button>
        {packs.map((pack, idx) => (
          <button
            key={idx}
            type="button"
            role="tab"
            aria-selected={selectedPackIdx === idx}
            className={`pill-btn ${selectedPackIdx === idx ? 'active' : ''}`}
            onClick={() => setSelectedPackIdx(idx)}
          >
            Pack #{idx + 1}
            {pack.isGodPack ? ' ★' : ''}
          </button>
        ))}
      </div>

      {selectedPackIdx === 'highlights' ? (
        hits.length === 0 ? (
          <div className="panel" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
            No Holo, Mirror, or Rare+ hits pulled in this batch. Switch tabs to inspect each pack.
          </div>
        ) : (
          <div className="reveal-grid">
            {hits.map((entry, idx) => (
              <div
                key={`hit-${entry.packNumber}-${entry.item.card.cardId}-${idx}`}
                className="summary-card-enter"
                style={{ animationDelay: `${Math.min(idx, 12) * 28}ms` }}
              >
                <CardDisplay
                  card={entry.item.card}
                  variant={entry.item.variant}
                  quality="low"
                  isNew={entry.isNew}
                  onClick={() => onInspectCard(entry.item)}
                />
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="reveal-grid">
          {packs[selectedPackIdx].cards.map((item, cIdx) => (
            <CardDisplay
              key={`p${selectedPackIdx}-${item.card.cardId}-${cIdx}`}
              card={item.card}
              variant={item.variant}
              quality="low"
              isNew={records[selectedPackIdx]?.pulls[cIdx]?.isNew ?? false}
              onClick={() => onInspectCard(item)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
