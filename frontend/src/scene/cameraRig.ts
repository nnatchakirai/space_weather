import gsap from 'gsap';
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ACE_POS, EARTH_POS, SUN_POS } from './scale';

export type CameraPreset = 'overview' | 'sun' | 'wind' | 'earth' | 'jeju';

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

/** Overview shows everything, held in the upper half so the words get the lower one; each chapter closes in on its own subject. */
const SHOTS: Record<CameraPreset, Shot> = {
  overview: { target: v(-28, 0, 0), offset: v(25.5, 12, 88), slide: [0, 0.14], minDistance: 4 },
  // almost along the line from the Earth, so spots sit on the disc where an observer here would see them
  sun: { target: SUN_POS.clone(), offset: v(38.8, 5.5, 7), slide: [-0.26, 0], minDistance: 15 },
  // just sunward of ACE, looking past it at the small, distant Earth
  wind: { target: ACE_POS.clone(), offset: v(-0.62, 0.13, 0.3), slide: [0.04, 0.02], minDistance: 0.25 },
  // the sunlit half, with the night side and its city lights at the edge
  earth: { target: EARTH_POS.clone(), offset: v(-0.87, 1.47, 5.15), slide: [-0.12, 0.04], minDistance: 1 },
  jeju: { target: EARTH_POS.clone(), offset: v(-0.65, 1.05, 2.3), slide: [-0.16, 0.04], minDistance: 1 },
};

const MAX_DISTANCE = 150;
/** The overview is framed for this aspect ratio and steps back on narrower screens. */
const FRAMED_ASPECT = 1.6;
/** Extra step back for the overview while exploring, where panels cover both sides of the screen. */
const EXPLORE_BACK = 1.4;
const FLIGHT_SECONDS = 3.2;

/** Flies between shots that differ a hundredfold in distance. */
export function createCameraRig(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
  let flight: gsap.core.Tween | null = null;
  const slide = { x: 0, y: 0, amount: 1 };
  let slideTween: gsap.core.Tween | null = null;
  const view = { w: 1, h: 1 };
  let current: CameraPreset = 'overview';
  let exploring = false;
  controls.maxDistance = MAX_DISTANCE;

  const offsetFor = (p: CameraPreset) => {
    const back = p === 'overview' ? Math.max(1, FRAMED_ASPECT / camera.aspect) * (exploring ? EXPLORE_BACK : 1) : 1;
    return SHOTS[p].offset.clone().multiplyScalar(back);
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
    const dir0 = fromOffset.normalize();
    const dir1 = toOffset.normalize();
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
        dir.lerpVectors(dir0, dir1, t).normalize();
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
