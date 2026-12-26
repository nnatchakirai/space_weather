import type { Lang } from '../types/spaceWeather';

const JA: Record<string, string> = {
  신규: '新規',
  유지: '維持',
  급증: '急増',
  증가: '増加',
  감소: '減少',
  소멸: '消滅',
  복잡: '複雑',
  상승: '上昇',
};

/**
 * Sunspot change notes arrive in Korean from KASA, such as "증가(70→90)"; swap the words for Japanese.
 * A word missing from the list is left out, so the Japanese page shows the bare figures rather than Korean.
 */
export function formatSpotText(text: string, lang: Lang): string {
  if (lang !== 'ja') return text;
  const ja = Object.entries(JA).reduce((s, [ko, word]) => s.replaceAll(ko, word), text);
  if (!/[가-힣]/.test(ja)) return ja;
  return ja.replace(/[가-힣]+/g, '').trim().replace(/^\((.*)\)$/, '$1') || '-';
}
