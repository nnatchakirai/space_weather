import { Sparkline } from '../../components/Charts';
import { translations } from '../../i18n/translations';
import type { ChapterProps } from './types';

export function WindChapter({ snapshot, lang }: ChapterProps) {
  const t = translations[lang];
  const isStorm = snapshot.mode === 'STORM';
  const windSpeeds = snapshot.solarWind.trend.map((pt) => pt.speed);

  return (
    <section id="wind" className="j-section align-left">
      <article className="instrument-sheet">
        <header className="sheet-head">
          <h2 className="chapter-title">{t.v1.wind.title}</h2>
          <p className="chapter-desc">{t.v1.wind.desc}</p>
        </header>

        <div className="kpi-strip">
          <div className="kpi-cell">
            <span>{t.v1.wind.speed}</span>
            <strong
              className="measure"
              style={{ color: isStorm ? 'var(--color-level-severe)' : 'var(--color-accent)' }}
            >
              {snapshot.solarWind.bulkSpeed.toFixed(1)}
            </strong>
            <small className="measure">km/s</small>
          </div>
          <div className="kpi-cell">
            <span>{t.v1.wind.density}</span>
            <strong className="measure">{snapshot.solarWind.protonDensity.toFixed(1)}</strong>
            <small className="measure">p/cm³</small>
          </div>
          <div className="kpi-cell">
            <span>{t.v1.wind.temp}</span>
            <strong className="measure">{(snapshot.solarWind.ionTemp / 1000).toFixed(0)}</strong>
            <small className="measure">×10³ K</small>
          </div>
        </div>

        <p className="micro-hint">{t.v1.wind.speedNote}</p>

        <div className="chart-section">
          <div className="chart-title">{t.v1.wind.trendTitle}</div>
          <Sparkline
            values={windSpeeds}
            color={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent-2)'}
            unit=" km/s"
          />
        </div>
      </article>
    </section>
  );
}
