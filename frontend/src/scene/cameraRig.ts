import gsap from 'gsap';
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { solarHour } from './astronomy';
import { parkerPlace } from './parker';
import { ACE_POS, EARTH_POS, EARTH_RADIUS, JEJU, SUN_POS } from './scale';

export type CameraPreset = 'overview' | 'sun' | 'wind' | 'earth' | 'jeju' | 'parker';

interface Shot {
  target: THREE.Vector3;
  /** 대상에서 본 카메라의 위치. 길이가 곧 보는 거리다. */
  offset: THREE.Vector3;
  /** 이야기 글의 자리를 비우려고 그림을 화면 크기의 일정 비율만큼(오른쪽, 위) 민다. */
  slide: [number, number];
  /** 이야기 글이 있는 쪽과, 천체가 대상점에서 왼쪽과 오른쪽으로 뻗는 길이(화면 높이 단위). */
  beside?: { text: 'left' | 'right'; reach: [number, number] };
  /** 탐색 중 가장 가까이 확대할 수 있는 거리. 카메라가 보고 있는 물체 안으로 들어가지 않게 한다. */
  minDistance: number;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const PARKER_POS = parkerPlace(new Date()).position;
/** 탐사선의 뒤쪽 옆. 방열판과 그것이 향하는 태양이 함께 화면에 들어온다. */
const behindParker = PARKER_POS.clone().sub(SUN_POS).setY(0).normalize().applyAxisAngle(v(0, 1, 0), -0.3).multiplyScalar(0.62).setY(0.07);

/** 전체 장면은 모든 것을 위쪽 절반에 담아 아래쪽을 글자에 내주고, 각 단계는 자기 주인공을 확대한다. */
const SHOTS: Record<CameraPreset, Shot> = {
  overview: { target: v(-28, 0, 0), offset: v(25.5, 12, 88), slide: [0, 0.14], minDistance: 4 },
  // 지구에서 보는 방향과 거의 같으므로, 흑점이 이곳의 관측자가 보는 위치에 놓인다
  sun: { target: SUN_POS.clone(), offset: v(38.8, 5.5, 7), slide: [-0.26, 0], beside: { text: 'right', reach: [0.37, 0.41] }, minDistance: 15 },
  // ACE보다 조금 태양 쪽에서, ACE 너머로 작고 먼 지구를 본다
  wind: { target: ACE_POS.clone(), offset: v(-0.62, 0.13, 0.3), slide: [0.04, 0.02], beside: { text: 'left', reach: [0.17, 0.6] }, minDistance: 0.25 },
  parker: { target: PARKER_POS, offset: behindParker, slide: [0.08, -0.05], minDistance: 0.25 },
  // 이 둘은 높이와 거리만 적힌 값을 쓰고, 설 방향은 `besideJeju`가 고른다
  earth: { target: EARTH_POS.clone(), offset: v(-0.87, 1.47, 5.15), slide: [-0.12, 0.04], beside: { text: 'right', reach: [0.21, 0.21] }, minDistance: 1 },
  jeju: { target: EARTH_POS.clone(), offset: v(-0.65, 1.05, 2.3), slide: [-0.16, 0.04], beside: { text: 'right', reach: [0.37, 0.37] }, minDistance: 1 },
};

/** 이야기에서는 제주 바로 위까지 내려간다. 대상과 카메라 위치는 도는 땅을 따라 매 순간 `overJeju`가 정한다. */
const JEJU_CLOSE: Shot = { ...SHOTS.jeju, offset: v(0, 0, 0.0155), slide: [-0.18, 0.05], beside: { text: 'right', reach: [0.36, 0.36] }, minDistance: 0.005 };
/** 바로 위에서 남쪽으로 이만큼(라디안) 비켜서 내려다본다. */
const JEJU_LEAN = 0.3;

/** 제주가 지구본 가운데에서 자전 시간으로 이 이내에 있게 해, 가장자리와 충분히 떨어뜨린다. */
const JEJU_REACH = 3.6;
/** 자정에 이보다 가까우면 지구 뒤로 태양이 화면에 들어온다. */
const MIDNIGHT_GAP = 3.6;

/**
 * 지구본은 실제 시각을 보여 주므로 제주는 어느 방향에나 있을 수 있다. 카메라는 정오부터 자정까지는 낮의 저녁 쪽 경계 위에,
 * 자정부터 정오까지는 아침 쪽 경계 위에 선 다음, 제주가 화면에 들어오는 데 필요한 만큼만
 * 제주 쪽으로 옮겨 간다.
 */
function besideJeju(offset: THREE.Vector3, now: Date): THREE.Vector3 {
  const jeju = solarHour(now, JEJU.lon);
  const evening = jeju >= 12;
  const edge = evening ? 17.4 : 6.6;
  let hour = THREE.MathUtils.clamp(edge, jeju - JEJU_REACH, jeju + JEJU_REACH);
  hour = evening ? Math.min(hour, 24 - MIDNIGHT_GAP) : Math.max(hour, MIDNIGHT_GAP);
  const turn = THREE.MathUtils.degToRad((hour - 12) * 15);
  const flat = Math.hypot(offset.x, offset.z);
  return v(-Math.cos(turn) * flat, offset.y, Math.sin(turn) * flat);
}

const MAX_DISTANCE = 150;
/** 전체 장면은 이 화면 비율에 맞춰 구성했고, 더 좁은 화면에서는 뒤로 물러난다. */
const FRAMED_ASPECT = 1.6;
/** 탐색 중에는 패널이 화면 양쪽을 덮으므로 전체 장면에서 더 물러나는 정도. */
const EXPLORE_BACK = 1.4;
const FLIGHT_SECONDS = 3.2;
/** 지구 전체에서 섬 하나까지 가는 길은 훨씬 멀어서 시간을 더 준다. */
const DESCENT_SECONDS = 4.6;
const UPRIGHT = v(0, 1, 0);

/** 지금 제주가 지구 중심에서 어느 쪽에 있는지와, 지구의 북극 방향. */
export interface JejuPlace {
  direction: () => THREE.Vector3;
  pole: THREE.Vector3;
}

/** 이야기 글의 안쪽 경계(픽셀). 왼쪽 단이 끝나는 곳과 오른쪽 단이 시작하는 곳이다. */
export type TextEdges = () => { left: number; right: number } | null;
/** 천체와 글 사이에 두는 간격, 그리고 오른쪽 끝 거리 눈금의 자리. */
const TEXT_GAP = 28;
const RAIL = 96;

/** 화면에서 대상이 놓이는 곳(가운데에서 옮긴 정도, 화면 크기 대비 비율)과 확대 정도. */
interface Framing {
  x: number;
  y: number;
  zoom: number;
}

/**
 * 창 크기와 상관없이 천체가 이야기 글을 피하게 한다. 자리가 있으면 구성한 대로 두고, 모자라면 옆으로 옮기고,
 * 그래도 모자라면 작게 한다. 글이 창 전체 너비를 쓰면(index.css) 천체는 위쪽에 놓인다.
 */
function frameShot({ slide: [x, y], beside }: Shot, w: number, h: number, edges: ReturnType<TextEdges>): Framing {
  if (!beside || !edges) return { x, y, zoom: 1 };
  const [l, r] = beside.reach;
  const room = beside.text === 'right' ? edges.right : w - edges.left;
  if (room < w * 0.2) return { x: 0, y: 0.23, zoom: Math.min(1, 0.19 / Math.max(l, r), (w * 0.45) / (Math.max(l, r) * h)) };
  const from = beside.text === 'right' ? 0 : edges.left + TEXT_GAP;
  const to = beside.text === 'right' ? edges.right - TEXT_GAP : w - RAIL;
  const zoom = Math.min(1, (to - from) / ((l + r) * h));
  const centre = Math.min(Math.max((0.5 + x) * w, from + l * h * zoom), to - r * h * zoom);
  return { x: centre / w - 0.5, y, zoom };
}

/** 거리가 백 배씩 차이 나는 장면 사이를 날아서 옮겨 간다. */
export function createCameraRig(camera: THREE.PerspectiveCamera, controls: OrbitControls, clock: () => Date, textEdges: TextEdges, jeju: JejuPlace) {
  let flight: gsap.core.Tween | null = null;
  const slide = { amount: 1 };
  let left: Framing = { x: 0, y: 0, zoom: 1 };
  let goal = left;
  /** 떠나온 구도에서 향하는 구도로 그림이 얼마나 옮겨 갔는지. */
  let gone = 1;
  let slideTween: gsap.core.Tween | null = null;
  const view = { w: 1, h: 1 };
  let current: CameraPreset = 'overview';
  let exploring = false;
  controls.maxDistance = MAX_DISTANCE;

  /** 탐색 중에는 지구본이 빨리 돌아 제주 위에 머물 수 없으므로, 지구 전체가 보이는 거리에 선다. */
  const closeUp = (p: CameraPreset) => p === 'jeju' && !exploring;
  const shotOf = (p: CameraPreset) => (closeUp(p) ? JEJU_CLOSE : SHOTS[p]);
  /** 제주 땅 위의 대상점과, 남쪽으로 비켜선 카메라의 위치. */
  const overJeju = () => {
    const up = jeju.direction();
    const south = jeju.pole.clone().addScaledVector(up, -jeju.pole.dot(up)).normalize().negate();
    const target = up.clone().multiplyScalar(EARTH_RADIUS).add(EARTH_POS);
    const eye = up.multiplyScalar(Math.cos(JEJU_LEAN)).addScaledVector(south, Math.sin(JEJU_LEAN));
    return { target, eye: eye.multiplyScalar(JEJU_CLOSE.offset.length()).add(target) };
  };
  /** 제주 가까이에서는 북쪽이 위로 오게 카메라를 세운다. */
  const level = (share: number) => camera.up.copy(UPRIGHT).lerp(jeju.pole, share).normalize();

  const offsetFor = (p: CameraPreset) => {
    const back = p === 'overview' ? Math.max(1, FRAMED_ASPECT / camera.aspect) * (exploring ? EXPLORE_BACK : 1) : 1;
    const offset = p === 'earth' || p === 'jeju' ? besideJeju(SHOTS[p].offset, clock()) : SHOTS[p].offset.clone();
    return offset.multiplyScalar(back);
  };

  const cancel = () => flight?.kill();

  const framing = (): Framing => ({
    x: left.x + (goal.x - left.x) * gone,
    y: left.y + (goal.y - left.y) * gone,
    zoom: left.zoom + (goal.zoom - left.zoom) * gone,
  });
  const reframe = () => {
    goal = frameShot(shotOf(current), view.w, view.h, textEdges());
  };

  const cut = (p: CameraPreset) => {
    current = p;
    level(0);
    const shot = SHOTS[p];
    controls.target.copy(shot.target);
    camera.position.copy(shot.target).add(offsetFor(p));
    reframe();
    gone = 1;
    controls.minDistance = shot.minDistance;
    controls.update();
  };

  /** 지구 표면을 뚫지 않도록, 지구 중심에서 본 방향과 땅에서의 높이로 나누어 오르내린다. */
  const climb = (p: CameraPreset, shot: Shot) => {
    const landing = closeUp(p);
    const fromTarget = controls.target.clone();
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(EARTH_POS));
    const h0 = Math.max(from.radius - EARTH_RADIUS, 0.004);
    const up0 = camera.up.clone();
    const still = landing ? null : { target: shot.target, eye: shot.target.clone().add(offsetFor(p)) };
    const to = new THREE.Spherical();
    const run = { t: 0 };
    controls.minDistance = 0;
    const finish = () => {
      controls.minDistance = shot.minDistance;
    };
    flight = gsap.to(run, {
      t: 1,
      duration: landing ? DESCENT_SECONDS : FLIGHT_SECONDS,
      // 떠날 때는 바로 솟아올라, 땅이 발밑에서 미끄러져 나가 바다만 보이는 순간을 줄인다
      ease: landing ? 'power2.inOut' : 'power2.out',
      onUpdate: () => {
        const { t } = run;
        const end = still ?? overJeju();
        to.setFromVector3(end.eye.clone().sub(EARTH_POS));
        const h1 = to.radius - EARTH_RADIUS;
        const h = h0 * Math.pow(h1 / h0, t);
        const s = Math.abs(h1 - h0) > 1e-6 ? (h - h0) / (h1 - h0) : t;
        const swing = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
        camera.position
          .setFromSphericalCoords(EARTH_RADIUS + h, from.phi + (to.phi - from.phi) * s, from.theta + swing * s)
          .add(EARTH_POS);
        controls.target.lerpVectors(fromTarget, end.target, s);
        camera.up.copy(up0).lerp(landing ? jeju.pole : UPRIGHT, s).normalize();
        gone = t;
      },
      onComplete: finish,
      onInterrupt: finish,
    });
  };

  const flyTo = (p: CameraPreset) => {
    cancel();
    // 제주 가까이에 있거나 그리로 가는 길이면 땅을 피해 오르내린다
    const nearGround = camera.position.distanceTo(EARTH_POS) < EARTH_RADIUS * 2;
    left = framing();
    gone = 0;
    current = p;
    reframe();
    const shot = shotOf(p);
    if (closeUp(p) || nearGround) {
      climb(p, shot);
      return;
    }
    const up0 = camera.up.clone();
    const fromTarget = controls.target.clone();
    const fromOffset = camera.position.clone().sub(fromTarget);
    const toOffset = offsetFor(p);
    const d0 = fromOffset.length();
    const d1 = toOffset.length();
    // 수직축을 중심으로 가까운 쪽으로 돌아, 반대편으로 갈 때 머리 위를 가로지르지 않고 둘레를 돈다
    const from = new THREE.Spherical().setFromVector3(fromOffset);
    const to = new THREE.Spherical().setFromVector3(toOffset);
    const swing = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
    const dir = new THREE.Vector3();
    controls.minDistance = 0;
    const run = { t: 0 };
    flight = gsap.to(run, {
      t: 1,
      duration: FLIGHT_SECONDS,
      // power3는 천천히 떠나 천천히 닿으므로 카메라에 무게가 있는 것처럼 느껴진다
      ease: 'power3.inOut',
      onUpdate: () => {
        const { t } = run;
        // 거리를 비율로 바꾸면 눈에는 일정한 확대로 보인다. 대상점도 같은 걸음으로 움직이므로,
        // 천체가 끝에서 휙 지나가지 않고 다가가는 내내 화면 안에 있다.
        const d = d0 * Math.pow(d1 / d0, t);
        const s = Math.abs(d1 - d0) > 0.2 * Math.max(d0, d1) ? (d - d0) / (d1 - d0) : t;
        controls.target.lerpVectors(fromTarget, shot.target, s);
        dir.setFromSphericalCoords(1, from.phi + (to.phi - from.phi) * t, from.theta + swing * t);
        camera.position.copy(controls.target).addScaledVector(dir, d);
        camera.up.copy(up0).lerp(UPRIGHT, t).normalize();
        gone = t;
      },
      onComplete: () => {
        controls.minDistance = shot.minDistance;
      },
      onInterrupt: () => {
        controls.minDistance = shot.minDistance;
      },
    });
  };

  return {
    cut,
    flyTo,
    cancel,
    resize(w: number, h: number) {
      view.w = w;
      view.h = h;
      reframe();
      // 전체 장면은 거리를 조절해 양 끝을 모두 화면에 담으며, 그 거리는 창의 모양에 따라 달라진다
      if (current === 'overview' && !exploring && !flight?.isActive()) cut('overview');
    },
    /** 탐색 중에는 피해야 할 이야기 글이 없으므로 천체가 가운데로 돌아온다. */
    setCentred(on: boolean) {
      if (on !== exploring) {
        exploring = on;
        if (current === 'overview' || current === 'jeju') flyTo(current);
      }
      reframe();
      slideTween?.kill();
      slideTween = gsap.to(slide, { amount: on ? 0 : 1, duration: 0.8, ease: 'power2.inOut' });
    },
    update() {
      // 내려앉은 뒤에도 지구는 계속 자전하므로 땅을 따라간다
      if (closeUp(current) && !flight?.isActive()) {
        const { target, eye } = overJeju();
        controls.target.copy(target);
        camera.position.copy(eye);
        level(1);
        camera.lookAt(target);
      }
      const d = camera.position.distanceTo(controls.target);
      camera.near = Math.max(0.004, d * 0.02);
      camera.far = 400;
      const { w, h } = view;
      const { x, y, zoom } = framing();
      camera.zoom = 1 + (zoom - 1) * slide.amount;
      camera.setViewOffset(w, h, -x * slide.amount * w, y * slide.amount * h, w, h);
    },
    dispose() {
      cancel();
      slideTween?.kill();
    },
  };
}
