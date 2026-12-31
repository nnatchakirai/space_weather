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
 * KASA의 흑점 변화 메모는 "증가(70→90)"처럼 한국어로 오므로 낱말을 일본어로 바꾼다.
 * 목록에 없는 낱말은 빼서, 일본어 화면에 한국어 대신 숫자만 보이게 한다.
 */
export function formatSpotText(text: string, lang: Lang): string {
  if (lang !== 'ja') return text;
  const ja = Object.entries(JA).reduce((s, [ko, word]) => s.replaceAll(ko, word), text);
  if (!/[가-힣]/.test(ja)) return ja;
  return ja.replace(/[가-힣]+/g, '').trim().replace(/^\((.*)\)$/, '$1') || '-';
}
