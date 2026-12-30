import { useEffect, useState } from 'react';
import { translations } from '../i18n/translations';
import type { Lang } from '../types/spaceWeather';

/** Long enough to read the line even when the data is already there. */
const READ_MS = 3000;
/** Matches .loading-screen.is-leaving: a 400 ms wait for the words, then a 900 ms fade. */
const FADE_MS = 1300;

interface LoadingScreenProps {
  /** The data is here and the page is already drawn underneath. */
  ready: boolean;
  error: string | null;
  lang: Lang;
  onGone: () => void;
}

/** Covers the page until there is something to show, then fades away over it. */
export function LoadingScreen({ ready, error, lang, onGone }: LoadingScreenProps) {
  const [read, setRead] = useState(false);
  const leaving = ready && read;
  const t = translations[lang];

  useEffect(() => {
    const timer = window.setTimeout(() => setRead(true), READ_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onGone, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, onGone]);

  return (
    <div
      className={`loading-screen ${leaving ? 'is-leaving' : ''}`}
      // once the journey is mounted it brings its own main landmark
      id={ready ? undefined : 'main-content'}
      role={ready ? undefined : 'main'}
      aria-hidden={ready}
    >
      <h1>{t.loadingLine}</h1>
      <p className="loading-tribute">{t.loadingTribute}</p>
      <div className="loading-status">
        <div className="loader-bar" aria-hidden="true" />
        <p role="status">{error ? `${t.loadingStatus} (${error})` : t.loadingStatus}</p>
      </div>
    </div>
  );
}
