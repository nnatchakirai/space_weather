import { useEffect, useState } from 'react';
import { translations } from '../i18n/translations';
import type { Lang } from '../types/spaceWeather';

/** 자료가 이미 있어도 문장을 읽을 수 있을 만큼의 시간. */
const READ_MS = 3000;
/** .loading-screen.is-leaving과 맞춘 값: 글자가 사라지도록 400ms 기다린 뒤 900ms 동안 흐려진다. */
const FADE_MS = 1300;

interface LoadingScreenProps {
  /** 자료가 도착했고, 아래에 페이지도 이미 그려져 있다. */
  ready: boolean;
  error: string | null;
  lang: Lang;
  onGone: () => void;
}

/** 보여 줄 것이 생길 때까지 페이지를 덮고 있다가 그 위에서 서서히 사라진다. */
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
      // 여정이 화면에 올라오면 그쪽에 main 영역이 따로 있다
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
