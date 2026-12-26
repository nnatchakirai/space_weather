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
  /** Free 3D exploration: the story steps aside, the camera is the visitor's. */
  exploring: boolean;
  onExitExplore: () => void;
}

/**
 * 3D only where it will run well: WebGL present, a wide screen and motion allowed.
 * Everywhere else the lighter 2D journey canvas draws the same story.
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

/** One stage, one story: the 3D scene stays mounted while the scroll chapters move its camera. */
export function UnifiedJourney({ snapshot, lang, onChangeMode, exploring, onExitExplore }: UnifiedJourneyProps) {
  const { chapter, setChapter, setAtJeju, preset } = useChapterSync(exploring);
  const [explorePreset, setExplorePreset] = useState<CameraPreset>(preset);
  const [use3D, setUse3D] = useState(canUse3D);
  const [progress, setProgress] = useState(0);
  const [tooltip, setTooltip] = useState<TooltipInfo | null>(null);
  const [hoveredSpot, setHoveredSpot] = useState<HoveredSpot | null>(null);
  const isStorm = snapshot.mode === 'STORM';

  // exploring starts where the story was, and the page stops scrolling underneath it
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

      {/* the hero already shows the headline numbers, so the bar joins from the first chapter on */}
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
