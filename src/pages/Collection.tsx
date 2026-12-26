import { useMemo, useRef, useState } from 'react';
import type { Card, CardVariant, Language, NormalizedRarity } from '../types/card.ts';
import type { AppStorageState, BackupImportStats } from '../services/storage.ts';
import {
  makeCollectionKey,
  serializeBackup,
  validateAndPrepareBackupImport,
} from '../services/storage.ts';
import {
  ALL_CARDS,
  getCardsBySet,
  getSetById,
  isKnownCardVariant,
  SETS,
} from '../services/cardCatalog.ts';
import { CANONICAL_RARITY_ORDER, RARITY_LABELS } from '../data/rarityMap.ts';
import { CANONICAL_VARIANT_ORDER, VARIANT_LABELS } from '../data/variantPolicies.ts';
import { CardDisplay } from '../components/CardDisplay.tsx';
import { CardDetailModal } from '../components/CardDetailModal.tsx';

type ViewMode = 'master' | 'collected' | 'missing' | 'duplicates';

interface CollectionProps {
  initialSetId?: string;
  state: AppStorageState;
  onImportState: (nextState: AppStorageState) => void;
  onResetState: () => void;
}

interface CardVariantRow {
  card: Card;
  variant: CardVariant;
  quantity: number;
}

export function Collection({
  initialSetId,
  state,
  onImportState,
  onResetState,
}: CollectionProps) {
  const initialSet = initialSetId && getSetById(initialSetId) ? initialSetId : 'ja-sv2a';
  const [viewMode, setViewMode] = useState<ViewMode>('master');
  const [languageFilter, setLanguageFilter] = useState<'all' | Language>(
    initialSetId && getSetById(initialSetId) ? getSetById(initialSetId)!.language : 'all'
  );
  const [setFilter, setSetFilter] = useState<string>(initialSet);
  const [rarityFilter, setRarityFilter] = useState<'all' | NormalizedRarity>('all');
  const [variantFilter, setVariantFilter] = useState<'all' | CardVariant>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspected, setInspected] = useState<{ card: Card; variant: CardVariant } | null>(null);

  // Backup import / reset modal states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    sanitizedState: AppStorageState;
    stats: BackupImportStats;
  } | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const visibleSets = useMemo(() => {
    if (languageFilter === 'all') return SETS;
    return SETS.filter((s) => s.language === languageFilter);
  }, [languageFilter]);

  // Cards in current language + set scope (used for dual completion bars)
  const scopedCards = useMemo(() => {
    if (setFilter !== 'all') {
      return getCardsBySet(setFilter);
    }
    if (languageFilter === 'all') {
      return ALL_CARDS;
    }
    return ALL_CARDS.filter((c) => c.language === languageFilter);
  }, [languageFilter, setFilter]);

  const progress = useMemo(() => {
    let totalVariants = 0;
    let ownedVariants = 0;
    let ownedBaseCards = 0;

    for (const card of scopedCards) {
      let cardOwned = false;
      for (const variant of card.availableVariants) {
        totalVariants += 1;
        const entry = state.collection[makeCollectionKey(card.cardId, variant)];
        if (entry && entry.quantity > 0) {
          ownedVariants += 1;
          cardOwned = true;
        }
      }
      if (cardOwned) ownedBaseCards += 1;
    }

    return {
      totalBaseCards: scopedCards.length,
      ownedBaseCards,
      basePct: scopedCards.length ? (ownedBaseCards / scopedCards.length) * 100 : 0,
      totalVariants,
      ownedVariants,
      masterPct: totalVariants ? (ownedVariants / totalVariants) * 100 : 0,
    };
  }, [scopedCards, state.collection]);

  const filteredRows = useMemo<CardVariantRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows: CardVariantRow[] = [];

    for (const card of scopedCards) {
      if (rarityFilter !== 'all' && card.rarity !== rarityFilter) continue;
      if (q) {
        const matchName = card.name.toLowerCase().includes(q);
        const matchLocal = card.localId.toLowerCase().includes(q);
        const matchSource = card.sourceCardId.toLowerCase().includes(q);
        if (!matchName && !matchLocal && !matchSource) continue;
      }

      for (const variant of card.availableVariants) {
        if (variantFilter !== 'all' && variant !== variantFilter) continue;
        const entry = state.collection[makeCollectionKey(card.cardId, variant)];
        const quantity = entry?.quantity ?? 0;

        if (viewMode === 'collected' && quantity < 1) continue;
        if (viewMode === 'missing' && quantity > 0) continue;
        if (viewMode === 'duplicates' && quantity < 2) continue;

        rows.push({ card, variant, quantity });
      }
    }

    return rows;
  }, [scopedCards, rarityFilter, variantFilter, searchQuery, viewMode, state.collection]);

  const handleLanguageChange = (nextLang: 'all' | Language) => {
    setLanguageFilter(nextLang);
    if (nextLang !== 'all' && setFilter !== 'all') {
      const currentSet = getSetById(setFilter);
      if (currentSet && currentSet.language !== nextLang) {
        const firstInLang = SETS.find((s) => s.language === nextLang);
        setSetFilter(firstInLang ? firstInLang.setId : 'all');
      }
    }
  };

  const handleExportBackup = () => {
    const json = serializeBackup(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ptcg-pack-simulator-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setBannerMessage({
      type: 'success',
      text: `Exported JSON backup (${Object.keys(state.collection).length} owned variants, ${state.history.length} recent openings).`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const validated = validateAndPrepareBackupImport(text, isKnownCardVariant);
      if (!validated.ok) {
        setBannerMessage({ type: 'error', text: validated.error });
        return;
      }
      setPendingImport({
        sanitizedState: validated.sanitizedState,
        stats: validated.stats,
      });
    } catch {
      setBannerMessage({ type: 'error', text: 'Could not read the selected backup file.' });
    }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    onImportState(pendingImport.sanitizedState);
    const { importedCollectionEntries, importedHistoryRecords, skippedCollectionEntries } =
      pendingImport.stats;
    const skippedNote =
      skippedCollectionEntries > 0
        ? ` Skipped ${skippedCollectionEntries} unknown or retired card entries.`
        : '';
    setBannerMessage({
      type: 'success',
      text: `Backup restored: ${importedCollectionEntries} owned variants and ${importedHistoryRecords} recent opening records.${skippedNote}`,
    });
    setPendingImport(null);
  };

  const confirmReset = () => {
    onResetState();
    setShowResetConfirm(false);
    setBannerMessage({
      type: 'success',
      text: 'Local collection and opening history have been cleared.',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '0.85rem',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.6rem' }}>Collection &amp; Set Binder</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Track every card and pack-pullable finish across your Japanese and English binders.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExportBackup}>
            Export JSON Backup
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setShowResetConfirm(true)}
          >
            Reset Local Data
          </button>
        </div>
      </div>

      {bannerMessage && (
        <div
          className="panel"
          style={{
            padding: '0.75rem 1rem',
            borderColor: bannerMessage.type === 'error' ? 'var(--red)' : 'var(--green)',
            background:
              bannerMessage.type === 'error'
                ? 'rgba(239, 68, 68, 0.12)'
                : 'rgba(34, 197, 94, 0.12)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            fontSize: '0.88rem',
          }}
        >
          <span>{bannerMessage.text}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setBannerMessage(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Dual Completion Metrics */}
      <section className="panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: '0.35rem' }}>
            <strong>Base Set Completion (by Card #)</strong>
            <span>
              {progress.ownedBaseCards} / {progress.totalBaseCards} ({progress.basePct.toFixed(1)}%)
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress.basePct}%` }} />
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: '0.35rem' }}>
            <strong>Master Variant Completion (cardId::variant)</strong>
            <span>
              {progress.ownedVariants} / {progress.totalVariants} ({progress.masterPct.toFixed(1)}%)
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill master" style={{ width: `${progress.masterPct}%` }} />
          </div>
        </div>
      </section>

      {/* View Tabs & Filters */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="pill-group" role="tablist" aria-label="Collection view mode">
            {(
              [
                ['master', 'Master Set (All)'],
                ['collected', 'Collected'],
                ['missing', 'Missing'],
                ['duplicates', 'Duplicates (2+)'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={viewMode === mode}
                className={`pill-btn ${viewMode === mode ? 'active' : ''}`}
                onClick={() => setViewMode(mode)}
              >
                {label}
              </button>
            ))}
          </div>

          <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Showing <strong>{filteredRows.length}</strong> variant slots
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
          <select
            className="select"
            aria-label="Filter by language"
            value={languageFilter}
            onChange={(e) => handleLanguageChange(e.target.value as 'all' | Language)}
          >
            <option value="all">All Languages</option>
            <option value="ja">Japanese (JA)</option>
            <option value="en">English (EN)</option>
          </select>

          <select
            className="select"
            aria-label="Filter by set"
            value={setFilter}
            onChange={(e) => setSetFilter(e.target.value)}
          >
            <option value="all">All Sets in Language</option>
            {visibleSets.map((s) => (
              <option key={s.setId} value={s.setId}>
                [{s.language.toUpperCase()}] {s.name} ({s.sourceSetId})
              </option>
            ))}
          </select>

          <select
            className="select"
            aria-label="Filter by rarity"
            value={rarityFilter}
            onChange={(e) => setRarityFilter(e.target.value as 'all' | NormalizedRarity)}
          >
            <option value="all">All Rarities</option>
            {CANONICAL_RARITY_ORDER.map((r) => (
              <option key={r} value={r}>
                {RARITY_LABELS[r].short} — {RARITY_LABELS[r].en}
              </option>
            ))}
          </select>

          <select
            className="select"
            aria-label="Filter by craft variant"
            value={variantFilter}
            onChange={(e) => setVariantFilter(e.target.value as 'all' | CardVariant)}
          >
            <option value="all">All Variants</option>
            {CANONICAL_VARIANT_ORDER.map((v) => (
              <option key={v} value={v}>
                {VARIANT_LABELS[v].label}
              </option>
            ))}
          </select>

          <input
            type="search"
            className="input"
            style={{ flex: '1 1 190px' }}
            placeholder="Search card name or # (e.g. 001, Pikachu)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </section>

      {/* Card Grid */}
      {filteredRows.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2.5rem 1rem' }}>
          No cards match the selected view and filters.
        </div>
      ) : (
        <div className="card-grid">
          {filteredRows.map(({ card, variant, quantity }) => (
            <CardDisplay
              key={`${card.cardId}::${variant}`}
              card={card}
              variant={variant}
              quality="low"
              ownedCount={quantity}
              dimmed={quantity === 0}
              onClick={() => setInspected({ card, variant })}
            />
          ))}
        </div>
      )}

      {inspected && (
        <CardDetailModal
          card={inspected.card}
          activeVariant={inspected.variant}
          collection={state.collection}
          onSelectVariant={(variant) =>
            setInspected((prev) => (prev ? { ...prev, variant } : null))
          }
          onClose={() => setInspected(null)}
        />
      )}

      {/* Overwrite Confirmation Dialog for JSON Backup Import */}
      {pendingImport && (
        <div
          className="modal-backdrop"
          onClick={() => setPendingImport(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm backup import"
        >
          <div className="modal-content" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem' }}>Overwrite Local Collection?</h2>
            <p style={{ margin: '0 0 0.85rem', fontSize: '0.9rem', color: 'var(--text-soft)' }}>
              Importing this backup (exported {pendingImport.stats.exportedAt.slice(0, 19).replace('T', ' ')})
              will replace your current local collection, opening history, and settings.
            </p>
            <ul style={{ margin: '0 0 1rem', paddingLeft: '1.2rem', fontSize: '0.88rem', color: 'var(--text-soft)' }}>
              <li>Owned card variants to restore: <strong>{pendingImport.stats.importedCollectionEntries}</strong></li>
              <li>Recent opening records to restore: <strong>{pendingImport.stats.importedHistoryRecords}</strong></li>
              {pendingImport.stats.skippedCollectionEntries > 0 && (
                <li style={{ color: '#fcd34d' }}>
                  Unknown / retired card entries to skip: <strong>{pendingImport.stats.skippedCollectionEntries}</strong>
                </li>
              )}
            </ul>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn" onClick={() => setPendingImport(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmImport}>
                Confirm &amp; Overwrite
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Local Data Confirmation Dialog */}
      {showResetConfirm && (
        <div
          className="modal-backdrop"
          onClick={() => setShowResetConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm reset local data"
        >
          <div className="modal-content" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem' }}>Clear Local Collection?</h2>
            <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: 'var(--text-soft)' }}>
              This will permanently erase your local collection and opening history unless you have
              exported a JSON backup.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn" onClick={() => setShowResetConfirm(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmReset}>
                Yes, Clear Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
