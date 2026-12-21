import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Eye,
  MapPin,
  Sun,
  Wind,
} from 'lucide-react';
import { ForecastProbBars } from '../components/ForecastProbBars';
import { KpSeries } from '../components/KpSeries';
import { SectorImpactList } from '../components/SectorImpactList';
import { SimBanner } from '../components/SimBanner';
import { TelemetryBar } from '../components/TelemetryBar';
import { LEVEL_COLORS, translations } from '../i18n/translations';
import type { Lang, SpaceWeatherSnapshot } from '../types/spaceWeather';
import { ObservatoryScene, type CameraPreset, type TooltipInfo } from './ObservatoryScene';

interface VariantObservatoryProps {
  snapshot: SpaceWeatherSnapshot;
  lang: Lang;
}

const PRESET_LIST: { id: CameraPreset; icon: typeof Eye }[] = [
  { id: 'overview', icon: Eye },
  { id: 'sun', icon: Sun },
  { id: 'wind', icon: Wind },
  { id: 'earth', icon: Activity },
  { id: 'jeju', icon: MapPin },
];

export function VariantObservatory({ snapshot, lang }: VariantObservatoryProps) {
  const t = translations[lang];
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [tooltip, setTooltip] = useState<TooltipInfo | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

  // the WebGL stage sizes to its grid cell, so tell it whenever that cell changes size
  const stageRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  const isStorm = snapshot.mode === 'STORM';
  const levelColor = LEVEL_COLORS[snapshot.overallLevel];

  return (
    <main id="main-content" className={`observatory-root ${isStorm ? 'is-storm' : ''}`}>
      <div className="obs-stage" ref={stageRef}>
        <ObservatoryScene
          snapshot={snapshot}
          preset={preset}
          lang={lang}
          onTooltip={setTooltip}
        />
      </div>

      {isStorm && <SimBanner lang={lang} />}

      {/* Left Camera Preset Dock */}
      <aside className="cam-dock" aria-label={t.v2.missionTitle}>
        <div className="cam-dock__title">{t.v2.missionTitle}</div>
        {PRESET_LIST.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`cam-btn ${preset === id ? 'is-active' : ''}`}
            aria-pressed={preset === id}
            onClick={() => setPreset(id)}
          >
            <Icon size={14} aria-hidden="true" />
            <span>{t.v2.cameraPresets[id]}</span>
          </button>
        ))}
        <div className="cam-dock__hint">{t.v2.orbitHint}</div>
      </aside>

      {/* Right Collapsible Live Inspector */}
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

      {/* Bottom Telemetry Bar */}
      <TelemetryBar snapshot={snapshot} lang={lang} />

      {/* 3D Hover Tooltip */}
      {tooltip && (
        <div
          className="obs-tooltip"
          style={{
            left: Math.min(window.innerWidth - 284, tooltip.x + 18),
            top: Math.max(70, tooltip.y - 16),
          }}
        >
          <div className="obs-tooltip__title">{tooltip.title}</div>
          <div className="obs-tooltip__body">{tooltip.body}</div>
          {tooltip.metric && <div className="obs-tooltip__metric measure">{tooltip.metric}</div>}
        </div>
      )}
    </main>
  );
}
