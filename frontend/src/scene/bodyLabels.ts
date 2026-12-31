import * as THREE from 'three';

export interface BodyLabel {
  id: 'sun' | 'ace' | 'earth' | 'goes' | 'npp' | 'iss' | 'hubble' | 'parker';
  anchor: THREE.Vector3;
  /** 기준점에서 떨어진 픽셀. `up`이면 글자가 점 위에, 아니면 아래에 놓인다. */
  up: boolean;
  /** 탐색 중에만 보인다. */
  exploring?: boolean;
  /** 전체 장면에 속하지 않는 이름표의 자체 투명도(0~1). 매 프레임 호출되며 기준점을 옮길 수 있다. */
  shown?: () => number;
}

/** 전체 장면용 이름표. 지구와 ACE가 너무 작아 그것만으로는 알아보기 어렵다. */
export function createBodyLabels(container: HTMLElement, labels: BodyLabel[]) {
  const layer = document.createElement('div');
  layer.className = 'body-labels';
  const nodes = labels.map((l) => {
    const el = document.createElement('div');
    el.className = `body-label is-${l.id} ${l.up ? 'is-up' : ''}`;
    const name = document.createElement('strong');
    const fact = document.createElement('span');
    el.append(name, fact);
    layer.append(el);
    return { ...l, el, name, fact };
  });
  container.append(layer);
  const p = new THREE.Vector3();
  let shownText: unknown = null;

  return {
    update(
      camera: THREE.Camera,
      w: number,
      h: number,
      opacity: number,
      exploring: boolean,
      text: Record<BodyLabel['id'], { readonly name: string; readonly fact: string }>
    ) {
      if (text !== shownText) {
        shownText = text;
        nodes.forEach((n) => {
          n.name.textContent = text[n.id].name;
          n.fact.textContent = n.exploring ? '' : text[n.id].fact;
        });
      }
      nodes.forEach((n) => {
        const visible = n.exploring && !exploring ? 0 : n.shown ? n.shown() : opacity;
        n.el.style.opacity = visible.toFixed(2);
        if (visible <= 0) return;
        p.copy(n.anchor).project(camera);
        // 카메라 뒤에 있어 보이지 않는다
        n.el.style.visibility = p.z > 1 ? 'hidden' : '';
        n.el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
      });
    },
    dispose: () => layer.remove(),
  };
}
