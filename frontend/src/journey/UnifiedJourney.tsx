import { type CSSProperties, useEffect, useState } from 'react';
import { Sun } from 'lucide-react';
import { SimBanner } from '../components/SimBanner';
import { TelemetryBar } from '../components/TelemetryBar';
import type { Lang, SpaceWeatherSnapshot, ViewMode } from '../types/spaceWeather';
import { JourneyCanvas, type HoveredSpot } from '../scene/JourneyCanvas';
import { type CameraPreset, ObservatoryScene, type TooltipInfo } from '../scene/ObservatoryScene';
import { ChapterNav } from '../explore/ChapterNav';
import { Inspector } from '../explore/Inspector';
import { formatSpotText } from './formatSpotText';
import { StoryLayer } from './StoryLayer';
import { useChapterSync } from './useChapterSync';

interface UnifiedJourneyProps {
  snapshot: SpaceWeatherSnapshot;
  lang: Lang;
  onChangeMode: (m: ViewMode) => void;
  /** 자유 3D 탐색: 이야기는 물러나고 카메라는 방문자가 움직인다. */
  exploring: boolean;
  onExitExplore: () => void;
}

/**
 * 3D는 잘 돌아갈 곳에서만 쓴다. WebGL이 있고, 화면이 넓고, 움직임이 허용된 경우다.
 * 그 밖에는 더 가벼운 2D 여정 캔버스가 같은 이야기를 그린다.
 */
function canUse3D(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (window.matchMedia('(max-width: 780px)').matches) return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** 무대 하나, 이야기 하나: 3D 장면은 계속 떠 있고 스크롤 단계가 카메라를 움직인다. */
export function UnifiedJourney({ snapshot, lang, onChangeMode, exploring, onExitExplore }: UnifiedJourneyProps) {
  const { chapter, setChapter, setAtJeju, preset } = useChapterSync(exploring);
  const [explorePreset, setExplorePreset] = useState<CameraPreset>(preset);
  const [use3D, setUse3D] = useState(canUse3D);
  const [progress, setProgress] = useState(0);
  const [tooltip, setTooltip] = useState<TooltipInfo | null>(null);
  const [hoveredSpot, setHoveredSpot] = useState<HoveredSpot | null>(null);
  const isStorm = snapshot.mode === 'STORM';

  // 탐색은 이야기가 있던 자리에서 시작하고, 그 아래 페이지는 스크롤을 멈춘다
  useEffect(() => {
    if (!exploring) return;
    setExplorePreset(preset);
    const root = document.documentElement;
    root.classList.add('is-exploring');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExitExplore();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      root.classList.remove('is-exploring');
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exploring]);

  return (
    <div
      className={`journey-root unified-root ${isStorm ? 'is-storm' : ''} ${exploring ? 'is-exploring' : ''} ${use3D ? 'has-3d' : ''}`}
      style={{ '--journey': progress.toFixed(3) } as CSSProperties}
    >
      <div className="story-stage" aria-hidden="true">
        {use3D ? (
          <ObservatoryScene
            snapshot={snapshot}
            preset={exploring ? explorePreset : preset}
            lang={lang}
            onTooltip={setTooltip}
            interactive={exploring}
            onUnavailable={() => setUse3D(false)}
          />
        ) : (
          <JourneyCanvas snapshot={snapshot} scrollProgress={progress} lang={lang} onHoverSpot={setHoveredSpot} />
        )}
      </div>

      {isStorm && <SimBanner lang={lang} />}

      <StoryLayer
        snapshot={snapshot}
        lang={lang}
        activeChapter={chapter}
        onChangeMode={onChangeMode}
        onChapterChange={setChapter}
        onJejuChange={setAtJeju}
        onProgress={setProgress}
        paused={exploring}
      />

      {exploring && (
        <div className="explore-ui">
          {use3D && <ChapterNav lang={lang} preset={explorePreset} onSelect={setExplorePreset} />}
          <Inspector snapshot={snapshot} lang={lang} />
        </div>
      )}

      {/* 첫 화면에 이미 주요 수치가 있으므로, 이 막대는 첫 단계부터 나타난다 */}
      <div className={`story-telemetry ${chapter === 'hero' && !exploring ? 'is-hidden' : ''}`}>
        <TelemetryBar snapshot={snapshot} lang={lang} />
      </div>

      {use3D && tooltip && (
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

      {!use3D && hoveredSpot && (
        <div className="spot-tooltip" style={{ left: hoveredSpot.x + 18, top: hoveredSpot.y - 12 }}>
          <div className="spot-tooltip__head">
            <Sun size={13} aria-hidden="true" />
            <strong className="measure">AR {hoveredSpot.spot.number}</strong>
            <span className="measure">{hoveredSpot.spot.location}</span>
          </div>
          <div className="spot-tooltip__meta">
            <span>{formatSpotText(hoveredSpot.spot.sizeChange, lang)}</span>
            <span>{formatSpotText(hoveredSpot.spot.magneticChange, lang)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
