import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MAGNETIC_POLE, earthPole, earthSpin, sunOrientation, ORBIT_LAPSE, TIME_LAPSE } from './astronomy';
import { drawnSpots } from './sunspots';
import { createSunTurn } from './sunTurn';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  createAtmosphereMaterial,
  MAX_SUNSPOTS,
  createAuroraCurtainMaterial,
  createCloudMaterial,
  createCoronaMaterial,
  createEarthMaterial,
  createSunPhotosphereMaterial,
} from '../graphics/shaders';
import { isStrongStorm } from '../geomagneticLevel';
import { createSky } from '../graphics/sky';
import { loadSpaceMaps } from '../graphics/spaceAssets';
import { translations } from '../i18n/translations';
import { formatSpotText } from '../journey/formatSpotText';
import type { Lang, SpaceWeatherSnapshot } from '../types/spaceWeather';
import { createBodyLabels } from './bodyLabels';
import { type CameraPreset, createCameraRig } from './cameraRig';
import { createCoronalLoops } from './coronalLoops';
import { createFieldLines, createMagnetopause } from './magnetosphere';
import {
  ACE_POS,
  EARTH_MODEL_RADIUS,
  EARTH_POS,
  EARTH_RADIUS,
  EARTH_SCALE,
  GEO_ORBIT,
  JEJU,
  JEJU_PHOTO,
  magnetopauseScale,
  NPP_ORBIT,
  SUN_MODEL_RADIUS,
  SUN_POS,
  SUN_RADIUS,
  SUN_SCALE,
} from './scale';
import { createNamedOrbit } from './namedOrbits';
import { createParkerPath, parkerPlace } from './parker';
import { createSanta } from './santa';
import { createSolarWind } from './solarWind';
import { createStarlink } from './starlink';
import { createSpacecraftLoader, type SpacecraftId } from './spacecraft';

export type { CameraPreset };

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
   * true(기본값): OrbitControls의 끌기와 확대가 켜져 자유롭게 탐색할 수 있다.
   * false: 카메라가 `preset`만 따르므로, 휠과 터치는 확대 대신 페이지를 스크롤한다.
   */
  interactive?: boolean;
  /** WebGL을 시작할 수 없을 때 한 번 호출되어, 부모가 2D 화면으로 바꿀 수 있게 한다. */
  onUnavailable?: () => void;
}

/** 코로나를 그리는 바깥 한계. 태양 반지름 단위. */
const CORONA_EXTENT = 3.2;

function latLonToVec3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

/** 수오미 NPP는 101분에 지구를 한 바퀴 돈다. 장면의 속도에 맞춘 초당 라디안 값이다. */
const NPP_RATE = ((Math.PI * 2) / (101.4 * 60)) * ORBIT_LAPSE;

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
  const presetRef = useRef(preset);
  const unavailableRef = useRef(onUnavailable);

  snapshotRef.current = snapshot;
  langRef.current = lang;
  tooltipRef.current = onTooltip;
  interactiveRef.current = interactive;
  presetRef.current = preset;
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
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 260);

    // Three.js 공식 OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    /** 지구본이 실제 시각보다 앞서 간 초. */
    let ahead = 0;
    const sceneNow = () => new Date(Date.now() + ahead * 1000);
    // 지금 이야기 글 단이 있는 위치. 아직 배치되지 않았으면 null
    const textEdges = () => {
      const column = (side: string) => document.querySelector(`.j-section.align-${side} .instrument-sheet`)?.getBoundingClientRect();
      const [onLeft, onRight] = [column('left'), column('right')];
      return onLeft?.width && onRight?.width ? { left: onLeft.right, right: onRight.left } : null;
    };
    const cameraNow = () => (interactiveRef.current ? sceneNow() : new Date());
    const today = new Date();
    const pole = earthPole(today);
    const axisTilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pole);
    const jejuCentre = latLonToVec3((JEJU_PHOTO.south + JEJU_PHOTO.north) / 2, (JEJU_PHOTO.west + JEJU_PHOTO.east) / 2, 1);
    const spinAxis = new THREE.Vector3(0, 1, 0);
    /** 지금 이 순간 지구 중심에서 본 제주 방향. */
    const jejuDirection = () =>
      jejuCentre.clone().applyAxisAngle(spinAxis, earthSpin(cameraNow())).applyQuaternion(axisTilt);
    const rig = createCameraRig(camera, controls, cameraNow, textEdges, { direction: jejuDirection, pole });
    rig.resize(width, height);
    rig.cut('overview');

    // 끌기를 시작하면 진행 중인 카메라 이동을 넘겨받는다
    controls.addEventListener('start', rig.cancel);

    const setInteractive = (on: boolean) => {
      controls.enabled = on;
      rig.setCentred(on);
      // 이야기가 카메라를 움직이는 동안에는 휠과 터치가 페이지로 전달되게 한다
      renderer.domElement.style.pointerEvents = on ? 'auto' : 'none';
      renderer.domElement.style.touchAction = on ? 'none' : 'auto';
    };
    setInteractive(interactiveRef.current);
    setInteractiveRef.current = setInteractive;

    flyToRef.current = rig.flyTo;
    if (presetRef.current !== 'overview') rig.flyTo(presetRef.current);

    // Three.js 공식 EffectComposer + UnrealBloomPass + OutputPass (절제된 물리적 블룸)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.45, 0.42);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // 조명: 햇빛은 태양 방향에서 오고, 나머지는 모두 희미한 보조광이다
    scene.add(new THREE.AmbientLight(0x6d7480, 0.35));
    const sunLight = new THREE.DirectionalLight(0xfff0dc, 3.4);
    sunLight.position.copy(SUN_POS);
    scene.add(sunLight);

    const sky = createSky(renderer.getPixelRatio());
    scene.add(sky.group);

    const interactables: THREE.Object3D[] = [];

    // --- 태양 그룹 (GLSL 3D 심플렉스 노이즈 광구 + TubeGeometry 플레어) ---
    const sunGroup = new THREE.Group();
    sunGroup.position.copy(SUN_POS);
    sunGroup.scale.setScalar(SUN_SCALE);
    scene.add(sunGroup);

    const sunShaderMat = createSunPhotosphereMaterial();
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(3.4, 128, 96), sunShaderMat);
    sunMesh.userData = { kind: 'sun' };
    // 오늘 날짜에 맞춘 태양의 자전축. 바깥의 코로나는 장면을 따른다
    const sunAxis = new THREE.Group();
    sunAxis.quaternion.copy(sunOrientation(today));
    sunGroup.add(sunAxis);
    // 방문자가 끌어서 돌리는 부분: 흑점과 고리가 있는 표면
    const sunSpinner = new THREE.Group();
    sunAxis.add(sunSpinner);
    sunSpinner.add(sunMesh);
    interactables.push(sunMesh);

    const coronaMat = createCoronaMaterial(SUN_RADIUS, SUN_RADIUS * CORONA_EXTENT);
    const corona = new THREE.Mesh(new THREE.SphereGeometry(SUN_MODEL_RADIUS * CORONA_EXTENT, 64, 48), coronaMat);
    sunGroup.add(corona);

    const loops = createCoronalLoops();
    sunSpinner.add(loops.group);

    // 흑점 표시 그룹
    const spotGroup = new THREE.Group();
    sunSpinner.add(spotGroup);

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
      const leaders: THREE.Vector4[] = [];
      let drawn = 0;
      list.forEach((sp) => {
        const { leader, members } = drawnSpots(sp);
        members.forEach((m) => spots[drawn++].copy(m));
        leaders.push(leader);

        // 마우스를 올리면 설명이 나오도록 흑점 무리 전체를 덮는 보이지 않는 감지 영역
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(SUN_MODEL_RADIUS * Math.sin(leader.w * 1.9), 12, 12),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        const middle = new THREE.Vector3(leader.x, leader.y, leader.z).add(
          new THREE.Vector3(members[1].x, members[1].y, members[1].z)
        );
        marker.position.copy(middle.normalize().multiplyScalar(SUN_MODEL_RADIUS));
        marker.userData = { kind: 'sunspot', spot: sp };
        spotGroup.add(marker);
        interactables.push(marker);
      });
      sunShaderMat.uniforms.uSpotCount.value = drawn;
      loops.rebuild(leaders);
    };
    rebuildSunspots(snapshotRef.current);

    const wind = createSolarWind(renderer.getPixelRatio());
    scene.add(wind.group);

    // --- 지구 그룹 (NASA 블루/블랙 마블 + 실제 구름 + GLSL 프레넬 + 입체 오로라) ---
    const earthGroup = new THREE.Group();
    earthGroup.position.copy(EARTH_POS);
    earthGroup.scale.setScalar(EARTH_SCALE);
    scene.add(earthGroup);

    // 지구와 함께 돌거나 적도나 극 위를 도는 것은 모두 기울어진 자전축에 단다.
    // 자기권계면은 earthGroup에 남긴다. 그 모양은 자전축이 아니라 태양풍이 정한다.
    const earthAxis = new THREE.Group();
    earthAxis.quaternion.copy(axisTilt);
    earthGroup.add(earthAxis);

    const earthSpinner = new THREE.Group();
    earthAxis.add(earthSpinner);

    const earthMat = createEarthMaterial();
    earthMat.uniforms.uSunPos.value.copy(sunGroup.position);
    earthMat.uniforms.uAxis.value.copy(pole);
    earthMat.uniforms.uJejuBox.value.set(
      (JEJU_PHOTO.west + 180) / 360,
      (JEJU_PHOTO.south + 90) / 180,
      (JEJU_PHOTO.east - JEJU_PHOTO.west) / 360,
      (JEJU_PHOTO.north - JEJU_PHOTO.south) / 180
    );
    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.15, 128, 96),
      earthMat
    );
    earthMesh.userData = { kind: 'earth' };
    earthSpinner.add(earthMesh);
    interactables.push(earthMesh);

    // 회전하는 3D 구름 구체
    const cloudMat = createCloudMaterial();
    cloudMat.uniforms.uSunPos.value.copy(sunGroup.position);
    const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(2.172, 128, 96), cloudMat);
    earthAxis.add(cloudMesh);

    const spaceMaps = loadSpaceMaps(
      [
        { uniforms: [earthMat.uniforms.uDay], file: 'earth-day.webp', flat: [18, 38, 66], srgb: true },
        { uniforms: [earthMat.uniforms.uNight], file: 'earth-night.webp', flat: [0, 0, 0], srgb: true },
        { uniforms: [earthMat.uniforms.uNormal], file: 'earth-normal.webp', flat: [128, 128, 255] },
        { uniforms: [earthMat.uniforms.uWater], file: 'earth-water.webp', flat: [0, 0, 0] },
        { uniforms: [earthMat.uniforms.uClouds, cloudMat.uniforms.uClouds], file: 'earth-clouds.webp', flat: [0, 0, 0] },
        { uniforms: [earthMat.uniforms.uJeju], file: 'jeju.webp', flat: [28, 70, 127], srgb: true },
        { uniforms: [sunShaderMat.uniforms.uSurface], file: 'sun-surface.webp', flat: [128, 128, 128] },
      ],
      Math.min(8, renderer.capabilities.getMaxAnisotropy())
    );

    // GLSL 프레넬로 그린 레일리 산란 대기 가장자리
    const atmoMat = createAtmosphereMaterial();
    atmoMat.uniforms.uSunPos.value.copy(sunGroup.position);
    const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(2.36, 96, 64), atmoMat);
    earthGroup.add(atmoMesh);

    // 태양 주황색의 제주 관측소 핀
    const jejuPos = latLonToVec3(JEJU.lat, JEJU.lon, 2.18);
    const jejuPin = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf08c38 })
    );
    jejuPin.position.copy(jejuPos);
    earthSpinner.add(jejuPin);
    // 핀은 섬의 실제 위치에 있지만 아주 작으므로, 마우스를 올릴 영역은 더 넓게 둔다
    const jejuHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    jejuHit.position.copy(jejuPos);
    jejuHit.userData = { kind: 'jeju' };
    earthSpinner.add(jejuHit);
    interactables.push(jejuHit);

    const jejuHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.075, 0.092, 48),
      new THREE.MeshBasicMaterial({ color: 0xf08c38, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    jejuHalo.position.copy(jejuPos.clone().multiplyScalar(1.015));
    jejuHalo.lookAt(jejuPos.clone().multiplyScalar(2));
    earthSpinner.add(jejuHalo);

    // 지구본은 지금 실제 방향으로 서 있으므로, 낮과 밤이 실제와 같은 곳에 생긴다
    let cloudDrift = 0;
    const jejuSeen = new THREE.Vector3();

    // 자기극을 둘러싼 오로라 타원. 아래쪽 가장자리로 선 단위 고리이며, 매 프레임 Kp에 따라 크기를 정한다
    const magneticPole = latLonToVec3(MAGNETIC_POLE.lat, MAGNETIC_POLE.lon, 1);
    const magneticAxis = new THREE.Group();
    magneticAxis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), magneticPole);
    earthSpinner.add(magneticAxis);
    const auroraMat = createAuroraCurtainMaterial();
    const auroraRing = new THREE.CylinderGeometry(1.06, 1, 1, 160, 6, true).translate(0, 0.5, 0);
    const northAurora = new THREE.Mesh(auroraRing, auroraMat);
    const southAurora = new THREE.Mesh(auroraRing, auroraMat);
    magneticAxis.add(northAurora, southAurora);

    const swarm = createStarlink(renderer.getPixelRatio());
    earthAxis.add(swarm.group);

    const santa = createSanta();
    santa.group.position.copy(EARTH_POS);
    scene.add(santa.group);

    const { group: fieldGroup, material: fieldLineMat } = createFieldLines();
    const { mesh: shieldMesh, material: shieldMat } = createMagnetopause();
    shieldMesh.userData = { kind: 'shield' };
    earthGroup.add(fieldGroup, shieldMesh);
    interactables.push(shieldMesh);

    // --- 우주선 (NASA 3D Resources 모델) ---
    // 부드러운 스튜디오 반사광. 빈 우주에서도 금속과 포일이 금속처럼 보이게 한다
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envMap = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    scene.environment = envMap;
    scene.environmentIntensity = 0.35;

    const craft = createSpacecraftLoader();
    // ACE는 지구에서 태양 쪽인 L1에 머물며, 태양을 향한 축을 중심으로 돈다
    const ace = craft.load('ace');
    ace.group.position.copy(ACE_POS);
    ace.group.lookAt(sunGroup.position);
    scene.add(ace.group);
    // GOES-East는 서경 75.2° 위에 떠 있으므로 지구본과 함께 돈다
    const goes = craft.load('goes');
    goes.group.position.copy(latLonToVec3(0, -75.2, GEO_ORBIT * EARTH_MODEL_RADIUS));
    goes.group.lookAt(0, 0, 0);
    earthSpinner.add(goes.group);
    // 수오미 NPP는 극 위를 낮게 돈다
    const npp = craft.load('npp');
    const nppOrbit = new THREE.Group();
    nppOrbit.rotation.set(0, 0.5, ((98.7 - 90) * Math.PI) / 180);
    nppOrbit.add(npp.group);
    earthAxis.add(nppOrbit);
    interactables.push(ace.hitTarget, goes.hitTarget, npp.hitTarget);
    // 실제 궤도를 도는 우주정거장과 허블
    const named = (['iss', 'hubble'] as const).map((id) => {
      const { group, hitTarget } = craft.load(id);
      const orbit = createNamedOrbit(id, group, today);
      earthAxis.add(orbit.frame);
      interactables.push(hitTarget);
      return { id, group, ...orbit };
    });

    // 오늘 위치에 있는 파커 태양 탐사선. 방열판은 태양을 향한다. 한 바퀴에 88일이 걸리므로 여기서는 멈춰 있다
    const probe = craft.load('parker');
    const probeNow = parkerPlace(today);
    probe.group.position.copy(probeNow.position);
    probe.group.lookAt(SUN_POS);
    const probePath = createParkerPath(today);
    scene.add(probe.group, probePath.line);
    interactables.push(probe.hitTarget);

    // 위성 이름표. 지구 가까이에서, 지구본에 가려지지 않았을 때만 보인다
    const toEarth = new THREE.Vector3();
    const toCraft = new THREE.Vector3();
    const craftLabel = (id: 'goes' | 'npp' | 'iss' | 'hubble', body: THREE.Object3D) => {
      const anchor = new THREE.Vector3();
      const shown = () => {
        body.getWorldPosition(anchor);
        toEarth.copy(EARTH_POS).sub(camera.position);
        toCraft.copy(anchor).sub(camera.position);
        const reach = toCraft.length();
        const along = toEarth.dot(toCraft.divideScalar(reach));
        const behind = reach > along && toEarth.lengthSq() - along * along < EARTH_RADIUS * EARTH_RADIUS;
        return behind ? 0 : 1 - THREE.MathUtils.smoothstep(toEarth.length(), 6, 7);
      };
      return { id, anchor, up: true, exploring: true, shown };
    };

    const labels = createBodyLabels(container, [
      { id: 'sun', anchor: SUN_POS.clone().add(new THREE.Vector3(0, SUN_RADIUS, 0)), up: true },
      { id: 'ace', anchor: ACE_POS, up: true },
      { id: 'earth', anchor: EARTH_POS.clone().add(new THREE.Vector3(0, -EARTH_RADIUS * 1.2, 0)), up: false },
      { id: 'parker', anchor: probeNow.position, up: true, exploring: true },
      craftLabel('goes', goes.group),
      craftLabel('npp', npp.group),
      ...named.map((n) => craftLabel(n.id, n.group)),
    ]);

    // 마우스를 올리면 나오는 설명(레이캐스팅)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-2, -2);
    const pointerPx = { x: 0, y: 0 };
    const hitNormal = new THREE.Vector3();

    const onPointerMove = (e: PointerEvent) => {
      // 장면 위에 버튼과 패널이 있다. 그 뒤에 있는 것은 가리킨 것으로 보지 않는다
      if ((e.target as Element | null)?.closest?.('header, nav, button, a, .explore-ui > *')) {
        pointerNdc.set(-2, -2);
        tooltipRef.current(null);
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointerPx.x = e.clientX;
      pointerPx.y = e.clientY;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const grabNdc = new THREE.Vector2();
    const sunTurn = createSunTurn(sunSpinner, {
      active: () => !interactiveRef.current && presetRef.current === 'sun',
      exploring: () => interactiveRef.current,
      onSun: (x, y) => {
        const rect = renderer.domElement.getBoundingClientRect();
        grabNdc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(grabNdc, camera);
        return raycaster.intersectObject(sunMesh, false).length > 0;
      },
      radiusPx: () =>
        (renderer.domElement.clientHeight * camera.zoom * SUN_RADIUS) /
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(SUN_POS)),
    });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      rig.resize(w, h);
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let lastMode = snapshotRef.current.mode;
    let lastSpotKey = snapshotRef.current.sunspots.map((s) => `${s.number}${s.location}${s.sizeChange}`).join(',');
    let stormMix = snapshotRef.current.mode === 'STORM' ? 1 : 0;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const snap = snapshotRef.current;
      const isStorm = snap.mode === 'STORM' || isStrongStorm(snap);
      const targetStormMix = isStorm ? 1 : 0;
      stormMix += (targetStormMix - stormMix) * 0.06;

      const kpNorm = Math.min(1, snap.geomagnetic.kpCurrent / 9);
      const speedNorm = Math.max(0, Math.min(1, (snap.solarWind.bulkSpeed - 250) / 700));

      const spotKey = snap.sunspots.map((s) => `${s.number}${s.location}${s.sizeChange}`).join(',');
      if (snap.mode !== lastMode || spotKey !== lastSpotKey) {
        lastMode = snap.mode;
        lastSpotKey = spotKey;
        rebuildSunspots(snap);
      }

      // 셰이더 유니폼 실시간 갱신
      sunShaderMat.uniforms.uTime.value = elapsed;
      sunShaderMat.uniforms.uStormMix.value = stormMix;

      atmoMat.uniforms.uStormMix.value = stormMix;
      earthMat.uniforms.uStormMix.value = stormMix;
      coronaMat.uniforms.uTime.value = elapsed;
      coronaMat.uniforms.uStormMix.value = stormMix;

      auroraMat.uniforms.uTime.value = elapsed;
      auroraMat.uniforms.uKp.value = kpNorm;
      auroraMat.uniforms.uStormMix.value = stormMix;
      // 타원은 조용할 때 극에서 약 18도, 심한 폭풍 때 약 30도까지 넓어진다
      const ovalAngle = THREE.MathUtils.degToRad(18 + kpNorm * 13);
      const ovalRadius = Math.sin(ovalAngle) * 2.18;
      const curtain = 0.1 + kpNorm * 0.2;
      northAurora.position.y = Math.cos(ovalAngle) * 2.18;
      northAurora.scale.set(ovalRadius, curtain, ovalRadius);
      southAurora.position.y = -northAurora.position.y;
      southAurora.scale.set(ovalRadius, -curtain, ovalRadius);

      fieldLineMat.uniforms.uTime.value = elapsed;
      fieldLineMat.uniforms.uStormMix.value = stormMix;
      fieldLineMat.uniforms.uKp.value = kpNorm;
      const squeeze = magnetopauseScale(kpNorm);
      fieldGroup.scale.set(squeeze, 1 - kpNorm * 0.18, 1 - kpNorm * 0.18);
      shieldMesh.scale.setScalar(squeeze);

      bloomPass.strength = 0.42 + stormMix * 0.24;

      loops.material.uniforms.uTime.value = elapsed;
      loops.material.uniforms.uStormMix.value = stormMix;

      wind.color.setHex(isStorm ? 0xee6644 : speedNorm > 0.45 ? 0xf0b05c : 0x7ab8ee);

      shieldMat.uniforms.uColor.value.setHex(isStorm ? 0xee6644 : 0x7ab8ee);
      shieldMat.uniforms.uOpacity.value = isStorm ? 0.13 : 0.2;
      shieldMat.uniforms.uStormMix.value = isStorm ? 1 : 0;

      // 회전
      // 지구 단계와 탐색에서는 지구본이 빨리 돌고, 이야기의 다른 단계에서는 실제 시각을 보여 준다.
      // 실제 시각으로 돌아갈 때는 가까운 쪽으로 돈다. 제주에 내려앉기 전에 끝나도록 마지막은 일정한 속도로 맞춘다.
      const turning = interactiveRef.current || presetRef.current === 'earth';
      if (turning) ahead = (ahead + dt * (TIME_LAPSE - 1)) % 86400;
      else {
        if (ahead > 43200) ahead -= 86400;
        ahead *= Math.exp(-dt * 2.5);
        ahead -= Math.sign(ahead) * Math.min(Math.abs(ahead), dt * 600);
      }
      earthSpinner.rotation.y = earthSpin(sceneNow());
      sunTurn.update(dt);
      // 지구본이 빨리 돌 때는 더 느리게 한다. 그러지 않으면 구름이 지구본을 앞지른다
      cloudDrift += dt * (interactiveRef.current ? 0.0007 : 0.007);
      cloudMesh.rotation.y = earthSpinner.rotation.y + cloudDrift;
      earthMat.uniforms.uCloudShift.value = (earthSpinner.rotation.y - cloudMesh.rotation.y) / (Math.PI * 2);
      fieldLineMat.uniforms.uPole.value
        .copy(magneticPole)
        .applyQuaternion(earthSpinner.quaternion)
        .applyQuaternion(earthAxis.quaternion);
      const jejuPulse = 1 + Math.sin(elapsed * 4) * 0.35;

      // 우주선
      ace.group.rotateZ(dt * 0.35);
      const nppAng = 0.9 + elapsed * NPP_RATE;
      npp.group.position.set(0, Math.sin(nppAng) * NPP_ORBIT * EARTH_MODEL_RADIUS, Math.cos(nppAng) * NPP_ORBIT * EARTH_MODEL_RADIUS);
      npp.group.lookAt(earthGroup.position);
      for (const n of named) n.update(elapsed);

      controls.update();
      rig.update();
      // 제주에 다가가면 핀은 화면에서 같은 크기를 지키며 땅으로 내려앉고, 위성사진이 드러난다
      const jejuDistance = jejuHit.getWorldPosition(jejuSeen).distanceTo(camera.position);
      const pinScale = Math.min(1, jejuDistance / 1.9);
      const pinHeight = EARTH_MODEL_RADIUS + 0.03 * pinScale * pinScale;
      jejuPin.position.copy(jejuPos).setLength(pinHeight);
      jejuHit.position.copy(jejuPin.position);
      jejuHalo.position.copy(jejuPos).setLength(pinHeight + 0.03 * pinScale * pinScale);
      jejuPin.scale.setScalar(pinScale);
      jejuHit.scale.setScalar(pinScale);
      jejuHalo.scale.set(jejuPulse * pinScale, jejuPulse * pinScale, 1);
      const close = 1 - THREE.MathUtils.smoothstep(jejuDistance, 0.05, 0.6);
      earthMat.uniforms.uClose.value = close;
      cloudMat.uniforms.uClose.value = close;
      const farOut = THREE.MathUtils.smoothstep(camera.position.distanceTo(EARTH_POS), 12, 50);
      // 멀리서 보면 선이 몇 픽셀에 몰려 지구를 가린다
      fieldLineMat.uniforms.uOpacity.value = (1 - farOut * 0.75) * (1 - close);
      probe.group.visible = probePath.line.visible = interactiveRef.current;
      // 지구 근처의 작은 깜짝 요소 둘. 따로 알리지 않으며, 위성은 마우스를 올리면 무엇인지 알려 준다.
      const earthDistance = camera.position.distanceTo(EARTH_POS);
      swarm.update(dt, interactiveRef.current ? earthDistance : Infinity, EARTH_RADIUS);
      santa.update(dt, earthDistance);
      const viewH = renderer.domElement.clientHeight;
      wind.update(dt, 2.4 + speedNorm * 9, squeeze, camera, viewH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
      labels.update(
        camera,
        renderer.domElement.clientWidth,
        viewH,
        THREE.MathUtils.smoothstep(camera.position.distanceTo(controls.target), 45, 60),
        interactiveRef.current,
        translations[langRef.current].v2.bodies
      );

      // 마우스를 올리면 나오는 설명을 위한 레이캐스팅
      if (sunTurn.held) tooltipRef.current(null);
      else if (pointerNdc.x >= -1 && pointerNdc.x <= 1) {
        raycaster.setFromCamera(pointerNdc, camera);
        // 자기권계면은 화면의 넓은 부분을 감싸므로, 탐색 중이고 다른 것이 걸리지 않았을 때만,
        // 그것도 실제로 그려지는 윤곽 근처에서만 반응한다.
        const all = raycaster.intersectObjects(interactables, false);
        const solid = all.filter((h) => h.object.userData.kind !== 'shield');
        const hits = solid.length
          ? solid
          : all.filter(
              (h) =>
                interactiveRef.current &&
                h.face &&
                Math.abs(
                  hitNormal.copy(h.face.normal).transformDirection(h.object.matrixWorld).dot(raycaster.ray.direction)
                ) < 0.5
            );
        const front = hits[0]?.object.userData.kind;
        const sat =
          interactiveRef.current && (!front || front === 'earth' || front === 'shield')
            ? swarm.pick(camera, pointerNdc, renderer.domElement.clientWidth, viewH)
            : null;
        if (sat) {
          renderer.domElement.style.cursor = 'pointer';
          tooltipRef.current({
            title: `STARLINK-${sat.number}`,
            body: translations[langRef.current].v2.tooltip.starlink(sat.year, sat.kmPerSecond.toFixed(1), Math.round(sat.lapMinutes)),
            metric: `${translations[langRef.current].v2.tooltip.altitude} ${Math.round(sat.altitude)} km`,
            x: pointerPx.x,
            y: pointerPx.y,
          });
        } else if (hits.length > 0) {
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
              body: `${formatSpotText(sp.sizeChange, langRef.current)} / ${formatSpotText(sp.magneticChange, langRef.current)}`,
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
            const id = obj.userData.id as SpacecraftId;
            const altitude = named.find((n) => n.id === id)?.altitude;
            info = {
              title: t.craft[id].name,
              body: t.craft[id].desc,
              metric:
                id === 'ace'
                  ? `${snap.solarWind.bulkSpeed.toFixed(0)} km/s`
                  : id === 'parker'
                    ? t.parkerNow(Math.round(probeNow.millionKm * 100).toLocaleString('en-US'), probeNow.kmPerSecond.toFixed(0))
                    : altitude
                    ? `${t.altitude} ${altitude} km`
                    : `${t.satelliteImpact} ${translations[langRef.current].impact[snap.sectorImpacts.satellite] ?? ''}`,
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
      rig.dispose();
      labels.dispose();
      sunTurn.dispose();
      sky.dispose();
      wind.dispose();
      swarm.dispose();
      santa.dispose();
      probePath.dispose();
      flyToRef.current = null;
      setInteractiveRef.current = null;
      controls.removeEventListener('start', rig.cancel);
      controls.dispose();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      spaceMaps.dispose();
      craft.dispose();
      envMap.dispose();
      cloudMat.dispose();
      shieldMat.dispose();
      loops.dispose();
      sunShaderMat.dispose();
      coronaMat.dispose();
      earthMat.dispose();
      atmoMat.dispose();
      auroraMat.dispose();
      fieldLineMat.dispose();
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
