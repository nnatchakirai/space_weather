import { Sparkline } from '../../components/Charts';
import { formatKst, translations } from '../../i18n/translations';
import type { ChapterProps } from './types';

export function WindChapter({ snapshot, lang }: ChapterProps) {
  const t = translations[lang];
  const isStorm = snapshot.mode === 'STORM';
  const windSpeeds = snapshot.solarWind.trend.map((pt) => pt.speed);
  const imf = snapshot.interplanetaryMag;
  const bzColor =
    imf && imf.bz <= -10
      ? 'var(--color-level-severe)'
      : imf && imf.bz <= -5
        ? 'var(--color-level-warning)'
        : 'var(--color-accent)';
  const bzText = imf ? `${imf.bz > 0 ? '+' : ''}${imf.bz.toFixed(1)} nT` : '';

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

        {imf?.observedAt && (
          <div className="jeju-section">
            <div className="chart-title">{t.v1.wind.imfTitle}</div>
            <div className="jeju-total">
              <span>{t.v1.wind.imfBz}</span>
              <strong
                className="measure"
                style={{ color: imf.bz <= -5 ? bzColor : undefined }}
              >
                {bzText}
              </strong>
            </div>
            <div className="jeju-axes measure">
              <span>Bt <b>{imf.bt.toFixed(1)}</b> nT</span>
              <span>Bx <b>{imf.bx.toFixed(1)}</b></span>
              <span>By <b>{imf.by.toFixed(1)}</b></span>
              {imf.source && <span>{imf.source}</span>}
              <span>{formatKst(imf.observedAt)}</span>
            </div>
            <p className="micro-hint">{t.v1.wind.imfHint}</p>
            <div className="chart-title">{t.v1.wind.imfTrendTitle}</div>
            <Sparkline
              values={imf.trend.map((pt) => pt.bz)}
              color={bzColor}
              height={48}
              unit=" nT"
            />
          </div>
        )}
      </article>
    </section>
  );
}
