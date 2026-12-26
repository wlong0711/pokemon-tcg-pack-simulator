import { useEffect, useRef, useState } from 'react';
import type { PackDefinition, SetConfig } from '../types/product.ts';

interface PackTearStageProps {
  setConfig: SetConfig;
  packDef: PackDefinition;
  reduceMotion: boolean;
  onTearStart: () => boolean;
  onTearComplete: () => void;
  onInstantReveal: () => void;
}

const TEAR_COMMIT_THRESHOLD = 0.65;
const TEAR_ANIMATION_MS = 520;

export function PackTearStage({
  setConfig,
  packDef,
  reduceMotion,
  onTearStart,
  onTearComplete,
  onInstantReveal,
}: PackTearStageProps) {
  const [logoError, setLogoError] = useState(false);
  const [tearProgress, setTearProgress] = useState(0);
  const [cutDirection, setCutDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [isDraggingSeam, setIsDraggingSeam] = useState(false);
  const [isTearing, setIsTearing] = useState(false);

  const seamRef = useRef<HTMLDivElement | null>(null);
  const sleeveRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const tearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLogoError(false);
    setTearProgress(0);
    setIsDraggingSeam(false);
    setIsTearing(false);
  }, [setConfig.setId]);

  useEffect(() => {
    return () => {
      if (tearTimerRef.current !== null) {
        window.clearTimeout(tearTimerRef.current);
      }
    };
  }, []);

  const commitTear = (direction: 'ltr' | 'rtl' = 'ltr') => {
    if (isTearing) return;
    const started = onTearStart();
    if (!started) {
      setTearProgress(0);
      setIsDraggingSeam(false);
      return;
    }

    setCutDirection(direction);
    setTearProgress(1);
    setIsDraggingSeam(false);
    setIsTearing(true);

    if (reduceMotion) {
      onTearComplete();
      return;
    }

    tearTimerRef.current = window.setTimeout(() => {
      onTearComplete();
    }, TEAR_ANIMATION_MS);
  };

  const handleSeamPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isTearing) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartXRef.current = e.clientX;
    setIsDraggingSeam(true);
    setTearProgress(0.04);
  };

  const handleSeamPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSeam || dragStartXRef.current === null || isTearing) return;
    const seamEl = seamRef.current;
    const width = seamEl ? seamEl.getBoundingClientRect().width : 280;
    const deltaX = e.clientX - dragStartXRef.current;
    const direction: 'ltr' | 'rtl' = deltaX >= 0 ? 'ltr' : 'rtl';
    setCutDirection(direction);

    const progress = Math.min(1, Math.max(0, Math.abs(deltaX) / (width * 0.65)));
    setTearProgress(progress);

    if (progress >= TEAR_COMMIT_THRESHOLD) {
      dragStartXRef.current = null;
      commitTear(direction);
    }
  };

  const handleSeamPointerEnd = () => {
    if (!isDraggingSeam || isTearing) return;
    dragStartXRef.current = null;
    setIsDraggingSeam(false);
    if (tearProgress >= TEAR_COMMIT_THRESHOLD) {
      commitTear(cutDirection);
    } else {
      setTearProgress(0);
    }
  };

  const handleSleevePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || isDraggingSeam || isTearing) return;
    const el = sleeveRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    el.style.setProperty('--pack-tilt-y', `${(nx * 8).toFixed(2)}deg`);
    el.style.setProperty('--pack-tilt-x', `${(-ny * 7).toFixed(2)}deg`);
    el.style.setProperty('--pack-glare-x', `${((nx + 1) * 50).toFixed(1)}%`);
    el.style.setProperty('--pack-glare-y', `${((ny + 1) * 50).toFixed(1)}%`);
  };

  const handleSleevePointerLeave = () => {
    const el = sleeveRef.current;
    if (!el) return;
    el.style.setProperty('--pack-tilt-y', '0deg');
    el.style.setProperty('--pack-tilt-x', '0deg');
    el.style.setProperty('--pack-glare-x', '50%');
    el.style.setProperty('--pack-glare-y', '45%');
  };

  const topPeelAngle =
    cutDirection === 'ltr' ? -tearProgress * 9 : tearProgress * 9;

  return (
    <section className="panel pack-tear-stage">
      <div className="pack-tear-instructions">
        <span className="tag">Step 1 · Foil Tear</span>
        <span style={{ fontSize: '0.88rem', color: 'var(--text-soft)' }}>
          Swipe across the top seam to slice open the pack — zero spoilers before you swipe each card.
        </span>
      </div>

      <div className="pack-perspective-wrap">
        <div
          ref={sleeveRef}
          className={`pack-sleeve ${isTearing ? 'is-tearing' : ''} ${isDraggingSeam ? 'is-dragging' : ''}`}
          onPointerMove={handleSleevePointerMove}
          onPointerLeave={handleSleevePointerLeave}
        >
          {/* Neutral Foil Slice Flash (100% identical for all packs — zero spoilers) */}
          {isTearing && <div className="pack-tear-flash" aria-hidden="true" />}

          {/* Top Foil Crimp Flap (detaches when sliced) */}
          <div
            ref={seamRef}
            className={`pack-foil-top set-${setConfig.setId} ${isTearing ? `detached-${cutDirection}` : ''}`}
            style={
              !isTearing && tearProgress > 0
                ? {
                    transform: `translateY(${-tearProgress * 8}px) rotate(${topPeelAngle}deg)`,
                  }
                : undefined
            }
            onPointerDown={handleSeamPointerDown}
            onPointerMove={handleSeamPointerMove}
            onPointerUp={handleSeamPointerEnd}
            onPointerCancel={handleSeamPointerEnd}
            role="slider"
            aria-label="Swipe horizontally across the booster pack top seam to tear it open"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(tearProgress * 100)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                commitTear('ltr');
              }
            }}
          >
            <div className="pack-crimp-ridges" aria-hidden="true" />
            <div className="pack-tear-seam">
              <span className="pack-tear-hint">
                {isDraggingSeam
                  ? `Slicing... ${Math.round(tearProgress * 100)}%`
                  : '⇄ Swipe across seam to tear'}
              </span>
              <div
                className={`pack-laser-line ${cutDirection}`}
                style={{ width: `${Math.min(100, tearProgress * 100)}%` }}
                aria-hidden="true"
              >
                {tearProgress > 0.02 && <span className="pack-laser-spark" />}
              </div>
            </div>
          </div>

          {/* Lower Booster Pack Body */}
          <div className={`pack-foil-body pack-artwork set-${setConfig.setId}`}>
            <div className="pack-foil-sheen" aria-hidden="true" />
            {setConfig.logoUrl && !logoError ? (
              <img
                src={setConfig.logoUrl}
                alt={setConfig.name}
                className="pack-logo-img"
                draggable={false}
                style={{ maxHeight: '124px' }}
                onError={() => setLogoError(true)}
              />
            ) : (
              <div className="pack-ja-emblem">
                <span className="pack-ja-code">
                  {setConfig.language.toUpperCase()} · {setConfig.sourceSetId}
                </span>
                <div className="pack-ja-title" style={{ fontSize: '1.45rem' }}>
                  {setConfig.officialName}
                </div>
                <div className="pack-ja-sub">{setConfig.name}</div>
              </div>
            )}

            <div style={{ marginTop: '1.15rem', position: 'relative', zIndex: 2 }}>
              <span className="tag" style={{ background: 'rgba(11, 16, 27, 0.78)' }}>
                {packDef.gameCardsPerPack} Game Cards / Pack
              </span>
            </div>

            <div className="pack-crimp-ridges bottom" aria-hidden="true" />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          type="button"
          className="btn btn-gold"
          style={{ padding: '0.7rem 1.5rem', fontSize: '0.96rem' }}
          disabled={isTearing}
          onClick={() => commitTear('ltr')}
        >
          {isTearing ? 'Opening Pack...' : 'Tear Open Pack'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={isTearing}
          onClick={onInstantReveal}
        >
          Instant Reveal (Skip Animation)
        </button>
      </div>
    </section>
  );
}
