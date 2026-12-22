import * as THREE from 'three';
import { createLoopMaterial } from '../graphics/shaders';
import { SUN_MODEL_RADIUS } from './scale';

const LOOPS_PER_SPOT = 26;
const SEGMENTS = 40;

/** Repeatable pseudo-random numbers, so a region keeps its shape when the data refreshes. */
function seeded(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Bundles of thin plasma loops arching over each reported sunspot, the way extreme-ultraviolet images show them. */
export function createCoronalLoops() {
  const group = new THREE.Group();
  const material = createLoopMaterial();

  const clear = () => {
    for (const line of [...group.children] as THREE.LineSegments[]) {
      line.geometry.dispose();
      group.remove(line);
    }
  };

  return {
    group,
    material,
    /** `spots` holds a unit direction in xyz and the drawn angular radius in w. */
    rebuild(spots: THREE.Vector4[]) {
      clear();
      const pos: number[] = [];
      const along: number[] = [];
      const phase: number[] = [];
      spots.forEach((spot, n) => {
        const rnd = seeded(n + 1 + Math.round(spot.y * 1000));
        const up = new THREE.Vector3(spot.x, spot.y, spot.z);
        const east = new THREE.Vector3(0, 1, 0).cross(up).normalize();
        const north = new THREE.Vector3().crossVectors(up, east);
        // one region shares a tilt and a lean, so its loops read as an arcade rather than a tangle
        const tilt = (rnd() - 0.5) * 0.7;
        const regionLean = (rnd() - 0.5) * 0.5;
        for (let k = 0; k < LOOPS_PER_SPOT; k++) {
          // footpoints of opposite polarity sit east and west of the spot, fanned out and nested by size
          const half = spot.w * (0.75 + 1.25 * rnd());
          const turn = tilt + (rnd() - 0.5) * 0.22;
          const axis = east.clone().multiplyScalar(Math.cos(turn)).addScaledVector(north, Math.sin(turn));
          const side = new THREE.Vector3().crossVectors(up, axis);
          const lean = regionLean + (rnd() - 0.5) * 0.3;
          const height = half * (0.9 + rnd() * 0.7);
          const drift = (rnd() - 0.5) * spot.w * 2.6;
          const p = rnd();
          const at = (t: number) => {
            const a = Math.PI * t;
            const lift = Math.sin(a) * height;
            const dir = up
              .clone()
              .addScaledVector(axis, -Math.cos(a) * half)
              .addScaledVector(side, drift + lift * lean * 0.6)
              .normalize();
            return dir.multiplyScalar(SUN_MODEL_RADIUS * (1 + lift));
          };
          for (let i = 0; i < SEGMENTS; i++) {
            const [t0, t1] = [i / SEGMENTS, (i + 1) / SEGMENTS];
            pos.push(...at(t0).toArray(), ...at(t1).toArray());
            along.push(t0, t1);
            phase.push(p, p);
          }
        }
      });
      if (!pos.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
      geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
      group.add(new THREE.LineSegments(geo, material));
    },
    dispose() {
      clear();
      material.dispose();
    },
  };
}
