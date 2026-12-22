import type { CSSProperties } from 'react';
import type { Lang } from '../types/spaceWeather';
import type { ChapterId } from './chapters';

interface Stop {
  id: ChapterId;
  name: Record<Lang, string>;
  /** what is true about this point on the Sun–Earth line */
  where: Record<Lang, string>;
}

// Stops are evenly spaced for reading, but every label states the real distance or travel time.
const STOPS: Stop[] = [
  { id: 'hero', name: { ko: '오늘의 상태', ja: '今日の状態' }, where: { ko: '출발 전', ja: '出発前' } },
  { id: 'sun', name: { ko: '태양 표면', ja: '太陽表面' }, where: { ko: '0 km', ja: '0 km' } },
  { id: 'wind', name: { ko: '태양풍', ja: '太陽風' }, where: { ko: '지구까지 1~4일', ja: '地球まで1〜4日' } },
  { id: 'earth', name: { ko: '지구와 제주', ja: '地球と済州' }, where: { ko: '1억 4,960만 km', ja: '1億4,960万 km' } },
  { id: 'impact', name: { ko: '지상 영향', ja: '地上への影響' }, where: { ko: '도착', ja: '到着' } },
];

interface DistanceRailProps {
  lang: Lang;
  activeChapter: ChapterId;
  onJump: (id: ChapterId) => void;
  inert?: boolean;
}

/**
 * The journey's map: a line from the Sun down to the Earth. The filled part is how far the reader
 * has come, and it warms at the Sun end and cools toward the Earth like the scene does.
 */
export function DistanceRail({ lang, activeChapter, onJump, inert }: DistanceRailProps) {
  const activeIdx = STOPS.findIndex((s) => s.id === activeChapter);
  return (
    <nav className={`distance-rail is-at-${activeChapter}`} aria-label={lang === 'ja' ? '旅程の位置' : '여정 위치'} inert={inert}>
      <span className="distance-rail__line" aria-hidden="true">
        <span
          className="distance-rail__fill"
          style={{ '--rail': activeIdx / (STOPS.length - 1) } as CSSProperties}
        />
      </span>
      <ol>
        {STOPS.map((stop, i) => (
          <li key={stop.id}>
            <button
              type="button"
              className={`rail-stop ${i === activeIdx ? 'is-active' : ''} ${i < activeIdx ? 'is-passed' : ''}`}
              aria-current={i === activeIdx ? 'step' : undefined}
              onClick={() => onJump(stop.id)}
            >
              <span className="rail-stop__mark" aria-hidden="true" />
              <span className="rail-stop__text">
                <span className="rail-stop__name">{stop.name[lang]}</span>
                <span className="rail-stop__where measure">{stop.where[lang]}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
