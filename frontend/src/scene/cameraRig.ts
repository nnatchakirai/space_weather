import gsap from 'gsap';
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { solarHour } from './astronomy';
import { parkerPlace } from './parker';
import { ACE_POS, EARTH_POS, JEJU, SUN_POS } from './scale';

export type CameraPreset = 'overview' | 'sun' | 'wind' | 'earth' | 'jeju' | 'parker';

interface Shot {
  target: THREE.Vector3;
  /** Where the camera stands, seen from the target. Its length is the viewing distance. */
  offset: THREE.Vector3;
  /** Slides the picture by a share of the screen (right, up) to leave room for the story text. */
  slide: [number, number];
  /** Which side the story text stands on, and how far the subject reaches left and right of the target, in screen heights. */
  beside?: { text: 'left' | 'right'; reach: [number, number] };
  /** Closest zoom while exploring, so the camera stays out of the object it looks at. */
  minDistance: number;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const PARKER_POS = parkerPlace(new Date()).position;
/** Behind the probe and to one side, so its heat shield and the Sun it faces are both in the picture. */
const behindParker = PARKER_POS.clone().sub(SUN_POS).setY(0).normalize().applyAxisAngle(v(0, 1, 0), -0.3).multiplyScalar(0.62).setY(0.07);

/** Overview shows everything, held in the upper half so the words get the lower one; each chapter closes in on its own subject. */
const SHOTS: Record<CameraPreset, Shot> = {
  overview: { target: v(-28, 0, 0), offset: v(25.5, 12, 88), slide: [0, 0.14], minDistance: 4 },
  // almost along the line from the Earth, so spots sit on the disc where an observer here would see them
  sun: { target: SUN_POS.clone(), offset: v(38.8, 5.5, 7), slide: [-0.26, 0], beside: { text: 'right', reach: [0.37, 0.41] }, minDistance: 15 },
  // just sunward of ACE, looking past it at the small, distant Earth
  wind: { target: ACE_POS.clone(), offset: v(-0.62, 0.13, 0.3), slide: [0.04, 0.02], beside: { text: 'left', reach: [0.17, 0.6] }, minDistance: 0.25 },
  parker: { target: PARKER_POS, offset: behindParker, slide: [0.08, -0.05], minDistance: 0.25 },
  // for these two only height and distance are used as written: `besideJeju` picks the side to stand on
  earth: { target: EARTH_POS.clone(), offset: v(-0.87, 1.47, 5.15), slide: [-0.12, 0.04], beside: { text: 'right', reach: [0.21, 0.21] }, minDistance: 1 },
  jeju: { target: EARTH_POS.clone(), offset: v(-0.65, 1.05, 2.3), slide: [-0.16, 0.04], beside: { text: 'right', reach: [0.37, 0.37] }, minDistance: 1 },
};

/** Jeju stays this many hours of rotation or less from the middle of the globe, well clear of its edge. */
const JEJU_REACH = 3.6;
/** Closer to midnight than this and the Sun would come into the picture behind the Earth. */
const MIDNIGHT_GAP = 3.6;

/**
 * The globe shows the real time of day, so Jeju can be anywhere around it. The camera stands over the evening edge
 * of the daylight from noon to midnight and over the morning edge from midnight to noon, then leans toward Jeju
 * as far as needed to keep it in view.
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
/** The overview is framed for this aspect ratio and steps back on narrower screens. */
const FRAMED_ASPECT = 1.6;
/** Extra step back for the overview while exploring, where panels cover both sides of the screen. */
const EXPLORE_BACK = 1.4;
const FLIGHT_SECONDS = 3.2;

/** The inner edges of the story text in pixels: where the left column ends and where the right one begins. */
export type TextEdges = () => { left: number; right: number } | null;
/** Space kept between the subject and the text, and for the distance rail at the right edge. */
const TEXT_GAP = 28;
const RAIL = 96;

/** Where the target sits on the screen, as a shift from the middle in shares of the screen, and the zoom. */
interface Framing {
  x: number;
  y: number;
  zoom: number;
}

/**
 * Keeps the subject clear of the story text at any window size: as composed while there is room, then moved over,
 * then made smaller. When the text spans the window (index.css), the subject takes the upper part instead.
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

/** Flies between shots that differ a hundredfold in distance. */
export function createCameraRig(camera: THREE.PerspectiveCamera, controls: OrbitControls, clock: () => Date, textEdges: TextEdges) {
  let flight: gsap.core.Tween | null = null;
  const slide = { amount: 1 };
  let left: Framing = { x: 0, y: 0, zoom: 1 };
  let goal = left;
  /** How far the picture has gone from the framing it left to the one it is heading for. */
  let gone = 1;
  let slideTween: gsap.core.Tween | null = null;
  const view = { w: 1, h: 1 };
  let current: CameraPreset = 'overview';
  let exploring = false;
  controls.maxDistance = MAX_DISTANCE;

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
    goal = frameShot(SHOTS[current], view.w, view.h, textEdges());
  };

  const cut = (p: CameraPreset) => {
    current = p;
    const shot = SHOTS[p];
    controls.target.copy(shot.target);
    camera.position.copy(shot.target).add(offsetFor(p));
    reframe();
    gone = 1;
    controls.minDistance = shot.minDistance;
    controls.update();
  };

  const flyTo = (p: CameraPreset) => {
    cancel();
    left = framing();
    gone = 0;
    current = p;
    reframe();
    const shot = SHOTS[p];
    const fromTarget = controls.target.clone();
    const fromOffset = camera.position.clone().sub(fromTarget);
    const toOffset = offsetFor(p);
    const d0 = fromOffset.length();
    const d1 = toOffset.length();
    // swing round the upright axis the short way, so a flight to the far side circles instead of cutting overhead
    const from = new THREE.Spherical().setFromVector3(fromOffset);
    const to = new THREE.Spherical().setFromVector3(toOffset);
    const swing = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
    const dir = new THREE.Vector3();
    controls.minDistance = 0;
    const run = { t: 0 };
    flight = gsap.to(run, {
      t: 1,
      duration: FLIGHT_SECONDS,
      // power3 leaves slowly and lands slowly: the camera reads as something with mass
      ease: 'power3.inOut',
      onUpdate: () => {
        const { t } = run;
        // Distance changes by ratio, which the eye reads as steady zoom. The target moves in step with it,
        // so the subject stays in frame all the way in instead of rushing past at the end.
        const d = d0 * Math.pow(d1 / d0, t);
        const s = Math.abs(d1 - d0) > 0.2 * Math.max(d0, d1) ? (d - d0) / (d1 - d0) : t;
        controls.target.lerpVectors(fromTarget, shot.target, s);
        dir.setFromSphericalCoords(1, from.phi + (to.phi - from.phi) * t, from.theta + swing * t);
        camera.position.copy(controls.target).addScaledVector(dir, d);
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
      // the overview keeps both ends in view by distance, which depends on the shape of the window
      if (current === 'overview' && !exploring && !flight?.isActive()) cut('overview');
    },
    /** While exploring there is no story text to clear, so the subject returns to the middle. */
    setCentred(on: boolean) {
      if (on !== exploring) {
        exploring = on;
        if (current === 'overview') flyTo('overview');
      }
      reframe();
      slideTween?.kill();
      slideTween = gsap.to(slide, { amount: on ? 0 : 1, duration: 0.8, ease: 'power2.inOut' });
    },
    update() {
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
