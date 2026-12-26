import { useEffect, useMemo, useState } from 'react';
import type { CardVariant } from '../types/card.ts';
import type { GeneratedPack, GeneratedPackCard } from '../types/product.ts';
import type { CustomPackRuleConfig, OpeningRecord, PulledCardRef } from '../types/storage.ts';
import type { AppStorageState } from '../services/storage.ts';
import {
  getCardById,
  getCardImageUrl,
  getCardPoolForSet,
  getPackById,
  getPackRuleById,
  getProductById,
  getProductsForPack,
  getSetById,
  PRODUCTS,
} from '../services/cardCatalog.ts';
import { generateBox, generatePack } from '../engine/packSimulator.ts';
import { buildEffectivePackRule, getPacksOpenedToday } from '../services/statistics.ts';
import { PackTearStage } from '../components/PackTearStage.tsx';
import { CardStackReveal } from '../components/CardStackReveal.tsx';
import { CardReveal } from '../components/CardReveal.tsx';
import { MultiPackSummary } from '../components/MultiPackSummary.tsx';
import { CustomOddsModal } from '../components/CustomOddsModal.tsx';
import { CardDetailModal } from '../components/CardDetailModal.tsx';
import { RARITY_LABELS } from '../data/rarityMap.ts';
import { VARIANT_LABELS } from '../data/variantPolicies.ts';
import type { ConsumeBoxPacksResult, RecordMultipleOpeningsResult } from '../services/storage.ts';

type OpeningPhase =
  | 'sealed'
  | 'tearing'
  | 'stack'
  | 'summary'
  | 'multi-summary'
  | 'box-ready';

interface OpenPackProps {
  productId: string;
  state: AppStorageState;
  onRecordPack: (pack: GeneratedPack, productId: string) => {
    pulls: PulledCardRef[];
    newCount: number;
    duplicateCount: number;
  };
  onRecordMultiplePacks: (
    packs: GeneratedPack[],
    productId: string
  ) => RecordMultipleOpeningsResult;
  onStartBox: (params: {
    containerId: string;
    packs: GeneratedPack[];
    mode: 'standard' | 'custom';
    useBoxGuarantees: boolean;
  }) => void;
  onConsumeBoxPacks: (count: number) => ConsumeBoxPacksResult | null;
  onAbandonBox: () => void;
  onSaveCustomRule: (packId: string, config: CustomPackRuleConfig) => void;
  onDeleteCustomRule: (packId: string) => void;
  onNavigate: (hash: string) => void;
}

const NOTABLE_RARITIES = new Set(['R', 'RR', 'ACE', 'AR', 'SR', 'SAR', 'UR']);

function preloadPackImages(pack: GeneratedPack): void {
  if (typeof Image === 'undefined') return;
  for (const item of pack.cards) {
    const img = new Image();
    img.src = getCardImageUrl(item.card, 'high');
  }
}

export function OpenPack({
  productId,
  state,
  onRecordPack,
  onRecordMultiplePacks,
  onStartBox,
  onConsumeBoxPacks,
  onAbandonBox,
  onSaveCustomRule,
  onDeleteCustomRule,
  onNavigate,
}: OpenPackProps) {
  const activeProduct =
    getProductById(productId) ??
    getProductById(
      `${state.settings.preferredLanguage === 'ja' ? 'ja-sv2a' : 'en-sv08'}-single`
    ) ??
    PRODUCTS[0];

  const isContainerProduct = activeProduct.containerType !== 'single-pack';
  const packDef = getPackById(activeProduct.packId)!;
  const setConfig = getSetById(packDef.setId)!;
  const baseRule = getPackRuleById(packDef.defaultRuleId)!;
  const customConfig = state.customRules[packDef.packId];
  const effectiveRule = useMemo(
    () => buildEffectivePackRule(baseRule, customConfig),
    [baseRule, customConfig]
  );
  const isCustomMode = effectiveRule.mode === 'custom';

  const matchingActiveBox =
    state.activeBox && state.activeBox.productId === activeProduct.productId
      ? state.activeBox
      : null;

  const packContainers = getProductsForPack(packDef.packId);
  const defaultBoxGuarantees = Boolean(activeProduct.boxGuarantees && !isCustomMode);

  const [phase, setPhase] = useState<OpeningPhase>(() =>
    isContainerProduct ? 'box-ready' : 'sealed'
  );
  const [useBoxGuarantees, setUseBoxGuarantees] = useState<boolean>(defaultBoxGuarantees);
  const [currentPack, setCurrentPack] = useState<GeneratedPack | null>(null);
  const [pullRefs, setPullRefs] = useState<PulledCardRef[]>([]);
  const [summaryCounts, setSummaryCounts] = useState<{ newCount: number; duplicateCount: number }>({
    newCount: 0,
    duplicateCount: 0,
  });
  const [multiBatch, setMultiBatch] = useState<{
    title: string;
    packs: GeneratedPack[];
    records: OpeningRecord[];
    totalNewCount: number;
    totalDuplicateCount: number;
    boxCompleted: boolean;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showAbandonConfirm, setShowAbandonConfirm] = useState(false);
  const [inspected, setInspected] = useState<{
    card: GeneratedPackCard['card'];
    variant: CardVariant;
  } | null>(null);

  // Reset stage state when switching product via URL hash / browser navigation
  useEffect(() => {
    setCurrentPack(null);
    setPullRefs([]);
    setMultiBatch(null);
    setErrorMessage(null);
    setShowAbandonConfirm(false);
    setUseBoxGuarantees(Boolean(activeProduct.boxGuarantees && !isCustomMode));
    setPhase(isContainerProduct ? 'box-ready' : 'sealed');
    // Intentionally keyed only on activeProduct.productId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProduct.productId]);

  const packsToday = useMemo(() => getPacksOpenedToday(state.history), [state.history]);
  const dailyLimit = state.settings.dailyPackLimit ?? null;
  const remainingQuota = dailyLimit !== null ? Math.max(0, dailyLimit - packsToday) : null;

  const checkDailyQuota = (neededPacks: number): boolean => {
    if (remainingQuota === null) return true;
    if (neededPacks > remainingQuota) {
      setErrorMessage(
        `Daily pack limit reached (${packsToday} / ${dailyLimit} opened today; need ${neededPacks} more). Adjust or disable the limit in Stats & History.`
      );
      return false;
    }
    return true;
  };

  const resetStageForProduct = (nextProductId: string) => {
    const nextProd = getProductById(nextProductId);
    setCurrentPack(null);
    setPullRefs([]);
    setMultiBatch(null);
    setErrorMessage(null);
    setUseBoxGuarantees(Boolean(nextProd?.boxGuarantees && !(nextProd && state.customRules[nextProd.packId])));
    setPhase(nextProd && nextProd.containerType !== 'single-pack' ? 'box-ready' : 'sealed');
    onNavigate(`#/open/${nextProductId}`);
  };

  const generateSingleAndRecord = (): boolean => {
    if (!checkDailyQuota(1)) return false;
    setErrorMessage(null);
    const pool = getCardPoolForSet(setConfig.setId);
    const result = generatePack(pool, packDef, effectiveRule);
    if (!result.ok) {
      setErrorMessage(`${result.error.code}: ${result.error.message}`);
      return false;
    }

    const recorded = onRecordPack(result.pack, activeProduct.productId);
    preloadPackImages(result.pack);
    setCurrentPack(result.pack);
    setPullRefs(recorded.pulls);
    setSummaryCounts({
      newCount: recorded.newCount,
      duplicateCount: recorded.duplicateCount,
    });
    return true;
  };

  const handleOpenTenSingle = () => {
    if (!checkDailyQuota(10)) return;
    setErrorMessage(null);
    const pool = getCardPoolForSet(setConfig.setId);
    const packs: GeneratedPack[] = [];
    for (let i = 0; i < 10; i++) {
      const res = generatePack(pool, packDef, effectiveRule);
      if (!res.ok) {
        setErrorMessage(`${res.error.code}: ${res.error.message}`);
        return;
      }
      packs.push(res.pack);
    }
    const batch = onRecordMultiplePacks(packs, activeProduct.productId);
    setMultiBatch({
      title: `10-Pack Multi-Open — ${setConfig.name}${isCustomMode ? ' (CUSTOM ODDS)' : ''}`,
      packs,
      records: batch.records,
      totalNewCount: batch.totalNewCount,
      totalDuplicateCount: batch.totalDuplicateCount,
      boxCompleted: false,
    });
    setPhase('multi-summary');
  };

  const handleStartSealedBox = () => {
    setErrorMessage(null);
    const pool = getCardPoolForSet(setConfig.setId);
    const applyGuarantees = Boolean(activeProduct.boxGuarantees && useBoxGuarantees && !isCustomMode);
    const res = generateBox(pool, packDef, effectiveRule, activeProduct, undefined, applyGuarantees);
    if (!res.ok) {
      setErrorMessage(`${res.error.code}: ${res.error.message}`);
      return;
    }
    onStartBox({
      containerId: activeProduct.productId,
      packs: res.packs,
      mode: effectiveRule.mode,
      useBoxGuarantees: applyGuarantees,
    });
    setMultiBatch(null);
    setPhase('box-ready');
  };

  const handleBoxNextPackTear = (): boolean => {
    if (!checkDailyQuota(1)) return false;
    setErrorMessage(null);
    const consumed = onConsumeBoxPacks(1);
    if (!consumed || consumed.openedPacks.length === 0) {
      setErrorMessage('No remaining packs left in this box.');
      return false;
    }
    const nextPack = consumed.openedPacks[0];
    preloadPackImages(nextPack);
    setCurrentPack(nextPack);
    setPullRefs(consumed.records[0]?.pulls ?? []);
    setSummaryCounts({
      newCount: consumed.totalNewCount,
      duplicateCount: consumed.totalDuplicateCount,
    });
    setPhase('tearing');
    return true;
  };

  const handleBoxOpenBatch = (count: number) => {
    if (!matchingActiveBox) return;
    const actualCount = Math.min(count, matchingActiveBox.remainingPacks.length);
    if (!checkDailyQuota(actualCount)) return;
    setErrorMessage(null);
    const consumed = onConsumeBoxPacks(actualCount);
    if (!consumed) {
      setErrorMessage('Could not consume packs from the active box session.');
      return;
    }
    setMultiBatch({
      title: `${activeProduct.label} — Opened ${consumed.openedPacks.length} Pack${consumed.openedPacks.length === 1 ? '' : 's'}`,
      packs: consumed.openedPacks,
      records: consumed.records,
      totalNewCount: consumed.totalNewCount,
      totalDuplicateCount: consumed.totalDuplicateCount,
      boxCompleted: consumed.boxCompleted,
    });
    setPhase('multi-summary');
  };

  const handleTearStart = (): boolean => {
    if (isContainerProduct) {
      return handleBoxNextPackTear();
    }
    const ok = generateSingleAndRecord();
    if (ok) {
      setPhase('tearing');
    }
    return ok;
  };

  const handleTearComplete = () => {
    setPhase('stack');
  };

  const handleInstantReveal = () => {
    if (isContainerProduct && matchingActiveBox) {
      handleBoxOpenBatch(1);
      return;
    }
    if (generateSingleAndRecord()) {
      setPhase('summary');
    }
  };

  const handleOpenAnother = () => {
    setCurrentPack(null);
    setPullRefs([]);
    setMultiBatch(null);
    setErrorMessage(null);
    setPhase(isContainerProduct ? 'box-ready' : 'sealed');
  };

  const boxHitSummary = useMemo(() => {
    if (!matchingActiveBox) return null;
    let masterBalls = 0;
    let arCount = 0;
    let secretCount = 0;
    let rrCount = 0;
    let newCount = 0;
    for (const pull of matchingActiveBox.openedPulls) {
      if (pull.isNew) newCount++;
      if (pull.variant === 'reverse_masterball') masterBalls++;
      const card = getCardById(pull.cardId);
      if (!card) continue;
      if (card.rarity === 'AR') arCount++;
      if (card.rarity === 'RR') rrCount++;
      if (card.rarity === 'SR' || card.rarity === 'SAR' || card.rarity === 'UR') {
        secretCount++;
      }
    }
    return { masterBalls, arCount, secretCount, rrCount, newCount };
  }, [matchingActiveBox]);

  const notableHits = currentPack
    ? currentPack.cards.filter(
        (item) =>
          NOTABLE_RARITIES.has(item.card.rarity) ||
          item.variant === 'reverse_pokeball' ||
          item.variant === 'reverse_masterball'
      )
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.6rem' }}>Open Pack</h1>
          <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            {setConfig.name} ({setConfig.officialName}) · {activeProduct.label}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <label htmlFor="pack-selector" style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Product:
          </label>
          <select
            id="pack-selector"
            className="select"
            value={activeProduct.productId}
            onChange={(e) => resetStageForProduct(e.target.value)}
          >
            {PRODUCTS.map((prod) => {
              const pDef = getPackById(prod.packId)!;
              const sCfg = getSetById(pDef.setId)!;
              const kind =
                prod.containerType === 'single-pack'
                  ? 'Single'
                  : prod.containerType === 'booster-box'
                    ? `Box ${prod.packsPerContainer}p`
                    : `Bundle ${prod.packsPerContainer}p`;
              return (
                <option key={prod.productId} value={prod.productId}>
                  [{sCfg.language.toUpperCase()}] {sCfg.name} — {kind}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Container Quick Toggle (Single vs Box/Bundle for same set) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
        <div className="pill-group" role="group" aria-label="Choose container for this set">
          {packContainers.map((cont) => (
            <button
              key={cont.productId}
              type="button"
              className={`pill-btn ${cont.productId === activeProduct.productId ? 'active' : ''}`}
              onClick={() => resetStageForProduct(cont.productId)}
            >
              {cont.containerType === 'single-pack'
                ? 'Single Pack'
                : cont.containerType === 'booster-box'
                  ? `Booster Box (${cont.packsPerContainer})`
                  : `Bundle (${cont.packsPerContainer})`}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          {remainingQuota !== null && (
            <button
              type="button"
              className="tag"
              style={{
                cursor: 'pointer',
                borderColor: remainingQuota === 0 ? 'var(--red)' : 'var(--border-strong)',
                color: remainingQuota === 0 ? '#fecaca' : 'var(--text-soft)',
              }}
              onClick={() => onNavigate('#/stats')}
            >
              Daily Quota: {remainingQuota} / {dailyLimit} left
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowCustomModal(true)}
          >
            {isCustomMode ? 'Edit Custom Odds' : 'Custom Odds Mode'}
          </button>
        </div>
      </div>

      {/* Transparency / Custom Mode Banner */}
      {isCustomMode ? (
        <div
          className="notice-banner"
          style={{
            borderColor: 'var(--magenta)',
            background: 'rgba(236, 72, 153, 0.14)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <span>
            <strong>CUSTOM ODDS ACTIVE:</strong> Using your custom probability weights (isolated
            from Standard Mode and tagged <code>CUSTOM</code> in History &amp; Stats).
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onDeleteCustomRule(packDef.packId)}
          >
            Switch Back to Standard
          </button>
        </div>
      ) : (
        <div className="transparency-bar">
          <span>
            <strong>Official Pack Structure</strong> ({packDef.gameCardsPerPack} game cards
            {packDef.energyCardsPerPack > 0
              ? `; +${packDef.energyCardsPerPack} Energy & +${packDef.codeCardsPerPack} Code Card not simulated`
              : ''}
            ) + <strong>Community-Estimated Odds</strong> (Not official published pull rates).
          </span>
        </div>
      )}

      {errorMessage && (
        <div
          className="panel"
          style={{
            borderColor: 'var(--red)',
            color: '#fecaca',
            background: 'rgba(239, 68, 68, 0.12)',
          }}
        >
          <strong>Notice:</strong> {errorMessage}
        </div>
      )}

      {/* Active Box Dashboard Bar (when a sealed box/bundle is in progress) */}
      {isContainerProduct && matchingActiveBox && (
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
            <div>
              <strong>{matchingActiveBox.label}</strong>{' '}
              <span className="tag" style={{ marginLeft: '0.35rem' }}>
                {matchingActiveBox.useBoxGuarantees
                  ? 'Box Ratios (Est.)'
                  : 'Independent Random'}
              </span>
              {matchingActiveBox.mode === 'custom' && (
                <span className="tag" style={{ marginLeft: '0.35rem', borderColor: 'var(--magenta)', color: '#fbcfe8' }}>
                  CUSTOM
                </span>
              )}
            </div>
            <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>
              Opened {matchingActiveBox.openedCount} / {matchingActiveBox.totalPacks} ·{' '}
              <span style={{ color: 'var(--accent)' }}>
                {matchingActiveBox.remainingPacks.length} left
              </span>
            </span>
          </div>

          <div className="progress-track">
            <div
              className="progress-fill master"
              style={{
                width: `${(matchingActiveBox.openedCount / matchingActiveBox.totalPacks) * 100}%`,
              }}
            />
          </div>

          {boxHitSummary && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.78rem' }}>
              <span className="tag tag-new">New: {boxHitSummary.newCount}</span>
              <span className="tag">SR/SAR/UR: {boxHitSummary.secretCount}</span>
              <span className="tag">AR: {boxHitSummary.arCount}</span>
              <span className="tag">RR: {boxHitSummary.rrCount}</span>
              {boxHitSummary.masterBalls > 0 && (
                <span className="tag" style={{ borderColor: 'var(--purple)', color: '#e9d5ff' }}>
                  Master Ball: {boxHitSummary.masterBalls}
                </span>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => {
                setMultiBatch(null);
                setCurrentPack(null);
                setPhase('sealed');
              }}
            >
              Tear Next Pack (1×)
            </button>
            {matchingActiveBox.remainingPacks.length >= 2 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleBoxOpenBatch(10)}
              >
                Open Next {Math.min(10, matchingActiveBox.remainingPacks.length)} Packs
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handleBoxOpenBatch(matchingActiveBox.remainingPacks.length)}
            >
              Open All Remaining ({matchingActiveBox.remainingPacks.length})
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => setShowAbandonConfirm(true)}
            >
              Abandon Box
            </button>
          </div>
        </section>
      )}

      {/* Unstarted Container Setup Screen */}
      {isContainerProduct && !matchingActiveBox && phase === 'box-ready' && (
        <section
          className="panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '1rem',
            padding: '2rem 1.25rem',
          }}
        >
          <span className="tag tag-en">{activeProduct.containerType.toUpperCase()}</span>
          <h2 style={{ margin: 0, fontSize: '1.45rem' }}>{activeProduct.label}</h2>
          <p style={{ margin: 0, color: 'var(--text-soft)', maxWidth: '58ch', fontSize: '0.9rem' }}>
            {activeProduct.virtualPrice
              ? `Simulated MSRP: ${
                  activeProduct.virtualPrice.currency === 'JPY'
                    ? `¥${activeProduct.virtualPrice.amount.toLocaleString()}`
                    : `$${activeProduct.virtualPrice.amount.toFixed(2)}`
                } (virtual only — zero real spending). `
              : ''}
            Your box progress saves automatically in your browser so you can open a few packs now
            and finish the rest later.
          </p>

          {activeProduct.boxGuarantees && !isCustomMode && (
            <div
              className="panel"
              style={{
                maxWidth: '560px',
                width: '100%',
                textAlign: 'left',
                background: 'var(--bg-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem' }}>
                <input
                  type="radio"
                  name="boxMode"
                  checked={useBoxGuarantees}
                  onChange={() => setUseBoxGuarantees(true)}
                />
                <span>
                  <strong>Community-Estimated Box Ratios</strong> (Box-level slot reservation)
                </span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem' }}>
                <input
                  type="radio"
                  name="boxMode"
                  checked={!useBoxGuarantees}
                  onChange={() => setUseBoxGuarantees(false)}
                />
                <span>
                  <strong>Pure Independent Random</strong> (Each pack rolls independently)
                </span>
              </label>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Source: {activeProduct.boxGuarantees.source} — {activeProduct.boxGuarantees.notes}
              </div>
            </div>
          )}

          {state.activeBox && state.activeBox.productId !== activeProduct.productId && (
            <div className="notice-banner" style={{ maxWidth: '560px' }}>
              You already have an open box (<strong>{state.activeBox.label}</strong>,{' '}
              {state.activeBox.remainingPacks.length} packs left). Starting a new box here will
              replace it, or{' '}
              <button
                type="button"
                className="btn btn-sm"
                style={{ marginLeft: '0.3rem' }}
                onClick={() => resetStageForProduct(state.activeBox!.productId)}
              >
                Resume That Box
              </button>
              .
            </div>
          )}

          <button
            type="button"
            className="btn btn-gold"
            style={{ padding: '0.75rem 1.7rem', fontSize: '1rem' }}
            onClick={handleStartSealedBox}
          >
            Open Sealed {activeProduct.containerType === 'booster-box' ? 'Box' : 'Bundle'} (
            {activeProduct.packsPerContainer} Packs)
          </button>
        </section>
      )}

      {/* Stage 1: TCGP Foil Seam Tear (Single Pack or Next Pack from Active Box) */}
      {(phase === 'sealed' || phase === 'tearing') &&
        (!isContainerProduct || Boolean(matchingActiveBox)) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <PackTearStage
              setConfig={setConfig}
              packDef={packDef}
              reduceMotion={state.settings.reduceMotion}
              onTearStart={handleTearStart}
              onTearComplete={handleTearComplete}
              onInstantReveal={handleInstantReveal}
            />
            {!isContainerProduct && phase === 'sealed' && (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleOpenTenSingle}
                >
                  Open 10 Packs at Once (10×)
                </button>
              </div>
            )}
          </div>
        )}

      {/* Stage 2: Swipeable 1-by-1 3D Card Stack */}
      {phase === 'stack' && currentPack && (
        <CardStackReveal
          pack={currentPack}
          pullRefs={pullRefs}
          reduceMotion={state.settings.reduceMotion}
          isModalOpen={Boolean(inspected)}
          onInspectCard={(item) => setInspected({ card: item.card, variant: item.variant })}
          onComplete={() => setPhase('summary')}
        />
      )}

      {/* Stage 3: Single-Pack Summary Grid */}
      {phase === 'summary' && currentPack && (
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <CardReveal
            pack={currentPack}
            pullRefs={pullRefs}
            onInspectCard={(item) => setInspected({ card: item.card, variant: item.variant })}
          />

          <div
            style={{
              borderTop: '1px solid var(--border)',
              paddingTop: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span className="tag tag-new">New Variants: {summaryCounts.newCount}</span>
                <span className="tag">Duplicates: {summaryCounts.duplicateCount}</span>
                <span className="tag">Saved to Local Collection</span>
              </div>

              <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                {isContainerProduct && matchingActiveBox ? (
                  <button
                    type="button"
                    className="btn btn-gold"
                    onClick={() => {
                      setCurrentPack(null);
                      setPhase('sealed');
                    }}
                  >
                    Tear Next Box Pack ({matchingActiveBox.remainingPacks.length} left)
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn btn-gold" onClick={handleOpenAnother}>
                      Open Another Pack
                    </button>
                    <button type="button" className="btn" onClick={handleOpenTenSingle}>
                      Open 10 Packs (10×)
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onNavigate(`#/collection/${setConfig.setId}`)}
                >
                  View Set in Collection
                </button>
              </div>
            </div>

            {notableHits.length > 0 && (
              <div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                  Notable Pulls in This Pack:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {notableHits.map((hit, idx) => (
                    <button
                      key={`${hit.card.cardId}-${idx}`}
                      type="button"
                      className="tag"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setInspected({ card: hit.card, variant: hit.variant })}
                    >
                      #{hit.card.localId} {hit.card.name} ({RARITY_LABELS[hit.card.rarity].short} ·{' '}
                      {VARIANT_LABELS[hit.variant].short})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Multi-Pack (10x / Box Batch) Summary Grid */}
      {phase === 'multi-summary' && multiBatch && (
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          <MultiPackSummary
            title={multiBatch.title}
            packs={multiBatch.packs}
            records={multiBatch.records}
            totalNewCount={multiBatch.totalNewCount}
            totalDuplicateCount={multiBatch.totalDuplicateCount}
            boxCompleted={multiBatch.boxCompleted}
            onInspectCard={(item) => setInspected({ card: item.card, variant: item.variant })}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: '0.85rem' }}>
            {isContainerProduct && matchingActiveBox ? (
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => {
                  setMultiBatch(null);
                  setPhase('sealed');
                }}
              >
                Tear Next Pack ({matchingActiveBox.remainingPacks.length} left)
              </button>
            ) : (
              <button type="button" className="btn btn-gold" onClick={handleOpenAnother}>
                {isContainerProduct ? 'Start Another Box / Bundle' : 'Back to Sealed Pack'}
              </button>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => onNavigate('#/stats')}
            >
              View Stats &amp; History
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate(`#/collection/${setConfig.setId}`)}
            >
              View Set Binder
            </button>
          </div>
        </section>
      )}

      {showCustomModal && (
        <CustomOddsModal
          baseRule={baseRule}
          existingConfig={customConfig}
          setName={setConfig.name}
          onSave={(cfg) => {
            onSaveCustomRule(packDef.packId, cfg);
            setUseBoxGuarantees(false);
            setShowCustomModal(false);
          }}
          onDisable={() => {
            onDeleteCustomRule(packDef.packId);
            setShowCustomModal(false);
          }}
          onClose={() => setShowCustomModal(false)}
        />
      )}

      {showAbandonConfirm && (
        <div
          className="modal-backdrop"
          onClick={() => setShowAbandonConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm abandon box"
        >
          <div className="modal-content" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.15rem' }}>Abandon Remaining Box?</h2>
            <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: 'var(--text-soft)' }}>
              Cards you already opened from this box stay safely in your collection. Unopened packs
              will be discarded.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn" onClick={() => setShowAbandonConfirm(false)}>
                Keep Box
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onAbandonBox();
                  setShowAbandonConfirm(false);
                  setMultiBatch(null);
                  setPhase('box-ready');
                }}
              >
                Abandon Box
              </button>
            </div>
          </div>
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
    </div>
  );
}
