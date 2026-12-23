import * as THREE from 'three';
import { ACE_POS, EARTH_RADIUS, MAGNETOPAUSE_NOSE, SUN_POS, SUN_RADIUS } from './scale';

interface Region {
  count: number;
  /** Stream start and length along the Sun-Earth line, and its radius around that line. */
  from: number;
  length: number;
  radius: number;
  axis: [number, number];
  /** Particle diameter in scene units, and how fast it drifts relative to the whole stream. */
  size: number;
  pace: number;
  /** Fades out once the camera is further than this from the region, where it would read as fog. */
  seenWithin?: number;
}

/** The same wind at three scales, so there is texture to see from the overview down to a single spacecraft. */
const REGIONS: Region[] = [
  { count: 2600, from: SUN_POS.x + SUN_RADIUS * 0.7, length: 64, radius: 7, axis: [0, 0], size: 0.16, pace: 1 },
  { count: 1500, from: -11, length: 17, radius: 5.5, axis: [0, 0], size: 0.035, pace: 0.22, seenWithin: 16 },
  { count: 420, from: ACE_POS.x - 1.2, length: 3, radius: 0.8, axis: [ACE_POS.y, ACE_POS.z], size: 0.0055, pace: 0.05, seenWithin: 2.2 },
];

/** Solar wind drawn on the GPU: it streams away from the Sun and parts around the magnetosphere. */
export function createSolarWind(pixelRatio: number) {
  const group = new THREE.Group();
  const shared = {
    uTravel: { value: 0 },
    uColor: { value: new THREE.Color(0x7ab8ee) },
    uNose: { value: MAGNETOPAUSE_NOSE * EARTH_RADIUS },
    uPx: { value: 1000 },
    uDpr: { value: pixelRatio },
    uSun: { value: new THREE.Vector4(SUN_POS.x, SUN_POS.y, SUN_POS.z, SUN_RADIUS) },
  };

  const parts = REGIONS.map((r) => {
    const seed = new Float32Array(r.count * 3);
    const pace = new Float32Array(r.count);
    for (let i = 0; i < r.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const rho = Math.sqrt(Math.random()) * r.radius;
      seed.set([Math.random(), Math.cos(a) * rho, Math.sin(a) * rho], i * 3);
      pace[i] = 0.7 + Math.random() * 0.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('aPace', new THREE.BufferAttribute(pace, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        uFrom: { value: r.from },
        uLength: { value: r.length },
        uAxis: { value: new THREE.Vector2(...r.axis) },
        uSize: { value: r.size },
        uPaceScale: { value: r.pace },
        uFade: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute float aPace;
        uniform float uTravel, uNose, uPx, uDpr, uFrom, uLength, uSize, uPaceScale;
        uniform vec2 uAxis;
        uniform vec4 uSun;
        varying float vAlpha;
        void main() {
          float along = fract(position.x + uTravel * aPace * uPaceScale / uLength);
          float x = uFrom + along * uLength;
          vec2 off = position.yz + uAxis;
          // outside the magnetopause, a paraboloid with its nose toward the Sun and the Earth at the origin
          float wall = sqrt(max(x + uNose * 1.12, 0.0) * uNose * 2.4);
          float rho = max(length(off), 1e-3);
          off *= sqrt(rho * rho + wall * wall) / rho;
          vec4 mv = viewMatrix * vec4(x, off, 1.0);
          gl_Position = projectionMatrix * mv;
          float px = uSize * uPx / max(-mv.z, 1e-3);
          gl_PointSize = clamp(px, 1.5, 6.5) * uDpr;
          // specks smaller than a pixel dim instead of vanishing; ones right at the lens fade out
          vAlpha = clamp(px / 1.5, 0.35, 1.0) * (1.0 - smoothstep(16.0, 60.0, px));
          vAlpha *= smoothstep(0.0, 0.06, along) * (1.0 - smoothstep(0.86, 1.0, along));
          // against the bright disc the wind would read as dust on the Sun, so it shows only once clear of it
          vec3 ray = normalize(vec3(x, off) - cameraPosition);
          vec3 toSun = uSun.xyz - cameraPosition;
          float ahead = dot(toSun, ray);
          float miss = length(toSun - ray * ahead) / uSun.w;
          vAlpha *= mix(1.0, smoothstep(0.92, 1.25, miss), step(0.0, ahead) * 0.92);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uFade;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-d * d * 3.5) * (1.0 - smoothstep(0.85, 1.0, d));
          gl_FragColor = vec4(uColor, a * vAlpha * uFade * 0.8);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    group.add(points);
    const centre = new THREE.Vector3(r.from + r.length / 2, r.axis[0], r.axis[1]);
    return { geo, mat, points, centre, seenWithin: r.seenWithin };
  });

  return {
    group,
    color: shared.uColor.value,
    /** `px` is the on-screen height, in CSS pixels, of one scene unit at distance 1. */
    update(dt: number, speed: number, compression: number, camera: THREE.Camera, px: number) {
      shared.uTravel.value += dt * speed;
      shared.uNose.value = MAGNETOPAUSE_NOSE * EARTH_RADIUS * compression;
      shared.uPx.value = px;
      for (const p of parts) {
        if (!p.seenWithin) continue;
        const d = camera.position.distanceTo(p.centre);
        const fade = 1 - THREE.MathUtils.smoothstep(d, p.seenWithin * 0.6, p.seenWithin);
        p.mat.uniforms.uFade.value = fade;
        p.points.visible = fade > 0;
      }
    },
    dispose() {
      parts.forEach((p) => {
        p.geo.dispose();
        p.mat.dispose();
      });
    },
  };
}
