import * as THREE from 'three';
import type { Sunspot } from '../types/spaceWeather';

/** 그려지는 흑점 하나. xyz는 태양 좌표계의 단위 방향, w는 각반지름이다. */
export interface SpotGroup {
  leader: THREE.Vector4;
  members: THREE.Vector4[];
}

/**
 * 활동 영역에서 가장 큰 흑점의 각반지름. KASA는 면적 변화를 "증가(150→320)"처럼 태양 반구의 백만분의 일 단위로
 * 알려 준다. 실제 크기로는 이 축척에서 점에 불과하므로 몇 배 크게 그리고, 크기 차이를 줄여서
 * 조용한 날의 흑점도 찾을 수 있고 폭풍 때의 흑점이 원반을 뒤덮지도 않게 한다.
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

/** 활동 영역마다 정해진 0..1 값. 흑점 무리마다 생김새가 다르고, 자료를 갱신해도 그대로 유지된다. */
function trait(spot: Sunspot, salt: number): number {
  const s = Math.sin((Number(String(spot.number).replace(/\D/g, '')) || 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * 활동 영역은 점 하나가 아니라 무리다. 서쪽에 큰 선행 흑점, 동쪽에 뒤따르는 작은 흑점,
 * 그 사이에 아주 작은 흑점이 있다. 조이의 법칙에 따라 선행 흑점이 적도에 더 가깝도록 기울인다.
 * 선행 흑점은 KASA가 보고한 위치에 정확히 놓는다. 경도는 동쪽이 양수다.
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
