import * as THREE from 'three';
import { SPACE_ASSETS } from './spaceAssets';

/**
 * Sky frame: x toward right ascension 0h, y toward the north celestial pole, right-handed.
 * The band of the Milky Way is swung round to run behind the overview, so the sky is real but not dated.
 */
function skyToScene(): THREE.Matrix3 {
  const dir = (raDeg: number, decDeg: number) => {
    const ra = THREE.MathUtils.degToRad(raDeg);
    const dec = THREE.MathUtils.degToRad(decDeg);
    return new THREE.Vector3(Math.cos(dec) * Math.cos(ra), Math.sin(dec), -Math.cos(dec) * Math.sin(ra));
  };
  const frame = (centre: THREE.Vector3, north: THREE.Vector3) => {
    const c = centre.clone().normalize();
    const n = north.clone().addScaledVector(c, -north.dot(c)).normalize();
    return new THREE.Matrix4().makeBasis(c, n, new THREE.Vector3().crossVectors(c, n));
  };
  // galactic centre and north galactic pole, J2000
  const real = frame(dir(266.405, -28.936), dir(192.859, 27.128));
  const staged = frame(new THREE.Vector3(0.12, 0.2, -1), new THREE.Vector3(-0.42, 1, 0));
  return new THREE.Matrix3().setFromMatrix4(staged.multiply(real.transpose()));
}

const PROJECT_AT_INFINITY = /* glsl */ `
  vec4 atInfinity(vec3 dir) {
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * dir, 1.0);
    return p.xyww;
  }
`;

/** Real sky: NASA's Milky Way map for the glow, and catalogued stars drawn as points so they stay sharp. */
export function createSky(pixelRatio: number) {
  const group = new THREE.Group();
  group.renderOrder = -10;
  const toScene = skyToScene();
  const flat = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  flat.needsUpdate = true;
  const owned: { dispose: () => void }[] = [flat];
  let disposed = false;

  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: flat }, uToSky: { value: toScene.clone().transpose() } },
    vertexShader: /* glsl */ `
      uniform mat3 uToSky;
      varying vec3 vDir;
      ${PROJECT_AT_INFINITY}
      void main() {
        vDir = uToSky * position;
        gl_Position = atInfinity(position);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        // the map is centred on 0h with right ascension growing to the left
        vec2 uv = vec2(fract(0.5 - atan(-d.z, d.x) / 6.2831853), asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5);
        vec3 c = texture2D(uMap, uv).rgb;
        // the source lifts empty sky to grey: fall off to black there and keep the band below the text
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= smoothstep(0.02, 0.34, lum) * 0.085;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), glowMat);
  glow.frustumCulled = false;
  glow.renderOrder = -10;
  group.add(glow);

  const starGeo = new THREE.BufferGeometry();
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uToScene: { value: toScene }, uDpr: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      attribute float mag;
      attribute float bv;
      uniform mat3 uToScene;
      uniform float uDpr;
      varying vec3 vColor;
      ${PROJECT_AT_INFINITY}
      void main() {
        gl_Position = atInfinity(uToScene * position);
        // 2.512 per magnitude is the true ratio; softened so faint stars still register on a screen
        float light = pow(1.62, 3.2 - mag);
        gl_PointSize = clamp(1.25 + sqrt(light) * 0.95, 1.4, 4.6) * uDpr;
        vec3 blue = vec3(0.66, 0.78, 1.0);
        vec3 white = vec3(1.0, 0.98, 0.95);
        vec3 orange = vec3(1.0, 0.72, 0.46);
        vec3 tint = bv < 0.45 ? mix(blue, white, smoothstep(-0.25, 0.45, bv)) : mix(white, orange, smoothstep(0.45, 1.7, bv));
        vColor = tint * clamp(light * 1.5, 0.16, 2.2);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * (exp(-d * d * 4.5) - 0.011), 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    // drawn after the solid bodies, so the depth test is what keeps stars from shining through the Earth and Sun
    blending: THREE.AdditiveBlending,
  });
  owned.push(glowMat, glow.geometry, starGeo, starMat);

  new THREE.TextureLoader().load(
    `${SPACE_ASSETS}milky-way.webp`,
    (tex) => {
      if (disposed) return tex.dispose();
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      // no mipmaps: the wrap at 0h/24h would otherwise show as a seam
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      owned.push(tex);
      glowMat.uniforms.uMap.value = tex;
    },
    undefined,
    () => console.warn('[scene] the Milky Way map could not be loaded')
  );

  // four int16 per star: right ascension / 180°, declination / 90°, magnitude x1000, B-V x1000
  fetch(`${SPACE_ASSETS}stars.bin`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((buf) => {
      if (disposed) return;
      const raw = new DataView(buf);
      const n = Math.floor(buf.byteLength / 8);
      const pos = new Float32Array(n * 3);
      const mag = new Float32Array(n);
      const bv = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const ra = (raw.getInt16(i * 8, true) / 32767) * Math.PI;
        const dec = (raw.getInt16(i * 8 + 2, true) / 32767) * (Math.PI / 2);
        pos.set([Math.cos(dec) * Math.cos(ra), Math.sin(dec), -Math.cos(dec) * Math.sin(ra)], i * 3);
        mag[i] = raw.getInt16(i * 8 + 4, true) / 1000;
        bv[i] = raw.getInt16(i * 8 + 6, true) / 1000;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      starGeo.setAttribute('mag', new THREE.BufferAttribute(mag, 1));
      starGeo.setAttribute('bv', new THREE.BufferAttribute(bv, 1));
      const stars = new THREE.Points(starGeo, starMat);
      stars.frustumCulled = false;
      stars.renderOrder = -9;
      group.add(stars);
    })
    .catch(() => console.warn('[scene] the star catalogue could not be loaded'));

  return {
    group,
    dispose() {
      disposed = true;
      owned.forEach((o) => o.dispose());
    },
  };
}
