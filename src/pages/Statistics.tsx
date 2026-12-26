import { useMemo, useState } from 'react';
import type { Card, CardVariant, Language } from '../types/card.ts';
import type { UserSettings } from '../types/storage.ts';
import type { AppStorageState } from '../services/storage.ts';
import {
  getCardById,
  getCardImageUrl,
  getPackById,
  getPackRuleById,
  getProductById,
  getSetById,
  getUnitPackVirtualPrice,
  SETS,
} from '../services/cardCatalog.ts';
import {
  computePullStatistics,
  computeTheoreticalPerPackRates,
  getPacksOpenedToday,
} from '../services/statistics.ts';
import { CANONICAL_RARITY_ORDER, RARITY_LABELS } from '../data/rarityMap.ts';
import { CANONICAL_VARIANT_ORDER, VARIANT_LABELS } from '../data/variantPolicies.ts';
import { CardDetailModal } from '../components/CardDetailModal.tsx';

interface StatisticsProps {
  state: AppStorageState;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onNavigate: (hash: string) => void;
}

export function Statistics({ state, onUpdateSettings, onNavigate }: StatisticsProps) {
  const [activeTab, setActiveTab] = useState<'stats' | 'history'>('stats');
  const [statsSetFilter, setStatsSetFilter] = useState<string>('all');
  const [statsModeFilter, setStatsModeFilter] = useState<'all' | 'standard' | 'custom'>('standard');

  const [historyLangFilter, setHistoryLangFilter] = useState<'all' | Language>('all');
  const [historySetFilter, setHistorySetFilter] = useState<string>('all');
  const [historyModeFilter, setHistoryModeFilter] = useState<'all' | 'standard' | 'custom'>('all');
  const [godOnly, setGodOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [limitInput, setLimitInput] = useState<string>(
    state.settings.dailyPackLimit ? String(state.settings.dailyPackLimit) : ''
  );
  const [limitSavedMsg, setLimitSavedMsg] = useState<string | null>(null);

  const [inspected, setInspected] = useState<{ card: Card; variant: CardVariant } | null>(null);

  const packsToday = useMemo(() => getPacksOpenedToday(state.history), [state.history]);

  const allTimeStats = useMemo(
    () =>
      computePullStatistics(state.history, getCardById, getUnitPackVirtualPrice, {
        setId: 'all',
        mode: 'all',
      }),
    [state.history]
  );

  const filteredStats = useMemo(
    () =>
      computePullStatistics(state.history, getCardById, getUnitPackVirtualPrice, {
        setId: statsSetFilter,
        mode: statsModeFilter,
      }),
    [state.history, statsSetFilter, statsModeFilter]
  );

  const selectedTheoretical = useMemo(() => {
    if (statsSetFilter === 'all') return null;
    const packDef = getPackById(`${statsSetFilter}-pack`);
    if (!packDef) return null;
    const rule = getPackRuleById(packDef.defaultRuleId);
    if (!rule) return null;
    return {
      rule,
      rates: computeTheoreticalPerPackRates(rule),
    };
  }, [statsSetFilter]);

  const filteredHistory = useMemo(() => {
    return state.history.filter((rec) => {
      if (historyLangFilter !== 'all' && rec.language !== historyLangFilter) return false;
      if (historySetFilter !== 'all' && rec.setId !== historySetFilter) return false;
      if (historyModeFilter !== 'all' && rec.mode !== historyModeFilter) return false;
      if (godOnly && !rec.isGodPack) return false;
      return true;
    });
  }, [state.history, historyLangFilter, historySetFilter, historyModeFilter, godOnly]);

  const handleSaveLimit = () => {
    const trimmed = limitInput.trim();
    if (!trimmed) {
      onUpdateSettings({ dailyPackLimit: null });
      setLimitSavedMsg('Daily pack limit disabled.');
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 9999) {
      setLimitSavedMsg('Enter a whole number between 1 and 9999 (or clear to disable).');
      return;
    }
    onUpdateSettings({ dailyPackLimit: parsed });
    setLimitSavedMsg(`Daily pack limit set to ${parsed} packs/day.`);
  };

  const handleClearLimit = () => {
    setLimitInput('');
    onUpdateSettings({ dailyPackLimit: null });
    setLimitSavedMsg('Daily pack limit disabled.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '0.75rem',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.6rem' }}>
            Pull Statistics &amp; History
          </h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Tracked locally from your rolling {state.history.length} / 500 recent pack openings.
            Virtual spend reflects MSRP only — no real money is ever charged.
          </p>
        </div>

        <div className="pill-group" role="tablist" aria-label="Statistics sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stats'}
            className={`pill-btn ${activeTab === 'stats' ? 'active' : ''}`}
            onClick={() => setActiveTab('stats')}
          >
            Pull Statistics &amp; Budget
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            className={`pill-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            Opening History ({state.history.length})
          </button>
        </div>
      </div>

      {/* Virtual Budget & Daily Limit Panel */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Simulated Spend (JPY)</div>
            <div className="stat-value">
              ¥{Math.round(allTimeStats.virtualSpend.JPY).toLocaleString()}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Simulated Spend (USD)</div>
            <div className="stat-value">${allTimeStats.virtualSpend.USD.toFixed(2)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Boxes / Bundles Completed</div>
            <div className="stat-value">{state.completedBoxes}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Packs Opened Today</div>
            <div className="stat-value">
              {packsToday}
              {state.settings.dailyPackLimit ? (
                <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
                  {' '}
                  / {state.settings.dailyPackLimit}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.6rem',
            borderTop: '1px solid var(--border)',
            paddingTop: '0.85rem',
          }}
        >
          <label htmlFor="daily-limit-input" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
            Optional Daily Pack Limit (Default: Off):
          </label>
          <input
            id="daily-limit-input"
            type="number"
            min={1}
            max={9999}
            placeholder="Off"
            className="input"
            style={{ width: '100px', padding: '0.36rem 0.6rem' }}
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveLimit}>
            Save Limit
          </button>
          <button type="button" className="btn btn-sm" onClick={handleClearLimit}>
            Disable
          </button>
          {limitSavedMsg && (
            <span style={{ fontSize: '0.82rem', color: 'var(--accent)' }}>{limitSavedMsg}</span>
          )}
        </div>
      </section>

      {activeTab === 'stats' ? (
        <>
          <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Pull Breakdown</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                <select
                  className="select"
                  aria-label="Filter statistics by set"
                  value={statsSetFilter}
                  onChange={(e) => setStatsSetFilter(e.target.value)}
                >
                  <option value="all">All 6 Sets</option>
                  {SETS.map((s) => (
                    <option key={s.setId} value={s.setId}>
                      [{s.language.toUpperCase()}] {s.name} ({s.sourceSetId})
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label="Filter statistics by mode"
                  value={statsModeFilter}
                  onChange={(e) =>
                    setStatsModeFilter(e.target.value as 'all' | 'standard' | 'custom')
                  }
                >
                  <option value="standard">Standard Mode Only</option>
                  <option value="all">All Modes (incl. Custom)</option>
                  <option value="custom">Custom Mode Only</option>
                </select>
              </div>
            </div>

            {statsModeFilter !== 'standard' && (
              <div className="notice-banner" style={{ padding: '0.55rem 0.85rem', fontSize: '0.82rem' }}>
                Includes user-configured <strong>Custom Mode</strong> pulls. Switch back to{' '}
                <em>Standard Mode Only</em> to compare fairly against community baseline rates.
              </div>
            )}

            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-label">Packs in Filter</div>
                <div className="stat-value">{filteredStats.totalPacks}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Total Cards Pulled</div>
                <div className="stat-value">{filteredStats.totalCards}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">New vs Duplicate</div>
                <div className="stat-value" style={{ fontSize: '1.25rem' }}>
                  {filteredStats.newPulls} / {filteredStats.duplicatePulls}
                  <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {filteredStats.totalCards > 0
                      ? `${((filteredStats.newPulls / filteredStats.totalCards) * 100).toFixed(1)}% new`
                      : '0% new'}
                  </span>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">God / Demi-God Packs</div>
                <div className="stat-value" style={{ color: 'var(--gold-bright)' }}>
                  {filteredStats.godPacks}
                </div>
              </div>
            </div>

            {selectedTheoretical && statsModeFilter === 'standard' && (
              <div className="transparency-bar" style={{ fontSize: '0.8rem' }}>
                <strong>Comparison Basis:</strong> Configured expected cards/pack come from{' '}
                <em>community-estimated weights</em> (not official published pull rates). Small
                sample sizes naturally fluctuate around theoretical expectations.
              </div>
            )}

            {/* Rarity Table */}
            <div className="table-scroll">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Rarity</th>
                    <th className="num">Pulled</th>
                    <th className="num">Your Avg / Pack</th>
                    {selectedTheoretical && <th className="num">Configured / Pack (Est.)</th>}
                    {selectedTheoretical && <th className="num">Diff</th>}
                  </tr>
                </thead>
                <tbody>
                  {CANONICAL_RARITY_ORDER.map((rarity) => {
                    const count = filteredStats.rarityCounts[rarity];
                    const obs =
                      filteredStats.totalPacks > 0 ? count / filteredStats.totalPacks : 0;
                    const theo = selectedTheoretical?.rates.perPackRarity[rarity] ?? 0;
                    if (selectedTheoretical && theo === 0 && count === 0) return null;
                    const diff = obs - theo;
                    return (
                      <tr key={rarity}>
                        <td>
                          <strong>{RARITY_LABELS[rarity].short}</strong>{' '}
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                            {RARITY_LABELS[rarity].en}
                          </span>
                        </td>
                        <td className="num">{count}</td>
                        <td className="num">{obs.toFixed(3)}</td>
                        {selectedTheoretical && <td className="num">{theo.toFixed(3)}</td>}
                        {selectedTheoretical && (
                          <td
                            className="num"
                            style={{
                              color:
                                filteredStats.totalPacks === 0
                                  ? 'var(--text-muted)'
                                  : diff >= 0
                                    ? '#4ade80'
                                    : '#fca5a5',
                            }}
                          >
                            {filteredStats.totalPacks === 0
                              ? '—'
                              : `${diff >= 0 ? '+' : ''}${diff.toFixed(3)}`}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Variant Table */}
            <div className="table-scroll">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Card Finish / Variant</th>
                    <th className="num">Pulled</th>
                    <th className="num">Your Avg / Pack</th>
                    {selectedTheoretical && <th className="num">Configured / Pack (Est.)</th>}
                  </tr>
                </thead>
                <tbody>
                  {CANONICAL_VARIANT_ORDER.map((variant) => {
                    const count = filteredStats.variantCounts[variant];
                    const obs =
                      filteredStats.totalPacks > 0 ? count / filteredStats.totalPacks : 0;
                    const theo = selectedTheoretical?.rates.perPackVariant[variant] ?? 0;
                    if (selectedTheoretical && theo === 0 && count === 0) return null;
                    return (
                      <tr key={variant}>
                        <td>{VARIANT_LABELS[variant].label}</td>
                        <td className="num">{count}</td>
                        <td className="num">{obs.toFixed(3)}</td>
                        {selectedTheoretical && <td className="num">{theo.toFixed(3)}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.55rem',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <select
                className="select"
                aria-label="Filter history by language"
                value={historyLangFilter}
                onChange={(e) => setHistoryLangFilter(e.target.value as 'all' | Language)}
              >
                <option value="all">All Languages</option>
                <option value="ja">Japanese (JA)</option>
                <option value="en">English (EN)</option>
              </select>

              <select
                className="select"
                aria-label="Filter history by set"
                value={historySetFilter}
                onChange={(e) => setHistorySetFilter(e.target.value)}
              >
                <option value="all">All Sets</option>
                {SETS.map((s) => (
                  <option key={s.setId} value={s.setId}>
                    [{s.language.toUpperCase()}] {s.name}
                  </option>
                ))}
              </select>

              <select
                className="select"
                aria-label="Filter history by mode"
                value={historyModeFilter}
                onChange={(e) =>
                  setHistoryModeFilter(e.target.value as 'all' | 'standard' | 'custom')
                }
              >
                <option value="all">All Modes</option>
                <option value="standard">Standard Only</option>
                <option value="custom">Custom Only</option>
              </select>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.84rem',
                  color: 'var(--text-soft)',
                }}
              >
                <input
                  type="checkbox"
                  checked={godOnly}
                  onChange={(e) => setGodOnly(e.target.checked)}
                />
                God Packs Only
              </label>
            </div>

            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Showing {filteredHistory.length} records
            </span>
          </div>

          {filteredHistory.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)' }}>
              <p style={{ marginTop: 0 }}>No pack openings match these filters yet.</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNavigate('#/shop')}
              >
                Go to Pack Shop
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {filteredHistory.map((rec) => {
                const setCfg = getSetById(rec.setId);
                const prod = getProductById(rec.productId);
                const newCount = rec.pulls.filter((p) => p.isNew).length;
                const dupCount = rec.pulls.length - newCount;
                const isExpanded = expandedId === rec.openingId;

                return (
                  <div key={rec.openingId} className="history-entry">
                    <button
                      type="button"
                      className="history-entry-header"
                      onClick={() => setExpandedId(isExpanded ? null : rec.openingId)}
                      aria-expanded={isExpanded}
                    >
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                        <span className={`tag tag-${rec.language}`}>
                          {rec.language.toUpperCase()}
                        </span>
                        <strong>{setCfg?.name ?? rec.setId}</strong>
                        {prod && (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {prod.label}
                          </span>
                        )}
                        {rec.mode === 'custom' && (
                          <span
                            className="tag"
                            style={{
                              borderColor: 'var(--gold)',
                              color: 'var(--gold-bright)',
                              background: 'rgba(245, 158, 11, 0.16)',
                            }}
                          >
                            CUSTOM
                          </span>
                        )}
                        {rec.isGodPack && (
                          <span
                            className="tag"
                            style={{
                              borderColor: 'var(--gold-bright)',
                              color: 'var(--gold-bright)',
                            }}
                          >
                            GOD PACK
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem' }}>
                        <span className="tag tag-new">+{newCount} new</span>
                        <span className="tag">{dupCount} dup</span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {new Date(rec.timestamp).toLocaleString()}
                        </span>
                        <span style={{ color: 'var(--accent)' }}>{isExpanded ? 'Hide' : 'View'}</span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="history-pulls-grid">
                        {rec.pulls.map((pull, idx) => {
                          const card = getCardById(pull.cardId);
                          if (!card) return null;
                          return (
                            <button
                              key={`${rec.openingId}-${idx}`}
                              type="button"
                              className="history-pull-chip"
                              onClick={() => setInspected({ card, variant: pull.variant })}
                            >
                              <img
                                src={getCardImageUrl(card, 'low')}
                                alt={card.name}
                                loading="lazy"
                              />
                              <div className="history-pull-info">
                                <span className="history-pull-name">
                                  #{card.localId} {card.name}
                                </span>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                  {RARITY_LABELS[card.rarity].short} ·{' '}
                                  {VARIANT_LABELS[pull.variant].short}
                                  {pull.isNew ? ' · NEW' : ''}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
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
    </div>
  );
}
