import type { CameraPreset } from '../scene/ObservatoryScene';

/** 여정은 이 순서로 진행된다. id는 섹션 id와 주소의 해시와 같다. */
export const CHAPTER_IDS = ['hero', 'sun', 'wind', 'earth', 'impact'] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

/** 단계가 화면에 있는 동안 3D 카메라가 있을 곳. */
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
