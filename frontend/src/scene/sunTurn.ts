import * as THREE from 'three';

/** 놓은 뒤 회전이 잦아드는 빠르기와, 태양이 다시 지구를 향하는 빠르기(초당). */
const COAST = 3;
const RETURN = 2.5;
/** 탐색 중에는 태양이 5분에 한 바퀴씩 저절로 돈다. 실제로는 지구에서 볼 때 약 27일이 걸린다. */
const EXPLORE_RATE = (Math.PI * 2) / 300;
/** 장면 위에 놓여 포인터를 직접 받는 것: 선택할 글, 누를 버튼. */
const OVER_SCENE = 'header, nav, button, a, .instrument-sheet, .story-telemetry, .sim-banner';

interface SunTurnOptions {
  /** 이야기가 태양을 가까이 보여 주는 동안 true. */
  active: () => boolean;
  /** 방문자가 자유롭게 탐색해서, 끌면 카메라가 움직이는 동안 true. */
  exploring: () => boolean;
  /** 창의 이 지점이 태양 위에 있는지 여부. */
  onSun: (x: number, y: number) => boolean;
  /** 화면에 보이는 태양의 반지름(픽셀). */
  radiusPx: () => number;
}

/**
 * 이야기에서 방문자가 태양을 옆으로 끌어 돌려, 가장자리 근처의 흑점을 볼 수 있게 한다. 바뀌는 것은 시간이 아니라
 * 보는 방향이므로 태양 전체가 하나로 돌고, 흑점은 오늘 보고된 위치를 지킨다.
 * 이야기 섹션이 장면을 덮고 있으므로 window에서 입력을 받는다. 위아래로 움직이면 그대로 페이지가 스크롤된다.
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
    // 원반 가운데에서는 포인터 아래의 표면이 포인터와 같은 속도로 따라온다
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
    // 멈춘 채로 있다가 놓으면 놓은 자리에 그대로 있는다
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
        // 북쪽이 위일 때 서쪽이 오른쪽이므로, 실제 태양처럼 가까운 면이 그쪽으로 움직인다
        turn += dt * EXPLORE_RATE;
      } else if (!active()) {
        root.classList.remove('can-turn-sun');
        speed = 0;
        // 지구를 향한 면으로 가까운 쪽을 따라 돌아온다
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
