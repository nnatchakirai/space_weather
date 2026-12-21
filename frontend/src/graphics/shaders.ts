import * as THREE from 'three';

/**
 * Ashima Arts / Stefan Gustavson 3D Simplex Noise GLSL (MIT License).
 * https://github.com/ashima/webgl-noise
 */
const SIMPLEX_NOISE_3D_GLSL = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * snoise(p);
    p *= 2.07;
    amp *= 0.5;
  }
  return value;
}
`;

export function createSunPhotosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStormMix: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStormMix;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      ${SIMPLEX_NOISE_3D_GLSL}

      void main() {
        vec3 p = normalize(vPos) * 2.4;
        float flow = fbm(p + vec3(uTime * 0.14, -uTime * 0.08, uTime * 0.1));
        float detail = fbm(p * 2.3 - vec3(uTime * 0.22, uTime * 0.12, 0.0) + flow * 0.8);
        float heat = clamp(0.52 + flow * 0.45 + detail * 0.35, 0.0, 1.0);

        float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.4);

        vec3 calmDeep = vec3(0.46, 0.14, 0.04);
        vec3 calmMid = vec3(0.94, 0.54, 0.22);
        vec3 calmHot = vec3(0.98, 0.88, 0.68);

        vec3 stormDeep = vec3(0.40, 0.07, 0.05);
        vec3 stormMid = vec3(0.93, 0.36, 0.24);
        vec3 stormHot = vec3(0.98, 0.82, 0.68);

        vec3 deep = mix(calmDeep, stormDeep, uStormMix);
        vec3 mid = mix(calmMid, stormMid, uStormMix);
        vec3 hot = mix(calmHot, stormHot, uStormMix);

        vec3 color = mix(deep, mid, smoothstep(0.15, 0.62, heat));
        color = mix(color, hot, smoothstep(0.58, 0.95, heat));

        // Restrained coronal limb brightening
        color += mix(vec3(0.94, 0.55, 0.22), vec3(0.93, 0.38, 0.26), uStormMix) * fresnel * (0.78 + uStormMix * 0.45);

        gl_FragColor = vec4(color * (1.02 + uStormMix * 0.2), 1.0);
      }
    `,
  });
}

export function createAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uStormMix: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStormMix;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 3.1);
        vec3 calmColor = vec3(0.48, 0.72, 0.93);
        vec3 stormColor = vec3(0.93, 0.40, 0.27);
        vec3 col = mix(calmColor, stormColor, uStormMix);
        gl_FragColor = vec4(col * 1.18, rim * (0.58 + uStormMix * 0.26));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

export function createAuroraCurtainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uKp: { value: 0.33 },
      uStormMix: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uKp;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 18.84955 + uTime * (1.8 + uKp * 3.0)) * 0.055;
        float ripple = cos(uv.x * 37.6991 - uTime * (2.6 + uKp * 3.5)) * 0.025;
        p.xz *= 1.0 + (wave + ripple) * (0.6 + uKp * 1.1);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uKp;
      uniform float uStormMix;
      varying vec2 vUv;
      ${SIMPLEX_NOISE_3D_GLSL}

      void main() {
        float angle = vUv.x * 6.283185;
        vec3 samplePos = vec3(cos(angle) * 2.1, sin(angle) * 2.1, uTime * (0.35 + uKp * 0.45));
        float streaks = smoothstep(0.05, 0.92, snoise(samplePos * 2.4) * 0.5 + 0.5);
        float fine = smoothstep(0.25, 0.95, snoise(samplePos * 6.0 + vec3(0.0, 0.0, -uTime * 0.6)) * 0.5 + 0.5);
        float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.18, vUv.y);

        vec3 calmLow = vec3(0.48, 0.72, 0.93);
        vec3 calmHigh = vec3(0.76, 0.86, 0.95);
        vec3 stormLow = vec3(0.93, 0.40, 0.27);
        vec3 stormHigh = vec3(0.94, 0.66, 0.34);

        vec3 colLow = mix(calmLow, stormLow, uStormMix);
        vec3 colHigh = mix(calmHigh, stormHigh, uStormMix);
        vec3 col = mix(colLow, colHigh, vUv.y);

        float alpha = vFade * (0.26 + 0.74 * streaks) * (0.58 + 0.42 * fine) * (0.34 + uKp * 0.56);
        gl_FragColor = vec4(col * (1.05 + uKp * 0.65), clamp(alpha, 0.0, 0.84));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function createMagnetosphereLineMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStormMix: { value: 0 },
      uKp: { value: 0.33 },
    },
    vertexShader: /* glsl */ `
      attribute float aProgress;
      varying float vProgress;
      void main() {
        vProgress = aProgress;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStormMix;
      uniform float uKp;
      varying float vProgress;
      void main() {
        float speed = 0.28 + uKp * 0.55;
        float pulse = pow(0.5 + 0.5 * sin((vProgress * 3.0 - uTime * speed) * 6.283185), 6.0);
        vec3 baseCol = mix(vec3(0.48, 0.72, 0.93), vec3(0.93, 0.40, 0.27), uStormMix);
        vec3 hotCol = mix(vec3(0.90, 0.93, 0.96), vec3(0.98, 0.84, 0.72), uStormMix);
        vec3 col = mix(baseCol, hotCol, pulse);
        float alpha = (0.22 + uStormMix * 0.18) + pulse * (0.5 + uKp * 0.22);
        gl_FragColor = vec4(col * (0.95 + pulse * 0.45), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
