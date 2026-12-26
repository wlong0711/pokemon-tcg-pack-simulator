import type { AppStorageState } from '../services/storage.ts';
import {
  ALL_CARDS,
  getCardById,
  getCardsBySet,
  getPackById,
  getProductById,
  getProductsForPack,
  getSetById,
  getTotalVariantCountForSet,
  getUnitPackVirtualPrice,
  SETS,
} from '../services/cardCatalog.ts';
import { computePullStatistics } from '../services/statistics.ts';

interface HomeProps {
  state: AppStorageState;
  onNavigate: (hash: string) => void;
}

export function Home({ state, onNavigate }: HomeProps) {
  const ownedEntries = Object.values(state.collection);
  const ownedUniqueCards = new Set(ownedEntries.map((e) => e.cardId)).size;
  const totalVariantsAllSets = SETS.reduce(
    (sum, s) => sum + getTotalVariantCountForSet(s.setId),
    0
  );
  const stats = computePullStatistics(state.history, getCardById, getUnitPackVirtualPrice, {
    setId: 'all',
    mode: 'all',
  });

  const recentOpening = state.history[0];
  const recentProduct = recentOpening ? getProductById(recentOpening.productId) : undefined;
  const recentSet = recentOpening ? getSetById(recentOpening.setId) : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span className="tag tag-en">v1.1 Ready</span>
          <span className="tag">
            {SETS.length} Verified Sets · {ALL_CARDS.length.toLocaleString()} Cards
          </span>
          <span className="tag">JA &amp; EN Decoupled</span>
        </div>

        <div>
          <h1 style={{ margin: '0 0 0.4rem', fontSize: '1.85rem', lineHeight: 1.2 }}>
            Pokémon TCG Pack Simulator
          </h1>
          <p style={{ margin: 0, color: 'var(--text-soft)', maxWidth: '72ch' }}>
            Open realistic Japanese and English booster packs, sealed boxes, and bundles with
            TCGP-style tear &amp; swipe animations, finish-level collection tracking, pull
            statistics, and local JSON backup support — with zero real-money spending.
          </p>
        </div>

        <div className="notice-banner">
          <strong>Unofficial Fan Simulator Disclaimer:</strong> This is a free, non-commercial
          personal fan project for entertainment only. It is not affiliated with, endorsed,
          sponsored, or approved by Nintendo, Creatures Inc., GAME FREAK inc., or The Pokémon
          Company. Pack slot layouts follow official product specifications, while pull weights use
          community-estimated odds rather than official published rates.
        </div>

        {state.activeBox && (
          <div
            className="transparency-bar"
            style={{ justifyContent: 'space-between', borderColor: 'var(--gold-bright)' }}
          >
            <span>
              <strong>Active Box in Progress:</strong> {state.activeBox.label} (
              {state.activeBox.remainingPacks.length} / {state.activeBox.totalPacks} packs left)
            </span>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => onNavigate(`#/open/${state.activeBox!.productId}`)}
            >
              Resume Box
            </button>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
          {recentProduct && recentSet ? (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => onNavigate(`#/open/${recentProduct.productId}`)}
            >
              Resume Opening: {recentSet.name}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => onNavigate('#/open/en-sv08.5-single')}
            >
              Quick Start: Prismatic Evolutions
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('#/shop')}
          >
            Browse Pack Shop
          </button>
          <button type="button" className="btn" onClick={() => onNavigate('#/collection')}>
            Collection Binder
          </button>
          <button type="button" className="btn" onClick={() => onNavigate('#/stats')}>
            Stats &amp; History
          </button>
        </div>
      </section>

      <section className="stats-grid" aria-label="Collection Overview">
        <div className="stat-card">
          <div className="stat-label">Packs Opened / Boxes</div>
          <div className="stat-value">
            {state.history.length}
            <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
              {' '}
              ({state.completedBoxes} boxes)
            </span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Unique Base Cards</div>
          <div className="stat-value">
            {ownedUniqueCards}{' '}
            <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
              / {ALL_CARDS.length}
            </span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Master Variants Collected</div>
          <div className="stat-value">
            {ownedEntries.length}{' '}
            <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
              / {totalVariantsAllSets}
            </span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Virtual Spend (Est.)</div>
          <div className="stat-value" style={{ fontSize: '1.18rem', lineHeight: 1.35 }}>
            ¥{Math.round(stats.virtualSpend.JPY).toLocaleString()}
            <span style={{ display: 'block', color: 'var(--text-soft)', fontSize: '0.95rem' }}>
              ${stats.virtualSpend.USD.toFixed(2)} USD
            </span>
          </div>
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.4rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Verified Sets Progress ({SETS.length})</h2>
          <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Base Set (by card #) vs Master Set (by card + finish)
          </span>
        </div>

        <div className="shop-grid">
          {SETS.map((setConfig) => {
            const setCards = getCardsBySet(setConfig.setId);
            const setCardIdSet = new Set(setCards.map((c) => c.cardId));
            const ownedInSetEntries = ownedEntries.filter((e) => setCardIdSet.has(e.cardId));
            const ownedBaseCount = new Set(ownedInSetEntries.map((e) => e.cardId)).size;
            const totalVariants = getTotalVariantCountForSet(setConfig.setId);
            const basePct = setCards.length ? (ownedBaseCount / setCards.length) * 100 : 0;
            const masterPct = totalVariants ? (ownedInSetEntries.length / totalVariants) * 100 : 0;

            const packDef = getPackById(`${setConfig.setId}-pack`);
            const singleProduct = packDef
              ? getProductsForPack(packDef.packId).find((p) => p.containerType === 'single-pack')
              : undefined;

            return (
              <div
                key={setConfig.setId}
                className="panel"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
              >
                <div>
                  <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.35rem' }}>
                    <span className={`tag tag-${setConfig.language}`}>
                      {setConfig.language.toUpperCase()}
                    </span>
                    <span className="tag">{setConfig.sourceSetId}</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{setConfig.name}</h3>
                  {setConfig.officialName !== setConfig.name && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {setConfig.officialName}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.8rem',
                        marginBottom: '0.25rem',
                      }}
                    >
                      <span>Base Cards</span>
                      <span>
                        {ownedBaseCount} / {setCards.length} ({basePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${basePct}%` }} />
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.8rem',
                        marginBottom: '0.25rem',
                      }}
                    >
                      <span>Master Variants</span>
                      <span>
                        {ownedInSetEntries.length} / {totalVariants} ({masterPct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill master" style={{ width: `${masterPct}%` }} />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                  {singleProduct && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => onNavigate(`#/open/${singleProduct.productId}`)}
                    >
                      Open Pack
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onNavigate(`#/collection/${setConfig.setId}`)}
                  >
                    View Binder
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
