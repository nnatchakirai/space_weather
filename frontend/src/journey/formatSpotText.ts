import type { Lang } from '../types/spaceWeather';

/** Sunspot change notes arrive in Korean from KASA; swap the common verbs for Japanese. */
export function formatSpotText(text: string, lang: Lang): string {
  if (lang !== 'ja') return text;
  return text
    .replaceAll('유지', '維持')
    .replaceAll('급증', '急増')
    .replaceAll('증가', '増加')
    .replaceAll('감소', '減少')
    .replaceAll('복잡', '複雑')
    .replaceAll('상승', '上昇');
}
