import { translations } from '../i18n/translations';
import type { DayProb, Lang } from '../types/spaceWeather';

interface ForecastProbBarsProps {
  days: DayProb[];
  lang: Lang;
  /** bars: per-day bar rows for the impact chapter; compact: D+n cells for side panels */
  variant?: 'bars' | 'compact';
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function ForecastProbBars({ days, lang, variant = 'bars' }: ForecastProbBarsProps) {
  const t = translations[lang];

  if (variant === 'compact') {
    return (
      <div className="ins-prob-grid">
        {days.map((d) => (
          <div key={d.dayOffset} className="ins-prob-cell">
            <span className="measure">D+{d.dayOffset}</span>
            <strong
              className="measure"
              style={{ color: d.g1 >= 50 ? 'var(--color-level-severe)' : 'var(--color-accent)' }}
            >
              G1 {d.g1}%
            </strong>
            <small className="measure">
              R1 {d.r1}% / S1 {d.s1}%
            </small>
          </div>
        ))}
      </div>
    );
  }

  const legend = t.v1.impact.probLegend;
  return (
    <div className="prob-days">
      {days.map((d) => {
        const dayLabel =
          d.dayOffset === 1 ? t.v1.impact.day1 : d.dayOffset === 2 ? t.v1.impact.day2 : t.v1.impact.day3;
        const bars = [
          { key: 'g1', label: legend.g1, value: d.g1, color: d.g1 >= 50 ? 'var(--color-level-severe)' : 'var(--color-accent-2)' },
          { key: 'g2', label: legend.g2, value: d.g2, color: 'var(--color-accent)' },
          { key: 'r1', label: legend.r1, value: d.r1, color: 'var(--color-level-watch)' },
          { key: 's1', label: legend.s1, value: d.s1, color: 'var(--color-accent-2)' },
        ];
        return (
          <div key={d.dayOffset} className="prob-day-row">
            <span className="prob-day-name">{dayLabel}</span>
            <div className="prob-bars">
              {bars.map((b) => (
                <div key={b.key} className="pbar">
                  <span>{b.label}</span>
                  <div className="pbar-track">
                    <i style={{ transform: `scaleX(${clamp01(b.value / 100)})`, background: b.color }} />
                  </div>
                  <b className="measure">{b.value}%</b>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
