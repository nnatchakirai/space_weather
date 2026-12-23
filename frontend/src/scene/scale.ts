import * as THREE from 'three';

/**
 * One scale for the whole scene, so sizes compare the way they do in space, compressed until it fits a screen.
 *
 *                               real                 drawn
 * Sun : Earth, diameter         109 : 1              17 : 1
 * Sun to Earth                  215 Sun radii        5 Sun radii
 * ACE (L1) to Earth             1% of the way        11% of the way, still outside the magnetosphere
 * Magnetopause, calm            10 Earth radii       5 Earth radii   (distances around the Earth are halved)
 * Geostationary orbit           6.6 Earth radii      3.3 Earth radii (halved)
 * Suomi NPP orbit               1.13 Earth radii     1.13 Earth radii
 * Spacecraft                    a few metres         specks, but far larger than life or they would vanish
 */
export const SUN_RADIUS = 12;
export const EARTH_RADIUS = 0.7;
/** Jeju geomagnetic observatory, in degrees north and east. */
export const JEJU = { lat: 33.49, lon: 126.53 };
export const SUN_POS = new THREE.Vector3(-62, 0, 0);
export const EARTH_POS = new THREE.Vector3(0, 0, 0);
export const ACE_POS = new THREE.Vector3(-6.6, 0.4, 0.6);

/** The Sun and Earth groups are modelled at these radii and scaled into the scene. */
export const SUN_MODEL_RADIUS = 3.4;
export const EARTH_MODEL_RADIUS = 2.15;
export const SUN_SCALE = SUN_RADIUS / SUN_MODEL_RADIUS;
export const EARTH_SCALE = EARTH_RADIUS / EARTH_MODEL_RADIUS;

/** In Earth radii. */
export const MAGNETOPAUSE_NOSE = 5;
export const GEO_ORBIT = 3.3;
export const NPP_ORBIT = 1.13;

/** How far the magnetopause is pushed in at Kp 0..9: a severe storm drives it inside geostationary orbit. */
export function magnetopauseScale(kpNorm: number): number {
  return 1 - kpNorm * 0.42;
}
