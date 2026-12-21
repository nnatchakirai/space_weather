import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  MapPin,
  Plane,
  Radio,
  Satellite,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';
import { DualBarChart } from '../components/Charts';
import { IMPACT_COLORS, LEVEL_COLORS, formatZoneTime, translations } from '../i18n/translations';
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

const SECTOR_ICONS = {
  satellite: Satellite,
  aviation: Plane,
  navigation: Compass,
  power: Zap,
  broadcast: Radio,
} as const;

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
  const day1 = snapshot.probabilities.days[0];
  const kpItems = snapshot.geomagnetic.recentSeries.map((pt) => ({
    label: pt.time.slice(11, 13) + 'h',
    a: pt.kp,
    b: pt.kk,
  }));
  const fetchedTime = formatZoneTime(snapshot.fetchedAt, 'KST');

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

      {isStorm && (
        <div className="sim-banner" role="status">
          <Zap size={13} aria-hidden="true" />
          <span>{t.v2.simBanner}</span>
        </div>
      )}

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
              <DualBarChart
                items={kpItems}
                colorA={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent)'}
                colorB="var(--color-accent-2)"
              />
            </div>

            <div className="ins-block">
              <div className="ins-label">{t.v2.probLabel}</div>
              <div className="ins-prob-grid">
                {snapshot.probabilities.days.map((d) => (
                  <div key={d.dayOffset} className="ins-prob-cell">
                    <span className="measure">D+{d.dayOffset}</span>
                    <strong
                      className="measure"
                      style={{ color: d.g1 >= 50 ? 'var(--color-level-severe)' : 'var(--color-accent)' }}
                    >
                      G1 {d.g1}%
                    </strong>
                    <small className="measure">R1 {d.r1}% / S1 {d.s1}%</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="ins-block">
              <div className="ins-label">{t.v2.impactLabel}</div>
              <div className="ins-sectors">
                {(['satellite', 'aviation', 'navigation', 'power', 'broadcast'] as const).map((key) => {
                  const Icon = SECTOR_ICONS[key];
                  const lvl = snapshot.sectorImpacts[key] ?? 'LOW';
                  const color = IMPACT_COLORS[lvl];
                  return (
                    <div key={key} className="ins-sector-row">
                      <span className="ins-sector-name">
                        <Icon size={12} style={{ color }} aria-hidden="true" />
                        <span>{t.sectors[key].title}</span>
                      </span>
                      <b style={{ color }}>{t.impact[lvl]}</b>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Bottom Telemetry Bar */}
      <footer className="telemetry-bar">
        <div className="tel-item">
          <span>{t.v2.windLabel}</span>
          <strong
            className="measure"
            style={{ color: isStorm ? 'var(--color-level-severe)' : 'var(--color-accent)' }}
          >
            {snapshot.solarWind.bulkSpeed.toFixed(1)} km/s
          </strong>
          <small className="measure">{snapshot.solarWind.protonDensity.toFixed(1)} p/cm³</small>
        </div>
        <div className="tel-item">
          <span>{t.v2.jejuLabel}</span>
          <strong className="measure">{snapshot.jejuMagnetism.totalF.toFixed(1)} nT</strong>
          <small className="measure">
            Hx {snapshot.jejuMagnetism.hx.toFixed(0)} / Hy {snapshot.jejuMagnetism.hy.toFixed(0)} / Hz{' '}
            {snapshot.jejuMagnetism.hz.toFixed(0)}
          </small>
        </div>
        <div className="tel-item">
          <span>D+1 G1 / R1</span>
          <strong
            className="measure"
            style={{ color: (day1?.g1 ?? 0) >= 50 ? 'var(--color-level-severe)' : 'var(--color-accent)' }}
          >
            {day1?.g1 ?? 0}% / {day1?.r1 ?? 0}%
          </strong>
          <small className="measure">
            {lang === 'ja' ? `黒点 ${snapshot.sunspots.length}` : `활성 흑점 ${snapshot.sunspots.length}`}
          </small>
        </div>
        <div className="tel-item">
          <span>{snapshot.sourceStatus}</span>
          <strong className="measure">{fetchedTime}</strong>
          <small className="measure">33.49°N 126.53°E</small>
        </div>
      </footer>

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
