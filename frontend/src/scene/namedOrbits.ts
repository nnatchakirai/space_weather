import * as THREE from 'three';
import { equinoxTurn, ORBIT_LAPSE } from './astronomy';
import orbits from './named-orbits.json';
import { EARTH_MODEL_RADIUS } from './scale';

export type NamedId = keyof typeof orbits;

const EARTH_KM = 6378.137;
const RAD = Math.PI / 180;

/**
 * 목록에 실린 궤도를 원으로 보고 도는 위성. 지금 실제 위치에서 출발해 빠르게 나아간다.
 * `frame`은 지구의 기울어진 자전축에 단다. 궤도를 갱신하려면 scripts/pack-named.mjs를 참고한다.
 */
export function createNamedOrbit(id: NamedId, craft: THREE.Object3D, now: Date) {
  const o = orbits[id];
  const days = (now.getTime() - Date.parse(o.epoch)) / 86400000;
  const km = Math.cbrt(398600.4418 / ((o.turnsPerDay * Math.PI * 2) / 86400) ** 2);
  const c = Math.cos(o.inclination * RAD);
  // 지구가 불룩한 모양이라 궤도가 천천히 돌아간다(J2)
  const bulge = 1.08263e-3 * (EARTH_KM / km) ** 2 * o.turnsPerDay * 360;
  const node = (o.node - 1.5 * bulge * c * days) * RAD;
  const start = (o.place + (o.turnsPerDay * 360 + 0.75 * bulge * (5 * c * c - 1)) * days) * RAD;
  const rate = ((o.turnsPerDay * Math.PI * 2) / 86400) * ORBIT_LAPSE;
  const height = (km / EARTH_KM) * EARTH_MODEL_RADIUS;

  const frame = new THREE.Group();
  frame.rotation.set(o.inclination * RAD, equinoxTurn(now) + node, 0, 'YXZ');
  const arm = new THREE.Group();
  frame.add(arm);
  // 로컬 +x는 바깥쪽, -z는 나아가는 방향이다. 위성의 관측면(+z)은 지구를 내려다본다
  craft.position.x = height;
  craft.rotation.y = -Math.PI / 2;
  arm.add(craft);
  return {
    frame,
    altitude: Math.round(km - EARTH_KM),
    update(elapsed: number) {
      arm.rotation.y = start + rate * elapsed;
    },
  };
}
