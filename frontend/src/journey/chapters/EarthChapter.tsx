import { Sparkline } from '../../components/Charts';
import { KpSeries } from '../../components/KpSeries';
import { formatZoneTime, translations } from '../../i18n/translations';
import type { ChapterProps } from './types';

export function EarthChapter({ snapshot, lang }: ChapterProps) {
  const t = translations[lang];
  const isStorm = snapshot.mode === 'STORM';
  const magValues = snapshot.jejuMagnetism.trend.map((pt) => pt.totalF);
  const jejuTime = formatZoneTime(snapshot.jejuMagnetism.observedAt, 'KST');

  return (
    <section id="earth" className="j-section align-right">
      <article className="instrument-sheet">
        <header className="sheet-head">
          <h2 className="chapter-title">{t.v1.earth.title}</h2>
          <p className="chapter-desc">{t.v1.earth.desc}</p>
        </header>

        <div className="chart-section">
          <div className="chart-title">{t.v1.earth.kpChartTitle}</div>
          <KpSeries series={snapshot.geomagnetic.recentSeries} isStorm={isStorm} />
        </div>

        <div id="jeju" className="jeju-section">
          <div className="chart-title">
            {t.v1.earth.jejuTitle}
          </div>
          <div className="jeju-total">
            <span>{t.v1.earth.totalF}</span>
            <strong className="measure">{snapshot.jejuMagnetism.totalF.toFixed(2)} nT</strong>
          </div>
          <div className="jeju-axes measure">
            <span>Hx <b>{snapshot.jejuMagnetism.hx.toFixed(1)}</b></span>
            <span>Hy <b>{snapshot.jejuMagnetism.hy.toFixed(1)}</b></span>
            <span>Hz <b>{snapshot.jejuMagnetism.hz.toFixed(1)}</b></span>
            <span>{jejuTime}</span>
          </div>
          <Sparkline
            values={magValues}
            color={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent-2)'}
            height={54}
            unit=" nT"
          />
        </div>
      </article>
    </section>
  );
}
