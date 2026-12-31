import { type RefObject, useEffect } from 'react';
import type Lenis from 'lenis';

/** 다음 섹션이 화면을 이만큼 채우고 있어야 페이지가 나머지 이동을 대신 마무리한다. */
export const SNAP_THRESHOLD = 0.8;
/**
 * 장면도 같은 기준을 따른다. 화면 위쪽에서 재어 기준 이상을 덮은 단계가 현재 단계가 되므로,
 * 카메라와 글이 항상 함께 움직인다.
 */
export const CHAPTER_LINE = `${Math.round((1 - SNAP_THRESHOLD) * 100)}%`;
/** 스크롤, 휠, 터치 입력이 이 시간 동안 없으면 스크롤이 "멈춘" 것으로 본다. */
const SETTLE_MS = 140;
const SNAP_DURATION = 1.15;
/** 천천히 떠나 천천히 닿는다. 페이지가 단계에 딱 붙지 않고 부드럽게 자리 잡는다. */
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * 다음 단계가 이미 화면의 80% 이상을 덮은 상태에서 방문자가 스크롤을 멈추면,
 * 어중간하게 걸쳐 두지 않고 단계가 화면 위쪽에 딱 맞도록 나머지를 부드럽게 옮긴다.
 * 내려갈 때는 아래에서 올라오는 단계를, 올라갈 때는 위에서 내려오는 단계를 본다.
 * 80%가 안 되면 그대로 두므로 페이지는 여전히 자유롭게 스크롤된다. 긴 단계를 읽는 도중에
 * 맨 위로 끌어올리는 일은 없다. Lenis가 없으면(동작 줄이기) 아무것도 하지 않는다.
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
          // 화면 높이와 비슷한 섹션은 위쪽에, 더 긴 섹션은 아래쪽 끝에 맞춘다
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
