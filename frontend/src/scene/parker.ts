import * as THREE from 'three';
import { parkerOrbit } from './astronomy';
import { SUN_POS, SUN_RADIUS } from './scale';

const AU_KM = 149597870.7;
/** The Sun's radius in AU. */
const SUN_AU = 0.00465;
/**
 * The real orbit dips to 10 Sun radii, which would lie inside the enlarged Sun. Distances are drawn on a curve
 * that keeps the Sun's surface and the Earth where they are and spreads the space between them.
 */
const CURVE = Math.log(SUN_POS.length() / SUN_RADIUS) / Math.log(1 / SUN_AU);
const draw = ({ direction, au }: { direction: THREE.Vector3; au: number }) =>
  direction.multiplyScalar(SUN_RADIUS * Math.pow(au / SUN_AU, CURVE)).add(SUN_POS);

/** Where Parker Solar Probe is on the date: its place in the scene, and its true distance from the Sun and speed. */
export function parkerPlace(date: Date) {
  const place = parkerOrbit(date);
  const { au, kmPerSecond } = place;
  return { position: draw(place), millionKm: (au * AU_KM) / 1e6, kmPerSecond };
}

/** One full lap as a thin line, brighter where the probe has just been. */
export function createParkerPath(date: Date) {
  const points: THREE.Vector3[] = [];
  const colours: number[] = [];
  const STEPS = 512;
  for (let k = 0; k <= STEPS; k++) {
    points.push(draw(parkerOrbit(date, (k / STEPS) * Math.PI * 2)));
    const fade = 0.16 + 0.6 * Math.pow(k / STEPS, 3);
    colours.push(fade, fade * 0.86, fade * 0.62);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  return {
    line,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
