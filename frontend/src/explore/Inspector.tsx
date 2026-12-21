import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ForecastProbBars } from '../components/ForecastProbBars';
import { KpSeries } from '../components/KpSeries';
import { SectorImpactList } from '../components/SectorImpactList';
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
  const levelColor = LEVEL_COLORS[snapshot.overallLevel];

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
            {t.level[snapshot.overallLevel]}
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
