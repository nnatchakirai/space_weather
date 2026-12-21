import type { Lang, SpaceWeatherSnapshot, ViewMode } from '../../types/spaceWeather';

export interface ChapterProps {
  snapshot: SpaceWeatherSnapshot;
  lang: Lang;
  onChangeMode: (m: ViewMode) => void;
  jumpTo: (id: string) => void;
}
