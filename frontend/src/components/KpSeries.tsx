import { formatKstClock } from '../i18n/translations';
import type { KpPoint } from '../types/spaceWeather';
import { DualBarChart } from './Charts';

interface KpSeriesProps {
  series: KpPoint[];
  isStorm: boolean;
  /** hhmm: 넓은 카드용 "14:00" 표기, hour: 좁은 패널용 "14h" 표기 */
  labelStyle?: 'hhmm' | 'hour';
}

export function KpSeries({ series, isStorm, labelStyle = 'hhmm' }: KpSeriesProps) {
  const items = series.map((pt) => ({
    label: labelStyle === 'hour' ? formatKstClock(pt.time).slice(0, 2) + 'h' : formatKstClock(pt.time),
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
