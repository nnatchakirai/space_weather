import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SPACE_ASSETS } from '../graphics/spaceAssets';

export type SpacecraftId = 'ace' | 'goes' | 'npp' | 'iss' | 'hubble' | 'parker';

interface SpacecraftSpec {
  file: string;
  /** Longest side in the units of its parent group. See scale.ts for how this compares with reality. */
  size: number;
  /** Turns the model so its working face looks along +z, the axis `lookAt` aims. */
  facing: [number, number, number];
  /** Below 1 darkens a pale model that would otherwise glow. */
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

/** The NASA files ship matte colours only, so the surface finish is set here from the part names. */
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
  /** Position and aim this one. It is empty until the model has loaded. */
  group: THREE.Group;
  /** Invisible sphere for the hover tooltip; testing the real mesh every frame would be costly. */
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
          const dimmed = new Set<THREE.Material>(); // parts share materials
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
