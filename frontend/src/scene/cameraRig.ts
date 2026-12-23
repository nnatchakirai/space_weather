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
  sun: { target: SUN_POS.clone(), offset: v(38.8, 5.5, 7), slide: [-0.26, 0], minDistance: 15 },
  // just sunward of ACE, looking past it at the small, distant Earth
  wind: { target: ACE_POS.clone(), offset: v(-0.62, 0.13, 0.3), slide: [0.04, 0.02], minDistance: 0.25 },
  parker: { target: PARKER_POS, offset: behindParker, slide: [0.08, -0.05], minDistance: 0.25 },
  // for these two only height and distance are used as written: `besideJeju` picks the side to stand on
  earth: { target: EARTH_POS.clone(), offset: v(-0.87, 1.47, 5.15), slide: [-0.12, 0.04], minDistance: 1 },
  jeju: { target: EARTH_POS.clone(), offset: v(-0.65, 1.05, 2.3), slide: [-0.16, 0.04], minDistance: 1 },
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

/** Flies between shots that differ a hundredfold in distance. */
export function createCameraRig(camera: THREE.PerspectiveCamera, controls: OrbitControls, clock: () => Date) {
  let flight: gsap.core.Tween | null = null;
  const slide = { x: 0, y: 0, amount: 1 };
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

  const cut = (p: CameraPreset) => {
    current = p;
    const shot = SHOTS[p];
    controls.target.copy(shot.target);
    camera.position.copy(shot.target).add(offsetFor(p));
    [slide.x, slide.y] = shot.slide;
    controls.minDistance = shot.minDistance;
    controls.update();
  };

  const flyTo = (p: CameraPreset) => {
    cancel();
    current = p;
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
    const [sx, sy] = [slide.x, slide.y];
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
        slide.x = sx + (shot.slide[0] - sx) * t;
        slide.y = sy + (shot.slide[1] - sy) * t;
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
    },
    /** While exploring there is no story text to clear, so the subject returns to the middle. */
    setCentred(on: boolean) {
      if (on !== exploring) {
        exploring = on;
        if (current === 'overview') flyTo('overview');
      }
      slideTween?.kill();
      slideTween = gsap.to(slide, { amount: on ? 0 : 1, duration: 0.8, ease: 'power2.inOut' });
    },
    update() {
      const d = camera.position.distanceTo(controls.target);
      camera.near = Math.max(0.004, d * 0.02);
      camera.far = 400;
      const { w, h } = view;
      camera.setViewOffset(w, h, -slide.x * slide.amount * w, slide.y * slide.amount * h, w, h);
    },
    dispose() {
      cancel();
      slideTween?.kill();
    },
  };
}
