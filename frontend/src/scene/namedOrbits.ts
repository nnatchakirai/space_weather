import * as THREE from 'three';
import { equinoxTurn, ORBIT_LAPSE } from './astronomy';
import orbits from './named-orbits.json';
import { EARTH_MODEL_RADIUS } from './scale';

export type NamedId = keyof typeof orbits;

const EARTH_KM = 6378.137;
const RAD = Math.PI / 180;

/**
 * A satellite on its catalogued orbit, taken as a circle. It starts where it is at this moment and runs on, sped up.
 * Hang `frame` from the Earth's tilted axis. To refresh the orbits, see scripts/pack-named.mjs.
 */
export function createNamedOrbit(id: NamedId, craft: THREE.Object3D, now: Date) {
  const o = orbits[id];
  const days = (now.getTime() - Date.parse(o.epoch)) / 86400000;
  const km = Math.cbrt(398600.4418 / ((o.turnsPerDay * Math.PI * 2) / 86400) ** 2);
  const c = Math.cos(o.inclination * RAD);
  // the Earth's bulge slowly swings the orbit round (J2)
  const bulge = 1.08263e-3 * (EARTH_KM / km) ** 2 * o.turnsPerDay * 360;
  const node = (o.node - 1.5 * bulge * c * days) * RAD;
  const start = (o.place + (o.turnsPerDay * 360 + 0.75 * bulge * (5 * c * c - 1)) * days) * RAD;
  const rate = ((o.turnsPerDay * Math.PI * 2) / 86400) * ORBIT_LAPSE;
  const height = (km / EARTH_KM) * EARTH_MODEL_RADIUS;

  const frame = new THREE.Group();
  frame.rotation.set(o.inclination * RAD, equinoxTurn(now) + node, 0, 'YXZ');
  const arm = new THREE.Group();
  frame.add(arm);
  // local +x is outward and -z is the way it flies; the craft's working side (+z) looks down at the Earth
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
