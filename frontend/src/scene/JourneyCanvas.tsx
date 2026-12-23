import { useEffect, useRef } from 'react';
import { geoDistance, geoOrthographic, geoPath } from 'd3-geo';
import { createNoise3D } from 'simplex-noise';
import { getWorldGeoData } from '../graphics/worldGeo';
import * as THREE from 'three';
import type { Lang, SpaceWeatherSnapshot, Sunspot } from '../types/spaceWeather';
import { earthPole, sunOrientation } from './astronomy';
import { drawnSpots } from './sunspots';

export interface HoveredSpot {
  spot: Sunspot;
  x: number;
  y: number;
}

interface JourneyCanvasProps {
  snapshot: SpaceWeatherSnapshot;
  scrollProgress: number;
  lang: Lang;
  onHoverSpot: (hovered: HoveredSpot | null) => void;
}

interface Star {
  x: number;
  y: number;
  size: number;
  depth: number;
  phase: number;
}

interface Particle {
  t: number;
  yOffset: number;
  displaceX: number;
  displaceY: number;
  speedMul: number;
  size: number;
  alpha: number;
  phase: number;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

const JEJU_LONLAT: [number, number] = [126.53, 33.49];

export function JourneyCanvas({ snapshot, scrollProgress, onHoverSpot }: JourneyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  const progressRef = useRef(scrollProgress);
  const smoothProgressRef = useRef(scrollProgress);
  const mouseRef = useRef({ x: -1000, y: -1000, nx: 0, ny: 0, active: false });
  const hoverCallbackRef = useRef(onHoverSpot);

  snapshotRef.current = snapshot;
  progressRef.current = scrollProgress;
  hoverCallbackRef.current = onHoverSpot;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const noise3D = createNoise3D();
    const { land, graticule } = getWorldGeoData();
    const globeProjection = geoOrthographic().clipAngle(90);
    const today = new Date();
    const sunTurn = sunOrientation(today);
    // how far the Earth's axis leans on screen, clockwise, with the Sun on the left
    const pole = earthPole(today);
    const axisLean = Math.atan2(pole.x, pole.y);
    const globePath = geoPath(globeProjection, ctx);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const stars: Star[] = Array.from({ length: 240 }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: Math.random() * 1.65 + 0.35,
      depth: Math.random() * 0.8 + 0.2,
      phase: Math.random() * Math.PI * 2,
    }));

    const particles: Particle[] = Array.from({ length: 360 }, () => ({
      t: Math.random(),
      yOffset: (Math.random() - 0.5) * 2,
      displaceX: 0,
      displaceY: 0,
      speedMul: 0.65 + Math.random() * 0.9,
      size: 1.0 + Math.random() * 2.2,
      alpha: 0.28 + Math.random() * 0.68,
      phase: Math.random() * Math.PI * 2,
    }));

    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current = {
        x: e.clientX,
        y: e.clientY,
        nx: (e.clientX / Math.max(1, width)) * 2 - 1,
        ny: (e.clientY / Math.max(1, height)) * 2 - 1,
        active: true,
      };
    };
    const onMouseLeave = () => {
      mouseRef.current.active = false;
      hoverCallbackRef.current(null);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastHoveredId: string | null = null;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      const dt = reducedMotion ? rawDt * 0.08 : rawDt;
      lastTime = now;
      elapsed += dt;

      smoothProgressRef.current = lerp(smoothProgressRef.current, progressRef.current, 0.09);
      const p = smoothProgressRef.current;
      const snap = snapshotRef.current;
      const isStorm = snap.mode === 'STORM' || snap.overallLevel === 'SEVERE';

      const kpNorm = clamp01(snap.geomagnetic.kpCurrent / 9);
      const speedNorm = clamp01((snap.solarWind.bulkSpeed - 250) / 700);
      const densityNorm = clamp01(snap.solarWind.protonDensity / 50);
      const mouse = mouseRef.current;

      // the same near-black sky as the 3D scene
      const bgGrad = ctx.createRadialGradient(
        width * lerp(0.28, 0.52, p),
        height * 0.5,
        40,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.92
      );
      if (isStorm) {
        bgGrad.addColorStop(0, '#170b0d');
        bgGrad.addColorStop(0.5, '#0d0709');
        bgGrad.addColorStop(1, '#060407');
      } else {
        bgGrad.addColorStop(0, '#0a0c12');
        bgGrad.addColorStop(0.5, '#06080d');
        bgGrad.addColorStop(1, '#04060b');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Stars with parallax
      for (const s of stars) {
        const px = ((s.x * width - mouse.nx * s.depth * 24) + width) % width;
        const py = ((s.y * height - mouse.ny * s.depth * 18 - p * s.depth * 120) + height) % height;
        const twinkle = 0.45 + 0.55 * Math.sin(elapsed * (1.2 + s.depth) + s.phase);
        ctx.fillStyle = `rgba(235, 228, 218, ${(twinkle * (0.28 + s.depth * 0.42)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scroll-driven body transforms
      const wSun = smoothstep(0.08, 0.25, p) * (1 - smoothstep(0.36, 0.5, p));
      const wWind = smoothstep(0.34, 0.48, p) * (1 - smoothstep(0.58, 0.7, p));
      const wEarth = smoothstep(0.56, 0.7, p) * (1 - smoothstep(0.8, 0.92, p));
      const wImpact = smoothstep(0.78, 0.92, p);

      // on the opening screen both bodies sit in the upper half, clear of the headline
      const lineY = height * lerp(0.28, 0.52, smoothstep(0.03, 0.2, p));
      let sunX = width * 0.21;
      let sunY = lineY;
      let sunR = Math.min(width, height) * 0.16;

      let earthX = width * 0.8;
      let earthY = lineY;
      let earthR = Math.min(width, height) * 0.095;

      sunX = lerp(sunX, width * 0.3, wSun);
      sunR = lerp(sunR, Math.min(width, height) * 0.34, wSun);
      earthX = lerp(earthX, width * 1.2, wSun);

      sunX = lerp(sunX, width * -0.04, wWind);
      sunR = lerp(sunR, Math.min(width, height) * 0.26, wWind);
      earthX = lerp(earthX, width * 1.02, wWind);
      earthR = lerp(earthR, Math.min(width, height) * 0.13, wWind);

      sunX = lerp(sunX, -width * 0.42, wEarth);
      earthX = lerp(earthX, width * 0.32, wEarth);
      earthR = lerp(earthR, Math.min(width, height) * 0.2, wEarth);

      sunX = lerp(sunX, -width * 0.45, wImpact);
      earthX = lerp(earthX, width * 0.5, wImpact);
      earthY = lerp(earthY, height * 1.32, wImpact);
      earthR = lerp(earthR, Math.min(width, height) * 0.36, wImpact);

      sunX -= mouse.nx * 14;
      sunY -= mouse.ny * 10;
      earthX -= mouse.nx * 18;
      earthY -= mouse.ny * 12;

      // --- 1. SIMPLEX CURL-NOISE SOLAR WIND PARTICLES ---
      const activeCount = Math.floor(lerp(150, particles.length, Math.max(densityNorm, wWind * 0.92)));
      const windColor = isStorm
        ? { r: 238, g: 102, b: 68 }
        : speedNorm > 0.45
          ? { r: 240, g: 176, b: 92 }
          : { r: 122, g: 184, b: 238 };

      const windStartX = sunX + sunR * 0.68;
      const windEndX = earthX - earthR * 0.35;
      const corridorHalfH = lerp(height * 0.26, height * 0.42, wWind);

      for (let i = 0; i < activeCount; i++) {
        const pt = particles[i];
        const baseSpeed = lerp(0.09, 0.39, speedNorm) * pt.speedMul * (1 + wWind * 0.42);
        pt.t += dt * baseSpeed;
        if (pt.t > 1) {
          pt.t -= 1;
          pt.yOffset = (Math.random() - 0.5) * 2;
          pt.displaceX = 0;
          pt.displaceY = 0;
        }

        const baseX = lerp(windStartX, Math.max(windStartX + 300, windEndX + 260), pt.t);
        const spread = lerp(0.48, 1.38, pt.t);
        const rawY = lerp(sunY, earthY, pt.t) + pt.yOffset * corridorHalfH * spread;

        // 3D Simplex curl-noise turbulence
        const nFreq = 0.0032;
        const nTime = elapsed * (0.28 + speedNorm * 0.45);
        const curlY = noise3D(baseX * nFreq, rawY * nFreq, nTime + pt.phase * 0.15) * lerp(20, 58, Math.max(kpNorm, wWind * 0.55));
        const curlX = noise3D(baseX * nFreq + 11.4, rawY * nFreq - 5.2, nTime) * 18;
        const baseY = rawY + curlY;

        // Cursor magnetic probe deflection
        let hitGlow = 0;
        if (mouse.active) {
          const dx = baseX + curlX + pt.displaceX - mouse.x;
          const dy = baseY + pt.displaceY - mouse.y;
          const dist = Math.hypot(dx, dy);
          const radius = 155;
          if (dist < radius && dist > 1) {
            const force = (1 - dist / radius) * 30;
            pt.displaceX += (dx / dist) * force * 0.28;
            pt.displaceY += (dy / dist) * force * 0.28;
            hitGlow = 1 - dist / radius;
          }
        }
        pt.displaceX *= 0.91;
        pt.displaceY *= 0.91;

        const px = baseX + curlX + pt.displaceX;
        let py = baseY + pt.displaceY;

        // Deflect around Earth magnetosphere bow shock
        const edx = px - earthX;
        const edy = py - earthY;
        const shieldR = earthR * lerp(2.15, 1.48, kpNorm);
        const eDist = Math.hypot(edx, edy);
        if (eDist < shieldR && edx < earthR * 0.85) {
          const push = (1 - eDist / shieldR) * shieldR * 0.48;
          py += (edy >= 0 ? 1 : -1) * push;
        }

        if (px < -50 || px > width + 50 || py < -50 || py > height + 50) continue;

        const streakLen = lerp(10, 46, speedNorm) * (1 + hitGlow * 0.65 + wWind * 0.45);
        const alpha = pt.alpha * lerp(0.28, 0.86, Math.max(wWind, hitGlow, isStorm ? 0.65 : 0.2));
        const grad = ctx.createLinearGradient(px - streakLen, py - curlY * 0.08, px, py);
        grad.addColorStop(0, `rgba(${windColor.r}, ${windColor.g}, ${windColor.b}, 0)`);
        grad.addColorStop(
          1,
          `rgba(${Math.min(255, windColor.r + hitGlow * 90)}, ${Math.min(255, windColor.g + hitGlow * 90)}, ${Math.min(255, windColor.b + hitGlow * 65)}, ${alpha.toFixed(3)})`
        );
        ctx.strokeStyle = grad;
        ctx.lineWidth = pt.size * (isStorm ? 1.25 : 1);
        ctx.beginPath();
        ctx.moveTo(px - streakLen, py - curlY * 0.08);
        ctx.lineTo(px, py);
        ctx.stroke();
      }

      // --- 2. SUN WITH SIMPLEX-NOISE CORONA FILAMENTS ---
      if (sunX + sunR * 2.3 > 0) {
        const coronaR = sunR * (isStorm ? 2.1 : 1.75);
        const corona = ctx.createRadialGradient(sunX, sunY, sunR * 0.72, sunX, sunY, coronaR);
        if (isStorm) {
          corona.addColorStop(0, 'rgba(246, 174, 112, 0.85)');
          corona.addColorStop(0.28, 'rgba(238, 102, 68, 0.45)');
          corona.addColorStop(0.65, 'rgba(156, 48, 28, 0.12)');
          corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        } else {
          corona.addColorStop(0, 'rgba(248, 206, 146, 0.78)');
          corona.addColorStop(0.26, 'rgba(240, 140, 56, 0.36)');
          corona.addColorStop(0.65, 'rgba(184, 86, 30, 0.08)');
          corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        }
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(sunX, sunY, coronaR, 0, Math.PI * 2);
        ctx.fill();

        // Simplex-noise undulating plasma corona ring
        ctx.save();
        ctx.translate(sunX, sunY);
        const steps = 96;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const ang = (i / steps) * Math.PI * 2;
          const n = noise3D(Math.cos(ang) * 2.2, Math.sin(ang) * 2.2, elapsed * (isStorm ? 0.85 : 0.35));
          const rad = sunR * (1.03 + Math.abs(n) * (isStorm ? 0.22 : 0.1));
          const x = Math.cos(ang) * rad;
          const y = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = isStorm ? 'rgba(238, 102, 68, 0.42)' : 'rgba(240, 176, 92, 0.30)';
        ctx.lineWidth = isStorm ? 3 : 1.8;
        ctx.stroke();

        // Flare prominence arcs
        const arcCount = isStorm ? 8 : 4;
        for (let i = 0; i < arcCount; i++) {
          const ang = (i / arcCount) * Math.PI * 2 + elapsed * (isStorm ? 0.14 : 0.05);
          const n = noise3D(i * 1.3, 0.5, elapsed * 0.6);
          const pulse = 1 + n * (isStorm ? 0.22 : 0.1);
          ctx.strokeStyle = isStorm ? 'rgba(238, 102, 68, 0.60)' : 'rgba(240, 152, 72, 0.36)';
          ctx.lineWidth = isStorm ? 2.0 : 1.3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang - 0.18) * sunR * 0.96, Math.sin(ang - 0.18) * sunR * 0.96);
          ctx.quadraticCurveTo(
            Math.cos(ang) * sunR * (isStorm ? 1.4 : 1.22) * pulse,
            Math.sin(ang) * sunR * (isStorm ? 1.4 : 1.22) * pulse,
            Math.cos(ang + 0.18) * sunR * 0.96,
            Math.sin(ang + 0.18) * sunR * 0.96
          );
          ctx.stroke();
        }
        ctx.restore();

        // Sun sphere body
        const sunBody = ctx.createRadialGradient(
          sunX - sunR * 0.28,
          sunY - sunR * 0.22,
          sunR * 0.08,
          sunX,
          sunY,
          sunR
        );
        sunBody.addColorStop(0, '#fae9c8');
        sunBody.addColorStop(0.38, isStorm ? '#f08c38' : '#e8b366');
        sunBody.addColorStop(0.76, isStorm ? '#c84226' : '#c65e1f');
        sunBody.addColorStop(1, isStorm ? '#5c1810' : '#5e230d');
        ctx.fillStyle = sunBody;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        ctx.fill();

        // Hoverable sunspots from the KASA report, on the disc as seen from the Earth: north up, west to the right
        let foundHover: HoveredSpot | null = null;
        for (const spot of snap.sunspots) {
          const { leader, members } = drawnSpots(spot);
          for (const m of members) {
            const p = new THREE.Vector3(m.x, m.y, m.z).applyQuaternion(sunTurn);
            if (p.x <= 0.05) continue;
            // a round spot is squeezed toward the limb as the surface turns away
            const [mx, my, r] = [sunX - p.z * sunR, sunY - p.y * sunR, m.w * sunR];
            const toward = Math.atan2(-p.y, -p.z);
            ctx.fillStyle = 'rgba(92, 40, 14, 0.82)';
            ctx.beginPath();
            ctx.ellipse(mx, my, r * p.x, r, toward, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(20, 8, 4, 0.95)';
            ctx.beginPath();
            ctx.ellipse(mx, my, r * 0.48 * p.x, r * 0.48, toward, 0, Math.PI * 2);
            ctx.fill();
          }
          const at = new THREE.Vector3(leader.x, leader.y, leader.z).applyQuaternion(sunTurn);
          const sx = sunX - at.z * sunR;
          const sy = sunY - at.y * sunR;

          const boxSize = leader.w * sunR * 1.25 + 3 + Math.sin(elapsed * 3.0 + Number(spot.number)) * 1.5;

          ctx.strokeStyle = isStorm ? '#ee6644' : '#f08c38';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(sx - boxSize, sy - boxSize, boxSize * 2, boxSize * 2);

          if (mouse.active && Math.hypot(mouse.x - sx, mouse.y - sy) < Math.max(20, boxSize + 10)) {
            foundHover = { spot, x: sx, y: sy };
          }
        }

        const hoverId = foundHover ? foundHover.spot.number : null;
        if (hoverId !== lastHoveredId || foundHover) {
          lastHoveredId = hoverId;
          hoverCallbackRef.current(foundHover);
        }
      } else if (lastHoveredId !== null) {
        lastHoveredId = null;
        hoverCallbackRef.current(null);
      }

      // --- 3. EARTH (d3-geo REAL ORTHOGRAPHIC GLOBE) & MAGNETOSPHERE ---
      if (earthX - earthR * 2.4 < width) {
        const shieldCompression = lerp(2.15, 1.48, kpNorm);
        const auroraColor = isStorm
          ? 'rgba(238, 102, 68, 0.72)'
          : kpNorm > 0.45
            ? 'rgba(240, 176, 92, 0.62)'
            : 'rgba(122, 184, 238, 0.68)';

        // Magnetosphere bow shock & dipole loops
        ctx.save();
        ctx.translate(earthX, earthY);
        const flexY = mouse.active ? mouse.ny * 18 : 0;

        for (let l = 1; l <= 4; l++) {
          const factor = 1 + l * (isStorm ? 0.24 : 0.3);
          const rxFront = earthR * shieldCompression * (0.58 + l * 0.14);
          const wobble = noise3D(l * 0.9, 0.2, elapsed * (isStorm ? 1.1 : 0.45)) * (isStorm ? 10 : 3);
          const ry = earthR * factor + wobble;

          ctx.strokeStyle = isStorm
            ? `rgba(238, 102, 68, ${(0.48 - l * 0.08).toFixed(2)})`
            : `rgba(122, 184, 238, ${(0.42 - l * 0.07).toFixed(2)})`;
          ctx.lineWidth = l === 1 ? 1.5 : 1.0;

          ctx.beginPath();
          ctx.ellipse(-rxFront * 0.16, flexY * 0.25, rxFront, ry, 0, Math.PI * 0.52, Math.PI * 1.48);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(0, -ry);
          ctx.quadraticCurveTo(earthR * (1.9 + l * 0.45), -ry * 0.9 + flexY, earthR * (3.1 + l * 0.7), -ry * 0.45 + flexY);
          ctx.moveTo(0, ry);
          ctx.quadraticCurveTo(earthR * (1.9 + l * 0.45), ry * 0.9 + flexY, earthR * (3.1 + l * 0.7), ry * 0.45 + flexY);
          ctx.stroke();
        }
        ctx.restore();

        // Subtle atmospheric limb halo
        const atmo = ctx.createRadialGradient(earthX, earthY, earthR * 0.92, earthX, earthY, earthR * 1.28);
        atmo.addColorStop(0, isStorm ? 'rgba(238, 102, 68, 0.38)' : 'rgba(122, 184, 238, 0.36)');
        atmo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = atmo;
        ctx.beginPath();
        ctx.arc(earthX, earthY, earthR * 1.28, 0, Math.PI * 2);
        ctx.fill();

        // d3-geo Orthographic real-continent globe
        const centerLon = lerp(-126.5 + Math.sin(elapsed * 0.14) * 24, -126.5, wEarth * 0.7);
        const centerLat = lerp(-24, -30, wEarth);
        globeProjection
          .translate([earthX, earthY])
          .scale(earthR)
          .rotate([centerLon + (mouse.nx * -10), centerLat + (mouse.ny * 6), (-axisLean * 180) / Math.PI]);

        // Deep slate-navy ocean sphere fill
        const eGrad = ctx.createRadialGradient(
          earthX - earthR * 0.42,
          earthY - earthR * 0.22,
          earthR * 0.1,
          earthX,
          earthY,
          earthR
        );
        eGrad.addColorStop(0, '#1a314a');
        eGrad.addColorStop(0.55, '#102033');
        eGrad.addColorStop(1, '#0a121c');
        ctx.fillStyle = eGrad;
        ctx.beginPath();
        ctx.arc(earthX, earthY, earthR, 0, Math.PI * 2);
        ctx.fill();

        // Graticule lines
        ctx.beginPath();
        globePath(graticule);
        ctx.strokeStyle = 'rgba(122, 184, 238, 0.14)';
        ctx.lineWidth = 0.7;
        ctx.stroke();

        // Real continents from world-atlas TopoJSON (muted slate)
        ctx.beginPath();
        globePath(land);
        ctx.fillStyle = isStorm ? 'rgba(62, 52, 50, 0.88)' : 'rgba(54, 68, 82, 0.88)';
        ctx.fill();
        ctx.strokeStyle = isStorm ? 'rgba(238, 102, 68, 0.55)' : 'rgba(122, 184, 238, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Crisp rim highlight
        ctx.beginPath();
        ctx.arc(earthX, earthY, earthR, 0, Math.PI * 2);
        ctx.strokeStyle = isStorm ? 'rgba(238, 102, 68, 0.65)' : 'rgba(122, 184, 238, 0.58)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Polar Aurora undulating curtains (simplex-noise)
        ctx.save();
        ctx.translate(earthX, earthY);
        ctx.rotate(axisLean);
        ctx.strokeStyle = auroraColor;
        ctx.lineWidth = lerp(2.2, 5.2, kpNorm);
        ctx.shadowColor = isStorm ? '#ee6644' : '#7ab8ee';
        ctx.shadowBlur = isStorm ? 12 : 6;

        for (const pole of [-1, 1]) {
          ctx.beginPath();
          for (let i = 0; i <= 48; i++) {
            const ang = (i / 48) * Math.PI * 2;
            const wave = noise3D(Math.cos(ang) * 2, pole * 2, elapsed * (1.2 + kpNorm * 2)) * (2 + kpNorm * 6);
            const ax = Math.cos(ang) * (earthR * 0.42 + wave);
            const ay = pole * earthR * 0.78 + Math.sin(ang) * (earthR * 0.1 + wave * 0.25);
            if (i === 0) ctx.moveTo(ax, ay);
            else ctx.lineTo(ax, ay);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();

        // Projected Jeju Observatory square crosshair pin (solar orange)
        const rot = globeProjection.rotate();
        const centerGeo: [number, number] = [-rot[0], -rot[1]];
        if (geoDistance(JEJU_LONLAT, centerGeo) < Math.PI / 2 - 0.05) {
          const jejuXY = globeProjection(JEJU_LONLAT);
          if (jejuXY) {
            const [jx, jy] = jejuXY;
            const boxHalf = 6 + ((elapsed * 10) % 10);
            ctx.strokeStyle = `rgba(240, 140, 56, ${(1 - (boxHalf - 6) / 10).toFixed(2)})`;
            ctx.lineWidth = 1.2;
            ctx.strokeRect(jx - boxHalf, jy - boxHalf, boxHalf * 2, boxHalf * 2);

            ctx.strokeStyle = '#f08c38';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(jx - 9, jy);
            ctx.lineTo(jx - 4, jy);
            ctx.moveTo(jx + 4, jy);
            ctx.lineTo(jx + 9, jy);
            ctx.moveTo(jx, jy - 9);
            ctx.lineTo(jx, jy - 4);
            ctx.moveTo(jx, jy + 4);
            ctx.lineTo(jx, jy + 9);
            ctx.stroke();

            ctx.fillStyle = '#f08c38';
            ctx.fillRect(jx - 2.5, jy - 2.5, 5, 5);
          }
        }
      }

      // Precision 1px instrument crosshair reticle
      if (mouse.active) {
        const mx = mouse.x;
        const my = mouse.y;
        const gap = 6;
        const arm = 18;
        ctx.strokeStyle = isStorm ? 'rgba(238, 102, 68, 0.45)' : 'rgba(240, 140, 56, 0.38)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx - arm, my);
        ctx.lineTo(mx - gap, my);
        ctx.moveTo(mx + gap, my);
        ctx.lineTo(mx + arm, my);
        ctx.moveTo(mx, my - arm);
        ctx.lineTo(mx, my - gap);
        ctx.moveTo(mx, my + gap);
        ctx.lineTo(mx, my + arm);
        ctx.stroke();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="journey-canvas" aria-hidden="true" />;
}
