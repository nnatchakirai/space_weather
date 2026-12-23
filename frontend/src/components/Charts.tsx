import { area, curveLinear, line } from 'd3-shape';

interface DualBarSeriesProps {
  items: { label: string; a: number; b: number }[];
  maxVal?: number;
  colorA?: string;
  colorB?: string;
  labelA?: string;
  labelB?: string;
}

export function DualBarChart({
  items,
  maxVal = 9,
  colorA = 'var(--color-accent)',
  colorB = 'var(--color-accent-2)',
  labelA = 'Kp',
  labelB = 'Kk',
}: DualBarSeriesProps) {
  if (!items.length) return null;
  return (
    <div className="dual-bar" role="img" aria-label={`${labelA} and ${labelB} 24h bar chart`}>
      <div className="dual-bar__legend">
        <span>
          <i style={{ background: colorA }} aria-hidden="true" />
          {labelA}
        </span>
        <span>
          <i style={{ background: colorB }} aria-hidden="true" />
          {labelB}
        </span>
      </div>
      <div className="dual-bar__grid">
        {items.map((item, idx) => {
          const sa = Math.max(0.04, Math.min(1, item.a / maxVal));
          const sb = Math.max(0.04, Math.min(1, item.b / maxVal));
          return (
            <div
              key={idx}
              className="dual-bar__col"
              title={`${item.label} ${labelA}: ${item.a} ${labelB}: ${item.b}`}
            >
              <div className="dual-bar__bars">
                <span
                  className="bar"
                  style={{ transform: `scaleY(${sa})`, background: colorA }}
                />
                <span
                  className="bar"
                  style={{ transform: `scaleY(${sb})`, background: colorB }}
                />
              </div>
              <span className="dual-bar__label measure">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface SparklineProps {
  values: number[];
  color?: string;
  height?: number;
  unit?: string;
  decimals?: number;
}

export function Sparkline({
  values,
  color = 'var(--color-accent-2)',
  height = 68,
  unit = '',
  decimals = 1,
}: SparklineProps) {
  if (values.length < 2) return null;
  const w = 320;
  const h = height;
  const padX = 2;
  const padY = 8;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1e-3, max - min);

  const scaleX = (i: number) => padX + (i / (values.length - 1)) * (w - padX * 2);
  const scaleY = (v: number) => h - padY - ((v - min) / span) * (h - padY * 2);

  const points = values.map((v, i) => ({ x: scaleX(i), y: scaleY(v) }));

  const lineGen = line<{ x: number; y: number }>()
    .x((d) => d.x)
    .y((d) => d.y)
    .curve(curveLinear);

  const areaGen = area<{ x: number; y: number }>()
    .x((d) => d.x)
    .y0(h)
    .y1((d) => d.y)
    .curve(curveLinear);

  const linePath = lineGen(points) ?? '';
  const areaPath = areaGen(points) ?? '';
  const lastPt = points[points.length - 1];
  const midY = Math.round(h / 2);

  return (
    <div className="sparkline-wrap">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        className="sparkline-svg"
        role="img"
        aria-label={`Time series trend from ${min.toFixed(decimals)}${unit} to ${max.toFixed(decimals)}${unit}`}
      >
        <line x1="0" y1={padY} x2={w} y2={padY} stroke="var(--color-rule-2)" strokeWidth="1" />
        <line x1="0" y1={midY} x2={w} y2={midY} stroke="var(--color-rule-2)" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="0" y1={h - 1} x2={w} y2={h - 1} stroke="var(--color-rule)" strokeWidth="1" />
        <path d={areaPath} fill={color} fillOpacity="0.12" />
        <path d={linePath} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="miter" />
        <rect x={lastPt.x - 3} y={lastPt.y - 3} width="6" height="6" fill={color} />
      </svg>
      <div className="sparkline-meta measure">
        <span>min {min.toFixed(decimals)}{unit}</span>
        <span>max {max.toFixed(decimals)}{unit}</span>
      </div>
    </div>
  );
}
