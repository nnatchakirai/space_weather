import { useEffect, useState } from 'react';
import { TopNav } from './components/TopNav';
import { useSpaceWeather } from './hooks/useSpaceWeather';
import { translations } from './i18n/translations';
import { UnifiedJourney } from './journey/UnifiedJourney';
import type { Lang, ViewKind } from './types/spaceWeather';

/**
 * One page, two ways to look at it. /explore opens the free 3D view; everything else is the journey.
 * The old comparison URLs still work: /v1 lands on the journey, /v2 on exploration.
 */
function readViewFromUrl(): ViewKind {
  const path = window.location.pathname;
  if (path.startsWith('/v1')) {
    window.history.replaceState(null, '', `/${window.location.hash}`);
    return 'guide';
  }
  if (path.startsWith('/v2')) {
    window.history.replaceState(null, '', '/explore');
    return 'explore';
  }
  return path.startsWith('/explore') ? 'explore' : 'guide';
}

export function App() {
  const [view, setView] = useState<ViewKind>(readViewFromUrl);
  const [lang, setLang] = useState<Lang>('ko');
  const { mode, setMode, snapshot, loading, refreshing, sseConnected, error, refresh } = useSpaceWeather();

  useEffect(() => {
    const onPop = () => setView(readViewFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleViewChange = (next: ViewKind) => {
    if (next === view) return;
    setView(next);
    const url = next === 'explore' ? '/explore' : `/${window.location.hash}`;
    window.history.pushState(null, '', url);
  };

  const t = translations[lang];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        {lang === 'ja' ? '本文へ移動' : '본문으로 건너뛰기'}
      </a>
      <TopNav
        view={view}
        onChangeView={handleViewChange}
        mode={mode}
        onChangeMode={setMode}
        lang={lang}
        onChangeLang={setLang}
        sseConnected={sseConnected}
        refreshing={refreshing}
        onRefresh={refresh}
        overallLevel={snapshot?.overallLevel}
      />

      {loading || !snapshot ? (
        <main id="main-content" className="loading-screen">
          <div className="loader-bar" aria-hidden="true" />
          <h1>{t.loadingTitle}</h1>
          <p>{error ? `${t.loadingSub} (${error})` : t.loadingSub}</p>
        </main>
      ) : (
        <UnifiedJourney
          snapshot={snapshot}
          lang={lang}
          onChangeMode={setMode}
          exploring={view === 'explore'}
          onExitExplore={() => handleViewChange('guide')}
        />
      )}
    </div>
  );
}

export default App;
