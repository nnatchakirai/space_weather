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

export const MAX_SUNSPOTS = 16;

/**
 * Photosphere with granulation, limb darkening and real sunspots.
 * Spots are drawn in the shader from `uSpots` (xyz = unit direction in the Sun's frame, w = angular radius):
 * a dark umbra, a filamented penumbra and bright faculae around them that stand out toward the limb.
 */
export function createSunPhotosphereMaterial(): THREE.ShaderMaterial {
  const spots = Array.from({ length: MAX_SUNSPOTS }, () => new THREE.Vector4(0, 1, 0, 0));
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStormMix: { value: 0 },
      uSpots: { value: spots },
      uSpotCount: { value: 0 },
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
      #define MAX_SPOTS ${MAX_SUNSPOTS}
      uniform float uTime;
      uniform float uStormMix;
      uniform vec4 uSpots[MAX_SPOTS];
      uniform int uSpotCount;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      ${SIMPLEX_NOISE_3D_GLSL}

      // ridged noise reads as the bright cell walls of convection granules
      float granules(vec3 p) {
        float a = 1.0 - abs(snoise(p));
        float b = 1.0 - abs(snoise(p * 2.1 + 7.3));
        return a * a * 0.65 + b * b * 0.35;
      }

      vec3 ramp(float t) {
        // deep orange -> amber -> pale gold, close to how the photosphere looks through a solar filter
        vec3 c0 = vec3(0.55, 0.16, 0.03);
        vec3 c1 = vec3(0.96, 0.52, 0.14);
        vec3 c2 = vec3(1.00, 0.86, 0.55);
        vec3 c3 = vec3(1.00, 0.97, 0.88);
        vec3 c = mix(c0, c1, smoothstep(0.0, 0.45, t));
        c = mix(c, c2, smoothstep(0.4, 0.8, t));
        return mix(c, c3, smoothstep(0.82, 1.0, t));
      }

      void main() {
        vec3 n = normalize(vPos);
        float t = uTime;

        float gran = granules(n * 44.0 + vec3(0.0, t * 0.05, t * 0.03));
        float superGran = fbm(n * 5.0 + vec3(t * 0.02, 0.0, -t * 0.015));
        float heat = 0.56 + (gran - 0.5) * 0.2 + superGran * 0.16;

        // sunspots, penumbra filaments and faculae
        float spotDark = 0.0;
        float faculae = 0.0;
        for (int i = 0; i < MAX_SPOTS; i++) {
          if (i >= uSpotCount) break;
          vec3 dir = uSpots[i].xyz;
          float r = uSpots[i].w;
          float d = acos(clamp(dot(n, dir), -1.0, 1.0));
          if (d > r * 3.0) continue;

          vec3 t1 = normalize(cross(dir, abs(dir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
          vec3 t2 = cross(dir, t1);
          float ang = atan(dot(n, t2), dot(n, t1));
          float edgeWobble = snoise(vec3(cos(ang) * 1.6, sin(ang) * 1.6, float(i) * 3.1)) * 0.16;

          float rr = r * (1.0 + edgeWobble);
          float umbra = 1.0 - smoothstep(rr * 0.36, rr * 0.5, d);
          float penumbra = 1.0 - smoothstep(rr * 0.82, rr * 1.02, d);
          float fil = 0.5 + 0.5 * sin(ang * 46.0 + snoise(vec3(ang * 3.0, d * 40.0, float(i))) * 2.5);

          float dark = penumbra * (0.5 + fil * 0.16) + umbra * 0.42;
          spotDark = max(spotDark, dark);
          faculae += smoothstep(rr * 2.8, rr * 1.1, d) * (1.0 - penumbra);
        }

        float mu = max(dot(vNormal, vViewDir), 0.0);
        // Eddington limb darkening, with faculae brightest toward the limb
        float limb = 1.0 - 0.62 * (1.0 - mu) - 0.18 * (1.0 - mu * mu);
        heat += faculae * (0.06 + 0.22 * (1.0 - mu));
        heat *= mix(0.86, 1.0, mu);

        vec3 color = ramp(clamp(heat, 0.0, 1.0)) * limb;
        color *= 1.0 - spotDark;

        vec3 stormTint = vec3(1.08, 0.82, 0.74);
        color *= mix(vec3(1.0), stormTint, uStormMix);
        gl_FragColor = vec4(color * 0.72, 1.0);
      }
    `,
  });
}

/**
 * Corona shell drawn from the inside of a larger sphere: a soft halo that thins with height,
 * broken into faint streamers so it does not read as a flat glow sprite.
 */
export function createCoronaMaterial(innerRadius: number, outerRadius: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStormMix: { value: 0 },
      uInner: { value: innerRadius },
      uOuter: { value: outerRadius },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vCenter;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStormMix;
      uniform float uInner;
      uniform float uOuter;
      varying vec3 vWorld;
      varying vec3 vCenter;
      ${SIMPLEX_NOISE_3D_GLSL}
      void main() {
        // closest approach of the view ray to the Sun's centre = apparent height above the limb
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorld - ro);
        vec3 oc = vCenter - ro;
        float tca = dot(oc, rd);
        vec3 closest = ro + rd * tca;
        float h = length(closest - vCenter);
        if (h < uInner * 0.995) discard;
        float x = (h - uInner) / (uOuter - uInner);
        vec3 dir = normalize(closest - vCenter);
        float streak = fbm(dir * 3.2 + vec3(0.0, uTime * 0.03, 0.0));
        float rays = 0.55 + 0.45 * smoothstep(-0.2, 0.6, streak);
        float falloff = exp(-x * mix(5.2, 3.6, uStormMix)) * (1.0 - smoothstep(0.85, 1.0, x));
        float a = falloff * rays * mix(0.55, 0.8, uStormMix);
        vec3 col = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.52, 0.38), uStormMix);
        gl_FragColor = vec4(col * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Earth lit by the actual Sun position: a soft day/night terminator, sun glint on the oceans only,
 * city lights on the night side and a thin blue scattering rim on the day side.
 * Starts on the procedural albedo; `setEarthImagery` swaps in the NASA Blue Marble set once it loads.
 */
export function createEarthMaterial(albedo: THREE.Texture, landMask: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDay: { value: albedo },
      uNight: { value: albedo },
      uOcean: { value: landMask },
      uNormal: { value: null },
      uImagery: { value: 0 },
      uSunPos: { value: new THREE.Vector3() },
      uStormMix: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vUv = uv;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vPosW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDay;
      uniform sampler2D uNight;
      uniform sampler2D uOcean;
      uniform sampler2D uNormal;
      uniform float uImagery;
      uniform vec3 uSunPos;
      uniform float uStormMix;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;

      // tangent-free normal mapping from screen-space derivatives (as in three.js normalmap_pars)
      vec3 perturbNormal(vec3 pos, vec3 n, vec3 mapN) {
        vec3 q0 = dFdx(pos);
        vec3 q1 = dFdy(pos);
        vec2 st0 = dFdx(vUv);
        vec2 st1 = dFdy(vUv);
        vec3 q1perp = cross(q1, n);
        vec3 q0perp = cross(n, q0);
        vec3 T = q1perp * st0.x + q0perp * st1.x;
        vec3 B = q1perp * st0.y + q0perp * st1.y;
        float det = max(dot(T, T), dot(B, B));
        float scale = det == 0.0 ? 0.0 : inversesqrt(det);
        return normalize(T * (mapN.x * scale) + B * (mapN.y * scale) + n * mapN.z);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 L = normalize(uSunPos - vPosW);
        vec3 V = normalize(cameraPosition - vPosW);
        vec3 albedo = texture2D(uDay, vUv).rgb;

        // imagery: the specular map is white over water; procedural: the bump map is bright over land
        float water = uImagery > 0.5
          ? texture2D(uOcean, vUv).r
          : 1.0 - smoothstep(0.08, 0.2, texture2D(uOcean, vUv).r);

        vec3 Nm = N;
        if (uImagery > 0.5) {
          vec3 mapN = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
          mapN.xy *= 0.9;
          Nm = perturbNormal(vPosW, N, mapN);
        }

        float ndl = dot(N, L);
        float ndlRelief = dot(Nm, L);
        float day = smoothstep(-0.12, 0.22, ndl);
        vec3 lit = albedo * (0.04 + 1.05 * max(mix(ndl, ndlRelief, 1.0 - water), 0.0));

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 60.0) * water * day;
        lit += vec3(1.0, 0.88, 0.7) * spec * 0.75;

        vec3 lights = uImagery > 0.5
          ? texture2D(uNight, vUv).rgb * vec3(1.0, 0.82, 0.55) * 1.6
          : vec3(1.0, 0.7, 0.35) * clamp((albedo.r - albedo.b) * 3.0 - 0.2, 0.0, 1.0) * (1.0 - water) * 0.55;
        vec3 night = albedo * 0.025 + lights;

        vec3 color = mix(night, lit, day);

        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        vec3 sky = mix(vec3(0.35, 0.62, 1.0), vec3(1.0, 0.55, 0.4), uStormMix);
        float twilight = smoothstep(-0.25, 0.1, ndl) * (1.0 - smoothstep(0.1, 0.45, ndl));
        color += sky * rim * (0.15 + 0.85 * day) * 0.7;
        color += vec3(1.0, 0.5, 0.25) * rim * twilight * 0.3;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface EarthImagery {
  day: THREE.Texture;
  night: THREE.Texture;
  ocean: THREE.Texture;
  normal: THREE.Texture;
}

export function setEarthImagery(mat: THREE.ShaderMaterial, img: EarthImagery) {
  mat.uniforms.uDay.value = img.day;
  mat.uniforms.uNight.value = img.night;
  mat.uniforms.uOcean.value = img.ocean;
  mat.uniforms.uNormal.value = img.normal;
  mat.uniforms.uImagery.value = 1;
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
