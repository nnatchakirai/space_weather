import * as THREE from 'three';
import type { Sunspot } from '../types/spaceWeather';

/** One drawn spot: unit direction in the Sun's frame in xyz, angular radius in w. */
export interface SpotGroup {
  leader: THREE.Vector4;
  members: THREE.Vector4[];
}

/**
 * Angular radius of a region's largest spot. KASA gives the area change as "증가(150→320)" in millionths of a
 * hemisphere. The true size would be a speck at this scale, so it is drawn several times larger, and the range is
 * narrowed so a quiet day's spot can be found and a storm's do not swallow the disc.
 */
function leaderRadius(sizeChange: string): number {
  const nums = sizeChange.match(/\d+(?:\.\d+)?/g);
  const area = nums ? Number(nums[nums.length - 1]) : 100;
  const r = 0.061 + Math.sqrt(Math.max(area, 0)) * 0.0016;
  return Math.min(0.1, r);
}

function direction(lat: number, lon: number): THREE.Vector3 {
  return new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
}

/** A steady 0..1 value for a region, so each group has its own build and keeps it from one update to the next. */
function trait(spot: Sunspot, salt: number): number {
  const s = Math.sin((Number(String(spot.number).replace(/\D/g, '')) || 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * An active region is a group, not a single dot: a large leading spot on the west side, a smaller one trailing
 * to the east, and a pore between them. Joy's law tilts the pair so the leader sits closer to the equator.
 * The leader stays exactly at the position KASA reports. Longitude is positive toward the east.
 */
export function drawnSpots(spot: Sunspot): SpotGroup {
  const lat = THREE.MathUtils.degToRad(spot.latDeg);
  const lon = THREE.MathUtils.degToRad(spot.lonDeg);
  const r = leaderRadius(spot.sizeChange);
  const tilt = Math.asin(0.48 * Math.sin(Math.abs(lat)) + 0.03);
  const poleward = lat < 0 ? -1 : 1;
  const at = (distance: number, turn: number, radius: number) => {
    const dLat = Math.sin(tilt + turn) * distance * poleward;
    const dLon = (Math.cos(tilt + turn) * distance) / Math.cos(lat);
    const d = direction(lat + dLat, lon + dLon);
    return new THREE.Vector4(d.x, d.y, d.z, radius);
  };
  const leader = at(0, 0, r);
  const follower = at(r * (2 + trait(spot, 1) * 0.9), (trait(spot, 2) - 0.5) * 0.3, r * (0.42 + trait(spot, 3) * 0.3));
  const side = trait(spot, 4) < 0.5 ? -1 : 1;
  const pore = at(r * (1.35 + trait(spot, 5) * 0.4), side * (0.55 + trait(spot, 6) * 0.4), r * (0.18 + trait(spot, 7) * 0.12));
  return { leader, members: [leader, follower, pore] };
}
