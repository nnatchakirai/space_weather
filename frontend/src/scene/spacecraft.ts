import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SPACE_ASSETS } from '../graphics/spaceAssets';

export type SpacecraftId = 'ace' | 'goes' | 'npp' | 'iss' | 'hubble' | 'parker';

interface SpacecraftSpec {
  file: string;
  /** 가장 긴 변의 길이. 부모 그룹의 단위를 쓴다. 실제 크기와의 비교는 scale.ts를 참고한다. */
  size: number;
  /** 모델의 관측면이 `lookAt`이 맞추는 축인 +z를 보도록 돌린다. */
  facing: [number, number, number];
  /** 1보다 작으면, 그냥 두면 빛나 보일 밝은 모델을 어둡게 한다. */
  shade?: number;
}

const SPECS: Record<SpacecraftId, SpacecraftSpec> = {
  ace: { file: 'ace.glb', size: 0.16, facing: [Math.PI / 2, 0, 0] },
  goes: { file: 'goes.glb', size: 0.62, facing: [Math.PI / 2, 0, 0] },
  npp: { file: 'npp.glb', size: 0.4, facing: [Math.PI / 2, 0, 0] },
  iss: { file: 'iss.glb', size: 0.6, facing: [-Math.PI / 2, 0, -Math.PI / 2] },
  hubble: { file: 'hubble.glb', size: 0.32, facing: [-Math.PI / 2, 0, 0] },
  parker: { file: 'parker.glb', size: 0.3, facing: [0, Math.PI, 0], shade: 0.32 },
};

/** NASA 파일에는 무광 색만 있으므로, 여기서 부품 이름을 보고 표면 질감을 정한다. */
function finishMaterial(mat: THREE.MeshStandardMaterial): void {
  const n = mat.name.toLowerCase();
  if (/solarfaces|solar-?panel-?face|parasol|shiny_panel/.test(n)) {
    if (!mat.map) mat.color.lerp(new THREE.Color(0x0b1f4d), 0.72);
    mat.metalness = 0.55;
    mat.roughness = 0.28;
  } else if (/gold|bronze|tubestop|sideinst|panelframe|foil/.test(n) && !/black/.test(n)) {
    mat.metalness = 0.85;
    mat.roughness = 0.38;
  } else if (/silver|grey|arms|skirt|tubes/.test(n)) {
    mat.metalness = 0.6;
    mat.roughness = 0.45;
  } else {
    mat.metalness = 0.1;
    mat.roughness = 0.7;
  }
}

export interface Spacecraft {
  /** 위치와 방향은 이 그룹에 준다. 모델을 다 불러올 때까지는 비어 있다. */
  group: THREE.Group;
  /** 마우스를 올렸을 때 설명을 띄우는 보이지 않는 구체. 매 프레임 실제 메시를 검사하면 부담이 크다. */
  hitTarget: THREE.Mesh;
}

export function createSpacecraftLoader() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const loaded: THREE.Object3D[] = [];
  const hitTargets: THREE.Mesh[] = [];
  let disposed = false;

  const release = (root: THREE.Object3D) =>
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        m.map?.dispose();
        m.dispose();
      }
    });

  return {
    load(id: SpacecraftId): Spacecraft {
      const { file, size, facing, shade = 1 } = SPECS[id];
      const group = new THREE.Group();
      const hitTarget = new THREE.Mesh(
        new THREE.SphereGeometry(size * 0.6, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitTarget.userData = { kind: 'satellite', id };
      hitTargets.push(hitTarget);
      group.add(hitTarget);

      loader.load(
        SPACE_ASSETS + file,
        ({ scene: model }) => {
          if (disposed) {
            release(model);
            return;
          }
          const dimmed = new Set<THREE.Material>(); // 부품들이 재질을 함께 쓴다
          model.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              ([o.material].flat() as THREE.MeshStandardMaterial[]).forEach((m) => {
                finishMaterial(m);
                if (shade < 1 && !dimmed.has(m)) m.color.multiplyScalar(shade);
                dimmed.add(m);
              });
            }
          });
          const box = new THREE.Box3().setFromObject(model);
          const dims = box.getSize(new THREE.Vector3());
          model.position.sub(box.getCenter(new THREE.Vector3()));
          const fitted = new THREE.Group();
          fitted.add(model);
          fitted.scale.setScalar(size / Math.max(dims.x, dims.y, dims.z));
          fitted.rotation.set(...facing);
          group.add(fitted);
          loaded.push(model);
        },
        undefined,
        () => console.warn(`[scene] ${file} could not be loaded, leaving that spacecraft out`)
      );
      return { group, hitTarget };
    },
    dispose() {
      disposed = true;
      loaded.forEach(release);
      hitTargets.forEach(release);
    },
  };
}
