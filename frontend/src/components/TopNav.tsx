import { Globe, RefreshCw, Zap } from 'lucide-react';
import { LEVEL_COLORS, translations } from '../i18n/translations';
import type { Lang, OverallLevel, VariantId, ViewMode } from '../types/spaceWeather';

interface TopNavProps {
  variant: VariantId;
  onChangeVariant: (v: VariantId) => void;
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
  variant,
  onChangeVariant,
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
          {sseConnected ? 'SSE live' : 'SSE wait'}
        </span>
      </div>

      <nav className="top-nav__tabs" aria-label="View Switcher">
        <button
          type="button"
          className={`tab-btn ${variant === 'v1' ? 'is-active' : ''}`}
          aria-current={variant === 'v1' ? 'page' : undefined}
          onClick={() => onChangeVariant('v1')}
        >
          {t.navV1}
        </button>
        <button
          type="button"
          className={`tab-btn ${variant === 'v2' ? 'is-active' : ''}`}
          aria-current={variant === 'v2' ? 'page' : undefined}
          onClick={() => onChangeVariant('v2')}
        >
          {t.navV2}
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
            {t.modeLive}
          </button>
          <button
            type="button"
            className={`seg-btn ${mode === 'storm' ? 'is-storm-active' : ''}`}
            aria-pressed={mode === 'storm'}
            onClick={() => onChangeMode('storm')}
          >
            <Zap size={12} aria-hidden="true" />
            <span>{t.modeStorm}</span>
          </button>
        </div>

        <button
          type="button"
          className="ctrl-btn"
          onClick={() => onChangeLang(lang === 'ko' ? 'ja' : 'ko')}
          aria-label="Switch Language"
        >
          <Globe size={13} aria-hidden="true" />
          <span>{lang === 'ko' ? '日本語' : '한국어'}</span>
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
