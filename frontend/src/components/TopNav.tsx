import { Globe, RefreshCw, Zap } from 'lucide-react';
import { LEVEL_COLORS, translations } from '../i18n/translations';
import type { Lang, OverallLevel, ViewKind, ViewMode } from '../types/spaceWeather';

interface TopNavProps {
  view: ViewKind;
  onChangeView: (v: ViewKind) => void;
  mode: ViewMode;
  onChangeMode: (m: ViewMode) => void;
  lang: Lang;
  onChangeLang: (l: Lang) => void;
  sseConnected: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  overallLevel?: OverallLevel;
}

export function TopNav({
  view,
  onChangeView,
  mode,
  onChangeMode,
  lang,
  onChangeLang,
  sseConnected,
  refreshing,
  onRefresh,
  overallLevel,
}: TopNavProps) {
  const t = translations[lang];
  const levelColor = overallLevel ? LEVEL_COLORS[overallLevel] : 'var(--color-accent-2)';

  return (
    <header className="top-nav">
      <div className="top-nav__brand">
        <span className="brand-mark" style={{ background: levelColor }} aria-hidden="true" />
        <div className="brand-copy">
          <span className="brand-title">SOLARIS</span>
          <span className="brand-sub">{t.brandSub}</span>
        </div>
        <span
          className={`sse-status ${sseConnected ? 'is-live' : ''}`}
          role="status"
          aria-label={sseConnected ? t.sseLive : t.sseWait}
          title={sseConnected ? t.sseLive : t.sseWait}
        >
          {sseConnected ? t.sseLiveShort : t.sseWait}
        </span>
      </div>

      <nav className="top-nav__tabs" aria-label={lang === 'ja' ? '表示切替' : '보기 전환'}>
        <button
          type="button"
          className={`tab-btn ${view === 'guide' ? 'is-active' : ''}`}
          aria-pressed={view === 'guide'}
          onClick={() => onChangeView('guide')}
        >
          {t.navGuide}
        </button>
        <button
          type="button"
          className={`tab-btn ${view === 'explore' ? 'is-active' : ''}`}
          aria-pressed={view === 'explore'}
          onClick={() => onChangeView('explore')}
        >
          {t.navExplore}
        </button>
      </nav>

      <div className="top-nav__controls">
        <div className="segmented" role="group" aria-label="Data mode">
          <button
            type="button"
            className={`seg-btn ${mode === 'live' ? 'is-live-active' : ''}`}
            aria-pressed={mode === 'live'}
            onClick={() => onChangeMode('live')}
          >
            <span className="label-long">{t.modeLive}</span>
            <span className="label-short" aria-hidden="true">LIVE</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${mode === 'storm' ? 'is-storm-active' : ''}`}
            aria-pressed={mode === 'storm'}
            onClick={() => onChangeMode('storm')}
          >
            <Zap size={12} aria-hidden="true" />
            <span className="label-long">{t.modeStorm}</span>
            <span className="label-short" aria-hidden="true">G4</span>
          </button>
        </div>

        <button
          type="button"
          className="ctrl-btn"
          onClick={() => onChangeLang(lang === 'ko' ? 'ja' : 'ko')}
          aria-label="Switch Language"
        >
          <Globe size={13} aria-hidden="true" />
          <span className="label-long">{lang === 'ko' ? '日本語' : '한국어'}</span>
          <span className="label-short" aria-hidden="true">{lang === 'ko' ? 'JA' : 'KO'}</span>
        </button>

        <button
          type="button"
          className="ctrl-btn ctrl-btn--icon"
          onClick={onRefresh}
          disabled={refreshing}
          aria-busy={refreshing}
          aria-label={t.refresh}
          title={t.refresh}
        >
          <RefreshCw size={13} className={refreshing ? 'spin' : ''} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
