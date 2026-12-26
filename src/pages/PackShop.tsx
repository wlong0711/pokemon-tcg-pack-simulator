import { useState } from 'react';
import type { Language } from '../types/card.ts';
import type { PackType } from '../types/product.ts';
import {
  getPackById,
  getPackRuleById,
  getProductsForPack,
  SETS,
} from '../services/cardCatalog.ts';
import { PackCard } from '../components/PackCard.tsx';

interface PackShopProps {
  preferredLanguage: Language;
  onNavigate: (hash: string) => void;
}

export function PackShop({ preferredLanguage, onNavigate }: PackShopProps) {
  const [langFilter, setLangFilter] = useState<'all' | Language>('all');
  const [packTypeFilter, setPackTypeFilter] = useState<'all' | PackType>('all');

  const items = SETS.map((setConfig) => {
    const packDef = getPackById(`${setConfig.setId}-pack`)!;
    const rule = getPackRuleById(packDef.defaultRuleId)!;
    const containers = getProductsForPack(packDef.packId);
    const singleProduct = containers.find((c) => c.containerType === 'single-pack')!;
    const multiContainer = containers.find((c) => c.containerType !== 'single-pack');
    return { setConfig, packDef, rule, singleProduct, multiContainer };
  }).filter(({ setConfig, packDef }) => {
    if (langFilter !== 'all' && setConfig.language !== langFilter) return false;
    if (packTypeFilter !== 'all' && packDef.packType !== packTypeFilter) return false;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 0.3rem', fontSize: '1.6rem' }}>Pack Shop</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Choose a verified Japanese or English set. Japanese and English datasets are completely
            independent. (Preferred default: {preferredLanguage.toUpperCase()})
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
          <div className="pill-group" role="group" aria-label="Filter by language">
            <button
              type="button"
              className={`pill-btn ${langFilter === 'all' ? 'active' : ''}`}
              onClick={() => setLangFilter('all')}
            >
              All ({SETS.length})
            </button>
            <button
              type="button"
              className={`pill-btn ${langFilter === 'ja' ? 'active' : ''}`}
              onClick={() => setLangFilter('ja')}
            >
              Japanese (JA)
            </button>
            <button
              type="button"
              className={`pill-btn ${langFilter === 'en' ? 'active' : ''}`}
              onClick={() => setLangFilter('en')}
            >
              English (EN)
            </button>
          </div>

          <select
            className="select"
            aria-label="Filter by product type"
            value={packTypeFilter}
            onChange={(e) => setPackTypeFilter(e.target.value as 'all' | PackType)}
          >
            <option value="all">All Pack Types</option>
            <option value="standard-booster">Standard Booster</option>
            <option value="enhanced-booster">Enhanced Booster</option>
            <option value="special-set">Special Set</option>
          </select>
        </div>
      </div>

      <div className="transparency-bar">
        <span>
          <strong>6 Verified Sets ({SETS.filter((s) => s.language === 'ja').length} JA / {SETS.filter((s) => s.language === 'en').length} EN):</strong>{' '}
          Open Single Packs, 10× Multi-Opens, or sealed Booster Boxes / Bundles (with optional
          community-estimated box ratios on Japanese SV boxes).
        </span>
      </div>

      {items.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          No sets match the current language and product type filters.
        </div>
      ) : (
        <div className="shop-grid">
          {items.map(({ setConfig, packDef, rule, singleProduct, multiContainer }) => (
            <PackCard
              key={setConfig.setId}
              setConfig={setConfig}
              packDef={packDef}
              rule={rule}
              singleProduct={singleProduct}
              multiContainer={multiContainer}
              onOpenSingle={(productId) => onNavigate(`#/open/${productId}`)}
              onViewCollection={(setId) => onNavigate(`#/collection/${setId}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
