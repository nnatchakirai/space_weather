import * as THREE from 'three';

/** public/space에서 불러오는 실제 사진과 모델. 출처와 라이선스: public/space/CREDITS.md. */
export const SPACE_ASSETS = '/space/';

function flatTexture([r, g, b]: [number, number, number], srgb: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface MapSpec {
  uniforms: THREE.IUniform[];
  file: string;
  /** 이미지가 도착할 때까지 보이는 색. 불러오지 못하면 계속 이 색으로 남는다. */
  flat: [number, number, number];
  /** 색 이미지는 sRGB이고, 마스크와 노멀은 일반 데이터다. */
  srgb?: boolean;
}

/** 우선 각 유니폼에 단색을 넣고, 실제 이미지를 다 불러오면 바꿔 넣는다. */
export function loadSpaceMaps(specs: MapSpec[], anisotropy: number): { dispose: () => void } {
  const loader = new THREE.TextureLoader();
  const owned: THREE.Texture[] = [];
  let disposed = false;

  for (const { uniforms, file, flat, srgb = false } of specs) {
    const stand = flatTexture(flat, srgb);
    owned.push(stand);
    uniforms.forEach((u) => (u.value = stand));
    loader.load(
      SPACE_ASSETS + file,
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.anisotropy = anisotropy;
        owned.push(tex);
        uniforms.forEach((u) => (u.value = tex));
      },
      undefined,
      () => console.warn(`[scene] ${file} could not be loaded, keeping the flat colour`)
    );
  }

  return {
    dispose: () => {
      disposed = true;
      owned.forEach((t) => t.dispose());
    },
  };
}
