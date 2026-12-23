import * as THREE from 'three';

export interface BodyLabel {
  id: 'sun' | 'ace' | 'earth' | 'goes' | 'npp' | 'iss' | 'hubble' | 'parker';
  anchor: THREE.Vector3;
  /** Pixels from the anchor; the text sits above the point when `up`, below it otherwise. */
  up: boolean;
  /** Shown only while exploring. */
  exploring?: boolean;
  /** Its own visibility, 0 to 1, for tags that do not belong to the overview. Called every frame; may move the anchor. */
  shown?: () => number;
}

/** Name tags for the overview, where the Earth and ACE are too small to recognise on their own. */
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
        // hidden behind the camera
        n.el.style.visibility = p.z > 1 ? 'hidden' : '';
        n.el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
      });
    },
    dispose: () => layer.remove(),
  };
}
