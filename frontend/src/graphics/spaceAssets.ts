import * as THREE from 'three';

/** Real imagery and models served from public/space. Sources and licences: public/space/CREDITS.md. */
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
  /** Shown until the image arrives, and for good if it cannot be loaded. */
  flat: [number, number, number];
  /** Colour imagery is sRGB; masks and normals are plain data. */
  srgb?: boolean;
}

/** Binds a flat colour to each uniform now and swaps the real image in when it has loaded. */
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
