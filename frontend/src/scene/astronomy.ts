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

/** The Sun's ecliptic longitude in degrees: averaged over the year, and true. Good to about 0.01 degrees. */
function sunLongitude(date: Date): { mean: number; true: number } {
  const d = date.getTime() / 86400000 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const mean = 280.459 + 0.98564736 * d;
  return { mean, true: mean + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g) };
}

/** While exploring, the globe turns this many times faster than life: a day in 4 minutes. */
export const TIME_LAPSE = 360;
/**
 * The satellites in low orbit run this many times faster than life: the ISS laps the Earth in about 93 seconds.
 * Slower than the globe's pace on purpose, so they are easy to follow. The explore panel tells visitors both numbers.
 */
export const ORBIT_LAPSE = 60;

/** Ecliptic longitude of the Earth seen from the Sun. */
function earthLongitude(date: Date): number {
  return (sunLongitude(date).true + 180) * RAD;
}

/** Brings an angle in degrees into -180..180. */
const wrapDeg = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Longitude (east positive, degrees) where the Sun stands due south or north at this moment. */
export function subsolarLongitude(date: Date): number {
  const equationOfTime = wrapDeg(sunLongitude(date).mean - sunRightAscension(date) / RAD);
  const utcHours = (date.getTime() / 3600000) % 24;
  return wrapDeg((12 - utcHours) * 15 - equationOfTime);
}

/** The Sun's right ascension in radians. */
function sunRightAscension(date: Date): number {
  const l = sunLongitude(date).true * RAD;
  return Math.atan2(Math.cos(EARTH_OBLIQUITY) * Math.sin(l), Math.cos(l));
}

/** Which way the Sun lies around the Earth's axis, in the frame that is tilted but not spinning. */
function sunAzimuth(date: Date): number {
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), earthPole(date));
  const sun = new THREE.Vector3(-1, 0, 0).applyQuaternion(tilt.invert());
  return Math.atan2(-sun.z, sun.x);
}

/** Turn about the Earth's axis that points local +x at the March equinox, where satellite orbits are measured from. */
export function equinoxTurn(date: Date): number {
  return sunAzimuth(date) - sunRightAscension(date);
}

/** How far the globe has turned about its own axis, so that the side facing the Sun is the one in daylight now. */
export function earthSpin(date: Date): number {
  return sunAzimuth(date) - subsolarLongitude(date) * RAD;
}

/** Hour of the day by the Sun at a longitude: 12 is noon there. */
export function solarHour(date: Date, lon: number): number {
  return 12 + wrapDeg(lon - subsolarLongitude(date)) / 15;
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

/**
 * Parker Solar Probe's orbit from JPL Horizons (body -96, ecliptic of J2000, taken 2026-12-23). It has settled into
 * this ellipse and repeats it; refresh the numbers if the mission changes course.
 */
const PARKER = { a: 0.38843, e: 0.88203, i: 3.391 * RAD, node: 76.481 * RAD, peri: 68.641 * RAD, closest: 2461376.5315, daysPerLap: 88.425 };

/** Direction from the Sun, distance in AU and speed; `further` moves it along the lap, as mean anomaly in radians. */
export function parkerOrbit(date: Date, further = 0): { direction: THREE.Vector3; au: number; kmPerSecond: number } {
  const { a, e, i, node, peri, closest, daysPerLap } = PARKER;
  const julian = date.getTime() / 86400000 + 2440587.5;
  const mean = (((julian - closest) / daysPerLap) % 1) * Math.PI * 2 + further;
  let ecc = mean + e * Math.sin(mean);
  for (let k = 0; k < 30; k++) ecc -= (ecc - e * Math.sin(ecc) - mean) / (1 - e * Math.cos(ecc));
  const au = a * (1 - e * Math.cos(ecc));
  const u = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(ecc), Math.cos(ecc) - e) + peri;
  const x = Math.cos(node) * Math.cos(u) - Math.sin(node) * Math.sin(u) * Math.cos(i);
  const y = Math.sin(node) * Math.cos(u) + Math.cos(node) * Math.sin(u) * Math.cos(i);
  // the orbit counts from the equinox of 2000, the Earth's longitude from today's
  const precession = ((1.397 * (julian - 2451545)) / 36525) * RAD;
  return {
    direction: toScene(x, y, Math.sin(u) * Math.sin(i), earthLongitude(date) - precession),
    au,
    kmPerSecond: 29.7847 * Math.sqrt(2 / au - 1 / a),
  };
}
