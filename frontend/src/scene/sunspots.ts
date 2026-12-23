import * as THREE from 'three';
import type { Sunspot } from '../types/spaceWeather';

/** One drawn spot: unit direction in the Sun's frame in xyz, angular radius in w. */
export interface SpotGroup {
  leader: THREE.Vector4;
  members: THREE.Vector4[];
}

/**
 * Angular radius of a region's largest spot. KASA gives the area change as "증가(150→320)" in millionths of a
 * hemisphere. The true size would be a speck at this scale, so it is drawn several times larger, in proportion.
 */
function leaderRadius(sizeChange: string): number {
  const nums = sizeChange.match(/\d+(?:\.\d+)?/g);
  const area = nums ? Number(nums[nums.length - 1]) : 100;
  const r = 0.055 + Math.sqrt(Math.max(area, 0)) * 0.0032;
  return Math.min(0.125, Math.max(0.06, r));
}

function direction(lat: number, lon: number): THREE.Vector3 {
  return new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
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
  return { leader, members: [leader, at(r * 2.25, 0, r * 0.6), at(r * 1.45, 0.75, r * 0.28)] };
}
