import { ChevronDown, Zap } from 'lucide-react';
import { LEVEL_COLORS, formatKst, getHeroNarrative, translations } from '../../i18n/translations';
import { levelOf } from '../../geomagneticLevel';
import type { ChapterProps } from './types';

export function HeroChapter({ snapshot, lang, onChangeMode, jumpTo }: ChapterProps) {
  const t = translations[lang];
  const level = levelOf(snapshot);
  const levelColor = LEVEL_COLORS[level];
  const isStorm = snapshot.mode === 'STORM';
  const day1Prob = snapshot.probabilities.days[0];
  const fetchedTime = formatKst(snapshot.fetchedAt);

  return (
    <section id="hero" className="j-section j-hero">
      <div className="hero-core">
        <div className="hero-words">
          <h1 className="hero-title">{isStorm ? t.v1.heroTitle.storm : t.v1.heroTitle[level]}</h1>
          <p className="hero-narrative" role="status">{getHeroNarrative(snapshot, lang)}</p>
        </div>
        <div className="hero-actions">
          <button
            type="button"
            className={`btn-primary ${isStorm ? 'is-live' : ''}`}
            onClick={() => onChangeMode(isStorm ? 'live' : 'storm')}
          >
            <Zap size={14} aria-hidden="true" />
            <span>{isStorm ? t.v1.impact.backLive : t.v1.impact.tryStorm}</span>
          </button>
          <button type="button" className="btn-secondary" onClick={() => jumpTo('sun')}>
            <span>{t.v1.scrollNext}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="hero-base">
        <div className="hero-telemetry">
          {/* in the order the wind travels: space, the Earth, Korea, then the forecast */}
          <div className="telemetry-cell">
            <strong className="telemetry-val measure">
              {snapshot.solarWind.bulkSpeed.toFixed(0)}
              <span className="telemetry-unit">km/s</span>
            </strong>
            <span className="telemetry-label">{t.v1.heroMetrics.wind}</span>
          </div>
          <div className="telemetry-cell">
            <strong className="telemetry-val measure" style={{ color: levelColor }}>
              {snapshot.geomagnetic.kpCurrent.toFixed(1)}
              <span className="telemetry-unit">Kp</span>
            </strong>
            <span className="telemetry-label">{t.v1.heroMetrics.kp}</span>
          </div>
          <div className="telemetry-cell">
            <strong className="telemetry-val measure">
              {snapshot.geomagnetic.kkCurrent.toFixed(1)}
              <span className="telemetry-unit">Kk</span>
            </strong>
            <span className="telemetry-label">{t.v1.heroMetrics.kk}</span>
          </div>
          <div className="telemetry-cell">
            <strong className="telemetry-val measure">
              {day1Prob?.g1 ?? 0}
              <span className="telemetry-unit">%</span>
            </strong>
            <span className="telemetry-label">{t.v1.heroMetrics.g1}</span>
          </div>
        </div>
        <div className="hero-foot">
          <span>{t.v1.levelBasis} {t.v1.cursorHint}</span>
          <span className="measure">{fetchedTime} {t.v1.asOf}</span>
        </div>
      </div>
    </section>
  );
}
