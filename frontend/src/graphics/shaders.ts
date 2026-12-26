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
/** Each reported region is drawn as a leader, a follower and a pore. */
export const MAX_DRAWN_SPOTS = MAX_SUNSPOTS * 3;

/**
 * Photosphere textured from solar imagery, with live granulation, limb darkening and real sunspots.
 * `uSurface` is filled by `loadSpaceMaps`.
 * Spots are drawn in the shader from `uSpots` (xyz = unit direction in the Sun's frame, w = angular radius):
 * a dark umbra, a filamented penumbra and bright faculae around them that stand out toward the limb.
 *
 * The surface moves the way the real one does, sped up to be seen: granules boil, plasma streams sideways, and
 * the equator overtakes the poles (Snodgrass & Ulrich 1990). Spots hold the position KASA reports, so motion is
 * shown relative to them, the frame that turns with the spots.
 */
export function createSunPhotosphereMaterial(): THREE.ShaderMaterial {
  const spots = Array.from({ length: MAX_DRAWN_SPOTS }, () => new THREE.Vector4(0, 1, 0, 0));
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStormMix: { value: 0 },
      uSpots: { value: spots },
      uSpotCount: { value: 0 },
      uSurface: { value: null },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vPos = position;
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      #define MAX_SPOTS ${MAX_DRAWN_SPOTS}
      uniform float uTime;
      uniform float uStormMix;
      uniform vec4 uSpots[MAX_SPOTS];
      uniform int uSpotCount;
      uniform sampler2D uSurface;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      ${SIMPLEX_NOISE_3D_GLSL}

      // convection granules: bright cells of rising gas, parted by thin dark lanes where it sinks
      float granules(vec3 p) {
        // a nudge from a second noise keeps the lanes from joining into a drawn-looking net
        p += 0.35 * vec3(snoise(p * 0.6 + 3.1), snoise(p * 0.6 + 8.7), snoise(p * 0.6 + 15.2));
        float a = smoothstep(-0.1, 0.7, abs(snoise(p)));
        float b = smoothstep(-0.1, 0.7, abs(snoise(p * 2.1 + 7.3)));
        return a * 0.5 + b * 0.5;
      }

      // texture offset between two nearby directions, matching THREE.SphereGeometry's layout
      vec2 sphereUvShift(vec3 from, vec3 to) {
        float dLon = atan(from.x * to.z - from.z * to.x, from.x * to.x + from.z * to.z);
        return vec2(-dLon / 6.2831853, (asin(clamp(to.y, -1.0, 1.0)) - asin(clamp(from.y, -1.0, 1.0))) / 3.14159265);
      }

      vec3 ramp(float t) {
        // deep orange -> amber -> pale gold, close to how the photosphere looks through a solar filter
        vec3 c0 = vec3(0.55, 0.16, 0.03);
        vec3 c1 = vec3(1.00, 0.47, 0.09);
        vec3 c2 = vec3(1.00, 0.76, 0.32);
        vec3 c3 = vec3(1.00, 0.97, 0.88);
        vec3 c = mix(c0, c1, smoothstep(0.0, 0.45, t));
        c = mix(c, c2, smoothstep(0.4, 0.8, t));
        return mix(c, c3, smoothstep(0.82, 1.0, t));
      }

      void main() {
        vec3 n = normalize(vPos);
        float t = uTime;

        // Differential rotation in degrees per day, measured against the latitude where spots live
        float s2 = n.y * n.y;
        float shear = (-2.396 * s2 - 1.787 * s2 * s2 + 0.25) * 0.085;
        vec3 stream = sin(n.yzx * 7.0 + vec3(0.0, 2.1, 4.2) + t * 0.05) + 0.6 * sin(n.zxy * 15.0 + vec3(1.3, 3.7, 0.4) - t * 0.07);
        vec3 flow = cross(vec3(0.0, 1.0, 0.0), n) * shear + (stream - n * dot(stream, n)) * 0.05;

        // Two copies ride the flow half a cycle apart and cross-fade, so the pattern travels forever unsmeared
        vec2 ph = fract(vec2(t / 14.0, t / 14.0 + 0.5));
        float blend = abs(ph.x * 2.0 - 1.0);
        vec3 nA = normalize(n - flow * (ph.x - 0.5) * 2.0);
        vec3 nB = normalize(n - flow * (ph.y - 0.5) * 2.0);

        vec3 boil = vec3(0.0, t * 0.32, t * 0.21);
        float gran = mix(granules(nA * 46.0 + boil), granules(nB * 46.0 + boil + 11.0), blend);
        float superGran = fbm(n * 5.0 + vec3(t * 0.06, 0.0, -t * 0.045));
        // Real surface imagery supplies the texture. Its own active regions are flattened against a blurred
        // copy, because the only activity shown here should be what KASA reports today.
        vec2 uvA = vUv + sphereUvShift(n, nA);
        vec2 uvB = vUv + sphereUvShift(n, nB);
        float cellsA = texture2D(uSurface, uvA).r - texture2D(uSurface, uvA, 5.0).r;
        float cellsB = texture2D(uSurface, uvB).r - texture2D(uSurface, uvB, 5.0).r;
        float cells = mix(cellsA, cellsB, blend);
        // the blend averages two pictures; this gives back the contrast it costs halfway through
        cells *= 1.0 + 0.35 * (1.0 - abs(blend * 2.0 - 1.0));
        // toward the limb the cells crowd below a pixel, so they melt into an even glow instead of shimmering
        float facing = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float grain = (gran - 0.52) * smoothstep(0.1, 0.6, facing);
        float heat = 0.45 + cells * 0.6 + grain * 0.42 + superGran * 0.08;

        // sunspots, penumbra filaments and faculae
        float umbraMix = 0.0;
        float penumbraMix = 0.0;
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
          // no two are alike: each is stretched its own way, with a lopsided outline
          float own = fract(sin(dot(dir, vec3(12.99, 78.23, 37.72))) * 43758.55);
          float edgeWobble = cos((ang - own * 6.2831853) * 2.0) * (0.05 + 0.13 * fract(own * 7.0))
            + snoise(vec3(cos(ang) * 1.1, sin(ang) * 1.1, own * 40.0)) * 0.17
            + snoise(vec3(cos(ang) * 3.4, sin(ang) * 3.4, own * 70.0)) * 0.04;

          float rr = r * (1.0 + edgeWobble);
          float core = 0.36 + 0.12 * fract(own * 13.0) + 0.07 * snoise(vec3(cos(ang) * 2.2, sin(ang) * 2.2, own * 90.0));
          float umbra = 1.0 - smoothstep(rr * core, rr * (core + 0.12), d);
          // penumbral filaments, with gas streaming outward along them (the Evershed flow)
          vec3 spoke = vec3(cos(ang) * 26.0, sin(ang) * 26.0, d / r * 1.5 - t * 0.22 + float(i) * 9.0);
          float fil = 0.5 + 0.5 * snoise(spoke);
          // the filaments fray the outer edge instead of a clean outline
          float frayed = d / rr + (fil - 0.5) * 0.07;
          float penumbra = 1.0 - smoothstep(0.84, 1.06, frayed);

          umbraMix = max(umbraMix, umbra);
          penumbraMix = max(penumbraMix, penumbra * (0.72 - fil * 0.3));
          faculae += smoothstep(rr * 2.8, rr * 1.1, d) * (1.0 - penumbra);
        }

        float mu = max(dot(vNormal, vViewDir), 0.0);
        // Eddington limb darkening, with faculae brightest toward the limb
        float limb = 1.0 - 0.62 * (1.0 - mu) - 0.18 * (1.0 - mu * mu);
        heat += faculae * (0.06 + 0.22 * (1.0 - mu));
        heat *= mix(0.86, 1.0, mu);

        vec3 color = ramp(clamp(heat, 0.0, 1.0)) * limb;
        // a spot is cooler, not black: about 5300 K in the penumbra and 4000 K in the umbra, against 5800 K outside
        color *= 1.0 - penumbraMix * vec3(0.86, 0.98, 1.08);
        color = mix(color, vec3(0.05, 0.016, 0.006) * limb, umbraMix);

        vec3 stormTint = vec3(1.08, 0.82, 0.74);
        color *= mix(vec3(1.0), stormTint, uStormMix);
        gl_FragColor = vec4(color * 0.6, 1.0);
      }
    `,
  });
}

const STREAMERS = 9;

/** Streamer roots: most stand over the active belts either side of the equator, as they do on the real Sun. */
function streamerDirections(): THREE.Vector4[] {
  const lat = [12, -20, 28, -8, -34, 18, -14, 38, 4];
  const width = [0.3, 0.22, 0.17, 0.26, 0.15, 0.2, 0.3, 0.14, 0.19];
  return lat.map((deg, i) => {
    const la = THREE.MathUtils.degToRad(deg);
    const lo = (i / STREAMERS) * Math.PI * 2 + 0.5 * Math.sin(i * 2.4);
    return new THREE.Vector4(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo), width[i]);
  });
}

/**
 * Corona as a total eclipse shows it: brightness falls with height by the Baumbach law measured at eclipses,
 * helmet streamers taper into stalks over the active belts, and thin plumes fan out from the poles.
 * Drawn on a shell around the Sun from the height at which each line of sight passes the limb.
 */
export function createCoronaMaterial(innerRadius: number, outerRadius: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStormMix: { value: 0 },
      uInner: { value: innerRadius },
      uOuter: { value: outerRadius },
      uStreamers: { value: streamerDirections() },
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
      #define STREAMERS ${STREAMERS}
      uniform float uTime;
      uniform float uStormMix;
      uniform float uInner;
      uniform float uOuter;
      uniform vec4 uStreamers[STREAMERS];
      varying vec3 vWorld;
      varying vec3 vCenter;
      ${SIMPLEX_NOISE_3D_GLSL}
      void main() {
        vec3 rd = normalize(vWorld - cameraPosition);
        vec3 oc = vCenter - cameraPosition;
        float tca = dot(oc, rd);
        // the camera can stand inside the shell; looking away from the Sun there is no corona to draw
        if (tca <= 0.0) discard;
        vec3 off = rd * tca - oc;
        float h = length(off);
        float r = h / uInner;
        if (r < 0.985 || h > uOuter) discard;
        vec3 dir = off / h;
        vec3 toEye = -normalize(oc);

        float rr = max(r, 1.0);
        float baumbach = (0.0532 * pow(rr, -2.5) + 1.425 * pow(rr, -7.0) + 2.565 * pow(rr, -17.0)) / 4.043;
        // the real range spans a factor of a thousand; compressed the way eclipse photographs are
        float base = pow(baumbach, 0.62);

        float x = rr - 1.0;
        float streamer = 0.0;
        for (int i = 0; i < STREAMERS; i++) {
          vec3 s = uStreamers[i].xyz;
          float toward = dot(s, toEye);
          // only what stands near the edge of the disc is seen in profile
          vec3 flatS = s - toEye * toward;
          float profile = length(flatS);
          float d = acos(clamp(dot(dir, flatS / max(profile, 1e-3)), -1.0, 1.0));
          // helmet: broad at the base, pinched into a stalk by about 1.5 solar radii up
          float w = uStreamers[i].w * mix(0.95, 0.17, smoothstep(0.0, 1.5, x)) * (1.0 + 0.35 * uStormMix);
          float body = exp(-d * d / (w * w));
          streamer += body * smoothstep(0.35, 0.95, profile) * exp(-x * 0.8);
        }

        // fine threads run straight outward, swaying very slightly with height
        vec3 sway = dir + 0.035 * x * vec3(snoise(dir * 2.0), snoise(dir * 2.0 + 9.0), snoise(dir * 2.0 + 17.0));
        float drift = uTime * 0.006;
        float threads = 0.5 + 0.5 * snoise(sway * 13.0 + drift);
        threads = 0.6 * threads + 0.4 * (0.5 + 0.5 * snoise(sway * 31.0 - drift));

        float pole = smoothstep(0.72, 0.95, abs(dir.y));
        float plume = pole * smoothstep(0.35, 0.95, 0.5 + 0.5 * snoise(sway * 22.0)) * exp(-x * 2.6);

        // material leaving the Sun, faint in quiet times
        float flow = snoise(vec3(dir.xz * 5.0 + dir.y * 3.0, log(rr) * 5.0 - uTime * mix(0.12, 0.4, uStormMix)));

        float quiet = base * mix(1.0, 0.45, pole * smoothstep(0.0, 0.3, x));
        float light = quiet * (0.6 + 0.4 * threads) * 0.72;
        light += streamer * (0.5 + 0.5 * threads) * 0.62;
        light += plume * 0.16;
        light *= 1.0 + flow * mix(0.08, 0.28, uStormMix);
        light *= 1.0 + 0.35 * uStormMix;
        light *= 1.0 - smoothstep(0.6, 1.0, (h - uInner) / (uOuter - uInner));

        // pearly white further out, warmed near the surface by the photosphere it sits on
        vec3 pearl = mix(vec3(0.86, 0.9, 1.0), vec3(1.0, 0.74, 0.62), uStormMix);
        vec3 warm = mix(vec3(1.0, 0.82, 0.58), vec3(1.0, 0.56, 0.36), uStormMix);
        vec3 col = mix(warm, pearl, smoothstep(0.02, 0.55, x)) * light;

        // chromosphere: a thin rose line at the limb, with small prominences standing on it
        float tongue = smoothstep(0.42, 0.85, snoise(dir * 5.5 + uTime * 0.01)) ;
        float ragged = 0.6 + 0.4 * snoise(vec3(dir * 26.0 + x * 30.0));
        float rose = exp(-x * 130.0) * 0.55 + tongue * ragged * exp(-x * mix(34.0, 20.0, uStormMix)) * 0.75;
        col += vec3(1.0, 0.34, 0.2) * rose;

        gl_FragColor = vec4(col * 0.62, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
}

/** Hot plasma strung along magnetic loops above active regions. */
export function createLoopMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStormMix: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aAlong;
      attribute float aPhase;
      varying float vAlong;
      varying float vPhase;
      varying float vFacing;
      void main() {
        vAlong = aAlong;
        vPhase = aPhase;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFacing = dot(normalize(normalMatrix * position), normalize(-mv.xyz));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStormMix;
      varying float vAlong;
      varying float vPhase;
      varying float vFacing;
      void main() {
        // against the bright disc the loops all but vanish, as in visible light; at the limb they stand clear
        float overDisc = smoothstep(0.25, 0.7, vFacing);
        float breathe = 0.55 + 0.45 * sin(uTime * 0.35 + vPhase * 6.2831853);
        float knot = pow(max(0.5 + 0.5 * cos((vAlong - uTime * (0.05 + 0.08 * vPhase) - vPhase) * 6.2831853), 0.0), 8.0);
        float feet = 1.0 - 0.45 * sin(vAlong * 3.14159265);
        vec3 col = mix(vec3(1.0, 0.86, 0.6), vec3(1.0, 0.62, 0.42), uStormMix);
        gl_FragColor = vec4(col, (0.08 + 0.2 * breathe * feet + 0.3 * knot) * mix(0.7, 1.0, uStormMix) * (1.0 - overDisc * 0.8));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Earth from NASA imagery, lit by the actual Sun position: Blue Marble by day, Black Marble city lights
 * by night, relief from a normal map, sun glint on open water only and shadows cast by the cloud layer.
 * The map uniforms are filled by `loadSpaceMaps`.
 */
export function createEarthMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDay: { value: null },
      uNight: { value: null },
      uNormal: { value: null },
      uWater: { value: null },
      uClouds: { value: null },
      // how far the cloud layer has drifted from the ground, in turns
      uCloudShift: { value: 0 },
      uAxis: { value: new THREE.Vector3(0, 1, 0) },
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
      uniform sampler2D uNormal;
      uniform sampler2D uWater;
      uniform sampler2D uClouds;
      uniform float uCloudShift;
      uniform vec3 uAxis;
      uniform vec3 uSunPos;
      uniform float uStormMix;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 G = normalize(vNormalW);
        vec3 L = normalize(uSunPos - vPosW);
        vec3 V = normalize(cameraPosition - vPosW);

        // east and north follow from the surface direction and the tilted axis
        vec3 east = normalize(cross(uAxis, G) + vec3(1e-5, 0.0, 0.0));
        vec3 north = cross(G, east);
        vec3 relief = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
        vec3 N = normalize(G * relief.z + (east * relief.x + north * relief.y) * 2.6);

        vec3 ground = texture2D(uDay, vUv).rgb;
        float water = texture2D(uWater, vUv).r;

        float sun = dot(G, L);
        float day = smoothstep(-0.1, 0.2, sun);
        float ndl = max(dot(N, L), 0.0);

        // shadow of the cloud that sits between this point and the Sun
        vec2 toSun = vec2(dot(L, east), dot(L, north)) * 0.0045;
        float shade = texture2D(uClouds, vUv + vec2(uCloudShift, 0.0) + toSun).r;
        vec3 lit = ground * (0.03 + 1.75 * ndl * (1.0 - shade * 0.55));

        // broad, soft glint with a tight core, broken up by cloud
        vec3 H = normalize(L + V);
        float nh = max(dot(G, H), 0.0);
        float glint = (pow(nh, 160.0) * 0.22 + pow(nh, 24.0) * 0.1) * water * day * (1.0 - shade);
        lit += vec3(1.0, 0.88, 0.7) * glint;

        // city lights: keep the warm lamps, drop the blue moonlit ground of the source image
        vec3 lamp = texture2D(uNight, vUv).rgb;
        float glow = smoothstep(0.015, 0.3, lamp.r - lamp.b * 0.45);
        // the faint floor keeps the dark ocean from looking like a hole into space
        vec3 night = vec3(0.0035, 0.006, 0.012) + ground * vec3(0.035, 0.05, 0.085) + vec3(1.0, 0.68, 0.34) * glow * 1.25 * (1.0 - shade * 0.6);

        vec3 color = mix(night, lit, day);

        // thin Rayleigh rim on the day side, warming through the terminator
        // Rounding can take the dot product of two unit vectors past 1, and pow() of a negative number is not a number:
        // one such pixel, which bloom spreads into a black square over the whole view.
        float rim = pow(clamp(1.0 - dot(G, V), 0.0, 1.0), 3.2);
        vec3 sky = mix(vec3(0.3, 0.58, 1.0), vec3(1.0, 0.55, 0.4), uStormMix);
        float twilight = smoothstep(-0.2, 0.05, sun) * (1.0 - smoothstep(0.05, 0.35, sun));
        color += sky * rim * (0.05 + 0.95 * day) * 0.6;
        color += vec3(1.0, 0.45, 0.2) * twilight * (0.035 + rim * 0.3);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

/** Cloud shell from real cloud imagery: lit by the Sun, warm at the terminator, gone on the night side. */
export function createCloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uClouds: { value: null },
      uSunPos: { value: new THREE.Vector3() },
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
      uniform sampler2D uClouds;
      uniform vec3 uSunPos;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 N = normalize(vNormalW);
        float sun = dot(N, normalize(uSunPos - vPosW));
        float cover = smoothstep(0.06, 0.85, texture2D(uClouds, vUv).r);
        float day = smoothstep(-0.1, 0.25, sun);
        vec3 tint = mix(vec3(1.0, 0.62, 0.4), vec3(1.0, 0.99, 0.97), smoothstep(0.0, 0.35, sun));
        vec3 color = tint * (0.02 + 1.1 * max(sun, 0.0) + 0.1 * day);
        gl_FragColor = vec4(color, cover * mix(0.22, 0.92, day));
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

/** Thin air glow outside the globe's edge: bright where the Sun reaches it, nearly gone at night. */
export function createAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uStormMix: { value: 0 },
      uSunPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vPosW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStormMix;
      uniform vec3 uSunPos;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 N = normalize(vNormalW);
        // back faces: 0 at the shell's own edge, rising toward the globe behind it
        float depth = max(-dot(N, normalize(cameraPosition - vPosW)), 0.0);
        float glow = pow(smoothstep(0.0, 0.42, depth), 2.2);
        float sun = dot(N, normalize(uSunPos - vPosW));
        float day = smoothstep(-0.3, 0.45, sun);
        vec3 col = mix(vec3(0.3, 0.58, 1.0), vec3(0.95, 0.42, 0.28), uStormMix);
        gl_FragColor = vec4(col, glow * (0.05 + 0.85 * day));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}

/** Sunward magnetopause: only its silhouette shows, so it never veils the globe behind it. */
export function createShieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x7ab8ee) },
      uOpacity: { value: 0.3 },
      uStormMix: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vNose;
      void main() {
        vNose = normalize(position).y;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uStormMix;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vNose;
      void main() {
        float f = max(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0);
        // a storm squeezes it close to the camera, where a hard bright outline reads as the edge of a red planet:
        // there it is a faint band, soft on both sides
        float band = pow(f, 5.0) * (1.0 - smoothstep(0.72, 1.0, f));
        float rim = mix(pow(f, 3.0), band, uStormMix);
        gl_FragColor = vec4(uColor, rim * smoothstep(0.0, 0.55, vNose) * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Aurora as seen from orbit: a thin oval hugging the ground around the magnetic pole. Oxygen glows green low down,
 * and red above it once a storm lifts the curtain high enough. The mesh is a unit ring, sized each frame.
 */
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
        float wave = sin(uv.x * 18.84955 + uTime * (0.5 + uKp * 0.9)) * 0.022;
        float ripple = cos(uv.x * 37.6991 - uTime * (0.8 + uKp * 1.1)) * 0.012;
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
        float vFade = smoothstep(0.0, 0.1, vUv.y) * pow(max(1.0 - vUv.y, 0.0), 1.6);

        vec3 low = vec3(0.2, 0.86, 0.46);
        vec3 high = mix(vec3(0.2, 0.62, 0.55), vec3(0.86, 0.2, 0.3), uStormMix);
        vec3 col = mix(low, high, smoothstep(0.25, 0.8, vUv.y));

        float alpha = vFade * (0.26 + 0.74 * streaks) * (0.58 + 0.42 * fine) * (0.34 + uKp * 0.56);
        gl_FragColor = vec4(col * (0.8 + uKp * 0.4), clamp(alpha, 0.0, 0.84));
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
      uOpacity: { value: 1 },
      // the magnetic pole's direction, which wobbles as the Earth turns
      uPole: { value: new THREE.Vector3(0, 1, 0) },
      uEarthRadius: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aProgress;
      uniform vec3 uPole;
      uniform float uEarthRadius;
      varying float vProgress;
      void main() {
        vProgress = aProgress;
        // near the ground the lines lean with the dipole; further out the solar wind sets their direction
        float hold = 1.0 - smoothstep(1.4, 5.0, length(position) / uEarthRadius);
        vec3 axis = normalize(cross(vec3(0.0, 1.0, 0.0), uPole) + vec3(1e-6, 0.0, 0.0));
        float a = acos(clamp(uPole.y, -1.0, 1.0)) * hold;
        vec3 p = position * cos(a) + cross(axis, position) * sin(a) + axis * dot(axis, position) * (1.0 - cos(a));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStormMix;
      uniform float uKp;
      uniform float uOpacity;
      varying float vProgress;
      void main() {
        float speed = 0.28 + uKp * 0.55;
        float pulse = pow(max(0.5 + 0.5 * sin((vProgress * 3.0 - uTime * speed) * 6.283185), 0.0), 6.0);
        vec3 baseCol = mix(vec3(0.48, 0.72, 0.93), vec3(0.93, 0.40, 0.27), uStormMix);
        vec3 hotCol = mix(vec3(0.90, 0.93, 0.96), vec3(0.98, 0.84, 0.72), uStormMix);
        vec3 col = mix(baseCol, hotCol, pulse);
        float alpha = (0.1 + uStormMix * 0.1) + pulse * (0.26 + uKp * 0.2);
        gl_FragColor = vec4(col * (0.95 + pulse * 0.45), alpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
