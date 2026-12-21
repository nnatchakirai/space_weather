import { formatZoneTime, translations } from '../i18n/translations';
import type { Lang, SpaceWeatherSnapshot } from '../types/spaceWeather';

interface TelemetryBarProps {
  snapshot: SpaceWeatherSnapshot;
  lang: Lang;
}

export function TelemetryBar({ snapshot, lang }: TelemetryBarProps) {
  const t = translations[lang];
  const isStorm = snapshot.mode === 'STORM';
  const day1 = snapshot.probabilities.days[0];
  const g1Hot = (day1?.g1 ?? 0) >= 50;
  const fetchedTime = formatZoneTime(snapshot.fetchedAt, 'KST');
  const { hx, hy, hz, totalF } = snapshot.jejuMagnetism;

  return (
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
        <strong className="measure">{totalF.toFixed(1)} nT</strong>
        <small className="measure">
          Hx {hx.toFixed(0)} / Hy {hy.toFixed(0)} / Hz {hz.toFixed(0)}
        </small>
      </div>
      <div className="tel-item">
        <span>D+1 G1 / R1</span>
        <strong
          className="measure"
          style={{ color: g1Hot ? 'var(--color-level-severe)' : 'var(--color-accent)' }}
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
  );
}
