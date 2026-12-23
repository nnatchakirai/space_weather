import * as THREE from 'three';

/**
 * Where the Sun's and the Earth's axes point on a given date, in scene coordinates:
 * +x runs from the Sun to the Earth, +y is the north side of the Earth's orbit, and the Earth travels toward -z.
 */

const RAD = Math.PI / 180;
/** Tilt of the Earth's axis from the line square to its orbit. */
export const EARTH_OBLIQUITY = 23.44 * RAD;
/** Tilt of the Sun's axis, and the ecliptic longitude where its equator crosses the Earth's orbit. */
const SUN_INCLINATION = 7.25 * RAD;
const SUN_NODE = 75.77 * RAD;
/** Geomagnetic north pole (IGRF, 2025): the aurora circles this, not the geographic pole. */
export const MAGNETIC_POLE = { lat: 80.8, lon: -72.8 };

/** Ecliptic longitude of the Earth seen from the Sun. Good to about 0.01 degrees, which is far below a pixel here. */
function earthLongitude(date: Date): number {
  const d = date.getTime() / 86400000 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const sun = 280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  return (sun + 180) * RAD;
}

function toScene(x: number, y: number, z: number, lon: number): THREE.Vector3 {
  return new THREE.Vector3(
    x * Math.cos(lon) + y * Math.sin(lon),
    z,
    x * Math.sin(lon) - y * Math.cos(lon)
  ).normalize();
}

/** Leans away from the Sun in December and toward it in June, which is what makes the seasons. */
export function earthPole(date: Date): THREE.Vector3 {
  return toScene(0, Math.sin(EARTH_OBLIQUITY), Math.cos(EARTH_OBLIQUITY), earthLongitude(date));
}

export function sunPole(date: Date): THREE.Vector3 {
  const s = Math.sin(SUN_INCLINATION);
  return toScene(s * Math.sin(SUN_NODE), -s * Math.cos(SUN_NODE), Math.cos(SUN_INCLINATION), earthLongitude(date));
}

/** Turns the Sun so its axis is right while heliographic longitude 0 (local +x) still faces the Earth. */
export function sunOrientation(date: Date): THREE.Quaternion {
  const y = sunPole(date);
  const z = new THREE.Vector3(1, 0, 0).cross(y).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
