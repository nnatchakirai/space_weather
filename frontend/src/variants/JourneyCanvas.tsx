import { useEffect, useRef } from 'react';
import { geoDistance, geoOrthographic, geoPath } from 'd3-geo';
import { createNoise3D } from 'simplex-noise';
import { getWorldGeoData } from '../graphics/worldGeo';
import type { Lang, SpaceWeatherSnapshot, Sunspot } from '../types/spaceWeather';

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

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastHoveredId: string | null = null;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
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

      // Background cosmic gradient
      const bgGrad = ctx.createRadialGradient(
        width * lerp(0.28, 0.52, p),
        height * 0.5,
        40,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.92
      );
      if (isStorm) {
        bgGrad.addColorStop(0, '#2c0c1f');
        bgGrad.addColorStop(0.45, '#12081d');
        bgGrad.addColorStop(1, '#04050e');
      } else {
        bgGrad.addColorStop(0, '#0d1f3e');
        bgGrad.addColorStop(0.5, '#070f21');
        bgGrad.addColorStop(1, '#03060f');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Stars with parallax
      for (const s of stars) {
        const px = ((s.x * width - mouse.nx * s.depth * 28) + width) % width;
        const py = ((s.y * height - mouse.ny * s.depth * 20 - p * s.depth * 130) + height) % height;
        const twinkle = 0.45 + 0.55 * Math.sin(elapsed * (1.2 + s.depth) + s.phase);
        ctx.fillStyle = `rgba(218, 235, 255, ${(twinkle * (0.35 + s.depth * 0.52)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scroll-driven body transforms
      const wSun = smoothstep(0.08, 0.25, p) * (1 - smoothstep(0.36, 0.5, p));
      const wWind = smoothstep(0.34, 0.48, p) * (1 - smoothstep(0.58, 0.7, p));
      const wEarth = smoothstep(0.56, 0.7, p) * (1 - smoothstep(0.8, 0.92, p));
      const wImpact = smoothstep(0.78, 0.92, p);

      let sunX = width * 0.14;
      let sunY = height * 0.52;
      let sunR = Math.min(width, height) * 0.16;

      let earthX = width * 0.8;
      let earthY = height * 0.52;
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
        ? { r: 255, g: 98, b: 92 }
        : speedNorm > 0.45
          ? { r: 255, g: 198, b: 94 }
          : { r: 68, g: 226, b: 255 };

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
        const coronaR = sunR * (isStorm ? 2.2 : 1.9);
        const corona = ctx.createRadialGradient(sunX, sunY, sunR * 0.72, sunX, sunY, coronaR);
        if (isStorm) {
          corona.addColorStop(0, 'rgba(255, 198, 128, 0.94)');
          corona.addColorStop(0.28, 'rgba(255, 72, 76, 0.56)');
          corona.addColorStop(0.65, 'rgba(182, 24, 68, 0.14)');
          corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        } else {
          corona.addColorStop(0, 'rgba(255, 228, 158, 0.88)');
          corona.addColorStop(0.26, 'rgba(255, 146, 46, 0.44)');
          corona.addColorStop(0.65, 'rgba(210, 75, 25, 0.1)');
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
          const rad = sunR * (1.03 + Math.abs(n) * (isStorm ? 0.24 : 0.12));
          const x = Math.cos(ang) * rad;
          const y = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = isStorm ? 'rgba(255, 92, 108, 0.42)' : 'rgba(255, 198, 92, 0.32)';
        ctx.lineWidth = isStorm ? 4 : 2.5;
        ctx.stroke();

        // Flare prominence arcs
        const arcCount = isStorm ? 8 : 4;
        for (let i = 0; i < arcCount; i++) {
          const ang = (i / arcCount) * Math.PI * 2 + elapsed * (isStorm ? 0.14 : 0.05);
          const n = noise3D(i * 1.3, 0.5, elapsed * 0.6);
          const pulse = 1 + n * (isStorm ? 0.22 : 0.1);
          ctx.strokeStyle = isStorm ? 'rgba(255, 110, 92, 0.65)' : 'rgba(255, 188, 84, 0.38)';
          ctx.lineWidth = isStorm ? 2.4 : 1.5;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang - 0.18) * sunR * 0.96, Math.sin(ang - 0.18) * sunR * 0.96);
          ctx.quadraticCurveTo(
            Math.cos(ang) * sunR * (isStorm ? 1.44 : 1.24) * pulse,
            Math.sin(ang) * sunR * (isStorm ? 1.44 : 1.24) * pulse,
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
        sunBody.addColorStop(0, '#fff7cf');
        sunBody.addColorStop(0.38, isStorm ? '#ffaa44' : '#ffcf5c');
        sunBody.addColorStop(0.76, isStorm ? '#ee3b2c' : '#ea6a1f');
        sunBody.addColorStop(1, isStorm ? '#8c0f24' : '#8e280d');
        ctx.fillStyle = sunBody;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        ctx.fill();

        // Hoverable Sunspots from real KASA API
        let foundHover: HoveredSpot | null = null;
        for (const spot of snap.sunspots) {
          const latRad = (spot.latDeg * Math.PI) / 180;
          const lonRad = ((spot.lonDeg + Math.sin(elapsed * 0.2) * 3) * Math.PI) / 180;
          const sx = sunX + Math.cos(latRad) * Math.sin(lonRad) * sunR * 0.82;
          const sy = sunY - Math.sin(latRad) * sunR * 0.82;

          const pulseR = 6 + Math.sin(elapsed * 3.5 + Number(spot.number)) * 2.5 + wSun * 5;
          ctx.fillStyle = 'rgba(42, 10, 4, 0.82)';
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(4, sunR * 0.032), 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = isStorm ? '#ff4d6d' : '#fff0b3';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(sx, sy, pulseR + sunR * 0.02, 0, Math.PI * 2);
          ctx.stroke();

          if (mouse.active && Math.hypot(mouse.x - sx, mouse.y - sy) < Math.max(20, pulseR + 12)) {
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
          ? 'rgba(255, 77, 148, 0.78)'
          : kpNorm > 0.45
            ? 'rgba(251, 191, 36, 0.65)'
            : 'rgba(56, 242, 194, 0.7)';

        // Magnetosphere bow shock & dipole loops
        ctx.save();
        ctx.translate(earthX, earthY);
        const flexY = mouse.active ? mouse.ny * 18 : 0;

        for (let l = 1; l <= 4; l++) {
          const factor = 1 + l * (isStorm ? 0.24 : 0.3);
          const rxFront = earthR * shieldCompression * (0.58 + l * 0.14);
          const wobble = noise3D(l * 0.9, 0.2, elapsed * (isStorm ? 1.1 : 0.45)) * (isStorm ? 12 : 4);
          const ry = earthR * factor + wobble;

          ctx.strokeStyle = isStorm
            ? `rgba(255, 92, 132, ${(0.52 - l * 0.08).toFixed(2)})`
            : `rgba(64, 210, 255, ${(0.45 - l * 0.07).toFixed(2)})`;
          ctx.lineWidth = l === 1 ? 1.9 : 1.15;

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

        // Atmospheric Fresnel halo
        const atmo = ctx.createRadialGradient(earthX, earthY, earthR * 0.88, earthX, earthY, earthR * 1.38);
        atmo.addColorStop(0, isStorm ? 'rgba(255, 85, 130, 0.56)' : 'rgba(65, 195, 255, 0.52)');
        atmo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = atmo;
        ctx.beginPath();
        ctx.arc(earthX, earthY, earthR * 1.38, 0, Math.PI * 2);
        ctx.fill();

        // d3-geo Orthographic real-continent globe
        // Rotate gently; focus Korea/Jeju toward the viewer on Earth chapter
        const centerLon = lerp(-126.5 + Math.sin(elapsed * 0.14) * 24, -126.5, wEarth * 0.7);
        const centerLat = lerp(-24, -30, wEarth);
        globeProjection
          .translate([earthX, earthY])
          .scale(earthR)
          .rotate([centerLon + (mouse.nx * -10), centerLat + (mouse.ny * 6), 0]);

        // Ocean sphere fill
        const eGrad = ctx.createRadialGradient(
          earthX - earthR * 0.42,
          earthY - earthR * 0.22,
          earthR * 0.1,
          earthX,
          earthY,
          earthR
        );
        eGrad.addColorStop(0, '#1e69b8');
        eGrad.addColorStop(0.5, '#0e3678');
        eGrad.addColorStop(1, '#051029');
        ctx.fillStyle = eGrad;
        ctx.beginPath();
        ctx.arc(earthX, earthY, earthR, 0, Math.PI * 2);
        ctx.fill();

        // Graticule lines
        ctx.beginPath();
        globePath(graticule);
        ctx.strokeStyle = 'rgba(120, 200, 255, 0.14)';
        ctx.lineWidth = 0.7;
        ctx.stroke();

        // Real continents from world-atlas TopoJSON
        ctx.beginPath();
        globePath(land);
        ctx.fillStyle = isStorm ? 'rgba(42, 74, 96, 0.85)' : 'rgba(28, 128, 114, 0.82)';
        ctx.fill();
        ctx.strokeStyle = isStorm ? 'rgba(255, 130, 165, 0.5)' : 'rgba(82, 232, 210, 0.55)';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // Crisp rim highlight
        ctx.beginPath();
        ctx.arc(earthX, earthY, earthR, 0, Math.PI * 2);
        ctx.strokeStyle = isStorm ? 'rgba(255, 100, 145, 0.65)' : 'rgba(92, 212, 255, 0.62)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Polar Aurora undulating curtains (simplex-noise)
        ctx.save();
        ctx.translate(earthX, earthY);
        ctx.strokeStyle = auroraColor;
        ctx.lineWidth = lerp(2.8, 6.8, kpNorm);
        ctx.shadowColor = isStorm ? '#ff4d94' : '#38f2c2';
        ctx.shadowBlur = isStorm ? 24 : 14;

        for (const pole of [-1, 1]) {
          ctx.beginPath();
          for (let i = 0; i <= 48; i++) {
            const ang = (i / 48) * Math.PI * 2;
            const wave = noise3D(Math.cos(ang) * 2, pole * 2, elapsed * (1.2 + kpNorm * 2)) * (2 + kpNorm * 7);
            const ax = Math.cos(ang) * (earthR * 0.42 + wave);
            const ay = pole * earthR * 0.78 + Math.sin(ang) * (earthR * 0.1 + wave * 0.25);
            if (i === 0) ctx.moveTo(ax, ay);
            else ctx.lineTo(ax, ay);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();

        // Projected Jeju Observatory pin (only when on front hemisphere)
        const rot = globeProjection.rotate();
        const centerGeo: [number, number] = [-rot[0], -rot[1]];
        if (geoDistance(JEJU_LONLAT, centerGeo) < Math.PI / 2 - 0.05) {
          const jejuXY = globeProjection(JEJU_LONLAT);
          if (jejuXY) {
            const [jx, jy] = jejuXY;
            const ringR = 5 + ((elapsed * 18) % 20);
            ctx.strokeStyle = `rgba(56, 242, 194, ${(1 - ringR / 26).toFixed(2)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(jx, jy, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#38f2c2';
            ctx.beginPath();
            ctx.arc(jx, jy, 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Subtle cursor magnetic reticle
      if (mouse.active) {
        const probeGrad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 96);
        probeGrad.addColorStop(0, isStorm ? 'rgba(255,77,109,0.14)' : 'rgba(56,242,194,0.10)');
        probeGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = probeGrad;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 96, 0, Math.PI * 2);
        ctx.fill();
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
