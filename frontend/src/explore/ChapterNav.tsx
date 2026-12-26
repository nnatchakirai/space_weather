import { Activity, Eye, MapPin, Satellite, Sun, Wind } from 'lucide-react';
import { translations } from '../i18n/translations';
import type { Lang } from '../types/spaceWeather';
import type { CameraPreset } from '../scene/ObservatoryScene';
import { ORBIT_LAPSE, TIME_LAPSE } from '../scene/astronomy';

const PRESET_LIST: { id: CameraPreset; icon: typeof Eye }[] = [
  { id: 'overview', icon: Eye },
  { id: 'sun', icon: Sun },
  { id: 'wind', icon: Wind },
  { id: 'earth', icon: Activity },
  { id: 'jeju', icon: MapPin },
  { id: 'parker', icon: Satellite },
];

interface ChapterNavProps {
  lang: Lang;
  preset: CameraPreset;
  onSelect: (p: CameraPreset) => void;
}

/** The five stops of the journey and Parker Solar Probe, as camera jumps for free exploration. */
export function ChapterNav({ lang, preset, onSelect }: ChapterNavProps) {
  const t = translations[lang];
  return (
    <aside className="cam-dock" aria-label={t.v2.missionTitle}>
      <div className="cam-dock__title">{t.v2.missionTitle}</div>
      {PRESET_LIST.map(({ id, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`cam-btn ${preset === id ? 'is-active' : ''}`}
          aria-pressed={preset === id}
          onClick={() => onSelect(id)}
        >
          <Icon size={14} aria-hidden="true" />
          <span>{t.v2.cameraPresets[id]}</span>
        </button>
      ))}
      <div className="cam-dock__hint">
        <p>{t.v2.orbitHint}</p>
        <p>{t.v2.speedNote(TIME_LAPSE, ORBIT_LAPSE)}</p>
      </div>
    </aside>
  );
}
