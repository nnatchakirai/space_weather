import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ForecastProbBars } from '../components/ForecastProbBars';
import { KpSeries } from '../components/KpSeries';
import { SectorImpactList } from '../components/SectorImpactList';
import { levelOf } from '../geomagneticLevel';
import { LEVEL_COLORS, translations } from '../i18n/translations';
import type { Lang, SpaceWeatherSnapshot } from '../types/spaceWeather';

interface InspectorProps {
  snapshot: SpaceWeatherSnapshot;
  lang: Lang;
}

/** Collapsible right-hand panel with every live figure, shown while exploring the 3D scene. */
export function Inspector({ snapshot, lang }: InspectorProps) {
  const t = translations[lang];
  const [panelOpen, setPanelOpen] = useState(true);
  const isStorm = snapshot.mode === 'STORM';
  const level = levelOf(snapshot);
  const levelColor = LEVEL_COLORS[level];

  return (
  <aside className={`inspector ${panelOpen ? 'is-open' : 'is-collapsed'}`}>
    <button
      type="button"
      className="inspector-toggle"
      onClick={() => setPanelOpen((v) => !v)}
      aria-label="Toggle Inspector"
      aria-expanded={panelOpen}
    >
      {panelOpen ? <ChevronRight size={14} aria-hidden="true" /> : <ChevronLeft size={14} aria-hidden="true" />}
    </button>

    {panelOpen && (
      <div className="inspector-body">
        <div className="inspector-head">
          <span>{t.v2.inspectorTitle}</span>
          <span className="level-tag" style={{ color: levelColor, borderColor: levelColor }}>
            {t.level[level]}
          </span>
        </div>

        <div className="ins-block">
          <div className="ins-label">{t.v2.kpLabel}</div>
          <div className="ins-dual measure">
            <strong style={{ color: levelColor }}>Kp {snapshot.geomagnetic.kpCurrent.toFixed(1)}</strong>
            <span>/</span>
            <strong>Kk {snapshot.geomagnetic.kkCurrent.toFixed(1)}</strong>
          </div>
        </div>

        <div className="ins-block">
          <div className="ins-label">{t.v2.seriesLabel}</div>
          <KpSeries series={snapshot.geomagnetic.recentSeries} isStorm={isStorm} labelStyle="hour" />
        </div>

        {snapshot.interplanetaryMag?.observedAt && (
          <div className="ins-block">
            <div className="ins-label">{t.v2.imfLabel}</div>
            <div className="ins-dual measure">
              <strong>Bt {snapshot.interplanetaryMag.bt.toFixed(1)} nT</strong>
              <span>/</span>
              <strong
                style={{
                  color:
                    snapshot.interplanetaryMag.bz <= -10
                      ? 'var(--color-level-severe)'
                      : snapshot.interplanetaryMag.bz <= -5
                        ? 'var(--color-level-warning)'
                        : undefined,
                }}
              >
                Bz {snapshot.interplanetaryMag.bz > 0 ? '+' : ''}
                {snapshot.interplanetaryMag.bz.toFixed(1)}
              </strong>
            </div>
          </div>
        )}

        {snapshot.ionosphere.satelliteCount > 0 && (
          <div className="ins-block">
            <div className="ins-label">{t.v2.ionoLabel}</div>
            <div className="ins-dual measure">
              <strong style={{ color: snapshot.ionosphere.s4Max >= 0.3 ? 'var(--color-level-warning)' : undefined }}>
                {snapshot.ionosphere.s4Max.toFixed(2)}
              </strong>
              <span>/</span>
              <strong>{snapshot.ionosphere.tecAvg.toFixed(1)}</strong>
            </div>
          </div>
        )}

        <div className="ins-block">
          <div className="ins-label">{t.v2.probLabel}</div>
          <ForecastProbBars days={snapshot.probabilities.days} lang={lang} variant="compact" />
        </div>

        <div className="ins-block">
          <div className="ins-label">{t.v2.impactLabel}</div>
          <SectorImpactList impacts={snapshot.sectorImpacts} lang={lang} variant="compact" />
        </div>
      </div>
    )}
  </aside>
  );
}
