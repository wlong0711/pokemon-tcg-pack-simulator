import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GeneratedPack, GeneratedPackCard } from '../types/product.ts';
import type { PulledCardRef } from '../types/storage.ts';
import { CardDisplay } from './CardDisplay.tsx';
import { RARITY_LABELS } from '../data/rarityMap.ts';
import { VARIANT_LABELS } from '../data/variantPolicies.ts';
import {
  getCardEffectProfile,
  getDeterministicParticles,
  isGodPackExclusiveSlot,
} from '../utils/rarityEffects.ts';
import { getCardImageUrl } from '../services/cardCatalog.ts';

interface CardStackRevealProps {
  pack: GeneratedPack;
  pullRefs: PulledCardRef[];
  reduceMotion: boolean;
  isModalOpen: boolean;
  onInspectCard: (item: GeneratedPackCard) => void;
  onComplete: () => void;
}

const SWIPE_DISTANCE_THRESHOLD = 85;
const SWIPE_VELOCITY_THRESHOLD = 0.45;
const EXIT_ANIMATION_MS = 230;

export function CardStackReveal({
  pack,
  pullRefs,
  reduceMotion,
  isModalOpen,
  onInspectCard,
  onComplete,
}: CardStackRevealProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | 'up' | null>(null);

  const activeCardRef = useRef<HTMLDivElement | null>(null);
  const pointerStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    maxDist: number;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    maxDist: 0,
  });
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveIndex(0);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    setExitDirection(null);
  }, [pack]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const totalCards = pack.cards.length;
  const activeItem = pack.cards[activeIndex];
  const nextItem = activeIndex + 1 < totalCards ? pack.cards[activeIndex + 1] : null;
  const remainingAfterCurrent = Math.max(0, totalCards - activeIndex - 1);

  const activeProfile = useMemo(
    () =>
      activeItem
        ? getCardEffectProfile(activeItem.card.rarity, activeItem.variant)
        : getCardEffectProfile('C', 'normal'),
    [activeItem]
  );

  const particles = useMemo(
    () => (reduceMotion ? [] : getDeterministicParticles(activeProfile.particleCount)),
    [activeProfile.particleCount, reduceMotion]
  );

  // Full Surprise: only reveal God Pack banner once the user reaches a God-Pack exclusive hit slot
  const showGodPackSurprise = useMemo(() => {
    if (!pack.isGodPack) return false;
    return pack.cards
      .slice(0, activeIndex + 1)
      .some((item) => isGodPackExclusiveSlot(item.slotId));
  }, [pack, activeIndex]);

  const advanceCard = useCallback(
    (direction: 'left' | 'right' | 'up') => {
      if (exitDirection !== null) return;
      setIsDragging(false);
      setDragOffset({ x: 0, y: 0 });

      const finishAdvance = () => {
        setExitDirection(null);
        if (activeIndex + 1 >= totalCards) {
          onComplete();
        } else {
          setActiveIndex((idx) => idx + 1);
        }
      };

      if (reduceMotion) {
        finishAdvance();
        return;
      }

      setExitDirection(direction);
      exitTimerRef.current = window.setTimeout(finishAdvance, EXIT_ANIMATION_MS);
    },
    [activeIndex, exitDirection, onComplete, reduceMotion, totalCards]
  );

  // Keyboard navigation (ArrowRight / ArrowLeft / ArrowUp) when no modal is open
  useEffect(() => {
    if (isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        advanceCard('right');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        advanceCard('left');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        advanceCard('up');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceCard, isModalOpen]);

  const updateTiltVars = (clientX: number, clientY: number) => {
    if (reduceMotion) return;
    const el = activeCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
    const maxTilt = activeProfile.maxTiltDeg;
    const angle = Math.round(115 + nx * 55 + ny * 25);

    el.style.setProperty('--tilt-y', `${(nx * maxTilt).toFixed(2)}deg`);
    el.style.setProperty('--tilt-x', `${(-ny * maxTilt).toFixed(2)}deg`);
    el.style.setProperty('--glare-x', `${((nx + 1) * 50).toFixed(1)}%`);
    el.style.setProperty('--glare-y', `${((ny + 1) * 50).toFixed(1)}%`);
    el.style.setProperty('--holo-angle', `${angle}deg`);
  };

  const resetTiltVars = () => {
    const el = activeCardRef.current;
    if (!el) return;
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--glare-x', '50%');
    el.style.setProperty('--glare-y', '40%');
    el.style.setProperty('--holo-angle', '125deg');
  };

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (exitDirection !== null || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      maxDist: 0,
    };
    setIsDragging(true);
    updateTiltVars(e.clientX, e.clientY);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (exitDirection !== null) return;
    updateTiltVars(e.clientX, e.clientY);

    if (!isDragging || pointerStateRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - pointerStateRef.current.startX;
    const dy = e.clientY - pointerStateRef.current.startY;
    const dist = Math.hypot(dx, dy);
    if (dist > pointerStateRef.current.maxDist) {
      pointerStateRef.current.maxDist = dist;
    }
    setDragOffset({ x: dx, y: dy });
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || pointerStateRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - pointerStateRef.current.startX;
    const dy = e.clientY - pointerStateRef.current.startY;
    const elapsed = Math.max(1, performance.now() - pointerStateRef.current.startTime);
    const dist = Math.hypot(dx, dy);
    const velocity = dist / elapsed;
    const maxDist = pointerStateRef.current.maxDist;

    pointerStateRef.current.pointerId = null;
    setIsDragging(false);

    if (dist >= SWIPE_DISTANCE_THRESHOLD || (dist >= 32 && velocity >= SWIPE_VELOCITY_THRESHOLD)) {
      const dir: 'left' | 'right' | 'up' =
        Math.abs(dy) > Math.abs(dx) * 1.15 && dy < 0
          ? 'up'
          : dx >= 0
            ? 'right'
            : 'left';
      advanceCard(dir);
      return;
    }

    setDragOffset({ x: 0, y: 0 });
    if (maxDist < 8 && activeItem) {
      onInspectCard(activeItem);
    }
  };

  const handleCardPointerCancel = () => {
    pointerStateRef.current.pointerId = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
    resetTiltVars();
  };

  if (!activeItem) return null;

  const dragDist = Math.hypot(dragOffset.x, dragOffset.y);
  const dragProgress = Math.min(1, dragDist / 150);
  const underScale = 0.95 + dragProgress * 0.05;
  const underTranslateY = 10 - dragProgress * 10;
  const activePullRef = pullRefs[activeIndex];
  const rarityInfo = RARITY_LABELS[activeItem.card.rarity];
  const variantInfo = VARIANT_LABELS[activeItem.variant];

  return (
    <div
      className={`tcgp-stage theme-${activeProfile.theme} tier-${activeProfile.tier} ${
        activeProfile.hasImpactShake && !reduceMotion ? 'has-impact-shake' : ''
      }`}
    >
      {/* Ambient Stage Backdrop & Rarity FX Layer (re-keyed per card for crisp entrance) */}
      <div
        key={`fx-${activeIndex}`}
        className={`stage-fx-layer theme-${activeProfile.theme}`}
        aria-hidden="true"
      >
        {activeProfile.hasLightRays && !reduceMotion && <div className="rarity-light-rays" />}
        {activeProfile.hasShockwave && !reduceMotion && <div className="rarity-shockwave" />}
        {particles.length > 0 && (
          <div className="rarity-particles">
            {particles.map((p) => (
              <span
                key={p.id}
                className="rarity-particle"
                style={
                  {
                    '--p-angle': `${p.angleDeg}deg`,
                    '--p-dist': `${p.distancePx}px`,
                    '--p-size': `${p.sizePx}px`,
                    '--p-delay': `${p.delayMs}ms`,
                    '--p-duration': `${p.durationMs}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* Top Progress & Skip Bar */}
      <div className="stack-header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>
            Card {activeIndex + 1} of {totalCards}
          </div>
          <div className="stack-progress-dots" aria-label="Card reveal progress">
            {pack.cards.map((item, idx) => {
              const isRevealed = idx <= activeIndex;
              const dotProfile = isRevealed
                ? getCardEffectProfile(item.card.rarity, item.variant)
                : null;
              return (
                <span
                  key={`${item.card.cardId}-${idx}`}
                  className={`progress-dot ${
                    idx === activeIndex ? 'current' : ''
                  } ${dotProfile ? `dot-theme-${dotProfile.theme}` : 'dot-unrevealed'}`}
                />
              );
            })}
          </div>
        </div>

        <button type="button" className="btn btn-sm" onClick={onComplete}>
          Skip to Summary ({remainingAfterCurrent} left)
        </button>
      </div>

      {showGodPackSurprise && (
        <div className="god-pack-banner" style={{ position: 'relative', zIndex: 3, marginBottom: '0.5rem' }}>
          GOD PACK DISCOVERED! Multiple high-rarity hits packed inside!
        </div>
      )}

      {/* Rarity Callout Pill (appears only when active card is Tier 1+) */}
      <div className="rarity-callout-slot">
        {activeProfile.calloutLabel && (
          <div
            key={`callout-${activeIndex}`}
            className={`rarity-callout-pill theme-${activeProfile.theme}`}
          >
            {activeProfile.calloutLabel}
          </div>
        )}
      </div>

      {/* Center 3D Swipeable Card Stack */}
      <div className="card-stack-viewport">
        {activeIndex + 3 < totalCards && (
          <div className="stack-depth-card depth-3" aria-hidden="true" />
        )}
        {activeIndex + 2 < totalCards && (
          <div className="stack-depth-card depth-2" aria-hidden="true" />
        )}

        {/* Next card underneath — strictly neutral frame so ZERO rarity glow leaks ahead */}
        {nextItem && (
          <div
            className="stack-card-layer stack-card-under"
            style={{
              transform: `scale(${underScale.toFixed(3)}) translateY(${underTranslateY.toFixed(1)}px)`,
            }}
            aria-hidden="true"
          >
            <CardDisplay
              card={nextItem.card}
              variant={nextItem.variant}
              quality="high"
              showMetaRow={false}
              neutralFrame={true}
            />
          </div>
        )}

        {/* Active Top Card */}
        <div
          key={`card-${activeIndex}`}
          ref={activeCardRef}
          className={`stack-card-layer stack-card-active ${
            isDragging ? 'is-dragging' : ''
          } ${exitDirection ? `exit-${exitDirection}` : ''} enter-tier-${activeProfile.tier}`}
          style={
            isDragging
              ? {
                  transform: `translate3d(${dragOffset.x}px, ${dragOffset.y * 0.55}px, 0) rotate(${(
                    dragOffset.x * 0.06
                  ).toFixed(2)}deg)`,
                }
              : undefined
          }
          onPointerDown={handleCardPointerDown}
          onPointerMove={handleCardPointerMove}
          onPointerUp={handleCardPointerUp}
          onPointerCancel={handleCardPointerCancel}
          onPointerLeave={handleCardPointerCancel}
          role="button"
          tabIndex={0}
          aria-label={`Active card ${activeIndex + 1} of ${totalCards}: ${activeItem.card.name}, ${rarityInfo.en}, ${variantInfo.label}. Swipe to reveal next card or press Enter to zoom.`}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onInspectCard(activeItem);
            } else if (e.key === ' ') {
              e.preventDefault();
              advanceCard('right');
            }
          }}
        >
          <div className="stack-card-tilt-inner">
            <CardDisplay
              card={activeItem.card}
              variant={activeItem.variant}
              quality="high"
              isNew={activePullRef?.isNew ?? false}
              showMetaRow={false}
              interactive3D={!reduceMotion}
            />
          </div>
        </div>
      </div>

      {/* Active Card Info & Controls */}
      <div className="stack-footer-controls">
        <div className="stack-active-meta">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '1.08rem' }}>{activeItem.card.name}</strong>
            <span className="tag">#{activeItem.card.localId}</span>
            <span className="tag">
              {rarityInfo.short} · {variantInfo.short}
            </span>
            {activePullRef?.isNew && <span className="tag tag-new">NEW</span>}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            Drag or flick card to reveal next · Click card to zoom HD
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={exitDirection !== null}
            onClick={() => advanceCard('right')}
          >
            {remainingAfterCurrent > 0 ? 'Next Card →' : 'Finish Pack Summary →'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onInspectCard(activeItem)}
          >
            Zoom HD
          </button>
        </div>

        {/* Mini Revealed Tray */}
        <div className="revealed-mini-strip" aria-label="Cards revealed so far">
          {pack.cards.slice(0, activeIndex + 1).map((item, idx) => (
            <button
              key={`mini-${item.card.cardId}-${idx}`}
              type="button"
              className={`revealed-mini-thumb ${idx === activeIndex ? 'is-current' : ''}`}
              onClick={() => onInspectCard(item)}
              title={`#${item.card.localId} ${item.card.name} (${VARIANT_LABELS[item.variant].short})`}
            >
              <img
                src={getCardImageUrl(item.card, 'low')}
                alt={item.card.name}
                draggable={false}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
