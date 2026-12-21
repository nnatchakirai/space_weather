import { Globe, Orbit, RefreshCw, Sparkles, Zap } from 'lucide-react';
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
  const levelColor = overallLevel ? LEVEL_COLORS[overallLevel] : '#38f2c2';

  return (
    <header className="top-nav">
      <div className="top-nav__brand">
        <span className="brand-orb" style={{ background: levelColor, boxShadow: `0 0 18px ${levelColor}` }} />
        <div>
          <div className="brand-title">SOLARIS</div>
          <div className="brand-sub">{t.brandSub}</div>
        </div>
        <span className={`sse-pill ${sseConnected ? 'is-live' : ''}`} title={sseConnected ? t.sseLive : t.sseWait}>
          <span className="sse-dot" />
          {sseConnected ? 'SSE' : '...'}
        </span>
      </div>

      <nav className="top-nav__tabs" aria-label="Prototype Variant Switcher">
        <button
          type="button"
          className={`tab-btn ${variant === 'v1' ? 'is-active' : ''}`}
          onClick={() => onChangeVariant('v1')}
        >
          <Sparkles size={14} />
          <span>{t.navV1}</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${variant === 'v2' ? 'is-active' : ''}`}
          onClick={() => onChangeVariant('v2')}
        >
          <Orbit size={14} />
          <span>{t.navV2}</span>
        </button>
      </nav>

      <div className="top-nav__controls">
        <div className="segmented">
          <button
            type="button"
            className={`seg-btn ${mode === 'live' ? 'is-live-active' : ''}`}
            onClick={() => onChangeMode('live')}
          >
            {t.modeLive}
          </button>
          <button
            type="button"
            className={`seg-btn ${mode === 'storm' ? 'is-storm-active' : ''}`}
            onClick={() => onChangeMode('storm')}
          >
            <Zap size={12} />
            <span>{t.modeStorm}</span>
          </button>
        </div>

        <button
          type="button"
          className="icon-pill"
          onClick={() => onChangeLang(lang === 'ko' ? 'ja' : 'ko')}
          title="Switch Language"
        >
          <Globe size={13} />
          <span>{lang === 'ko' ? '日本語' : '한국어'}</span>
        </button>

        <button
          type="button"
          className="icon-pill"
          onClick={onRefresh}
          disabled={refreshing}
          title={t.refresh}
        >
          <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
        </button>
      </div>
    </header>
  );
}
