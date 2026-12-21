import { useEffect, useState } from 'react';
import { TopNav } from './components/TopNav';
import { useSpaceWeather } from './hooks/useSpaceWeather';
import { translations } from './i18n/translations';
import type { Lang, VariantId } from './types/spaceWeather';
import { VariantJourney } from './variants/VariantJourney';
import { VariantObservatory } from './variants/VariantObservatory';

function getInitialVariant(): VariantId {
  const path = window.location.pathname;
  if (path.startsWith('/v2')) return 'v2';
  return 'v1';
}

export function App() {
  const [variant, setVariant] = useState<VariantId>(getInitialVariant);
  const [lang, setLang] = useState<Lang>('ko');
  const { mode, setMode, snapshot, loading, refreshing, sseConnected, error, refresh } = useSpaceWeather();

  useEffect(() => {
    const onPop = () => setVariant(getInitialVariant());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleVariantChange = (next: VariantId) => {
    setVariant(next);
    window.history.pushState({}, '', next === 'v2' ? '/v2' : '/v1');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const t = translations[lang];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <TopNav
        variant={variant}
        onChangeVariant={handleVariantChange}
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
      ) : variant === 'v1' ? (
        <VariantJourney snapshot={snapshot} lang={lang} onChangeMode={setMode} />
      ) : (
        <VariantObservatory snapshot={snapshot} lang={lang} />
      )}
    </div>
  );
}

export default App;
