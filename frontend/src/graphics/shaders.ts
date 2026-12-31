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
/** 보고된 활동 영역마다 앞쪽 흑점, 뒤쪽 흑점, 작은 흑점을 하나씩 그린다. */
export const MAX_DRAWN_SPOTS = MAX_SUNSPOTS * 3;

/**
 * 태양 사진으로 질감을 입힌 광구. 움직이는 쌀알무늬, 가장자리 어두워짐, 실제 흑점을 함께 보여 준다.
 * `uSurface`는 `loadSpaceMaps`가 채운다.
 * 흑점은 셰이더에서 `uSpots`(xyz = 태양 좌표계의 단위 방향, w = 각반지름)로 그린다.
 * 어두운 암부, 실무늬가 있는 반암부, 그리고 가장자리로 갈수록 두드러지는 주변의 밝은 백반으로 이루어진다.
 *
 * 표면은 실제와 같은 방식으로 움직이되 눈에 보이도록 빠르게 돌린다. 쌀알무늬가 끓고, 플라스마가 옆으로 흐르며,
 * 적도가 극을 앞지른다(Snodgrass & Ulrich 1990). 흑점은 KASA가 보고한 위치를 지키므로,
 * 움직임은 흑점과 함께 도는 좌표계를 기준으로 보여 준다.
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

      // 대류 쌀알무늬: 가스가 솟는 밝은 칸들과, 가스가 가라앉는 그 사이의 가늘고 어두운 틈
      float granules(vec3 p) {
        // 두 번째 노이즈로 살짝 흔들어, 틈이 이어져 그물을 그린 것처럼 보이지 않게 한다
        p += 0.35 * vec3(snoise(p * 0.6 + 3.1), snoise(p * 0.6 + 8.7), snoise(p * 0.6 + 15.2));
        float a = smoothstep(-0.1, 0.7, abs(snoise(p)));
        float b = smoothstep(-0.1, 0.7, abs(snoise(p * 2.1 + 7.3)));
        return a * 0.5 + b * 0.5;
      }

      // 가까운 두 방향 사이의 텍스처 좌표 차이. THREE.SphereGeometry의 배치와 맞춘다
      vec2 sphereUvShift(vec3 from, vec3 to) {
        float dLon = atan(from.x * to.z - from.z * to.x, from.x * to.x + from.z * to.z);
        return vec2(-dLon / 6.2831853, (asin(clamp(to.y, -1.0, 1.0)) - asin(clamp(from.y, -1.0, 1.0))) / 3.14159265);
      }

      vec3 ramp(float t) {
        // 짙은 주황 -> 호박색 -> 옅은 금색. 태양 필터로 본 광구와 비슷하다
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

        // 위도에 따라 다른 자전 속도(하루당 도). 흑점이 있는 위도를 기준으로 잰다
        float s2 = n.y * n.y;
        float shear = (-2.396 * s2 - 1.787 * s2 * s2 + 0.25) * 0.085;
        vec3 stream = sin(n.yzx * 7.0 + vec3(0.0, 2.1, 4.2) + t * 0.05) + 0.6 * sin(n.zxy * 15.0 + vec3(1.3, 3.7, 0.4) - t * 0.07);
        vec3 flow = cross(vec3(0.0, 1.0, 0.0), n) * shear + (stream - n * dot(stream, n)) * 0.05;

        // 같은 무늬 둘을 반 주기 어긋나게 흘리며 번갈아 섞어, 무늬가 번지지 않고 끝없이 흐르게 한다
        vec2 ph = fract(vec2(t / 14.0, t / 14.0 + 0.5));
        float blend = abs(ph.x * 2.0 - 1.0);
        vec3 nA = normalize(n - flow * (ph.x - 0.5) * 2.0);
        vec3 nB = normalize(n - flow * (ph.y - 0.5) * 2.0);

        vec3 boil = vec3(0.0, t * 0.32, t * 0.21);
        float gran = mix(granules(nA * 46.0 + boil), granules(nB * 46.0 + boil + 11.0), blend);
        float superGran = fbm(n * 5.0 + vec3(t * 0.06, 0.0, -t * 0.045));
        // 질감은 실제 표면 사진에서 가져온다. 사진 속 활동 영역은 흐리게 만든 사본과 비교해 눌러 준다.
        // 여기에 보이는 활동은 KASA가 오늘 보고한 것뿐이어야 하기 때문이다.
        vec2 uvA = vUv + sphereUvShift(n, nA);
        vec2 uvB = vUv + sphereUvShift(n, nB);
        float cellsA = texture2D(uSurface, uvA).r - texture2D(uSurface, uvA, 5.0).r;
        float cellsB = texture2D(uSurface, uvB).r - texture2D(uSurface, uvB, 5.0).r;
        float cells = mix(cellsA, cellsB, blend);
        // 두 그림을 섞으면 평균이 되어 중간쯤에서 대비가 줄어드므로, 그만큼 되돌린다
        cells *= 1.0 + 0.35 * (1.0 - abs(blend * 2.0 - 1.0));
        // 가장자리로 갈수록 칸이 한 픽셀보다 작게 몰리므로, 반짝거리지 않고 고른 빛으로 녹아들게 한다
        float facing = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float grain = (gran - 0.52) * smoothstep(0.1, 0.6, facing);
        float heat = 0.45 + cells * 0.6 + grain * 0.42 + superGran * 0.08;

        // 흑점, 반암부 실무늬, 백반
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
          // 똑같은 흑점이 없도록 저마다 다르게 늘이고 윤곽도 한쪽으로 치우치게 한다
          float own = fract(sin(dot(dir, vec3(12.99, 78.23, 37.72))) * 43758.55);
          float edgeWobble = cos((ang - own * 6.2831853) * 2.0) * (0.05 + 0.13 * fract(own * 7.0))
            + snoise(vec3(cos(ang) * 1.1, sin(ang) * 1.1, own * 40.0)) * 0.17
            + snoise(vec3(cos(ang) * 3.4, sin(ang) * 3.4, own * 70.0)) * 0.04;

          float rr = r * (1.0 + edgeWobble);
          float core = 0.36 + 0.12 * fract(own * 13.0) + 0.07 * snoise(vec3(cos(ang) * 2.2, sin(ang) * 2.2, own * 90.0));
          float umbra = 1.0 - smoothstep(rr * core, rr * (core + 0.12), d);
          // 반암부 실무늬. 가스가 무늬를 따라 바깥으로 흐른다(에버셰드 흐름)
          vec3 spoke = vec3(cos(ang) * 26.0, sin(ang) * 26.0, d / r * 1.5 - t * 0.22 + float(i) * 9.0);
          float fil = 0.5 + 0.5 * snoise(spoke);
          // 바깥 가장자리가 매끈한 선이 되지 않도록 실무늬로 흐트러뜨린다
          float frayed = d / rr + (fil - 0.5) * 0.07;
          float penumbra = 1.0 - smoothstep(0.84, 1.06, frayed);

          umbraMix = max(umbraMix, umbra);
          penumbraMix = max(penumbraMix, penumbra * (0.72 - fil * 0.3));
          faculae += smoothstep(rr * 2.8, rr * 1.1, d) * (1.0 - penumbra);
        }

        float mu = max(dot(vNormal, vViewDir), 0.0);
        // 에딩턴 가장자리 어두워짐. 백반은 가장자리로 갈수록 밝다
        float limb = 1.0 - 0.62 * (1.0 - mu) - 0.18 * (1.0 - mu * mu);
        heat += faculae * (0.06 + 0.22 * (1.0 - mu));
        heat *= mix(0.86, 1.0, mu);

        vec3 color = ramp(clamp(heat, 0.0, 1.0)) * limb;
        // 흑점은 검은 것이 아니라 온도가 낮은 곳이다. 바깥은 5800 K, 반암부는 약 5300 K, 암부는 약 4000 K다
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

/** 스트리머의 뿌리. 실제 태양처럼 대부분 적도 양쪽의 활동 띠 위에 선다. */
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
 * 개기일식 때 보이는 모습의 코로나. 밝기는 일식 때 측정한 바움바흐 법칙에 따라 높이에 따라 줄어들고,
 * 헬멧 스트리머는 활동 띠 위에서 줄기처럼 가늘어지며, 극에서는 가는 플룸이 부채꼴로 퍼진다.
 * 태양을 감싼 껍질 위에, 각 시선이 태양 가장자리를 지나는 높이를 기준으로 그린다.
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
        // 카메라가 껍질 안에 있을 수 있다. 태양 반대쪽을 보면 그릴 코로나가 없다
        if (tca <= 0.0) discard;
        vec3 off = rd * tca - oc;
        float h = length(off);
        float r = h / uInner;
        if (r < 0.985 || h > uOuter) discard;
        vec3 dir = off / h;
        vec3 toEye = -normalize(oc);

        float rr = max(r, 1.0);
        float baumbach = (0.0532 * pow(rr, -2.5) + 1.425 * pow(rr, -7.0) + 2.565 * pow(rr, -17.0)) / 4.043;
        // 실제 밝기 차이는 천 배에 이른다. 일식 사진처럼 그 차이를 압축한다
        float base = pow(baumbach, 0.62);

        float x = rr - 1.0;
        float streamer = 0.0;
        for (int i = 0; i < STREAMERS; i++) {
          vec3 s = uStreamers[i].xyz;
          float toward = dot(s, toEye);
          // 태양 원반의 가장자리 근처에 선 것만 옆모습으로 보인다
          vec3 flatS = s - toEye * toward;
          float profile = length(flatS);
          float d = acos(clamp(dot(dir, flatS / max(profile, 1e-3)), -1.0, 1.0));
          // 헬멧: 밑은 넓고, 태양 반지름 1.5배 높이쯤에서 줄기처럼 좁아진다
          float w = uStreamers[i].w * mix(0.95, 0.17, smoothstep(0.0, 1.5, x)) * (1.0 + 0.35 * uStormMix);
          float body = exp(-d * d / (w * w));
          streamer += body * smoothstep(0.35, 0.95, profile) * exp(-x * 0.8);
        }

        // 가는 실이 바깥으로 곧게 뻗고, 높이에 따라 아주 조금 흔들린다
        vec3 sway = dir + 0.035 * x * vec3(snoise(dir * 2.0), snoise(dir * 2.0 + 9.0), snoise(dir * 2.0 + 17.0));
        float drift = uTime * 0.006;
        float threads = 0.5 + 0.5 * snoise(sway * 13.0 + drift);
        threads = 0.6 * threads + 0.4 * (0.5 + 0.5 * snoise(sway * 31.0 - drift));

        float pole = smoothstep(0.72, 0.95, abs(dir.y));
        float plume = pole * smoothstep(0.35, 0.95, 0.5 + 0.5 * snoise(sway * 22.0)) * exp(-x * 2.6);

        // 태양을 떠나는 물질. 조용할 때는 희미하다
        float flow = snoise(vec3(dir.xz * 5.0 + dir.y * 3.0, log(rr) * 5.0 - uTime * mix(0.12, 0.4, uStormMix)));

        float quiet = base * mix(1.0, 0.45, pole * smoothstep(0.0, 0.3, x));
        float light = quiet * (0.6 + 0.4 * threads) * 0.72;
        light += streamer * (0.5 + 0.5 * threads) * 0.62;
        light += plume * 0.16;
        light *= 1.0 + flow * mix(0.08, 0.28, uStormMix);
        light *= 1.0 + 0.35 * uStormMix;
        light *= 1.0 - smoothstep(0.6, 1.0, (h - uInner) / (uOuter - uInner));

        // 바깥쪽은 진줏빛 흰색이고, 표면 근처는 아래 광구 때문에 따뜻한 색을 띤다
        vec3 pearl = mix(vec3(0.86, 0.9, 1.0), vec3(1.0, 0.74, 0.62), uStormMix);
        vec3 warm = mix(vec3(1.0, 0.82, 0.58), vec3(1.0, 0.56, 0.36), uStormMix);
        vec3 col = mix(warm, pearl, smoothstep(0.02, 0.55, x)) * light;

        // 채층: 가장자리의 가는 장밋빛 선과 그 위에 선 작은 홍염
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

/** 활동 영역 위의 자기장 고리를 따라 늘어선 뜨거운 플라스마. */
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
        // 밝은 원반 앞에서는 가시광으로 볼 때처럼 고리가 거의 보이지 않고, 가장자리에서는 뚜렷하게 드러난다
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
 * NASA 사진으로 만들고 실제 태양 위치로 비춘 지구. 낮은 블루 마블, 밤은 블랙 마블의 도시 불빛이며,
 * 노멀 맵으로 지형의 굴곡을, 트인 바다에만 햇빛 반사를, 구름층으로 그림자를 표현한다.
 * 지도 유니폼은 `loadSpaceMaps`가 채운다.
 */
export function createEarthMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDay: { value: null },
      uNight: { value: null },
      uNormal: { value: null },
      uWater: { value: null },
      uClouds: { value: null },
      // 구름층이 땅보다 얼마나 흘러갔는지. 한 바퀴를 1로 센다
      uCloudShift: { value: 0 },
      uAxis: { value: new THREE.Vector3(0, 1, 0) },
      uSunPos: { value: new THREE.Vector3() },
      uStormMix: { value: 0 },
      uJeju: { value: null },
      // 제주 사진의 범위. uv 단위의 왼쪽 아래(xy)와 크기(zw)
      uJejuBox: { value: new THREE.Vector4(0, 0, 1, 1) },
      // 카메라가 제주에 다가간 정도(0~1)
      uClose: { value: 0 },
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
      uniform sampler2D uJeju;
      uniform vec4 uJejuBox;
      uniform float uClose;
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

        // 동쪽과 북쪽은 표면 방향과 기울어진 자전축에서 구한다
        vec3 east = normalize(cross(uAxis, G) + vec3(1e-5, 0.0, 0.0));
        vec3 north = cross(G, east);
        vec3 relief = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
        vec3 N = normalize(G * relief.z + (east * relief.x + north * relief.y) * 2.6);

        vec3 ground = texture2D(uDay, vUv).rgb;
        float water = texture2D(uWater, vUv).r;

        float sun = dot(G, L);
        float day = smoothstep(-0.1, 0.2, sun);
        float ndl = max(dot(N, L), 0.0);

        // 이 지점과 태양 사이에 있는 구름의 그림자
        vec2 toSun = vec2(dot(L, east), dot(L, north)) * 0.0045;
        float shade = texture2D(uClouds, vUv + vec2(uCloudShift, 0.0) + toSun).r;
        vec3 lit = ground * (0.03 + 1.75 * ndl * (1.0 - shade * 0.55));

        // 넓고 부드러운 반사광에 좁고 밝은 중심을 더하고, 구름으로 끊어 준다
        vec3 H = normalize(L + V);
        float nh = max(dot(G, H), 0.0);
        float glint = (pow(nh, 160.0) * 0.22 + pow(nh, 24.0) * 0.1) * water * day * (1.0 - shade);
        lit += vec3(1.0, 0.88, 0.7) * glint;

        // 도시 불빛: 따뜻한 등불만 남기고, 원본 사진에서 달빛을 받은 푸른 땅은 뺀다
        vec3 lamp = texture2D(uNight, vUv).rgb;
        float glow = smoothstep(0.015, 0.3, lamp.r - lamp.b * 0.45);
        // 희미한 최소 밝기를 두어, 어두운 바다가 우주로 뚫린 구멍처럼 보이지 않게 한다
        vec3 night = vec3(0.0035, 0.006, 0.012) + ground * vec3(0.035, 0.05, 0.085) + vec3(1.0, 0.68, 0.34) * glow * 1.25 * (1.0 - shade * 0.6);

        vec3 color = mix(night, lit, day);

        // 제주에 다가가면 위성사진이 드러난다. 가장자리는 주변 바다로 녹아든다
        vec2 at = (vUv - uJejuBox.xy) / uJejuBox.zw;
        vec2 inset = smoothstep(vec2(0.0), vec2(0.16), at) * smoothstep(vec2(0.0), vec2(0.16), 1.0 - at);
        vec3 near = mix(ground, texture2D(uJeju, clamp(at, 0.0, 1.0)).rgb, inset.x * inset.y);
        // 가까이서는 바다가 화면을 채우므로, 우주의 어둠과 이어지도록 깊고 차분한 색으로 낮춘다
        float deep = smoothstep(0.02, 0.12, near.b - max(near.r, near.g));
        near = mix(near, vec3(0.003, 0.014, 0.026) + near * vec3(0.1, 0.13, 0.1), deep);
        // 사진은 맑은 낮에 찍은 것이므로, 밤이어도 제주 둘레만 낮처럼 밝힌다
        float pool = uClose * (1.0 - smoothstep(2.0, 11.0, length(at - 0.5)));
        color = mix(color, near * 1.15, pool);

        // 낮 쪽 가장자리의 얇은 레일리 산란 빛. 낮과 밤의 경계를 지나며 따뜻한 색이 된다
        // 반올림 때문에 단위 벡터 둘의 내적이 1을 넘을 수 있고, 음수에 pow()를 쓰면 숫자가 아닌 값(NaN)이 된다.
        // 그런 픽셀이 하나만 있어도 블룸이 퍼뜨려 화면 전체에 검은 사각형이 생긴다.
        float rim = pow(clamp(1.0 - dot(G, V), 0.0, 1.0), 3.2);
        vec3 sky = mix(vec3(0.3, 0.58, 1.0), vec3(1.0, 0.55, 0.4), uStormMix);
        float twilight = smoothstep(-0.2, 0.05, sun) * (1.0 - smoothstep(0.05, 0.35, sun));
        color += sky * rim * (0.05 + 0.95 * day) * 0.6 * (1.0 - pool);
        color += vec3(1.0, 0.45, 0.2) * twilight * (0.035 + rim * 0.3) * (1.0 - pool);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

/** 실제 구름 사진으로 만든 구름 껍질. 태양빛을 받고, 낮과 밤의 경계에서는 따뜻한 색이며, 밤 쪽에서는 사라진다. */
export function createCloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uClouds: { value: null },
      uSunPos: { value: new THREE.Vector3() },
      // 제주에 다가가면 카메라 앞의 구름을 걷는다
      uClose: { value: 0 },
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
      uniform float uClose;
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
        gl_FragColor = vec4(color, cover * mix(0.22, 0.92, day) * (1.0 - uClose));
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

/** 지구 가장자리 바깥의 얇은 대기광. 태양이 닿는 곳은 밝고 밤에는 거의 사라진다. */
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
        // 뒷면: 껍질의 가장자리에서 0이고, 뒤에 있는 지구 쪽으로 갈수록 커진다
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

/** 태양 쪽 자기권계면. 윤곽만 보이므로 뒤의 지구를 가리지 않는다. */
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
        // 폭풍 때는 카메라 가까이까지 눌려서, 단단하고 밝은 윤곽이 붉은 행성의 가장자리처럼 보인다.
        // 그래서 그곳에서는 양쪽이 부드러운 희미한 띠로 그린다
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
 * 궤도에서 본 오로라. 자기극을 둘러싸고 땅 가까이 붙은 얇은 타원이다. 낮은 곳에서는 산소가 초록색으로 빛나고,
 * 폭풍으로 커튼이 충분히 높아지면 그 위가 붉게 빛난다. 메시는 단위 고리이며 매 프레임 크기를 정한다.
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
      // 자기극의 방향. 지구가 돌면서 함께 흔들린다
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
        // 땅 가까이에서는 선이 쌍극자를 따라 기울고, 멀리서는 태양풍이 방향을 정한다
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
