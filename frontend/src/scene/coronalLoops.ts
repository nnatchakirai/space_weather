import * as THREE from 'three';
import { createLoopMaterial } from '../graphics/shaders';
import { SUN_MODEL_RADIUS } from './scale';

const LOOPS_PER_SPOT = 18;
const SEGMENTS = 40;

/** 반복해도 같은 값이 나오는 유사 난수. 자료를 갱신해도 활동 영역의 모양이 유지된다. */
function seeded(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 보고된 흑점마다 그 위로 솟은 가는 플라스마 고리 다발. 극자외선 사진에 보이는 모습이다. */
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
    /** `spots`의 xyz는 단위 방향, w는 그려지는 각반지름이다. */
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
        // 한 영역의 고리는 같은 기울기와 쏠림을 가지므로, 엉킨 실이 아니라 늘어선 아치처럼 보인다
        const tilt = (rnd() - 0.5) * 0.7;
        const regionLean = (rnd() - 0.5) * 0.5;
        for (let k = 0; k < LOOPS_PER_SPOT; k++) {
          // 극성이 반대인 두 발이 흑점의 동쪽과 서쪽에 놓이고, 부채처럼 퍼지며 크기대로 겹친다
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
