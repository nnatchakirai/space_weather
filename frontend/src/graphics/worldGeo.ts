import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import type { GeoPermissibleObjects } from 'd3-geo';
import { createNoise2D } from 'simplex-noise';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import * as THREE from 'three';
import worldAtlas from 'world-atlas/countries-110m.json';

type WorldTopology = Topology<{
  countries: GeometryCollection;
  land: GeometryCollection;
}>;

const topology = worldAtlas as unknown as WorldTopology;

let cachedLand: GeoPermissibleObjects | null = null;
let cachedCountries: GeoPermissibleObjects | null = null;
let cachedGraticule: GeoPermissibleObjects | null = null;

export function getWorldGeoData() {
  if (!cachedLand) {
    cachedLand = feature(topology, topology.objects.land) as unknown as GeoPermissibleObjects;
  }
  if (!cachedCountries) {
    cachedCountries = feature(topology, topology.objects.countries) as unknown as GeoPermissibleObjects;
  }
  if (!cachedGraticule) {
    cachedGraticule = geoGraticule10() as unknown as GeoPermissibleObjects;
  }
  return {
    land: cachedLand,
    countries: cachedCountries,
    graticule: cachedGraticule,
  };
}

function fbm2D(noise2D: (x: number, y: number) => number, x: number, y: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface EarthTextureBundle {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution (2048x1024) Earth albedo, land-masked bump, and procedural
 * simplex-noise cloud textures offline from bundled Natural Earth TopoJSON (world-atlas).
 */
export function createHighResEarthTextures(): EarthTextureBundle {
  const width = 2048;
  const height = 1024;
  const { land, countries, graticule } = getWorldGeoData();

  const projection = geoEquirectangular().fitSize([width, height], { type: 'Sphere' });
  const noiseTerrain = createNoise2D(makeSeededRandom(42));
  const noiseCloud = createNoise2D(makeSeededRandom(1337));

  // --- 1. ALBEDO MAP ---
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aPath = geoPath(projection, aCtx);

  // Deep slate-navy ocean bathymetry gradient (Rim palette)
  const oceanGrad = aCtx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#16304a');
  oceanGrad.addColorStop(0.22, '#0d2c4f');
  oceanGrad.addColorStop(0.5, '#0a2a52');
  oceanGrad.addColorStop(0.78, '#0d2c4f');
  oceanGrad.addColorStop(1, '#1a3550');
  aCtx.fillStyle = oceanGrad;
  aCtx.fillRect(0, 0, width, height);

  // Subtle ocean graticule
  aCtx.beginPath();
  aPath(graticule);
  aCtx.strokeStyle = 'rgba(150, 190, 220, 0.04)';
  aCtx.lineWidth = 1;
  aCtx.stroke();

  // Real continents clipped with simplex-noise elevation shading (muted slate)
  aCtx.save();
  aCtx.beginPath();
  aPath(land);
  aCtx.clip();

  const landGrad = aCtx.createLinearGradient(0, 0, 0, height);
  landGrad.addColorStop(0, '#dfe6ea'); // Arctic ice
  landGrad.addColorStop(0.1, '#8e9a92'); // tundra
  landGrad.addColorStop(0.2, '#3f5a3a'); // boreal forest
  landGrad.addColorStop(0.33, '#7a6a4a'); // northern arid belt
  landGrad.addColorStop(0.5, '#2f5130'); // tropics
  landGrad.addColorStop(0.66, '#7d6b48'); // southern arid belt
  landGrad.addColorStop(0.82, '#4a5d45');
  landGrad.addColorStop(0.9, '#e6ecef'); // Antarctic ice
  landGrad.addColorStop(1, '#eef2f4');
  aCtx.fillStyle = landGrad;
  aCtx.fillRect(0, 0, width, height);

  // Terrain biome texture patches via simplex-noise
  const step = 12;
  for (let y = 0; y < height; y += step) {
    const latNorm = Math.abs(y / height - 0.5) * 2;
    if (latNorm > 0.82) continue;
    for (let x = 0; x < width; x += step) {
      const n = fbm2D(noiseTerrain, (x / width) * 10, (y / height) * 5, 3);
      if (n > 0.18) {
        aCtx.fillStyle = latNorm > 0.25 && latNorm < 0.42
          ? `rgba(176, 146, 98, ${(n * 0.35).toFixed(3)})` // arid belts
          : `rgba(70, 96, 62, ${(n * 0.3).toFixed(3)})`;
        aCtx.fillRect(x, y, step, step);
      } else if (n < -0.15) {
        aCtx.fillStyle = `rgba(14, 18, 22, ${(-n * 0.3).toFixed(3)})`;
        aCtx.fillRect(x, y, step, step);
      }
    }
  }
  aCtx.restore();

  // Crisp country borders & sky-blue coastlines
  aCtx.beginPath();
  aPath(countries);
  aCtx.strokeStyle = 'rgba(220, 230, 235, 0.07)';
  aCtx.lineWidth = 0.6;
  aCtx.stroke();

  aCtx.beginPath();
  aPath(land);
  aCtx.strokeStyle = 'rgba(190, 215, 230, 0.18)';
  aCtx.lineWidth = 1;
  aCtx.stroke();

  // Major East Asian & global night-light clusters (subtle golden emissive look)
  const cities: [number, number, number][] = [
    [126.98, 37.56, 8], // Seoul
    [126.53, 33.49, 6], // Jeju
    [139.69, 35.69, 9], // Tokyo
    [121.47, 31.23, 8], // Shanghai
    [116.41, 39.9, 8], // Beijing
    [-74.0, 40.71, 8], // NYC
    [-118.24, 34.05, 6], // LA
    [-0.12, 51.5, 7], // London
    [2.35, 48.85, 6], // Paris
  ];
  for (const [lon, lat, r] of cities) {
    const pt = projection([lon, lat]);
    if (!pt) continue;
    const isJeju = Math.abs(lon - 126.53) < 0.5 && Math.abs(lat - 33.49) < 0.5;
    const g = aCtx.createRadialGradient(pt[0], pt[1], 1, pt[0], pt[1], r * (isJeju ? 2.6 : 2.1));
    if (isJeju) {
      g.addColorStop(0, 'rgba(240, 140, 56, 1)');
      g.addColorStop(0.5, 'rgba(240, 140, 56, 0.45)');
      g.addColorStop(1, 'rgba(240, 140, 56, 0)');
    } else {
      g.addColorStop(0, 'rgba(235, 200, 130, 0.72)');
      g.addColorStop(0.45, 'rgba(218, 154, 76, 0.20)');
      g.addColorStop(1, 'rgba(218, 154, 76, 0)');
    }
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(pt[0], pt[1], r * 2.5, 0, Math.PI * 2);
    aCtx.fill();
  }

  // --- 2. BUMP MAP (Land mask + simplex relief) ---
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width / 2;
  bumpCanvas.height = height / 2;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bw = bumpCanvas.width;
  const bh = bumpCanvas.height;
  const bProj = geoEquirectangular().fitSize([bw, bh], { type: 'Sphere' });
  const bPath = geoPath(bProj, bCtx);

  bCtx.fillStyle = '#080808';
  bCtx.fillRect(0, 0, bw, bh);

  bCtx.save();
  bCtx.beginPath();
  bPath(land);
  bCtx.clip();
  bCtx.fillStyle = '#555555';
  bCtx.fillRect(0, 0, bw, bh);

  const bStep = 6;
  for (let y = 0; y < bh; y += bStep) {
    for (let x = 0; x < bw; x += bStep) {
      const elev = (fbm2D(noiseTerrain, (x / bw) * 14, (y / bh) * 7, 4) + 1) * 0.5;
      const shade = Math.floor(70 + elev * 165);
      bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      bCtx.fillRect(x, y, bStep, bStep);
    }
  }
  bCtx.restore();

  // --- 3. CLOUD LAYER MAP (seamless periodic simplex-noise) ---
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 1024;
  cloudCanvas.height = 512;
  const cCtx = cloudCanvas.getContext('2d')!;
  const cw = cloudCanvas.width;
  const ch = cloudCanvas.height;
  const imgData = cCtx.createImageData(cw, ch);
  const data = imgData.data;

  for (let y = 0; y < ch; y++) {
    const v = y / ch;
    const lat = (v - 0.5) * Math.PI;
    const cosLat = Math.cos(lat);
    for (let x = 0; x < cw; x++) {
      const u = x / cw;
      const lon = u * Math.PI * 2;
      // Seamless cylindrical wrapping via circle sampling
      const nx = Math.cos(lon) * 2.2 * (0.45 + cosLat * 0.8);
      const ny = Math.sin(lon) * 2.2 * (0.45 + cosLat * 0.8) + v * 3.8;
      const n = fbm2D(noiseCloud, nx, ny, 4);
      const alpha = Math.max(0, Math.min(1, (n - 0.14) * 2.15));
      const idx = (y * cw + x) * 4;
      data[idx] = 232;
      data[idx + 1] = 244;
      data[idx + 2] = 255;
      data[idx + 3] = Math.floor(alpha * 135);
    }
  }
  cCtx.putImageData(imgData, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.wrapS = THREE.RepeatWrapping;

  return {
    albedoMap,
    bumpMap,
    cloudMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
      cloudMap.dispose();
    },
  };
}
