import * as THREE from 'three';

/**
 * 장면 전체에 하나의 축척을 쓴다. 크기의 순서는 우주에서와 같고, 화면에 들어오도록 압축했다.
 *
 *                               실제                  장면
 * 태양 : 지구, 지름             109 : 1               17 : 1
 * 태양에서 지구까지             태양 반지름 215배     태양 반지름 5배
 * ACE(L1)에서 지구까지          전체 거리의 1%        전체 거리의 11%, 여전히 자기권 바깥
 * 자기권계면, 조용할 때         지구 반지름 10배      지구 반지름 5배 (지구 주변 거리는 절반으로 줄임)
 * 정지 궤도                     지구 반지름 6.6배     지구 반지름 3.3배 (절반)
 * 수오미 NPP 궤도               지구 반지름 1.13배    지구 반지름 1.13배
 * 우주선                        몇 미터               작은 점. 그래도 실제보다 훨씬 크게 그려야 보인다
 */
export const SUN_RADIUS = 12;
export const EARTH_RADIUS = 0.7;
/** 제주 지자기 관측소(한림읍 귀덕로 198-6, 우주환경센터)의 북위와 동경(도). */
export const JEJU = { lat: 33.43, lon: 126.3 };
/** 제주 위성사진(jeju.webp)이 덮는 범위(도). 한가운데가 섬의 중심이다. */
export const JEJU_PHOTO = { west: 125.95, south: 32.87, east: 127.15, north: 33.87 };
export const SUN_POS = new THREE.Vector3(-62, 0, 0);
export const EARTH_POS = new THREE.Vector3(0, 0, 0);
export const ACE_POS = new THREE.Vector3(-6.6, 0.4, 0.6);

/** 태양과 지구 그룹은 이 반지름으로 만든 뒤 장면 크기에 맞춰 줄이거나 늘린다. */
export const SUN_MODEL_RADIUS = 3.4;
export const EARTH_MODEL_RADIUS = 2.15;
export const SUN_SCALE = SUN_RADIUS / SUN_MODEL_RADIUS;
export const EARTH_SCALE = EARTH_RADIUS / EARTH_MODEL_RADIUS;

/** 지구 반지름 단위. */
export const MAGNETOPAUSE_NOSE = 5;
export const GEO_ORBIT = 3.3;
export const NPP_ORBIT = 1.13;

/** Kp 0..9에서 자기권계면이 밀려 들어오는 정도. 심한 폭풍 때는 정지 궤도 안쪽까지 들어온다. */
export function magnetopauseScale(kpNorm: number): number {
  return 1 - kpNorm * 0.42;
}
