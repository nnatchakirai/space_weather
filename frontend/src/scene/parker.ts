import * as THREE from 'three';
import { parkerOrbit } from './astronomy';
import { SUN_POS, SUN_RADIUS } from './scale';

const AU_KM = 149597870.7;
/** 태양의 반지름(AU). */
const SUN_AU = 0.00465;
/**
 * 실제 궤도는 태양 반지름의 10배 거리까지 내려가는데, 이 장면에서는 확대한 태양 안쪽이 된다. 그래서 거리를 곡선으로 바꿔 그려,
 * 태양 표면과 지구는 제자리에 두고 그 사이 공간을 벌린다.
 */
const CURVE = Math.log(SUN_POS.length() / SUN_RADIUS) / Math.log(1 / SUN_AU);
const draw = ({ direction, au }: { direction: THREE.Vector3; au: number }) =>
  direction.multiplyScalar(SUN_RADIUS * Math.pow(au / SUN_AU, CURVE)).add(SUN_POS);

/** 해당 날짜의 파커 태양 탐사선. 장면 속 위치와, 태양까지의 실제 거리와 속도를 돌려준다. */
export function parkerPlace(date: Date) {
  const place = parkerOrbit(date);
  const { au, kmPerSecond } = place;
  return { position: draw(place), millionKm: (au * AU_KM) / 1e6, kmPerSecond };
}

/** 한 바퀴 전체를 가는 선으로 그린다. 탐사선이 방금 지나온 곳일수록 밝다. */
export function createParkerPath(date: Date) {
  const points: THREE.Vector3[] = [];
  const colours: number[] = [];
  const STEPS = 512;
  for (let k = 0; k <= STEPS; k++) {
    points.push(draw(parkerOrbit(date, (k / STEPS) * Math.PI * 2)));
    const fade = 0.16 + 0.6 * Math.pow(k / STEPS, 3);
    colours.push(fade, fade * 0.86, fade * 0.62);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  return {
    line,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
