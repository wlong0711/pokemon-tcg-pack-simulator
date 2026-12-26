import { useEffect, useState } from 'react';
import type { Language } from './types/card.ts';
import type { GeneratedPack } from './types/product.ts';
import type { CustomPackRuleConfig, UserSettings } from './types/storage.ts';
import {
  abandonActiveBox,
  consumeBoxPacks,
  deleteCustomRule,
  loadAppState,
  recordMultiplePackOpenings,
  recordPackOpening,
  resetAppState,
  saveAppState,
  saveCustomRule,
  startBoxSession,
  updateUserSettings,
  type AppStorageState,
} from './services/storage.ts';
import { getCardById, getPackById, getProductById } from './services/cardCatalog.ts';
import { Home } from './pages/Home.tsx';
import { PackShop } from './pages/PackShop.tsx';
import { OpenPack } from './pages/OpenPack.tsx';
import { Collection } from './pages/Collection.tsx';
import { Statistics } from './pages/Statistics.tsx';

type Route =
  | { page: 'home' }
  | { page: 'shop' }
  | { page: 'open'; productId: string }
  | { page: 'collection'; setId?: string }
  | { page: 'stats' };

function parseHashRoute(hash: string): Route {
  const cleaned = hash.replace(/^#/, '') || '/';
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0) return { page: 'home' };
  if (parts[0] === 'shop') return { page: 'shop' };
  if (parts[0] === 'stats') return { page: 'stats' };
  if (parts[0] === 'open') {
    return { page: 'open', productId: decodeURIComponent(parts[1] ?? 'ja-sv2a-single') };
  }
  if (parts[0] === 'collection') {
    return {
      page: 'collection',
      setId: parts[1] ? decodeURIComponent(parts[1]) : undefined,
    };
  }
  return { page: 'home' };
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHashRoute(window.location.hash));
  const [appState, setAppState] = useState<AppStorageState>(() => loadAppState());

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (hash: string) => {
    if (window.location.hash === hash) {
      setRoute(parseHashRoute(hash));
    } else {
      window.location.hash = hash;
    }
    window.scrollTo({ top: 0, behavior: appState.settings.reduceMotion ? 'auto' : 'smooth' });
  };

  const handleSetLanguage = (language: Language) => {
    setAppState((prev) => updateUserSettings(prev, { preferredLanguage: language }));
  };

  const handleToggleReduceMotion = () => {
    setAppState((prev) => updateUserSettings(prev, { reduceMotion: !prev.settings.reduceMotion }));
  };

  const handleUpdateSettings = (patch: Partial<UserSettings>) => {
    setAppState((prev) => updateUserSettings(prev, patch));
  };

  const handleRecordPack = (pack: GeneratedPack, productId: string) => {
    const result = recordPackOpening(appState, { pack, productId });
    setAppState(result.nextState);
    return {
      pulls: result.record.pulls,
      newCount: result.newCount,
      duplicateCount: result.duplicateCount,
    };
  };

  const handleRecordMultiplePacks = (packs: GeneratedPack[], productId: string) => {
    const result = recordMultiplePackOpenings(appState, { packs, productId });
    setAppState(result.nextState);
    return result;
  };

  const handleStartBox = (params: {
    containerId: string;
    packs: GeneratedPack[];
    mode: 'standard' | 'custom';
    useBoxGuarantees: boolean;
  }) => {
    const container = getProductById(params.containerId);
    if (!container) return;
    const packDef = getPackById(container.packId);
    if (!packDef) return;
    const { nextState } = startBoxSession(appState, {
      container,
      packDef,
      mode: params.mode,
      useBoxGuarantees: params.useBoxGuarantees,
      packs: params.packs,
    });
    setAppState(nextState);
  };

  const handleConsumeBoxPacks = (count: number) => {
    if (!appState.activeBox) return null;
    const packDef = getPackById(appState.activeBox.packId);
    if (!packDef) return null;
    const consumed = consumeBoxPacks(appState, count, packDef, getCardById);
    if (!consumed) return null;
    setAppState(consumed.nextState);
    return consumed;
  };

  const handleAbandonBox = () => {
    setAppState((prev) => abandonActiveBox(prev));
  };

  const handleSaveCustomRule = (packId: string, config: CustomPackRuleConfig) => {
    setAppState((prev) => saveCustomRule(prev, packId, config));
  };

  const handleDeleteCustomRule = (packId: string) => {
    setAppState((prev) => deleteCustomRule(prev, packId));
  };

  const handleImportState = (nextState: AppStorageState) => {
    saveAppState(nextState);
    setAppState(nextState);
  };

  const handleResetState = () => {
    const cleared = resetAppState(appState.settings);
    setAppState(cleared);
  };

  const defaultOpenProduct =
    appState.settings.preferredLanguage === 'ja' ? 'ja-sv2a-single' : 'en-sv08-single';

  return (
    <div className={`app-shell ${appState.settings.reduceMotion ? 'reduce-motion' : ''}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <a
            href="#/"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              navigate('#/');
            }}
          >
            <span>PTCG Pack Simulator</span>
            <span className="brand-badge">Unofficial Fan App</span>
          </a>

          <nav className="nav-links" aria-label="Primary navigation">
            <a
              href="#/"
              className={`nav-link ${route.page === 'home' ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate('#/');
              }}
            >
              Home
            </a>
            <a
              href="#/shop"
              className={`nav-link ${route.page === 'shop' ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate('#/shop');
              }}
            >
              Pack Shop
            </a>
            <a
              href={`#/open/${defaultOpenProduct}`}
              className={`nav-link ${route.page === 'open' ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`#/open/${defaultOpenProduct}`);
              }}
            >
              Open Pack
            </a>
            <a
              href="#/collection"
              className={`nav-link ${route.page === 'collection' ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate('#/collection');
              }}
            >
              Collection
            </a>
            <a
              href="#/stats"
              className={`nav-link ${route.page === 'stats' ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate('#/stats');
              }}
            >
              Stats &amp; History
            </a>
          </nav>

          <div className="topbar-controls">
            <div className="pill-group" role="group" aria-label="Preferred card dataset language">
              <button
                type="button"
                className={`pill-btn ${appState.settings.preferredLanguage === 'ja' ? 'active' : ''}`}
                onClick={() => handleSetLanguage('ja')}
              >
                JA
              </button>
              <button
                type="button"
                className={`pill-btn ${appState.settings.preferredLanguage === 'en' ? 'active' : ''}`}
                onClick={() => handleSetLanguage('en')}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={appState.settings.reduceMotion}
              onClick={handleToggleReduceMotion}
              title="Toggle reduced motion / disable animations"
            >
              {appState.settings.reduceMotion ? 'Motion: Reduced' : 'Motion: On'}
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {route.page === 'home' && <Home state={appState} onNavigate={navigate} />}
        {route.page === 'shop' && (
          <PackShop
            preferredLanguage={appState.settings.preferredLanguage}
            onNavigate={navigate}
          />
        )}
        {route.page === 'open' && (
          <OpenPack
            productId={route.productId}
            state={appState}
            onRecordPack={handleRecordPack}
            onRecordMultiplePacks={handleRecordMultiplePacks}
            onStartBox={handleStartBox}
            onConsumeBoxPacks={handleConsumeBoxPacks}
            onAbandonBox={handleAbandonBox}
            onSaveCustomRule={handleSaveCustomRule}
            onDeleteCustomRule={handleDeleteCustomRule}
            onNavigate={navigate}
          />
        )}
        {route.page === 'collection' && (
          <Collection
            initialSetId={route.setId}
            state={appState}
            onImportState={handleImportState}
            onResetState={handleResetState}
          />
        )}
        {route.page === 'stats' && (
          <Statistics
            state={appState}
            onUpdateSettings={handleUpdateSettings}
            onNavigate={navigate}
          />
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div>
            <strong>Unofficial Fan-Made Simulator:</strong> Free personal entertainment project
            with no real purchases, payments, or commercial activity. Pokémon and Pokémon TCG are
            trademarks of Nintendo, Creatures Inc., GAME FREAK inc., and The Pokémon Company.
          </div>
          <div>
            Card metadata indexed via{' '}
            <a href="https://tcgdex.dev/" target="_blank" rel="noreferrer">
              TCGdex
            </a>{' '}
            (MIT License). Pull odds are community estimates — not official published rates.
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
