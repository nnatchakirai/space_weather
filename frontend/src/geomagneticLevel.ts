import type { GeomagneticLevel, SpaceWeatherSnapshot } from './types/spaceWeather';

/**
 * G1~G5는 KASA와 NOAA의 공식 폭풍 등급이다. 그 아래의 Kp 4는 NICT의 표현을 따라 "조금 활발"로 본다.
 * Kp는 3분의 1 단위로 나오며 가장 가까운 정수로 센다(4.67은 "5-"이므로 G1). 9-(8.67)만 G4에 남는다.
 * 실행 중인 백엔드 버전에 화면이 좌우되지 않도록 여기서 계산한다.
 * API와 기록에는 KasaApiClient.geomagneticLevel이 같은 규칙을 쓴다.
 */
export function geomagneticLevel(kp: number): GeomagneticLevel {
  if (kp >= 9) return 'G5';
  const nearest = Math.round(kp);
  if (nearest >= 8) return 'G4';
  if (nearest === 7) return 'G3';
  if (nearest === 6) return 'G2';
  if (nearest === 5) return 'G1';
  return nearest === 4 ? 'ACTIVE' : 'QUIET';
}

export function levelOf(snapshot: SpaceWeatherSnapshot): GeomagneticLevel {
  return geomagneticLevel(snapshot.geomagnetic.kpCurrent);
}

/** 지구 전체는 조용해도 한국은 교란될 수 있다. Kk가 5 이상이고 Kp보다 높은 경우다. */
export function isKoreaMoreActive(snapshot: SpaceWeatherSnapshot): boolean {
  const kk = Math.round(snapshot.geomagnetic.kkCurrent);
  return kk >= 5 && kk > Math.round(snapshot.geomagnetic.kpCurrent);
}

/** 장면을 폭풍처럼 보여 줄 만큼 강한지 여부(G3 이상). */
export function isStrongStorm(snapshot: SpaceWeatherSnapshot): boolean {
  return ['G3', 'G4', 'G5'].includes(levelOf(snapshot));
}
