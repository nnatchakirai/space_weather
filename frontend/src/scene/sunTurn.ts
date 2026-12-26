import * as THREE from 'three';

/** How quickly a released turn coasts to rest, and how quickly the Sun faces the Earth again, per second. */
const COAST = 3;
const RETURN = 2.5;
/** While exploring the Sun turns by itself, once in five minutes. In life it takes about 27 days as seen from the Earth. */
const EXPLORE_RATE = (Math.PI * 2) / 300;
/** What lies over the scene and keeps its own pointer: text to select, buttons to press. */
const OVER_SCENE = 'header, nav, button, a, .instrument-sheet, .story-telemetry, .sim-banner';

interface SunTurnOptions {
  /** True while the story shows the Sun up close. */
  active: () => boolean;
  /** True while the visitor explores freely and drags move the camera instead. */
  exploring: () => boolean;
  /** Whether this point of the window lies on the Sun. */
  onSun: (x: number, y: number) => boolean;
  /** The Sun's radius on the screen in pixels. */
  radiusPx: () => number;
}

/**
 * Lets the visitor turn the Sun by dragging it sideways in the story, to see spots near its edge. The whole Sun
 * turns as one, because this changes the side looked at, not the time: the spots keep the places reported today.
 * It listens on the window, since the story's sections lie over the scene. Vertical moves still scroll the page.
 */
export function createSunTurn(spinner: THREE.Object3D, { active, exploring, onSun, radiusPx }: SunTurnOptions) {
  const root = document.documentElement;
  let held: number | null = null;
  let lastX = 0;
  let lastMove = 0;
  let turn = 0;
  let speed = 0;

  const grabs = (e: PointerEvent) =>
    active() && !(e.target as Element | null)?.closest?.(OVER_SCENE) && onSun(e.clientX, e.clientY);

  const onDown = (e: PointerEvent) => {
    if (held !== null || !e.isPrimary || e.button !== 0 || !grabs(e)) return;
    held = e.pointerId;
    lastX = e.clientX;
    lastMove = e.timeStamp;
    speed = 0;
    root.classList.add('is-turning-sun');
  };
  const onMove = (e: PointerEvent) => {
    if (held === null) {
      root.classList.toggle('can-turn-sun', e.pointerType !== 'touch' && grabs(e));
      return;
    }
    if (e.pointerId !== held) return;
    // the surface under the pointer keeps up with it at the middle of the disc
    const step = (e.clientX - lastX) / Math.max(radiusPx(), 1);
    const dt = Math.max((e.timeStamp - lastMove) / 1000, 0.001);
    turn += step;
    speed = THREE.MathUtils.clamp(speed * 0.6 + (step / dt) * 0.4, -4, 4);
    lastX = e.clientX;
    lastMove = e.timeStamp;
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== held) return;
    held = null;
    // held still before letting go: it stays where it was put
    if (e.type === 'pointercancel' || e.timeStamp - lastMove > 80) speed = 0;
    root.classList.remove('is-turning-sun');
  };
  const onSelect = (e: Event) => {
    if (held !== null) e.preventDefault();
  };

  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });
  document.addEventListener('selectstart', onSelect);

  return {
    get held() {
      return held !== null;
    },
    update(dt: number) {
      if (exploring()) {
        root.classList.remove('can-turn-sun');
        speed = 0;
        // west is to the right with north up, so the near side moves that way, as the real one does
        turn += dt * EXPLORE_RATE;
      } else if (!active()) {
        root.classList.remove('can-turn-sun');
        speed = 0;
        // back the short way to the side that faces the Earth
        turn = Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.exp(-dt * RETURN);
      } else if (held === null) {
        turn += speed * dt;
        speed *= Math.exp(-dt * COAST);
      }
      spinner.rotation.y = turn;
    },
    dispose() {
      root.classList.remove('can-turn-sun', 'is-turning-sun');
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('selectstart', onSelect);
    },
  };
}
