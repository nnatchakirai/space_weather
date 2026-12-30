import type { GeomagneticLevel, SpaceWeatherSnapshot } from './types/spaceWeather';

/**
 * G1 to G5 are the official KASA and NOAA storm grades. Below them, Kp 4 is "a little active", as NICT names it.
 * Kp comes in thirds and counts as the nearest whole number (4.67 is "5-", so G1); only 9- (8.67) stays in G4.
 * Worked out here so the page does not depend on which backend version is running;
 * KasaApiClient.geomagneticLevel follows the same rule for the API and the history.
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

/** Korea can be disturbed while the planet as a whole is not: Kk is at least 5 and above Kp. */
export function isKoreaMoreActive(snapshot: SpaceWeatherSnapshot): boolean {
  const kk = Math.round(snapshot.geomagnetic.kkCurrent);
  return kk >= 5 && kk > Math.round(snapshot.geomagnetic.kpCurrent);
}

/** Strong enough (G3 and up) for the scene to look like a storm. */
export function isStrongStorm(snapshot: SpaceWeatherSnapshot): boolean {
  return ['G3', 'G4', 'G5'].includes(levelOf(snapshot));
}
