import * as THREE from 'three';
import { SPACE_ASSETS } from '../graphics/spaceAssets';
import { equinoxTurn, ORBIT_LAPSE } from './astronomy';
import { EARTH_MODEL_RADIUS } from './scale';
import meta from './starlink.meta.json';

const EARTH_KM = 6378.137;
const TAU = Math.PI * 2;
/** 카메라가 이만큼 가까이 와야 보인다. 어떤 기본 시점보다도 가까워서, 직접 확대한 방문자만 찾을 수 있다. */
const SEEN_FROM = 2.4;
const FULL_FROM = 2;
/** 각 위성 뒤에 남는 궤적의 길이(궤도 위의 라디안). */
const TRAIL = 0.17;
/** 위성을 고르려면 포인터가 얼마나 가까워야 하는지, 얼마나 멀어지면 놓는지(픽셀). */
const PICK_PX = 10;
const HOLD_PX = 18;

export interface StarlinkInfo {
  number: number;
  year: number;
  altitude: number;
  kmPerSecond: number;
  lapMinutes: number;
}

const ORBIT_GLSL = /* glsl */ `
  uniform float uSeconds, uGlobe;
  // orbit = 궤도 경사각, 승교점, 궤도 위 위치
  vec3 onOrbit(vec3 orbit, float rate, float height, float behind) {
    float u = orbit.z + rate * uSeconds - behind;
    float ci = cos(orbit.x), cn = cos(orbit.y), sn = sin(orbit.y), cu = cos(u), su = sin(u);
    return vec3(cn * cu - sn * su * ci, su * sin(orbit.x), -(sn * cu + cn * su * ci)) * height;
  }
  // 태양은 -x 쪽에 있다. 지구본 뒤의 위성은 지구 그림자에 들어가 거의 보이지 않게 된다
  float sunlight(vec3 w) {
    return mix(1.0, 0.3, step(0.0, w.x) * (1.0 - smoothstep(0.97, 1.0, length(w.yz) / uGlobe)));
  }
`;

/** 짧은 선분을 이은 띠. 위성마다 한 번씩 그린다. x는 위성에서 0, 궤적 끝에서 1이다. */
function trailGeometry(segments: number) {
  const geo = new THREE.InstancedBufferGeometry();
  const x = new Float32Array(segments * 6);
  for (let i = 0; i < segments; i++) {
    x[i * 6] = i / segments;
    x[i * 6 + 3] = (i + 1) / segments;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(x, 3));
  geo.instanceCount = 0;
  return geo;
}

/**
 * 목록에 있는 모든 스타링크 위성. 지구본 위 실제 높이에 점과 궤적을 하나씩 그린다.
 * 불러온 순간의 위치를 계산한 뒤 GPU에서 빠르게 움직인다. 궤도는 원으로 보며 오차는 몇 km다.
 * 위성이 스스로 궤도를 바꾸기도 하므로 파일은 점점 낡는다. scripts/pack-starlink.mjs를 참고한다.
 */
export function createStarlink(pixelRatio: number) {
  // x는 춘분점, y는 북극 방향. 지구의 기울어진 자전축에 달리지만 함께 돌지는 않는다
  const group = new THREE.Group();
  group.visible = false;
  const seconds = { value: 0 };
  const fade = { value: 0 };
  const globe = { value: 1 };

  const geo = new THREE.BufferGeometry();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSeconds: seconds, uFade: fade, uGlobe: globe, uDpr: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      attribute float aRate;
      attribute float aHeight;
      uniform float uDpr;
      varying float vLight;
      ${ORBIT_GLSL}
      void main() {
        vec4 w = modelMatrix * vec4(onOrbit(position, aRate, aHeight, 0.0), 1.0);
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        vLight = sunlight(w.xyz);
        gl_PointSize = clamp(6.0 / -mv.z, 1.3, 2.6) * uDpr;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying float vLight;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(0.86, 0.9, 0.96) * vLight, (1.0 - smoothstep(0.55, 1.0, d)) * uFade * 0.8);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);

  const trailMaterial = (color: number, span: number, strength: number) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uSeconds: seconds,
        uFade: fade,
        uGlobe: globe,
        uColor: { value: new THREE.Color(color) },
        uSpan: { value: span },
        uStrength: { value: strength },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOrbit;
        attribute float aRate;
        attribute float aHeight;
        uniform float uSpan;
        varying float vLight;
        varying float vAge;
        ${ORBIT_GLSL}
        void main() {
          vAge = position.x;
          vec4 w = modelMatrix * vec4(onOrbit(aOrbit, aRate, aHeight, position.x * uSpan), 1.0);
          vLight = sunlight(w.xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uFade, uStrength;
        varying float vLight;
        varying float vAge;
        void main() {
          float left = 1.0 - vAge;
          gl_FragColor = vec4(uColor, left * left * vLight * uStrength * uFade);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  const trailGeo = trailGeometry(7);
  const trailMat = trailMaterial(0x9cc4ea, TRAIL, 0.27);
  const trails = new THREE.LineSegments(trailGeo, trailMat);
  // 고른 위성은 한 바퀴 전체를 보여 준다
  const lapGeo = trailGeometry(180);
  const lapMat = trailMaterial(0xffc46b, TAU, 1.6);
  const lap = new THREE.LineSegments(lapGeo, lapMat);
  lap.visible = false;

  // 깊이를 기록하지 않는 구름과 대기 껍질 위에 그린다
  [trails, points, lap].forEach((o, i) => {
    o.frustumCulled = false;
    o.renderOrder = 5 + i;
    group.add(o);
  });

  let state: 'idle' | 'loading' | 'ready' = 'idle';
  let disposed = false;
  let count = 0;
  let orbit = new Float32Array();
  let rate = new Float32Array();
  let height = new Float32Array();
  let facts: StarlinkInfo[] = [];

  const load = () => {
    state = 'loading';
    fetch(`${SPACE_ASSETS}starlink.bin`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => {
        if (disposed) return;
        const raw = new Uint16Array(buf);
        count = raw.length / 6;
        const now = new Date();
        const days = (now.getTime() - Date.parse(meta.epoch)) / 86400000;
        orbit = new Float32Array(count * 3);
        rate = new Float32Array(count);
        height = new Float32Array(count);
        facts = [];
        for (let k = 0; k < count; k++) {
          const at = k * 6;
          const incl = (raw[at] / 65535) * Math.PI;
          const n = 11 + (raw[at + 3] / 65535) * 6; // 하루 공전 횟수
          const km = Math.cbrt(398600.4418 / ((n * TAU) / 86400) ** 2);
          // 지구가 불룩한 모양이라 모든 궤도가 천천히 돌아간다(J2)
          const bulge = 1.08263e-3 * (EARTH_KM / km) ** 2 * n * TAU;
          const c = Math.cos(incl);
          orbit[k * 3] = incl;
          orbit[k * 3 + 1] = ((raw[at + 1] / 65535) * TAU - 1.5 * bulge * c * days) % TAU;
          orbit[k * 3 + 2] = ((raw[at + 2] / 65535) * TAU + (n * TAU + 0.75 * bulge * (5 * c * c - 1)) * days) % TAU;
          rate[k] = ((n * TAU) / 86400) * ORBIT_LAPSE;
          height[k] = (km / EARTH_KM) * EARTH_MODEL_RADIUS;
          facts.push({
            number: raw[at + 4],
            year: raw[at + 5],
            altitude: km - EARTH_KM,
            kmPerSecond: (n * TAU * km) / 86400,
            lapMinutes: 1440 / n,
          });
        }
        geo.setAttribute('position', new THREE.BufferAttribute(orbit, 3));
        geo.setAttribute('aRate', new THREE.BufferAttribute(rate, 1));
        geo.setAttribute('aHeight', new THREE.BufferAttribute(height, 1));
        trailGeo.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(orbit, 3));
        trailGeo.setAttribute('aRate', new THREE.InstancedBufferAttribute(rate, 1));
        trailGeo.setAttribute('aHeight', new THREE.InstancedBufferAttribute(height, 1));
        trailGeo.instanceCount = count;
        lapGeo.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(new Float32Array(3), 3));
        lapGeo.setAttribute('aRate', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
        lapGeo.setAttribute('aHeight', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
        lapGeo.instanceCount = 1;
        group.rotation.y = equinoxTurn(now);
        seconds.value = 0;
        state = 'ready';
      })
      .catch(() => {
        // 다시 가까이 오면 한 번 더 시도한다
        state = 'idle';
        if (!disposed) console.warn('[scene] the Starlink orbits could not be loaded');
      });
  };

  let picked = -1;
  let asked = false;
  let pace = 1;
  const lastPointer = new THREE.Vector2(9, 9);
  const eye = new THREE.Vector3();
  const place = new THREE.Vector3();
  const toClip = new THREE.Matrix4();
  const toGroup = new THREE.Matrix4();

  const locate = (k: number) => {
    const u = orbit[k * 3 + 2] + rate[k] * seconds.value;
    const ci = Math.cos(orbit[k * 3]);
    const cn = Math.cos(orbit[k * 3 + 1]);
    const sn = Math.sin(orbit[k * 3 + 1]);
    const cu = Math.cos(u);
    const su = Math.sin(u);
    return place
      .set(cn * cu - sn * su * ci, su * Math.sin(orbit[k * 3]), -(sn * cu + cn * su * ci))
      .multiplyScalar(height[k]);
  };

  /** 눈과 어떤 점 사이를 지구본이 가리는지 여부. 둘 다 그룹의 좌표계 기준이다. */
  const hidden = (p: THREE.Vector3) => {
    const dx = p.x - eye.x;
    const dy = p.y - eye.y;
    const dz = p.z - eye.z;
    const a = dx * dx + dy * dy + dz * dz;
    const b = eye.x * dx + eye.y * dy + eye.z * dz;
    const disc = b * b - a * (eye.lengthSq() - EARTH_MODEL_RADIUS ** 2);
    return disc > 0 && (-b - Math.sqrt(disc)) / a < 1 && b < 0;
  };

  let wanted = false;
  return {
    group,
    /** `distance`는 카메라와 지구 사이의 거리다. */
    update(dt: number, distance: number, globeRadius: number) {
      const on = distance < SEEN_FROM;
      if (on && !wanted && state === 'idle') load();
      wanted = on;
      if (!asked) picked = -1;
      asked = false;
      // 고른 위성은 실제 속도로 느려져서 설명을 읽을 시간이 생긴다
      pace += ((picked >= 0 ? 1 / ORBIT_LAPSE : 1) - pace) * Math.min(1, dt * 8);
      seconds.value += dt * pace;
      globe.value = globeRadius;
      const target = state === 'ready' ? 1 - THREE.MathUtils.smoothstep(distance, FULL_FROM, SEEN_FROM) : 0;
      fade.value += (target - fade.value) * Math.min(1, dt * 4);
      group.visible = fade.value > 0.01;
      lap.visible = picked >= 0;
    },
    /** 포인터 아래에 있는 위성. 없을 수도 있다. 포인터가 위성 위에 있을 수 있는 동안 매 프레임 호출한다. */
    pick(camera: THREE.Camera, pointer: THREE.Vector2, width: number, viewHeight: number): StarlinkInfo | null {
      if (state !== 'ready' || fade.value < 0.5) return null;
      asked = true;
      toGroup.copy(group.matrixWorld).invert();
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(toGroup);
      toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld);
      const pixels = (k: number) => {
        const p = locate(k);
        if (hidden(p)) return Infinity;
        p.applyMatrix4(toClip);
        return p.z > 1 ? Infinity : Math.hypot((p.x - pointer.x) * width, (p.y - pointer.y) * viewHeight) / 2;
      };
      if (picked >= 0 && pixels(picked) > HOLD_PX) picked = -1;
      // 움직이는 포인터만 위성을 고르므로, 지구본 위에 가만히 둔 포인터에 지나가는 위성이 계속 걸리지 않는다
      if (!lastPointer.equals(pointer)) {
        let best = PICK_PX;
        for (let k = 0; k < count; k++) {
          const d = pixels(k);
          if (d < best) {
            best = d;
            picked = k;
          }
        }
      }
      lastPointer.copy(pointer);
      if (picked < 0) return null;
      const { aOrbit, aRate, aHeight } = lapGeo.attributes;
      aOrbit.setXYZ(0, orbit[picked * 3], orbit[picked * 3 + 1], orbit[picked * 3 + 2]);
      aRate.setX(0, rate[picked]);
      aHeight.setX(0, height[picked]);
      aOrbit.needsUpdate = aRate.needsUpdate = aHeight.needsUpdate = true;
      return facts[picked];
    },
    dispose() {
      disposed = true;
      [geo, trailGeo, lapGeo].forEach((g) => g.dispose());
      [mat, trailMat, lapMat].forEach((m) => m.dispose());
    },
  };
}
