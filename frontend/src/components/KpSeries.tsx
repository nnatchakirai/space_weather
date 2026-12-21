import type { KpPoint } from '../types/spaceWeather';
import { DualBarChart } from './Charts';

interface KpSeriesProps {
  series: KpPoint[];
  isStorm: boolean;
  /** hhmm: "14:00" labels for wide cards; hour: "14h" labels for narrow panels */
  labelStyle?: 'hhmm' | 'hour';
}

export function KpSeries({ series, isStorm, labelStyle = 'hhmm' }: KpSeriesProps) {
  const items = series.map((pt) => ({
    label: labelStyle === 'hour' ? pt.time.slice(11, 13) + 'h' : pt.time.slice(11, 16) || pt.time,
    a: pt.kp,
    b: pt.kk,
  }));
  return (
    <DualBarChart
      items={items}
      colorA={isStorm ? 'var(--color-level-severe)' : 'var(--color-accent)'}
      colorB="var(--color-accent-2)"
    />
  );
}
