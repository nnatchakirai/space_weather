import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EARTH_RADIUS } from './scale';

/** Model units (a reindeer is about one long) to scene units. Far larger than life, or he would not be seen. */
const SCALE = 0.1;
const RING = (EARTH_RADIUS * 1.36) / SCALE;
const LAP_SECONDS = 40;

/** 15 November to the end of February, by the Korean calendar. */
function isHolidaySeason(now: Date): boolean {
  const korea = new Date(now.getTime() + 9 * 3600000);
  const month = korea.getUTCMonth() + 1;
  return month === 12 || month <= 2 || (month === 11 && korea.getUTCDate() >= 15);
}

type Vec = [number, number, number];

/** One coloured piece of a model, ready to be merged with the others. */
function part(geo: THREE.BufferGeometry, color: number, at: Vec, turn: Vec = [0, 0, 0], size: Vec = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...size)
    )
  );
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return g;
}

function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10);
const rod = (top: number, bottom: number, length: number) => new THREE.CylinderGeometry(top, bottom, length, 7);

const FUR = 0x8a5a34;
const CREAM = 0xd9c3a0;
const ANTLER = 0xcbb083;
const RED = 0xb3161b;
const WHITE = 0xf2efe8;
const GOLD = 0xd9a441;

// every model faces +x and stands on y = 0
function reindeerBody() {
  const parts = [
    part(new THREE.CapsuleGeometry(0.17, 0.42, 5, 12), FUR, [0, 0.62, 0], [0, 0, Math.PI / 2]),
    part(rod(0.08, 0.13, 0.42), FUR, [0.36, 0.85, 0], [0, 0, -0.6]),
    part(ball(0.12), FUR, [0.53, 1.04, 0], [0, 0, -0.35], [1.45, 0.9, 0.85]),
    part(ball(0.07), CREAM, [-0.4, 0.7, 0]),
    part(new THREE.TorusGeometry(0.13, 0.03, 6, 14), RED, [0.32, 0.8, 0], [Math.PI / 2, 0.95, 0]),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      part(rod(0.018, 0.026, 0.42), ANTLER, [0.4, 1.3, side * 0.11], [side * 0.42, 0, 0.3]),
      part(rod(0.013, 0.018, 0.22), ANTLER, [0.44, 1.35, side * 0.14], [side * 0.3, 0, -0.8]),
      part(rod(0.012, 0.018, 0.2), ANTLER, [0.28, 1.47, side * 0.2], [side * 0.3, 0, 1.0])
    );
  }
  return merge(parts);
}

/** A pair of legs hanging from the origin, so that it can swing. */
function legs() {
  return merge(
    [-1, 1].flatMap((side) => [
      part(rod(0.05, 0.03, 0.52), FUR, [0, -0.26, side * 0.09]),
      part(rod(0.035, 0.04, 0.07), 0x2b1c12, [0, -0.54, side * 0.09]),
    ])
  );
}

function sleighAndSanta() {
  const side = new THREE.Shape();
  side.moveTo(-0.75, 0.28);
  side.lineTo(0.45, 0.28);
  side.quadraticCurveTo(0.8, 0.34, 0.82, 0.8);
  side.quadraticCurveTo(0.6, 0.62, 0.35, 0.6);
  side.lineTo(-0.25, 0.6);
  side.quadraticCurveTo(-0.6, 0.7, -0.85, 1.12);
  side.quadraticCurveTo(-0.95, 0.6, -0.75, 0.28);
  const body = new THREE.ExtrudeGeometry(side, { depth: 0.62, bevelEnabled: false, curveSegments: 8 });
  const parts = [part(body, RED, [0, 0, -0.31])];
  for (const z of [-0.27, 0.27]) {
    const runner = new THREE.CatmullRomCurve3(
      [[-0.95, 0.08], [-0.2, 0.05], [0.7, 0.06], [1.02, 0.2], [1.0, 0.45], [0.86, 0.46]].map(
        ([x, y]) => new THREE.Vector3(x, y, z)
      )
    );
    parts.push(
      part(new THREE.TubeGeometry(runner, 28, 0.03, 6), GOLD, [0, 0, 0]),
      part(rod(0.022, 0.022, 0.26), GOLD, [-0.5, 0.18, z]),
      part(rod(0.022, 0.022, 0.26), GOLD, [0.4, 0.18, z])
    );
  }
  parts.push(
    // the sack behind him
    part(ball(0.34), 0x6b4a2b, [-0.45, 0.92, 0], [0, 0, 0.2], [1, 1.1, 0.85]),
    part(ball(0.12), 0x6b4a2b, [-0.5, 1.3, 0]),
    part(ball(0.27), RED, [0.1, 0.86, 0], [0, 0, 0], [1, 1.2, 1]),
    part(new THREE.TorusGeometry(0.255, 0.035, 6, 18), 0x1c1613, [0.1, 0.82, 0], [Math.PI / 2, 0, 0]),
    part(ball(0.15), 0xe0ab88, [0.13, 1.27, 0]),
    part(ball(0.14), WHITE, [0.2, 1.17, 0], [0, 0, 0], [0.95, 1.1, 1]),
    part(new THREE.TorusGeometry(0.135, 0.04, 6, 16), WHITE, [0.11, 1.36, 0], [Math.PI / 2, 0.15, 0]),
    part(new THREE.ConeGeometry(0.135, 0.36, 14), RED, [0.04, 1.52, 0], [0, 0, 0.45]),
    part(ball(0.055), WHITE, [-0.05, 1.69, 0])
  );
  for (const z of [-1, 1]) {
    parts.push(
      part(rod(0.065, 0.075, 0.36), RED, [0.3, 0.98, z * 0.2], [0, 0, 1.25]),
      part(ball(0.065), WHITE, [0.48, 1.03, z * 0.2])
    );
  }
  return merge(parts);
}

/** How far ahead of the sleigh each row runs, and where its reindeer stand across it. Rudolph leads alone. */
const TEAM: { ahead: number; across: number }[] = [
  { ahead: 1.75, across: -0.3 },
  { ahead: 1.75, across: 0.3 },
  { ahead: 3.05, across: -0.3 },
  { ahead: 3.05, across: 0.3 },
  { ahead: 4.35, across: 0 },
];

/** A seasonal surprise: Santa circles the Earth through the winter. He is not announced and does not react to the pointer. */
export function createSanta() {
  const group = new THREE.Group();
  group.visible = false;
  // a slightly tilted ring: he climbs on one side of the globe and comes down on the other, always upright
  group.rotation.set(0.14, 0, 0.1);
  const team = new THREE.Group();
  group.add(team);

  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  // a little light of his own, so he does not vanish over the night side
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.38;'
    );
  };
  const noseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.22, 0.14) });
  const reinMat = new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.7 });
  const bodyGeo = reindeerBody();
  const legGeo = legs();
  const sleighGeo = sleighAndSanta();
  const noseGeo = ball(0.06);
  const reinGeos: THREE.BufferGeometry[] = [];

  const seats: THREE.Group[] = [];
  /** Puts something on the ring, facing the way it flies. */
  const place = (ahead: number, across: number) => {
    const arm = new THREE.Group();
    arm.rotation.y = ahead / RING;
    const seat = new THREE.Group();
    seat.position.x = RING + across;
    seat.rotation.y = Math.PI / 2;
    arm.add(seat);
    team.add(arm);
    seats.push(seat);
    return seat;
  };

  place(0, 0).add(new THREE.Mesh(sleighGeo, paint));
  const runners = TEAM.map(({ ahead, across }, i) => {
    const seat = place(ahead, across);
    const deer = new THREE.Group();
    const front = new THREE.Mesh(legGeo, paint);
    front.position.set(0.24, 0.56, 0);
    const back = new THREE.Mesh(legGeo, paint);
    back.position.set(-0.24, 0.56, 0);
    deer.add(new THREE.Mesh(bodyGeo, paint), front, back);
    if (i === TEAM.length - 1) {
      const nose = new THREE.Mesh(noseGeo, noseMat);
      nose.position.set(0.72, 1.0, 0);
      deer.add(nose);
    }
    seat.add(deer);
    return { deer, front, back, phase: i * 1.1 };
  });

  for (const side of [-1, 1]) {
    const points: THREE.Vector3[] = [];
    for (let s = 0.48; s <= 4.65; s += 0.139) {
      const r = RING + side * (s < 3.3 ? 0.2 : 0.2 - (s - 3.3) * 0.06);
      const y = THREE.MathUtils.lerp(1.03, 0.82, Math.min(1, (s - 0.48) / 1.2));
      points.push(new THREE.Vector3(Math.cos(s / RING) * r, y, -Math.sin(s / RING) * r));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    reinGeos.push(geo);
    team.add(new THREE.Line(geo, reinMat));
  }

  let time = 0;
  return {
    group,
    /** `distance` is how far the camera is from the Earth. */
    update(dt: number, distance: number) {
      // gone from afar, where he would be a speck, and right up close, where he would fill the screen
      const size = isHolidaySeason(new Date())
        ? THREE.MathUtils.smoothstep(distance, 1.9, 2.4) * (1 - THREE.MathUtils.smoothstep(distance, 5.8, 6.8))
        : 0;
      group.visible = size > 0.01;
      if (!group.visible) return;
      time += dt;
      team.scale.setScalar(SCALE);
      for (const seat of seats) seat.scale.setScalar(size);
      reinMat.opacity = 0.7 * size;
      team.rotation.y = (time / LAP_SECONDS) * Math.PI * 2;
      team.position.y = 0.12 + Math.sin(time * 0.9) * 0.012;
      for (const { deer, front, back, phase } of runners) {
        const stride = time * 7 + phase;
        deer.position.y = Math.sin(stride) * 0.05;
        deer.rotation.z = Math.cos(stride) * 0.05;
        front.rotation.z = 0.35 + Math.sin(stride) * 0.6;
        back.rotation.z = -0.35 + Math.sin(stride + 2.4) * 0.6;
      }
    },
    dispose() {
      [bodyGeo, legGeo, sleighGeo, noseGeo, ...reinGeos].forEach((g) => g.dispose());
      [paint, noseMat, reinMat].forEach((m) => m.dispose());
    },
  };
}
