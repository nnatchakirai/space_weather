import { type RefObject, useEffect } from 'react';
import type Lenis from 'lenis';

/** How much of the screen the next section must already fill before the page finishes the move for the visitor. */
export const SNAP_THRESHOLD = 0.8;
/**
 * The scene follows the same line: a chapter becomes the current one once it covers the threshold,
 * measured from the top of the screen, so the camera and the text always move together.
 */
export const CHAPTER_LINE = `${Math.round((1 - SNAP_THRESHOLD) * 100)}%`;
/** The scroll is "stopped" after this long with no scroll, wheel or touch input. */
const SETTLE_MS = 140;
const SNAP_DURATION = 1.15;
/** Slow to leave, slow to land: the page settles into the chapter instead of snapping to it. */
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * When the visitor stops scrolling with the next chapter already covering 80% or more of the screen,
 * glide the rest of the way so the chapter lands flush at the top, instead of leaving it half-aligned.
 * Going down it looks at the chapter coming up from below; going up, at the one coming down from above.
 * Anything under 80% is left alone, so the page still scrolls freely. A tall chapter is never pulled
 * back to its top while the visitor reads through it. Does nothing without Lenis (reduced motion).
 */
export function useSectionSnap(lenisRef: RefObject<Lenis | null>, paused: boolean) {
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis || paused) return;

    let timer = 0;
    let snapping = false;
    let touching = false;
    let pointerHeld = false;
    let lastY = window.scrollY;
    let goingDown = true;

    const trySnap = () => {
      if (snapping || touching || pointerHeld) return;
      const vh = window.innerHeight;
      const y = window.scrollY;
      let target: number | null = null;

      for (const section of document.querySelectorAll<HTMLElement>('.j-section')) {
        const r = section.getBoundingClientRect();
        const visible = Math.min(r.bottom, vh) - Math.max(r.top, 0);
        if (visible < vh * SNAP_THRESHOLD) continue;
        if (goingDown && r.top > 1) {
          target = y + r.top;
          break;
        }
        if (!goingDown && r.bottom < vh - 1) {
          // a section about as tall as the screen lands at its top; a taller one at its bottom edge
          target = r.height <= vh * 1.02 ? y + r.top : y + r.bottom - vh;
          break;
        }
      }

      if (target === null || Math.abs(target - y) < 1) return;
      snapping = true;
      lenis.scrollTo(target, {
        duration: SNAP_DURATION,
        easing: easeInOutCubic,
        onComplete: () => {
          snapping = false;
          lastY = window.scrollY;
        },
      });
    };

    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(trySnap, SETTLE_MS);
    };

    const onScroll = () => {
      if (snapping) return;
      const y = window.scrollY;
      if (y !== lastY) goingDown = y > lastY;
      lastY = y;
      arm();
    };
    const onTouchStart = () => {
      touching = true;
      window.clearTimeout(timer);
    };
    const onTouchEnd = () => {
      touching = false;
      arm();
    };
    const onPointerDown = () => {
      pointerHeld = true;
    };
    const onPointerUp = () => {
      pointerHeld = false;
      arm();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', arm, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', arm);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [lenisRef, paused]);
}
