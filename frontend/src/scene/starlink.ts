import * as THREE from 'three';
import { SPACE_ASSETS } from '../graphics/spaceAssets';
import { equinoxTurn } from './astronomy';
import { EARTH_MODEL_RADIUS } from './scale';
import meta from './starlink.meta.json';

/** Orbits run this much faster than life: a lap takes about three minutes instead of an hour and a half. */
const STARLINK_SPEED = 30;
const EARTH_KM = 6378.137;
/** The camera has to come this close: nearer than any preset view, so only a visitor who zooms in finds them. */
const SEEN_FROM = 2.4;
const FULL_FROM = 2;

/**
 * Every Starlink satellite in the catalogue, one point each, at its true height above the globe.
 * Positions are worked out for the moment of loading and then run on, sped up, on the GPU. The orbits are taken as
 * circles, which is right to a few kilometres. Satellites also steer, so the file ages: see scripts/pack-starlink.mjs.
 */
export function createStarlink(pixelRatio: number) {
  // x toward the March equinox, y toward the north pole; hangs from the Earth's tilted axis but does not spin with it
  const group = new THREE.Group();
  group.visible = false;
  const geo = new THREE.BufferGeometry();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSeconds: { value: 0 }, uFade: { value: 0 }, uDpr: { value: pixelRatio }, uGlobe: { value: 1 } },
    vertexShader: /* glsl */ `
      // position = inclination, ascending node, place along the orbit
      attribute float aRate;
      attribute float aHeight;
      uniform float uSeconds, uDpr, uGlobe;
      varying float vLight;
      void main() {
        float u = position.z + aRate * uSeconds;
        float ci = cos(position.x), cn = cos(position.y), sn = sin(position.y), cu = cos(u), su = sin(u);
        vec3 p = vec3(cn * cu - sn * su * ci, su * sin(position.x), -(sn * cu + cn * su * ci)) * aHeight;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        // the Sun lies toward -x: behind the globe a satellite is in the Earth's shadow and all but goes out
        float shadow = step(0.0, w.x) * (1.0 - smoothstep(0.97, 1.0, length(w.yz) / uGlobe));
        vLight = mix(1.0, 0.3, shadow);
        gl_PointSize = clamp(6.0 / -mv.z, 1.3, 2.6) * uDpr;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying float vLight;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(0.86, 0.9, 0.96) * vLight, (1.0 - smoothstep(0.55, 1.0, d)) * uFade * 0.72);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  // over the cloud and air shells, which do not write depth
  points.renderOrder = 5;
  group.add(points);

  let state: 'idle' | 'loading' | 'ready' = 'idle';
  let disposed = false;

  const load = () => {
    state = 'loading';
    fetch(`${SPACE_ASSETS}starlink.bin`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => {
        if (disposed) return;
        const raw = new Uint16Array(buf);
        const count = raw.length / 4;
        const now = new Date();
        const days = (now.getTime() - Date.parse(meta.epoch)) / 86400000;
        const tau = Math.PI * 2;
        const orbit = new Float32Array(count * 3);
        const rate = new Float32Array(count);
        const height = new Float32Array(count);
        for (let k = 0; k < count; k++) {
          const incl = (raw[k * 4] / 65535) * Math.PI;
          const n = 11 + (raw[k * 4 + 3] / 65535) * 6; // turns a day
          const km = Math.cbrt(398600.4418 / ((n * tau) / 86400) ** 2);
          // the Earth's bulge slowly swings every orbit round (J2)
          const bulge = 1.08263e-3 * (EARTH_KM / km) ** 2 * n * tau;
          const c = Math.cos(incl);
          orbit[k * 3] = incl;
          orbit[k * 3 + 1] = ((raw[k * 4 + 1] / 65535) * tau - 1.5 * bulge * c * days) % tau;
          orbit[k * 3 + 2] = ((raw[k * 4 + 2] / 65535) * tau + (n * tau + 0.75 * bulge * (5 * c * c - 1)) * days) % tau;
          rate[k] = ((n * tau) / 86400) * STARLINK_SPEED;
          height[k] = (km / EARTH_KM) * EARTH_MODEL_RADIUS;
        }
        geo.setAttribute('position', new THREE.BufferAttribute(orbit, 3));
        geo.setAttribute('aRate', new THREE.BufferAttribute(rate, 1));
        geo.setAttribute('aHeight', new THREE.BufferAttribute(height, 1));
        group.rotation.y = equinoxTurn(now);
        mat.uniforms.uSeconds.value = 0;
        state = 'ready';
      })
      .catch(() => {
        // coming close again tries once more
        state = 'idle';
        if (!disposed) console.warn('[scene] the Starlink orbits could not be loaded');
      });
  };

  let wanted = false;
  return {
    group,
    /** `distance` is how far the camera is from the Earth. */
    update(dt: number, distance: number, globeRadius: number) {
      const on = distance < SEEN_FROM;
      if (on && !wanted && state === 'idle') load();
      wanted = on;
      const u = mat.uniforms;
      u.uSeconds.value += dt;
      u.uGlobe.value = globeRadius;
      const target = state === 'ready' ? 1 - THREE.MathUtils.smoothstep(distance, FULL_FROM, SEEN_FROM) : 0;
      u.uFade.value += (target - u.uFade.value) * Math.min(1, dt * 4);
      group.visible = u.uFade.value > 0.01;
    },
    dispose() {
      disposed = true;
      geo.dispose();
      mat.dispose();
    },
  };
}
