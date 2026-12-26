import * as THREE from 'three';
import { SPACE_ASSETS } from '../graphics/spaceAssets';
import { equinoxTurn, ORBIT_LAPSE } from './astronomy';
import { EARTH_MODEL_RADIUS } from './scale';
import meta from './starlink.meta.json';

const EARTH_KM = 6378.137;
const TAU = Math.PI * 2;
/** The camera has to come this close: nearer than any preset view, so only a visitor who zooms in finds them. */
const SEEN_FROM = 2.4;
const FULL_FROM = 2;
/** Length of the trail behind each satellite, in radians of its orbit. */
const TRAIL = 0.17;
/** How near the pointer must come to a satellite to pick it, and how far it may drift before letting go, in pixels. */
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
  // orbit = inclination, ascending node, place along the orbit
  vec3 onOrbit(vec3 orbit, float rate, float height, float behind) {
    float u = orbit.z + rate * uSeconds - behind;
    float ci = cos(orbit.x), cn = cos(orbit.y), sn = sin(orbit.y), cu = cos(u), su = sin(u);
    return vec3(cn * cu - sn * su * ci, su * sin(orbit.x), -(sn * cu + cn * su * ci)) * height;
  }
  // the Sun lies toward -x: behind the globe a satellite is in the Earth's shadow and all but goes out
  float sunlight(vec3 w) {
    return mix(1.0, 0.3, step(0.0, w.x) * (1.0 - smoothstep(0.97, 1.0, length(w.yz) / uGlobe)));
  }
`;

/** A strip of short segments, drawn once per satellite. x runs from 0 at the satellite to 1 at the end of its trail. */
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
 * Every Starlink satellite in the catalogue, one point and a trail each, at its true height above the globe.
 * Positions are worked out for the moment of loading and then run on, sped up, on the GPU. The orbits are taken as
 * circles, which is right to a few kilometres. Satellites also steer, so the file ages: see scripts/pack-starlink.mjs.
 */
export function createStarlink(pixelRatio: number) {
  // x toward the March equinox, y toward the north pole; hangs from the Earth's tilted axis but does not spin with it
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
  // the picked satellite shows its whole lap
  const lapGeo = trailGeometry(180);
  const lapMat = trailMaterial(0xffc46b, TAU, 1.6);
  const lap = new THREE.LineSegments(lapGeo, lapMat);
  lap.visible = false;

  // over the cloud and air shells, which do not write depth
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
          const n = 11 + (raw[at + 3] / 65535) * 6; // turns a day
          const km = Math.cbrt(398600.4418 / ((n * TAU) / 86400) ** 2);
          // the Earth's bulge slowly swings every orbit round (J2)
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
        // coming close again tries once more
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

  /** Whether the globe stands between the eye and a point, both in the group's own frame. */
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
    /** `distance` is how far the camera is from the Earth. */
    update(dt: number, distance: number, globeRadius: number) {
      const on = distance < SEEN_FROM;
      if (on && !wanted && state === 'idle') load();
      wanted = on;
      if (!asked) picked = -1;
      asked = false;
      // a picked satellite slows to its real speed, so there is time to read about it
      pace += ((picked >= 0 ? 1 / ORBIT_LAPSE : 1) - pace) * Math.min(1, dt * 8);
      seconds.value += dt * pace;
      globe.value = globeRadius;
      const target = state === 'ready' ? 1 - THREE.MathUtils.smoothstep(distance, FULL_FROM, SEEN_FROM) : 0;
      fade.value += (target - fade.value) * Math.min(1, dt * 4);
      group.visible = fade.value > 0.01;
      lap.visible = picked >= 0;
    },
    /** The satellite under the pointer, if any. Call it every frame the pointer could be over one. */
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
      // only a moving pointer picks, so one left resting on the globe does not keep catching passers-by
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
