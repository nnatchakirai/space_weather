import { Sparkline } from '../../components/Charts';
import { KpSeries } from '../../components/KpSeries';
import { formatKst, translations } from '../../i18n/translations';
import type { ChapterProps } from './types';

export function EarthChapter({ snapshot, lang }: ChapterProps) {
  const t = translations[lang];
  const isStorm = snapshot.mode === 'STORM';
  const magValues = snapshot.jejuMagnetism.trend.map((pt) => pt.totalF);
  const jejuTime = formatKst(snapshot.jejuMagnetism.observedAt);
  const iono = snapshot.ionosphere;
  const s4Values = iono.trend.map((pt) => pt.s4Max);
  const ionoTime = formatKst(iono.observedAt);
  const s4Hot = iono.s4Max >= 0.3;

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
          <p className="micro-hint">{t.v1.earth.kpHint}</p>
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
          <p className="micro-hint">{t.v1.earth.jejuHint}</p>
          <img className="jeju-photo" src="/space/jeju.webp" alt={t.v1.earth.jejuPhotoAlt} loading="lazy" />
          <Sparkline
            values={magValues}
            color={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent-2)'}
            height={54}
            unit=" nT"
          />
        </div>

        {iono.satelliteCount > 0 && (
          <div className="jeju-section">
            <div className="chart-title">{t.v1.earth.ionoTitle}</div>
            <div className="jeju-total">
              <span>{t.v1.earth.ionoS4}</span>
              <strong
                className="measure"
                style={{ color: s4Hot ? 'var(--color-level-warning)' : undefined }}
              >
                {iono.s4Max.toFixed(3)}
              </strong>
            </div>
            <div className="jeju-axes measure">
              <span>{t.v1.earth.ionoAvg} <b>{iono.s4Avg.toFixed(3)}</b></span>
              <span>{t.v1.earth.ionoMax24} <b>{iono.s4Max24.toFixed(3)}</b></span>
              <span>{t.v1.earth.ionoTec} <b>{iono.tecAvg.toFixed(1)}</b></span>
              <span>{t.v1.earth.ionoSat} <b>{iono.satelliteCount}</b></span>
              <span>{ionoTime}</span>
            </div>
            <p className="micro-hint">{t.v1.earth.ionoHint}</p>
            <Sparkline
              values={s4Values}
              color={isStorm || s4Hot ? 'var(--color-level-warning)' : 'var(--color-accent)'}
              height={48}
              decimals={2}
            />
          </div>
        )}
      </article>
    </section>
  );
}
