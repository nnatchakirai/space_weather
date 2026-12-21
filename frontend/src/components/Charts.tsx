import { area, curveCatmullRom, line } from 'd3-shape';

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
  colorA = '#38f2c2',
  colorB = '#60a5fa',
  labelA = 'Kp',
  labelB = 'Kk',
}: DualBarSeriesProps) {
  if (!items.length) return null;
  return (
    <div className="dual-bar">
      <div className="dual-bar__legend">
        <span><i style={{ background: colorA }} />{labelA}</span>
        <span><i style={{ background: colorB }} />{labelB}</span>
      </div>
      <div className="dual-bar__grid">
        {items.map((item, idx) => {
          const ha = Math.max(4, Math.min(100, (item.a / maxVal) * 100));
          const hb = Math.max(4, Math.min(100, (item.b / maxVal) * 100));
          return (
            <div key={idx} className="dual-bar__col" title={`${item.label} | ${labelA}: ${item.a}, ${labelB}: ${item.b}`}>
              <div className="dual-bar__bars">
                <div className="bar" style={{ height: `${ha}%`, background: colorA }} />
                <div className="bar" style={{ height: `${hb}%`, background: colorB }} />
              </div>
              <span className="dual-bar__label">{item.label}</span>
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
}

export function Sparkline({ values, color = '#38f2c2', height = 64, unit = '' }: SparklineProps) {
  if (values.length < 2) return null;
  const w = 320;
  const h = height;
  const padX = 4;
  const padY = 9;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1e-3, max - min);

  const scaleX = (i: number) => padX + (i / (values.length - 1)) * (w - padX * 2);
  const scaleY = (v: number) => h - padY - ((v - min) / span) * (h - padY * 2);

  const points = values.map((v, i) => ({ x: scaleX(i), y: scaleY(v) }));

  const lineGen = line<{ x: number; y: number }>()
    .x((d) => d.x)
    .y((d) => d.y)
    .curve(curveCatmullRom.alpha(0.5));

  const areaGen = area<{ x: number; y: number }>()
    .x((d) => d.x)
    .y0(h)
    .y1((d) => d.y)
    .curve(curveCatmullRom.alpha(0.5));

  const linePath = lineGen(points) ?? '';
  const areaPath = areaGen(points) ?? '';
  const lastPt = points[points.length - 1];
  const gradId = `d3sg-${color.replace('#', '')}-${height}`;

  return (
    <div className="sparkline-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="sparkline-svg">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.48" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={lastPt.x} cy={lastPt.y} r="4" fill={color} opacity="0.32" />
        <circle cx={lastPt.x} cy={lastPt.y} r="2.2" fill="#ffffff" />
      </svg>
      <div className="sparkline-meta">
        <span>min {min.toFixed(1)}{unit}</span>
        <span>max {max.toFixed(1)}{unit}</span>
      </div>
    </div>
  );
}
