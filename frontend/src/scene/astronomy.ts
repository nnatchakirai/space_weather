import * as THREE from 'three';

/**
 * 주어진 날짜에 태양과 지구의 자전축이 향하는 방향을 장면 좌표로 구한다.
 * +x는 태양에서 지구 방향, +y는 지구 궤도면의 북쪽이며, 지구는 -z 쪽으로 나아간다.
 */

const RAD = Math.PI / 180;
/** 지구 자전축이 궤도면에 수직인 선에서 기울어진 각도. */
export const EARTH_OBLIQUITY = 23.44 * RAD;
/** 태양 자전축의 기울기와, 태양 적도가 지구 궤도면과 만나는 황경. */
const SUN_INCLINATION = 7.25 * RAD;
const SUN_NODE = 75.77 * RAD;
/** 지자기 북극(IGRF, 2025). 오로라는 지리적 극이 아니라 이곳을 둘러싼다. */
export const MAGNETIC_POLE = { lat: 80.8, lon: -72.8 };

/** 태양의 황경(도). 한 해 평균값과 실제 값이며, 오차는 약 0.01도다. */
function sunLongitude(date: Date): { mean: number; true: number } {
  const d = date.getTime() / 86400000 - 10957.5; // J2000부터 지난 날수
  const g = (357.529 + 0.98560028 * d) * RAD;
  const mean = 280.459 + 0.98564736 * d;
  return { mean, true: mean + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g) };
}

/** 탐색하는 동안 지구본이 실제보다 몇 배 빨리 도는지. 하루가 4분이다. */
export const TIME_LAPSE = 360;
/**
 * 낮은 궤도의 위성이 실제보다 몇 배 빨리 도는지. ISS는 약 93초에 지구를 한 바퀴 돈다.
 * 눈으로 따라가기 쉽도록 일부러 지구본보다 느리게 했다. 탐색 패널에서 방문자에게 두 숫자를 모두 알려 준다.
 */
export const ORBIT_LAPSE = 60;

/** 태양에서 본 지구의 황경. */
function earthLongitude(date: Date): number {
  return (sunLongitude(date).true + 180) * RAD;
}

/** 각도(도)를 -180..180 범위로 맞춘다. */
const wrapDeg = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** 지금 태양이 정남이나 정북에 있는 곳의 경도(동경이 양수, 도). */
export function subsolarLongitude(date: Date): number {
  const equationOfTime = wrapDeg(sunLongitude(date).mean - sunRightAscension(date) / RAD);
  const utcHours = (date.getTime() / 3600000) % 24;
  return wrapDeg((12 - utcHours) * 15 - equationOfTime);
}

/** 태양의 적경(라디안). */
function sunRightAscension(date: Date): number {
  const l = sunLongitude(date).true * RAD;
  return Math.atan2(Math.cos(EARTH_OBLIQUITY) * Math.sin(l), Math.cos(l));
}

/** 지구 자전축을 중심으로 태양이 있는 방향. 기울어졌지만 돌지는 않는 좌표계 기준이다. */
function sunAzimuth(date: Date): number {
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), earthPole(date));
  const sun = new THREE.Vector3(-1, 0, 0).applyQuaternion(tilt.invert());
  return Math.atan2(-sun.z, sun.x);
}

/** 로컬 +x가 춘분점을 향하도록 지구 자전축을 중심으로 돌리는 각도. 위성 궤도는 춘분점부터 잰다. */
export function equinoxTurn(date: Date): number {
  return sunAzimuth(date) - sunRightAscension(date);
}

/** 지구본이 자전축을 중심으로 돈 각도. 태양을 향한 면이 지금 실제로 낮인 곳이 되게 한다. */
export function earthSpin(date: Date): number {
  return sunAzimuth(date) - subsolarLongitude(date) * RAD;
}

/** 해당 경도에서 태양으로 잰 시각. 12가 그곳의 정오다. */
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

/** 12월에는 태양 반대쪽으로, 6월에는 태양 쪽으로 기운다. 계절이 생기는 이유다. */
export function earthPole(date: Date): THREE.Vector3 {
  return toScene(0, Math.sin(EARTH_OBLIQUITY), Math.cos(EARTH_OBLIQUITY), earthLongitude(date));
}

export function sunPole(date: Date): THREE.Vector3 {
  const s = Math.sin(SUN_INCLINATION);
  return toScene(s * Math.sin(SUN_NODE), -s * Math.cos(SUN_NODE), Math.cos(SUN_INCLINATION), earthLongitude(date));
}

/** 태양 경도 0(로컬 +x)이 계속 지구를 향하게 하면서 자전축이 맞도록 태양을 돌린다. */
export function sunOrientation(date: Date): THREE.Quaternion {
  const y = sunPole(date);
  const z = new THREE.Vector3(1, 0, 0).cross(y).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/**
 * JPL Horizons에서 가져온 파커 태양 탐사선의 궤도(천체 -96, J2000 황도 기준, 2026-12-23에 받음).
 * 이 타원에 자리 잡아 같은 궤도를 반복한다. 임무 궤도가 바뀌면 숫자를 갱신한다.
 */
const PARKER = { a: 0.38843, e: 0.88203, i: 3.391 * RAD, node: 76.481 * RAD, peri: 68.641 * RAD, closest: 2461376.5315, daysPerLap: 88.425 };

/** 태양에서 본 방향, 거리(AU), 속도. `further`는 궤도를 따라 더 나아간 정도이며 평균 근점 이각(라디안)이다. */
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
  // 탐사선 궤도는 2000년 춘분점부터, 지구 황경은 오늘의 춘분점부터 잰다
  const precession = ((1.397 * (julian - 2451545)) / 36525) * RAD;
  return {
    direction: toScene(x, y, Math.sin(u) * Math.sin(i), earthLongitude(date) - precession),
    au,
    kmPerSecond: 29.7847 * Math.sqrt(2 / au - 1 / a),
  };
}
