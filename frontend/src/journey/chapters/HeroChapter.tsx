import { ChevronDown, Zap } from 'lucide-react';
import { LEVEL_COLORS, formatZoneTime, getHeroNarrative, translations } from '../../i18n/translations';
import type { ChapterProps } from './types';

export function HeroChapter({ snapshot, lang, onChangeMode, jumpTo }: ChapterProps) {
  const t = translations[lang];
  const levelColor = LEVEL_COLORS[snapshot.overallLevel];
  const isStorm = snapshot.mode === 'STORM';
  const day1Prob = snapshot.probabilities.days[0];
  const fetchedTime = formatZoneTime(snapshot.fetchedAt, 'KST');

  return (
    <section id="hero" className="j-section j-hero">
      <div className="hero-core">
        <div className="hero-meta-row">
          <span className="level-tag" style={{ color: levelColor }} role="status">
            {t.level[snapshot.overallLevel]}
          </span>
          <span className="measure">{fetchedTime}</span>
        </div>
        <h1 className="hero-title">
          {isStorm
            ? lang === 'ja'
              ? 'G4 極端な磁気嵐'
              : 'G4 극심한 지자기 폭풍'
            : lang === 'ja'
              ? '太陽から地球まで、今日の宇宙天気'
              : '태양에서 지구까지, 오늘의 우주날씨'}
        </h1>
        <p className="hero-narrative">{getHeroNarrative(snapshot, lang)}</p>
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
              {snapshot.solarWind.bulkSpeed.toFixed(0)}
              <span className="telemetry-unit">km/s</span>
            </strong>
            <span className="telemetry-label">{t.v1.heroMetrics.wind}</span>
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
          <span>{t.v1.cursorHint}</span>
          <span className="measure">{snapshot.sourceStatus}</span>
        </div>
      </div>
    </section>
  );
}
