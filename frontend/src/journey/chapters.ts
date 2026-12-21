import type { CameraPreset } from '../variants/ObservatoryScene';

/** The journey runs in this order; ids match the section ids and the URL hash. */
export const CHAPTER_IDS = ['hero', 'sun', 'wind', 'earth', 'impact'] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

/** Where the 3D camera sits while a chapter is on screen. */
export function chapterToPreset(chapter: ChapterId, atJeju: boolean): CameraPreset {
  switch (chapter) {
    case 'sun':
      return 'sun';
    case 'wind':
      return 'wind';
    case 'earth':
      return atJeju ? 'jeju' : 'earth';
    default:
      return 'overview';
  }
}

export function isChapterId(v: string): v is ChapterId {
  return (CHAPTER_IDS as readonly string[]).includes(v);
}
