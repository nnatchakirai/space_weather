import * as THREE from 'three';
import { createMagnetosphereLineMaterial, createShieldMaterial } from '../graphics/shaders';
import { EARTH_MODEL_RADIUS, MAGNETOPAUSE_NOSE } from './scale';

const SHELLS = [1.9, 2.9, 4.1];
const MERIDIANS = 8;

/** Dipole field lines (r = L sin²θ), drawn out into a tail on the side away from the Sun. */
export function createFieldLines() {
  const group = new THREE.Group();
  const material = createMagnetosphereLineMaterial();
  material.uniforms.uEarthRadius.value = EARTH_MODEL_RADIUS;
  for (const shell of SHELLS) {
    // latitude where this shell meets the ground
    const start = Math.asin(Math.sqrt(1 / shell));
    for (let m = 0; m < MERIDIANS; m++) {
      const phi = ((m + (SHELLS.indexOf(shell) % 2) * 0.5) / MERIDIANS) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      const progress: number[] = [];
      const segs = 72;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const theta = start + (Math.PI - 2 * start) * t;
        const r = shell * Math.sin(theta) ** 2;
        const x = r * Math.sin(theta) * Math.cos(phi);
        // night side is pulled into the tail, more so the further out it reaches
        const stretch = x > 0 ? 1 + 0.32 * Math.max(0, x - 0.9) : 1;
        pts.push(
          new THREE.Vector3(x * stretch, r * Math.cos(theta), r * Math.sin(theta) * Math.sin(phi)).multiplyScalar(
            EARTH_MODEL_RADIUS
          )
        );
        progress.push(t);
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      geo.setAttribute('aProgress', new THREE.Float32BufferAttribute(progress, 1));
      group.add(new THREE.Line(geo, material));
    }
  }
  return { group, material };
}

/** Magnetopause after Shue et al. (1997): r = r0 (2 / (1 + cos θ))^α, with its nose toward the Sun (-x). */
export function createMagnetopause() {
  const r0 = MAGNETOPAUSE_NOSE * EARTH_MODEL_RADIUS;
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 56; i++) {
    const theta = (i / 56) * THREE.MathUtils.degToRad(118);
    const r = r0 * Math.pow(2 / (1 + Math.cos(theta)), 0.58);
    profile.push(new THREE.Vector2(r * Math.sin(theta), r * Math.cos(theta)));
  }
  const material = createShieldMaterial();
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), material);
  mesh.rotation.z = Math.PI * 0.5;
  return { mesh, material };
}
