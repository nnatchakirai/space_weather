import { useCallback, useEffect, useState } from 'react';
import { LoadingScreen } from './components/LoadingScreen';
import { TopNav } from './components/TopNav';
import { levelOf } from './geomagneticLevel';
import { useSpaceWeather } from './hooks/useSpaceWeather';
import { UnifiedJourney } from './journey/UnifiedJourney';
import type { Lang, ViewKind } from './types/spaceWeather';

/**
 * 한 페이지를 두 가지 방식으로 본다. /explore는 자유 3D 화면이고, 나머지는 모두 여정이다.
 * 예전 비교용 주소도 그대로 열린다. /v1은 여정, /v2는 탐색으로 간다.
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
  const { mode, setMode, snapshot, refreshing, sseConnected, error, refresh } = useSpaceWeather();
  const [introDone, setIntroDone] = useState(false);
  const finishIntro = useCallback(() => setIntroDone(true), []);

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
        level={snapshot ? levelOf(snapshot) : undefined}
      />

      {snapshot && (
        <UnifiedJourney
          snapshot={snapshot}
          lang={lang}
          onChangeMode={setMode}
          exploring={view === 'explore'}
          onExitExplore={() => handleViewChange('guide')}
        />
      )}
      {(!snapshot || !introDone) && (
        <LoadingScreen ready={Boolean(snapshot)} error={error} lang={lang} onGone={finishIntro} />
      )}
    </div>
  );
}

export default App;
