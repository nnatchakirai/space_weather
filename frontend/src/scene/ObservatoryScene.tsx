import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  createAtmosphereMaterial,
  MAX_SUNSPOTS,
  createAuroraCurtainMaterial,
  createCoronaMaterial,
  createEarthMaterial,
  createMagnetosphereLineMaterial,
  createSunPhotosphereMaterial,
  setEarthImagery,
} from '../graphics/shaders';
import { createHighResEarthTextures } from '../graphics/worldGeo';
import { translations } from '../i18n/translations';
import type { Lang, SpaceWeatherSnapshot } from '../types/spaceWeather';

export type CameraPreset = 'overview' | 'sun' | 'wind' | 'earth' | 'jeju';

export interface TooltipInfo {
  title: string;
  body: string;
  metric?: string;
  x: number;
  y: number;
}

interface ObservatorySceneProps {
  snapshot: SpaceWeatherSnapshot;
  preset: CameraPreset;
  lang: Lang;
  onTooltip: (info: TooltipInfo | null) => void;
  /**
   * true (default): OrbitControls drag/zoom are live, for free exploration.
   * false: the camera only follows `preset`, so wheel and touch scroll the page instead of zooming.
   */
  interactive?: boolean;
  /** Called once when WebGL cannot start, so the parent can swap in a 2D fallback. */
  onUnavailable?: () => void;
}

function createGlowTexture(inner: string, mid: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, mid);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Angular radius for a drawn sunspot. KASA gives the area change as "증가(150→320)" in millionths of a
 * hemisphere; the true size would be a speck at this scale, so it is exaggerated but kept in proportion.
 */
function sunspotRadius(sizeChange: string, storm: boolean): number {
  const nums = sizeChange.match(/\d+(?:\.\d+)?/g);
  const area = nums ? Number(nums[nums.length - 1]) : 100;
  const r = 0.03 + Math.sqrt(Math.max(area, 0)) * 0.0035;
  return Math.min(0.13, Math.max(0.04, r)) * (storm ? 1.1 : 1);
}

function latLonToVec3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

const PRESET_POS: Record<CameraPreset, { target: [number, number, number]; pos: [number, number, number] }> = {
  overview: { target: [1.2, 0, 0], pos: [5.5, 6.8, 30.5] },
  // seen from between the Sun and the Earth, so the Earth-facing disc and its spots are in view
  sun: { target: [-10.5, 0.3, -5.6], pos: [3.2, 3.0, 3.4] },
  wind: { target: [-1.2, 0, 0], pos: [0.4, 2.8, 17.5] },
  earth: { target: [8.5, 0, 0], pos: [14.2, 3.2, 9.8] },
  jeju: { target: [8.5, 0.9, 0], pos: [14.5, 3.8, 4.4] },
};

export function ObservatoryScene({
  snapshot,
  preset,
  lang,
  onTooltip,
  interactive = true,
  onUnavailable,
}: ObservatorySceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const snapshotRef = useRef(snapshot);
  const langRef = useRef(lang);
  const tooltipRef = useRef(onTooltip);
  const flyToRef = useRef<((p: CameraPreset) => void) | null>(null);
  const setInteractiveRef = useRef<((on: boolean) => void) | null>(null);
  const interactiveRef = useRef(interactive);
  const unavailableRef = useRef(onUnavailable);

  snapshotRef.current = snapshot;
  langRef.current = lang;
  tooltipRef.current = onTooltip;
  interactiveRef.current = interactive;
  unavailableRef.current = onUnavailable;

  useEffect(() => {
    flyToRef.current?.(preset);
  }, [preset]);

  useEffect(() => {
    setInteractiveRef.current?.(interactive);
  }, [interactive]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglError(true);
      unavailableRef.current?.();
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x01030c, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x01030c, 0.0085);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 260);
    camera.position.set(...PRESET_POS.overview.pos);

    // Official Three.js OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.5;
    controls.maxDistance = 46;
    controls.target.set(...PRESET_POS.overview.target);
    controls.update();

    // GSAP Camera Fly-To cancelled if user drags
    let camTweenPos: gsap.core.Tween | null = null;
    let camTweenTarget: gsap.core.Tween | null = null;
    const cancelFlyTo = () => {
      camTweenPos?.kill();
      camTweenTarget?.kill();
    };
    controls.addEventListener('start', cancelFlyTo);

    const setInteractive = (on: boolean) => {
      controls.enabled = on;
      // let wheel and touch fall through to the page while the story drives the camera
      renderer.domElement.style.pointerEvents = on ? 'auto' : 'none';
      renderer.domElement.style.touchAction = on ? 'none' : 'auto';
    };
    setInteractive(interactiveRef.current);
    setInteractiveRef.current = setInteractive;

    flyToRef.current = (p: CameraPreset) => {
      const cfg = PRESET_POS[p];
      cancelFlyTo();
      camTweenPos = gsap.to(camera.position, {
        x: cfg.pos[0],
        y: cfg.pos[1],
        z: cfg.pos[2],
        duration: 1.25,
        ease: 'power3.inOut',
      });
      camTweenTarget = gsap.to(controls.target, {
        x: cfg.target[0],
        y: cfg.target[1],
        z: cfg.target[2],
        duration: 1.25,
        ease: 'power3.inOut',
      });
    };

    // Official Three.js EffectComposer + UnrealBloomPass + OutputPass (restrained physical bloom)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.45, 0.42);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // Lighting
    scene.add(new THREE.AmbientLight(0x6d6a64, 0.92));
    const sunLight = new THREE.PointLight(0xf6c58b, 56, 95, 1.2);
    sunLight.position.set(-10.5, 0, 0);
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight(0x7ab8ee, 0.8);
    rimLight.position.set(16, 12, -10);
    scene.add(rimLight);

    // Deep Starfield
    const starGeo = new THREE.BufferGeometry();
    const starCount = 1500;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 52 + Math.random() * 72;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xe6dfd5, size: 0.24, transparent: true, opacity: 0.78 });
    scene.add(new THREE.Points(starGeo, starMat));

    const interactables: THREE.Object3D[] = [];

    // --- SUN GROUP (GLSL 3D Simplex Noise Photosphere + TubeGeometry Flares) ---
    const sunGroup = new THREE.Group();
    sunGroup.position.set(-10.5, 0, 0);
    scene.add(sunGroup);

    const sunShaderMat = createSunPhotosphereMaterial();
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(3.4, 64, 64), sunShaderMat);
    sunMesh.userData = { kind: 'sun' };
    sunGroup.add(sunMesh);
    interactables.push(sunMesh);

    const coronaMat = createCoronaMaterial(3.4, 8.6);
    const corona = new THREE.Mesh(new THREE.SphereGeometry(8.6, 48, 48), coronaMat);
    sunGroup.add(corona);

    const sunGlowTex = createGlowTexture('rgba(248, 206, 146, 0.75)', 'rgba(240, 140, 56, 0.22)');
    const sunGlowMat = new THREE.SpriteMaterial({
      map: sunGlowTex,
      color: 0xf08c38,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sunGlow = new THREE.Sprite(sunGlowMat);
    sunGlow.scale.set(14.5, 14.5, 1);
    sunGroup.add(sunGlow);

    // 3D Solar prominence magnetic loops (TubeGeometry)
    const flareGroup = new THREE.Group();
    sunGroup.add(flareGroup);
    const flareMat = new THREE.MeshBasicMaterial({
      color: 0xf08c38,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const p1 = new THREE.Vector3(Math.cos(ang - 0.2) * 3.3, Math.sin(ang - 0.2) * 3.3, 0.4 * Math.sin(i * 2));
      const pMid = new THREE.Vector3(Math.cos(ang) * 4.55, Math.sin(ang) * 4.55, 0.9 * Math.cos(i * 2));
      const p2 = new THREE.Vector3(Math.cos(ang + 0.2) * 3.3, Math.sin(ang + 0.2) * 3.3, -0.3 * Math.sin(i));
      const curve = new THREE.QuadraticBezierCurve3(p1, pMid, p2);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.03, 6, false), flareMat);
      flareGroup.add(tube);
    }

    // Sunspot markers group
    const spotGroup = new THREE.Group();
    sunGroup.add(spotGroup);

    const rebuildSunspots = (snap: SpaceWeatherSnapshot) => {
      while (spotGroup.children.length > 0) {
        const child = spotGroup.children.pop()!;
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material)?.dispose();
        const idx = interactables.indexOf(child);
        if (idx >= 0) interactables.splice(idx, 1);
      }
      const spots = sunShaderMat.uniforms.uSpots.value as THREE.Vector4[];
      const list = snap.sunspots.slice(0, MAX_SUNSPOTS);
      list.forEach((sp, i) => {
        const lat = (sp.latDeg * Math.PI) / 180;
        const lon = (sp.lonDeg * Math.PI) / 180;
        // +x faces the Earth, so heliographic longitude 0 is the centre of the disc as seen from here
        const dir = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
        const radius = sunspotRadius(sp.sizeChange, snap.mode === 'STORM');
        spots[i].set(dir.x, dir.y, dir.z, radius);

        // invisible hit target over the drawn spot, for the hover tooltip
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(3.4 * Math.sin(radius) * 1.15, 12, 12),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        marker.position.copy(dir.multiplyScalar(3.4));
        marker.userData = { kind: 'sunspot', spot: sp };
        spotGroup.add(marker);
        interactables.push(marker);
      });
      sunShaderMat.uniforms.uSpotCount.value = list.length;
    };
    rebuildSunspots(snapshotRef.current);

    // --- SOLAR WIND PARTICLES (Soft radial glow texture) ---
    const windCount = 1350;
    const windGeo = new THREE.BufferGeometry();
    const windPos = new Float32Array(windCount * 3);
    const windMeta = new Float32Array(windCount * 3);
    for (let i = 0; i < windCount; i++) {
      windPos[i * 3] = -7 + Math.random() * 22;
      windPos[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
      windPos[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
      windMeta[i * 3] = 0.65 + Math.random() * 0.9;
      windMeta[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
      windMeta[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
    }
    windGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
    const particleTex = createGlowTexture('rgba(255,255,255,1)', 'rgba(180,235,255,0.45)');
    const windMat = new THREE.PointsMaterial({
      map: particleTex,
      color: 0x7ab8ee,
      size: 0.25,
      transparent: true,
      opacity: 0.78,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    scene.add(new THREE.Points(windGeo, windMat));

    // --- EARTH GROUP (d3-geo + world-atlas 2048px + Bump + Clouds + GLSL Fresnel + Volumetric Aurora) ---
    const earthGroup = new THREE.Group();
    earthGroup.position.set(8.5, 0, 0);
    scene.add(earthGroup);

    const earthTextures = createHighResEarthTextures();
    const earthSpinner = new THREE.Group();
    earthGroup.add(earthSpinner);

    const earthMat = createEarthMaterial(earthTextures.albedoMap, earthTextures.bumpMap);
    earthMat.uniforms.uSunPos.value.copy(sunGroup.position);

    // NASA Blue Marble / Black Marble imagery (see public/CREDITS.md). The procedural globe stays
    // on screen until every map has arrived, so a slow or failed load never shows a half-lit Earth.
    let disposed = false;
    const assetBase = '/';
    const loadedTextures: THREE.Texture[] = [];
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const texLoader = new THREE.TextureLoader();
    const loadTex = (file: string, srgb: boolean) =>
      texLoader.loadAsync(`${assetBase}textures/earth/${file}`).then((tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = maxAniso;
        loadedTextures.push(tex);
        return tex;
      });
    Promise.all([
      loadTex('day.jpg', true),
      loadTex('lights.png', true),
      loadTex('specular.jpg', false),
      loadTex('normal.jpg', false),
      loadTex('clouds.png', true),
    ])
      .then(([day, night, ocean, normal, clouds]) => {
        if (disposed) return;
        setEarthImagery(earthMat, { day, night, ocean, normal });
        const cm = cloudMesh.material as THREE.MeshStandardMaterial;
        cm.map = clouds;
        cm.opacity = 0.7;
        cm.needsUpdate = true;
      })
      .catch(() => {
        /* keep the procedural globe */
      });
    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.15, 64, 64),
      earthMat
    );
    earthMesh.userData = { kind: 'earth' };
    earthSpinner.add(earthMesh);
    interactables.push(earthMesh);

    // Rotating 3D Cloud Sphere
    const cloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.19, 48, 48),
      new THREE.MeshStandardMaterial({
        map: earthTextures.cloudMap,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    earthGroup.add(cloudMesh);

    // GLSL Fresnel Rayleigh Atmosphere Limb
    const atmoMat = createAtmosphereMaterial();
    const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(2.38, 48, 48), atmoMat);
    earthGroup.add(atmoMesh);

    // Jeju Observatory Pin (33.49°N, 126.53°E) in solar orange
    const jejuPos = latLonToVec3(33.49, 126.53, 2.25);
    const jejuPin = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf08c38 })
    );
    jejuPin.position.copy(jejuPos);
    jejuPin.userData = { kind: 'jeju' };
    earthSpinner.add(jejuPin);
    interactables.push(jejuPin);

    const jejuHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.19, 0.31, 4),
      new THREE.MeshBasicMaterial({ color: 0xf08c38, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    jejuHalo.position.copy(jejuPos.clone().multiplyScalar(1.015));
    jejuHalo.lookAt(jejuPos.clone().multiplyScalar(2));
    earthSpinner.add(jejuHalo);

    earthSpinner.rotation.y = 2.65;

    // Volumetric Polar Aurora Curtains (GLSL CylinderGeometry)
    const auroraMat = createAuroraCurtainMaterial();
    const northAurora = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.72, 0.44, 64, 1, true), auroraMat);
    northAurora.position.y = 2.08;
    earthGroup.add(northAurora);

    const southAurora = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, 0.44, 64, 1, true), auroraMat);
    southAurora.position.y = -2.08;
    earthGroup.add(southAurora);

    // Animated GLSL Magnetosphere Dipole Field Lines
    const fieldGroup = new THREE.Group();
    earthGroup.add(fieldGroup);
    const fieldLineMat = createMagnetosphereLineMaterial();
    const numMeridians = 14;
    for (let m = 0; m < numMeridians; m++) {
      const phi = (m / numMeridians) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      const progressArr: number[] = [];
      const segs = 48;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const theta = t * Math.PI;
        const r = 4.2 * Math.sin(theta) * Math.sin(theta) + 1.25;
        const xBase = r * Math.sin(theta) * Math.cos(phi);
        const zBase = r * Math.sin(theta) * Math.sin(phi);
        const y = r * Math.cos(theta);
        const x = xBase < 0 ? xBase * 0.72 : xBase * 1.18;
        pts.push(new THREE.Vector3(x, y, zBase));
        progressArr.push(t);
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      lineGeo.setAttribute('aProgress', new THREE.Float32BufferAttribute(progressArr, 1));
      fieldGroup.add(new THREE.Line(lineGeo, fieldLineMat));
    }

    // Hoverable Bow Shock Shield Dome
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x7ab8ee,
      transparent: true,
      opacity: 0.05,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3.55, 32, 24, Math.PI * 0.5, Math.PI, 0, Math.PI),
      shieldMat
    );
    shieldMesh.rotation.z = Math.PI * 0.5;
    shieldMesh.scale.set(0.85, 1.0, 1.0);
    shieldMesh.userData = { kind: 'shield' };
    earthGroup.add(shieldMesh);
    interactables.push(shieldMesh);

    // Spacecraft: NASA 3D Resources models (public/CREDITS.md).
    // ACE watches the solar wind from L1, sunward of Earth; SDO images the Sun from a geosynchronous orbit.
    // Each gets an invisible hit sphere so hovering works before (and without) the model.
    const makeSpacecraft = (name: 'ACE' | 'SDO', file: string, size: number) => {
      const g = new THREE.Group();
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(size * 0.75, 12, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.userData = { kind: 'satellite', name };
      g.add(hit);
      interactables.push(hit);
      new GLTFLoader().load(
        `${assetBase}models/${file}`,
        (gltf) => {
          if (disposed) return;
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const dims = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const k = size / Math.max(dims.x, dims.y, dims.z, 1e-6);
          model.position.copy(center).multiplyScalar(-k);
          model.scale.setScalar(k);
          model.traverse((o) => {
            const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (m && 'roughness' in m) {
              m.roughness = Math.min(m.roughness, 0.6);
              m.envMapIntensity = 0;
            }
          });
          g.add(model);
        },
        undefined,
        () => {
          /* the hit sphere still carries the tooltip */
        }
      );
      return g;
    };
    const ace = makeSpacecraft('ACE', 'ace.glb', 1.15);
    ace.position.set(4.2, 0.9, 1.2);
    ace.rotation.set(0.35, 0, 0.2);
    scene.add(ace);
    const sdo = makeSpacecraft('SDO', 'sdo.glb', 0.75);
    earthGroup.add(sdo);

    // Raycasting Hover Tooltips
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-2, -2);
    const pointerPx = { x: 0, y: 0 };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerPx.x = e.clientX;
      pointerPx.y = e.clientY;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let lastMode = snapshotRef.current.mode;
    let lastSpotKey = snapshotRef.current.sunspots.map((s) => s.number).join(',');
    let stormMix = snapshotRef.current.mode === 'STORM' ? 1 : 0;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const snap = snapshotRef.current;
      const isStorm = snap.mode === 'STORM' || snap.overallLevel === 'SEVERE';
      const targetStormMix = isStorm ? 1 : 0;
      stormMix += (targetStormMix - stormMix) * 0.06;

      const kpNorm = Math.min(1, snap.geomagnetic.kpCurrent / 9);
      const speedNorm = Math.max(0, Math.min(1, (snap.solarWind.bulkSpeed - 250) / 700));

      const spotKey = snap.sunspots.map((s) => s.number).join(',');
      if (snap.mode !== lastMode || spotKey !== lastSpotKey) {
        lastMode = snap.mode;
        lastSpotKey = spotKey;
        rebuildSunspots(snap);
      }

      // Shader uniforms live update
      sunShaderMat.uniforms.uTime.value = elapsed;
      sunShaderMat.uniforms.uStormMix.value = stormMix;

      atmoMat.uniforms.uStormMix.value = stormMix;
      earthMat.uniforms.uStormMix.value = stormMix;
      coronaMat.uniforms.uTime.value = elapsed;
      coronaMat.uniforms.uStormMix.value = stormMix;

      auroraMat.uniforms.uTime.value = elapsed;
      auroraMat.uniforms.uKp.value = kpNorm;
      auroraMat.uniforms.uStormMix.value = stormMix;
      const auroraScale = 0.94 + kpNorm * 0.28;
      northAurora.scale.set(auroraScale, 0.85 + kpNorm * 0.85, auroraScale);
      southAurora.scale.set(auroraScale, 0.85 + kpNorm * 0.85, auroraScale);

      fieldLineMat.uniforms.uTime.value = elapsed;
      fieldLineMat.uniforms.uStormMix.value = stormMix;
      fieldLineMat.uniforms.uKp.value = kpNorm;
      fieldGroup.scale.set(1 - kpNorm * 0.26, 1 - kpNorm * 0.14, 1 - kpNorm * 0.14);

      bloomPass.strength = 0.42 + stormMix * 0.24;

      sunGlowMat.color.setHex(isStorm ? 0xee6644 : 0xf08c38);
      sunGlowMat.opacity = (isStorm ? 0.18 : 0.12) + Math.sin(elapsed * 2.2) * 0.02;
      const gScale = (isStorm ? 15.8 : 14.0) + Math.sin(elapsed * 1.8) * 0.35;
      sunGlow.scale.set(gScale, gScale, 1);
      flareMat.color.setHex(isStorm ? 0xee6644 : 0xf08c38);
      flareGroup.rotation.x += dt * (isStorm ? 0.16 : 0.05);
      sunLight.color.setHex(isStorm ? 0xf29072 : 0xf6c58b);

      windMat.color.setHex(isStorm ? 0xee6644 : speedNorm > 0.45 ? 0xf0b05c : 0x7ab8ee);
      windMat.size = isStorm ? 0.32 : 0.25;

      shieldMat.color.setHex(isStorm ? 0xee6644 : 0x7ab8ee);
      shieldMat.opacity = isStorm ? 0.12 : 0.05;

      // Rotations
      earthSpinner.rotation.y += dt * 0.055;
      cloudMesh.rotation.y += dt * 0.075;
      const jejuPulse = 1 + Math.sin(elapsed * 4) * 0.35;
      jejuHalo.scale.set(jejuPulse, jejuPulse, 1);

      // Satellites
      // ACE spins slowly about its axis (it is a spin-stabilised craft); SDO keeps its instruments on the Sun
      ace.rotation.y += dt * 0.5;
      const sdoAng = elapsed * 0.32 + 1.1;
      sdo.position.set(Math.cos(sdoAng) * 3.2, Math.sin(sdoAng) * 0.9, Math.sin(sdoAng) * 3.2);
      sdo.lookAt(sunGroup.position);

      // Solar wind particles streaming + bow shock deflection
      const posArr = windGeo.attributes.position.array as Float32Array;
      const wSpeed = 4.6 + speedNorm * 16.5;
      for (let i = 0; i < windCount; i++) {
        const idx = i * 3;
        let x = posArr[idx] + dt * wSpeed * windMeta[idx];
        let y = posArr[idx + 1];
        let z = posArr[idx + 2];

        const dx = x - 8.5;
        const r = Math.hypot(dx, y, z);
        const shieldR = 3.9 - kpNorm * 0.9;
        if (r < shieldR && dx < 1.2) {
          const factor = (1 - r / shieldR) * dt * 11;
          y += (y >= 0 ? 1 : -1) * factor;
          z += (z >= 0 ? 1 : -1) * factor * 0.7;
        }
        if (x > 16.8) {
          x = -7.2;
          y = windMeta[idx + 1] * 0.65;
          z = windMeta[idx + 2] * 0.65;
        }
        posArr[idx] = x;
        posArr[idx + 1] = y;
        posArr[idx + 2] = z;
      }
      windGeo.attributes.position.needsUpdate = true;

      controls.update();

      // Raycasting hover tooltip
      if (pointerNdc.x >= -1 && pointerNdc.x <= 1) {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactables, false);
        if (hits.length > 0) {
          const obj = hits[0].object;
          const t = translations[langRef.current].v2.tooltip;
          const kind = obj.userData.kind;
          let info: TooltipInfo | null = null;
          if (kind === 'sun') {
            const spotLabel =
              langRef.current === 'ja'
                ? `黒点 ${snap.sunspots.length}個`
                : `흑점 ${snap.sunspots.length}개`;
            info = {
              title: t.sun,
              body: t.sunDesc,
              metric: `${spotLabel} / ${snap.solarWind.bulkSpeed.toFixed(0)} km/s`,
              x: pointerPx.x,
              y: pointerPx.y,
            };
          } else if (kind === 'sunspot') {
            const sp = obj.userData.spot;
            info = {
              title: `${t.sunspot} ${sp.number} (${sp.location})`,
              body: `${sp.sizeChange} / ${sp.magneticChange}`,
              x: pointerPx.x,
              y: pointerPx.y,
            };
          } else if (kind === 'earth') {
            info = {
              title: t.earth,
              body: t.earthDesc,
              metric: `Kp ${snap.geomagnetic.kpCurrent.toFixed(1)} / Kk ${snap.geomagnetic.kkCurrent.toFixed(1)}`,
              x: pointerPx.x,
              y: pointerPx.y,
            };
          } else if (kind === 'shield') {
            info = {
              title: t.shield,
              body: t.shieldDesc,
              metric: `G1 ${snap.probabilities.days[0]?.g1 ?? 0}%`,
              x: pointerPx.x,
              y: pointerPx.y,
            };
          } else if (kind === 'jeju') {
            info = {
              title: t.jeju,
              body: t.jejuDesc,
              metric: `F ${snap.jejuMagnetism.totalF.toFixed(1)} nT`,
              x: pointerPx.x,
              y: pointerPx.y,
            };
          } else if (kind === 'satellite') {
            info = {
              title: obj.userData.name === 'ACE' ? t.ace : t.sdo,
              body: obj.userData.name === 'ACE' ? t.aceDesc : t.sdoDesc,
              metric: snap.sectorImpacts.satellite ?? 'LOW',
              x: pointerPx.x,
              y: pointerPx.y,
            };
          }
          renderer.domElement.style.cursor = info ? 'pointer' : 'grab';
          tooltipRef.current(info);
        } else {
          renderer.domElement.style.cursor = 'grab';
          tooltipRef.current(null);
        }
      }

      composer.render();
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      disposed = true;
      loadedTextures.forEach((tex) => tex.dispose());
      [ace, sdo].forEach((g) =>
        g.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            (m as THREE.MeshStandardMaterial).map?.dispose();
            m.dispose();
          });
        })
      );
      cancelFlyTo();
      flyToRef.current = null;
      setInteractiveRef.current = null;
      controls.removeEventListener('start', cancelFlyTo);
      controls.dispose();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      earthTextures.dispose();
      sunGlowTex.dispose();
      particleTex.dispose();
      sunShaderMat.dispose();
      coronaMat.dispose();
      earthMat.dispose();
      atmoMat.dispose();
      auroraMat.dispose();
      fieldLineMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      windGeo.dispose();
      windMat.dispose();
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="webgl-fallback">
        <p>WebGL 3D context is unavailable in this browser environment.</p>
      </div>
    );
  }

  return <div ref={mountRef} className="observatory-canvas" />;
}
