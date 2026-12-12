import type { CompassDir8 } from '../types/studio';

export type ShatterDamageMode =
  | 'railgun_pierce'
  | 'plasma_meltdown'
  | 'catastrophic_detonation'
  | 'structural_collapse';

export interface ShatterForgeConfig {
  mode: ShatterDamageMode;
  impactDir: CompassDir8;
  frameCount: 12 | 16 | 24;
  fps: number;
  shardCount: number; // 8..32 Voronoi armor plates
  blastForce: number; // 30..150%
  gravity: number; // 40..160%
  bounciness: number; // 10..80%
  charEdges: boolean;
  smokePlume: boolean;
  shockwaveRing: boolean;
  scorchCrater: boolean;
  lingeringEmbers: boolean;
  accentHex: string;
  seed: number;
}

export interface ShatterShardInfo {
  id: number;
  pixelCount: number;
  cx: number;
  cy: number;
  isCoreGlow: boolean;
}

export interface RenderedShatterFrame {
  imageData: ImageData;
  emissionImageData: ImageData;
  airborneShards: number;
  activeSparks: number;
}

export interface ShatterSimulationResult {
  frames: RenderedShatterFrame[];
  wreckageImageData: ImageData;
  wreckageEmissionData: ImageData;
  shards: ShatterShardInfo[];
  canvasWidth: number;
  canvasHeight: number;
}

interface ShardPixel {
  dx: number;
  dy: number;
  r: number;
  g: number;
  b: number;
  a: number;
  isEdge: boolean;
  isEmissive: boolean;
}

interface VoronoiShard {
  id: number;
  cx: number;
  cy: number;
  pixels: ShardPixel[];
  // Initial 2.5D physics state
  vx: number;
  vy: number;
  vz: number;
  z0: number;
  omega: number;
  delayFrames: number;
  isCoreGlow: boolean;
}

interface SparkParticle {
  x0: number;
  y0: number;
  z0: number;
  vx: number;
  vy: number;
  vz: number;
  startFrame: number;
  lifeFrames: number;
  size: 1 | 2;
  hot: boolean;
}

interface SmokePuff {
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  startFrame: number;
  lifeFrames: number;
  radius: number;
  dark: boolean;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function compassToVec(dir: CompassDir8): { x: number; y: number } {
  switch (dir) {
    case 'N':
      return { x: 0, y: -1 };
    case 'NE':
      return { x: 0.894, y: -0.447 };
    case 'E':
      return { x: 1, y: 0 };
    case 'SE':
      return { x: 0.894, y: 0.447 };
    case 'S':
      return { x: 0, y: 1 };
    case 'SW':
      return { x: -0.894, y: 0.447 };
    case 'W':
      return { x: -1, y: 0 };
    case 'NW':
      return { x: -0.894, y: -0.447 };
  }
}

function isNeonOrOpticPixel(r: number, g: number, b: number): boolean {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
  const isCyan = b > 175 && g > 145 && r < 145;
  const isMagenta = r > 170 && b > 155 && g < 130;
  const isCrimson = r > 165 && g < 75 && b < 85 && sat > 0.55;
  const isAcid = g > 175 && r < 150 && b < 110 && sat > 0.45;
  return isCyan || isMagenta || isCrimson || isAcid;
}

function putPx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
  const p = (iy * w + ix) * 4;
  if (a >= 250 || data[p + 3] === 0) {
    data[p] = r;
    data[p + 1] = g;
    data[p + 2] = b;
    data[p + 3] = a;
  } else {
    const srcA = a / 255;
    const invA = 1 - srcA;
    data[p] = clampByte(r * srcA + data[p] * invA);
    data[p + 1] = clampByte(g * srcA + data[p + 1] * invA);
    data[p + 2] = clampByte(b * srcA + data[p + 2] * invA);
    data[p + 3] = clampByte(Math.min(255, data[p + 3] + a * (1 - data[p + 3] / 255)));
  }
}

function drawFilledCircle(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  r: number,
  g: number,
  b: number,
  a: number,
  isoYScale = 1,
): void {
  const rx = Math.ceil(radius);
  const ry = Math.ceil(radius * isoYScale);
  const r2 = radius * radius;
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const ny = dy / Math.max(0.1, isoYScale);
      if (dx * dx + ny * ny <= r2) {
        putPx(data, w, h, cx + dx, cy + dy, r, g, b, a);
      }
    }
  }
}

function drawIsoRing(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  thickness: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  const rx = Math.ceil(radius + thickness);
  const ry = Math.ceil((radius + thickness) * 0.5);
  const outer2 = (radius + thickness * 0.5) ** 2;
  const inner2 = Math.max(0, radius - thickness * 0.5) ** 2;
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const d2 = dx * dx + (dy * 2) * (dy * 2);
      if (d2 <= outer2 && d2 >= inner2) {
        putPx(data, w, h, cx + dx, cy + dy, r, g, b, a);
      }
    }
  }
}

/**
 * Segments an input pixel-art sprite into realistic Voronoi armor plates
 * and simulates full 2.5D isometric rigid-body shatter physics + persistent wreckage.
 */
export function simulateShatterForge(
  source: ImageData,
  config: ShatterForgeConfig,
): ShatterSimulationResult {
  const sw = source.width;
  const sh = source.height;
  const srcData = source.data;
  const rng = mulberry32(config.seed + 1337);
  const [accR, accG, accB] = hexToRgb(config.accentHex);

  // Pad output canvas so flying armor gibs & shockwave rings never clip
  const padX = Math.max(36, Math.round(sw * 0.6));
  const padTop = Math.max(40, Math.round(sh * 0.65));
  const padBot = Math.max(24, Math.round(sh * 0.32));
  const cw = sw + padX * 2;
  const ch = sh + padTop + padBot;
  const offX = padX;
  const offY = padTop;

  // 1. Collect opaque pixels & silhouette bounds
  const opaqueIndices: number[] = [];
  let minX = sw;
  let maxX = 0;
  let minY = sh;
  let maxY = 0;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const a = srcData[(y * sw + x) * 4 + 3];
      if (a >= 128) {
        opaqueIndices.push(y * sw + x);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (opaqueIndices.length === 0) {
    const empty = new ImageData(cw, ch);
    const frames: RenderedShatterFrame[] = Array.from({ length: config.frameCount }, () => ({
      imageData: new ImageData(cw, ch),
      emissionImageData: new ImageData(cw, ch),
      airborneShards: 0,
      activeSparks: 0,
    }));
    return {
      frames,
      wreckageImageData: empty,
      wreckageEmissionData: new ImageData(cw, ch),
      shards: [],
      canvasWidth: cw,
      canvasHeight: ch,
    };
  }

  const spriteCenterX = (minX + maxX) * 0.5;
  const spriteCenterY = (minY + maxY) * 0.5;
  const groundY = offY + maxY + 1;
  const spriteHeight = Math.max(8, maxY - minY + 1);

  // 2. Seed Voronoi armor plate centroids across actual opaque silhouette pixels + 2 Lloyd iterations
  const targetShards = Math.max(6, Math.min(36, config.shardCount));
  const seeds: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < targetShards; i++) {
    const pick = opaqueIndices[Math.floor(rng() * opaqueIndices.length)];
    seeds.push({
      x: (pick % sw) + (rng() - 0.5) * 1.5,
      y: Math.floor(pick / sw) + (rng() - 0.5) * 1.5,
    });
  }

  const ownerMap = new Int16Array(sw * sh).fill(-1);

  const assignVoronoi = () => {
    for (let k = 0; k < opaqueIndices.length; k++) {
      const idx = opaqueIndices[k];
      const px = idx % sw;
      const py = Math.floor(idx / sw);
      let bestId = 0;
      let bestDist = Infinity;
      for (let s = 0; s < seeds.length; s++) {
        const dx = px - seeds[s].x;
        const dy = py - seeds[s].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDist) {
          bestDist = d2;
          bestId = s;
        }
      }
      ownerMap[idx] = bestId;
    }
  };

  for (let iter = 0; iter < 2; iter++) {
    assignVoronoi();
    const sumX = new Float64Array(seeds.length);
    const sumY = new Float64Array(seeds.length);
    const cnt = new Int32Array(seeds.length);
    for (let k = 0; k < opaqueIndices.length; k++) {
      const idx = opaqueIndices[k];
      const o = ownerMap[idx];
      if (o >= 0) {
        sumX[o] += idx % sw;
        sumY[o] += Math.floor(idx / sw);
        cnt[o]++;
      }
    }
    for (let s = 0; s < seeds.length; s++) {
      if (cnt[s] > 0) {
        seeds[s].x = sumX[s] / cnt[s];
        seeds[s].y = sumY[s] / cnt[s];
      }
    }
  }
  assignVoronoi();

  // 3. Build VoronoiShard structures with fracture-edge detection & emissive core detection
  const rawBuckets: Array<Array<{ x: number; y: number; r: number; g: number; b: number; a: number; isEdge: boolean; isEmissive: boolean }>> =
    Array.from({ length: seeds.length }, () => []);

  for (let k = 0; k < opaqueIndices.length; k++) {
    const idx = opaqueIndices[k];
    const o = ownerMap[idx];
    if (o < 0) continue;
    const x = idx % sw;
    const y = Math.floor(idx / sw);
    const p = idx * 4;
    const r = srcData[p];
    const g = srcData[p + 1];
    const b = srcData[p + 2];
    const a = srcData[p + 3];

    // Check if pixel lies on an internal fracture seam between two shards
    let isEdge = false;
    if (x > 0 && ownerMap[idx - 1] !== -1 && ownerMap[idx - 1] !== o) isEdge = true;
    else if (x < sw - 1 && ownerMap[idx + 1] !== -1 && ownerMap[idx + 1] !== o) isEdge = true;
    else if (y > 0 && ownerMap[idx - sw] !== -1 && ownerMap[idx - sw] !== o) isEdge = true;
    else if (y < sh - 1 && ownerMap[idx + sw] !== -1 && ownerMap[idx + sw] !== o) isEdge = true;

    rawBuckets[o].push({
      x,
      y,
      r,
      g,
      b,
      a,
      isEdge,
      isEmissive: isNeonOrOpticPixel(r, g, b),
    });
  }

  const impactVec = compassToVec(config.impactDir);
  const forceMul = config.blastForce / 100;
  const gravAccel = 1.65 * (config.gravity / 100);
  const bounceRest = Math.max(0.05, Math.min(0.82, config.bounciness / 100));

  const shards: VoronoiShard[] = [];
  for (let s = 0; s < rawBuckets.length; s++) {
    const bucket = rawBuckets[s];
    if (bucket.length === 0) continue;

    let cx = 0;
    let cy = 0;
    let glowCount = 0;
    for (const px of bucket) {
      cx += px.x;
      cy += px.y;
      if (px.isEmissive) glowCount++;
    }
    cx /= bucket.length;
    cy /= bucket.length;

    const pixels: ShardPixel[] = bucket.map((px) => ({
      dx: px.x - cx,
      dy: px.y - cy,
      r: px.r,
      g: px.g,
      b: px.b,
      a: px.a,
      isEdge: px.isEdge,
      isEmissive: px.isEmissive,
    }));

    const relX = cx - spriteCenterX;
    const relY = cy - spriteCenterY;
    const dist = Math.hypot(relX, relY) + 0.01;
    const nx = relX / dist;
    const ny = relY / dist;
    const heightAboveGround = Math.max(2, maxY - cy);

    let vx = 0;
    let vy = 0;
    let vz = 0;
    let omega = (rng() - 0.5) * 0.55 * forceMul;
    let delayFrames = 0;

    if (config.mode === 'railgun_pierce') {
      // High-velocity penetration along impactVec; front plates blow backward, center core jets forward!
      const align = (relX * impactVec.x + relY * impactVec.y) / Math.max(8, spriteHeight * 0.45);
      const speed = (2.6 + rng() * 3.8 + Math.max(0, align) * 2.4) * forceMul;
      vx = (impactVec.x * speed + nx * 1.3 * forceMul + (rng() - 0.5) * 1.4);
      vy = (impactVec.y * speed * 0.6 + ny * 0.65 * forceMul + (rng() - 0.5) * 0.9);
      vz = (2.4 + rng() * 3.6 + (heightAboveGround / spriteHeight) * 2.0) * forceMul;
      delayFrames = align < -0.2 ? 0 : align < 0.35 ? 1 : 2;
      omega = (rng() - 0.5) * 0.72 * forceMul;
    } else if (config.mode === 'plasma_meltdown') {
      // Core overheats first (frames 0..2), then pops plates upward & outward with violent spin
      const speed = (1.8 + rng() * 3.1) * forceMul;
      vx = nx * speed + (rng() - 0.5) * 1.6;
      vy = ny * speed * 0.55 + (rng() - 0.5) * 0.9;
      vz = (3.4 + rng() * 4.2) * forceMul;
      delayFrames = Math.min(3, Math.floor((dist / (spriteHeight * 0.65)) * 2.2));
      omega = (rng() - 0.5) * 0.85 * forceMul;
    } else if (config.mode === 'catastrophic_detonation') {
      // Violent radial blast launching every plate into high parabolic arcs!
      const speed = (2.8 + rng() * 4.2) * forceMul;
      vx = nx * speed + (rng() - 0.5) * 1.2;
      vy = ny * speed * 0.58 + (rng() - 0.5) * 1.0;
      vz = (4.2 + rng() * 4.8) * forceMul;
      delayFrames = 1;
      omega = (rng() - 0.5) * 0.95 * forceMul;
    } else {
      // structural_collapse: heavy plates shear downward from top-to-bottom and crunch into wreckage
      const speed = (0.7 + rng() * 1.5) * forceMul;
      vx = nx * speed + (rng() - 0.5) * 0.9;
      vy = ny * speed * 0.45 + 0.3;
      vz = (1.0 + rng() * 1.8) * forceMul;
      delayFrames = Math.floor(((maxY - cy) / spriteHeight) * 3);
      omega = (rng() - 0.5) * 0.35 * forceMul;
    }

    shards.push({
      id: s,
      cx: offX + cx,
      cy: offY + cy,
      pixels,
      vx,
      vy,
      vz,
      z0: heightAboveGround,
      omega,
      delayFrames,
      isCoreGlow: glowCount >= 2 || dist < spriteHeight * 0.22,
    });
  }

  // 4. Pre-generate deterministic sparks & rising smoke puffs
  const sparks: SparkParticle[] = [];
  const sparkCount = Math.round(28 * forceMul);
  for (let i = 0; i < sparkCount; i++) {
    const ang =
      config.mode === 'railgun_pierce'
        ? Math.atan2(impactVec.y, impactVec.x) + (rng() - 0.5) * 1.1
        : rng() * Math.PI * 2;
    const spd = (2.4 + rng() * 5.2) * forceMul;
    sparks.push({
      x0: offX + spriteCenterX + (rng() - 0.5) * 10,
      y0: offY + spriteCenterY + (rng() - 0.5) * 8,
      z0: spriteHeight * (0.25 + rng() * 0.5),
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * 0.55,
      vz: (2.5 + rng() * 4.5) * forceMul,
      startFrame: Math.floor(rng() * 3),
      lifeFrames: 4 + Math.floor(rng() * 8),
      size: rng() > 0.65 ? 2 : 1,
      hot: rng() > 0.35,
    });
  }

  const smokes: SmokePuff[] = [];
  if (config.smokePlume) {
    const puffCount = Math.round(14 + forceMul * 8);
    for (let i = 0; i < puffCount; i++) {
      smokes.push({
        x0: offX + spriteCenterX + (rng() - 0.5) * (maxX - minX) * 0.65,
        y0: groundY - 4 - rng() * (spriteHeight * 0.45),
        vx: (rng() - 0.5) * 0.7 + (config.mode === 'railgun_pierce' ? impactVec.x * 0.65 : 0),
        vy: -(0.85 + rng() * 1.15),
        startFrame: 1 + Math.floor(rng() * Math.max(3, Math.floor(config.frameCount * 0.45))),
        lifeFrames: 6 + Math.floor(rng() * 9),
        radius: 3 + Math.floor(rng() * 5),
        dark: rng() > 0.35,
      });
    }
  }

  // Helper to evaluate a single shard's exact 2.5D rigid-body position & rotation at frame f
  const evalShardState = (shard: VoronoiShard, f: number) => {
    const activeT = Math.max(0, f - shard.delayFrames);
    if (activeT === 0) {
      return {
        gx: shard.cx,
        gy: shard.cy + shard.z0,
        z: shard.z0,
        angle: 0,
        airborne: false,
        bounces: 0,
      };
    }

    // Step-by-step sub-stepped physics so bounces & ground friction are crisp and accurate
    let x = shard.cx;
    let gy = shard.cy + shard.z0; // ground-plane projection Y
    let z = shard.z0;
    let vx = shard.vx;
    let vy = shard.vy;
    let vz = shard.vz;
    let angle = 0;
    let omega = shard.omega;
    let bounces = 0;

    const subSteps = 2;
    const dt = 1 / subSteps;
    const totalSteps = activeT * subSteps;

    for (let step = 0; step < totalSteps; step++) {
      x += vx * dt;
      gy += vy * dt;
      vz -= gravAccel * dt;
      z += vz * dt;
      angle += omega * dt;

      if (z <= 0) {
        z = 0;
        if (Math.abs(vz) > 0.85) {
          vz = -vz * bounceRest;
          vx *= 0.64;
          vy *= 0.64;
          omega *= 0.55;
          bounces++;
        } else {
          vz = 0;
          vx *= 0.45;
          vy *= 0.45;
          omega *= 0.25;
        }
      }
    }

    return {
      gx: x,
      gy,
      z,
      angle,
      airborne: z > 0.6,
      bounces,
    };
  };

  const frames: RenderedShatterFrame[] = [];

  for (let f = 0; f < config.frameCount; f++) {
    const img = new ImageData(cw, ch);
    const em = new ImageData(cw, ch);
    const d = img.data;
    const ed = em.data;
    const tNorm = f / Math.max(1, config.frameCount - 1);

    // A. Persistent Isometric Scorch Crater on the ground plane
    if (config.scorchCrater && f >= 1) {
      const craterGrowth = Math.min(1, f / 3);
      const craterR = Math.round(Math.max(12, (maxX - minX) * 0.58) * craterGrowth);
      const craterCx = offX + spriteCenterX + (config.mode === 'railgun_pierce' ? impactVec.x * 5 : 0);
      const craterCy = groundY - 2;
      drawFilledCircle(d, cw, ch, craterCx, craterCy, craterR, 14, 15, 22, 165, 0.5);
      drawFilledCircle(d, cw, ch, craterCx, craterCy, Math.round(craterR * 0.62), 8, 9, 14, 210, 0.5);

      // Glowing molten cracks inside crater during early frames or lingering embers
      const glowFade = config.lingeringEmbers ? Math.max(0.28, 1 - tNorm * 0.8) : Math.max(0, 1 - tNorm * 1.45);
      if (glowFade > 0.05) {
        const emA = clampByte(glowFade * 210);
        const crackR = Math.round(craterR * 0.45);
        for (let a = 0; a < 5; a++) {
          const ang = a * 1.256 + (config.seed % 10) * 0.2;
          for (let step = 1; step <= crackR; step += 2) {
            const px = craterCx + Math.cos(ang) * step;
            const py = craterCy + Math.sin(ang) * step * 0.5;
            putPx(d, cw, ch, px, py, accR, accG, accB, emA);
            putPx(ed, cw, ch, px, py, accR, accG, accB, emA);
          }
        }
      }
    }

    // B. Expanding 2:1 Isometric Shockwave Ring
    if (config.shockwaveRing && f >= 1 && f <= 7) {
      const ringProg = (f - 1) / 6;
      const ringR = 8 + ringProg * Math.max(28, (maxX - minX) * 1.05) * forceMul;
      const ringAlpha = clampByte((1 - ringProg) * 235);
      const ringCx = offX + spriteCenterX;
      const ringCy = groundY - 3;
      drawIsoRing(d, cw, ch, ringCx, ringCy, ringR, f <= 2 ? 2.5 : 1.5, accR, accG, accB, ringAlpha);
      drawIsoRing(ed, cw, ch, ringCx, ringCy, ringR, f <= 2 ? 2.5 : 1.5, accR, accG, accB, ringAlpha);
      if (f <= 2) {
        drawIsoRing(d, cw, ch, ringCx, ringCy, ringR * 0.72, 1.5, 255, 250, 240, ringAlpha);
        drawIsoRing(ed, cw, ch, ringCx, ringCy, ringR * 0.72, 1.5, 255, 250, 240, ringAlpha);
      }
    }

    // C. Railgun Penetration Entry/Exit Beam Flash on frames 0..2
    if (config.mode === 'railgun_pierce' && f <= 2) {
      const beamLen = Math.max(36, sw * 0.95);
      const beamCx = offX + spriteCenterX;
      const beamCy = offY + spriteCenterY;
      const coreAlpha = f === 0 ? 255 : f === 1 ? 210 : 110;
      for (let s = -beamLen; s <= beamLen; s += 1) {
        const bx = beamCx + impactVec.x * s;
        const by = beamCy + impactVec.y * s;
        putPx(d, cw, ch, bx, by, 255, 250, 248, coreAlpha);
        putPx(ed, cw, ch, bx, by, 255, 250, 248, coreAlpha);
        putPx(d, cw, ch, bx, by - 1, accR, accG, accB, clampByte(coreAlpha * 0.8));
        putPx(d, cw, ch, bx, by + 1, accR, accG, accB, clampByte(coreAlpha * 0.8));
        putPx(ed, cw, ch, bx, by - 1, accR, accG, accB, clampByte(coreAlpha * 0.8));
        putPx(ed, cw, ch, bx, by + 1, accR, accG, accB, clampByte(coreAlpha * 0.8));
      }
    }

    // D. Evaluate all Voronoi armor shards & sort back-to-front by ground Y
    const evaluated = shards.map((shard) => ({
      shard,
      state: evalShardState(shard, f),
    }));
    evaluated.sort((a, b) => a.state.gy - b.state.gy);

    let airborneShards = 0;

    // D1. Ground-plane drop shadows under every shard
    for (const { shard, state } of evaluated) {
      if (state.airborne) airborneShards++;
      const shR = Math.max(2, Math.round(Math.sqrt(shard.pixels.length) * 0.45));
      const shadowA = clampByte(Math.max(45, 135 - state.z * 2.2));
      drawFilledCircle(d, cw, ch, state.gx, state.gy, shR, 6, 8, 14, shadowA, 0.5);
    }

    // D2. Render pixel-snapped rotated Voronoi armor shards!
    const meltdownHeat =
      config.mode === 'plasma_meltdown' && f <= 3
        ? (f + 1) / 4
        : config.mode === 'catastrophic_detonation' && f <= 1
          ? 0.85
          : 0;

    for (const { shard, state } of evaluated) {
      const screenX = state.gx;
      const screenY = state.gy - state.z;
      const cosA = Math.cos(state.angle);
      const sinA = Math.sin(state.angle);

      // Progressive charring on fractured edges & overall soot darkening as wreckage settles
      const settleSoot = f >= 3 ? Math.min(0.32, (f - 2) * 0.03) : 0;

      for (let pIdx = 0; pIdx < shard.pixels.length; pIdx++) {
        const px = shard.pixels[pIdx];
        const rx = px.dx * cosA - px.dy * sinA;
        const ry = px.dx * sinA + px.dy * cosA;
        const tx = Math.round(screenX + rx);
        const ty = Math.round(screenY + ry);

        let r = px.r;
        let g = px.g;
        let b = px.b;
        let emit = px.isEmissive;

        // Meltdown / detonation flash glow on fracture seams
        if (meltdownHeat > 0 && (px.isEdge || shard.isCoreGlow)) {
          r = clampByte(r + (accR - r) * meltdownHeat * 0.85 + 45 * meltdownHeat);
          g = clampByte(g + (accG - g) * meltdownHeat * 0.85 + 35 * meltdownHeat);
          b = clampByte(b + (accB - b) * meltdownHeat * 0.85 + 35 * meltdownHeat);
          emit = true;
        } else if (config.charEdges && px.isEdge && f >= shard.delayFrames + 1) {
          // Charred fracture border (dark soot or cooling molten ember)
          if (f <= shard.delayFrames + 3 && (config.mode === 'plasma_meltdown' || config.mode === 'railgun_pierce')) {
            r = clampByte(accR * 0.9);
            g = clampByte(accG * 0.85);
            b = clampByte(accB * 0.85);
            emit = true;
          } else {
            r = clampByte(r * 0.34);
            g = clampByte(g * 0.32);
            b = clampByte(b * 0.35);
          }
        } else if (settleSoot > 0 && !px.isEmissive) {
          r = clampByte(r * (1 - settleSoot));
          g = clampByte(g * (1 - settleSoot));
          b = clampByte(b * (1 - settleSoot));
        }

        putPx(d, cw, ch, tx, ty, r, g, b, 255);
        if (emit && (f < config.frameCount - 2 || config.lingeringEmbers)) {
          putPx(ed, cw, ch, tx, ty, r, g, b, 255);
        }
      }
    }

    // E. Explosion Core Flashball on frames 1..3 (Catastrophic / Plasma)
    if (
      (config.mode === 'catastrophic_detonation' || config.mode === 'plasma_meltdown') &&
      f >= 1 &&
      f <= 3
    ) {
      const flashR = f === 1 ? Math.round(spriteHeight * 0.42) : f === 2 ? Math.round(spriteHeight * 0.56) : Math.round(spriteHeight * 0.35);
      const fx = offX + spriteCenterX;
      const fy = offY + spriteCenterY;
      drawFilledCircle(d, cw, ch, fx, fy, flashR, accR, accG, accB, f === 3 ? 120 : 210, 0.85);
      drawFilledCircle(ed, cw, ch, fx, fy, flashR, accR, accG, accB, f === 3 ? 120 : 210, 0.85);
      if (f <= 2) {
        drawFilledCircle(d, cw, ch, fx, fy, Math.round(flashR * 0.58), 255, 252, 235, 240, 0.85);
        drawFilledCircle(ed, cw, ch, fx, fy, Math.round(flashR * 0.58), 255, 252, 235, 240, 0.85);
      }
    }

    // F. Pixel Smoke Plume Puffs
    if (config.smokePlume) {
      for (const sm of smokes) {
        const age = f - sm.startFrame;
        if (age < 0 || age > sm.lifeFrames) continue;
        const lifeT = age / Math.max(1, sm.lifeFrames);
        const sx = sm.x0 + sm.vx * age;
        const sy = sm.y0 + sm.vy * age;
        const rad = sm.radius * (0.6 + lifeT * 0.85);
        const alpha = clampByte((1 - lifeT) * 170);
        const shade = sm.dark ? 34 : 68;
        drawFilledCircle(d, cw, ch, sx, sy, rad, shade, shade + 4, shade + 12, alpha, 0.85);
      }
    }

    // G. High-Energy Shrapnel Sparks
    let activeSparks = 0;
    for (const sp of sparks) {
      const age = f - sp.startFrame;
      if (age < 0 || age > sp.lifeFrames) continue;
      activeSparks++;
      const sx = sp.x0 + sp.vx * age;
      const syGround = sp.y0 + sp.vy * age;
      const sz = Math.max(0, sp.z0 + sp.vz * age - 0.5 * gravAccel * age * age);
      const sy = syGround - sz;
      const fade = 1 - age / Math.max(1, sp.lifeFrames);
      const sr = sp.hot ? 255 : accR;
      const sg = sp.hot ? clampByte(220 * fade + 35) : accG;
      const sb = sp.hot ? clampByte(120 * fade) : accB;
      const sa = clampByte(fade * 255);

      for (let oy = 0; oy < sp.size; oy++) {
        for (let ox = 0; ox < sp.size; ox++) {
          putPx(d, cw, ch, sx + ox, sy + oy, sr, sg, sb, sa);
          putPx(ed, cw, ch, sx + ox, sy + oy, sr, sg, sb, sa);
        }
      }
    }

    frames.push({
      imageData: img,
      emissionImageData: em,
      airborneShards,
      activeSparks,
    });
  }

  // Final settled frame doubles as the clean Permanent Battlefield Wreckage / Ruin Sprite!
  const lastFrame = frames[frames.length - 1];
  const wreckageImageData = new ImageData(
    new Uint8ClampedArray(lastFrame.imageData.data),
    cw,
    ch,
  );
  const wreckageEmissionData = new ImageData(
    new Uint8ClampedArray(lastFrame.emissionImageData.data),
    cw,
    ch,
  );

  return {
    frames,
    wreckageImageData,
    wreckageEmissionData,
    shards: shards.map((s) => ({
      id: s.id,
      pixelCount: s.pixels.length,
      cx: Math.round(s.cx),
      cy: Math.round(s.cy),
      isCoreGlow: s.isCoreGlow,
    })),
    canvasWidth: cw,
    canvasHeight: ch,
  };
}

/**
 * Generates a Godot 4 non-looping destruction SpriteFrames .tres + Wreckage texture reference.
 */
export function buildGodotShatterTres(
  assetSlug: string,
  frameCount: number,
  fps: number,
  frameW: number,
  frameH: number,
): string {
  const safe = assetSlug.replace(/[^a-zA-Z0-9_]/g, '_') || 'unit_shatter';
  const lines: string[] = [];
  lines.push(`[gd_resource type="SpriteFrames" load_steps=${frameCount + 2} format=3]`);
  lines.push('');
  lines.push(`[ext_resource type="Texture2D" path="res://vfx/${safe}_destruction_strip.png" id="1_strip"]`);
  lines.push('');

  for (let f = 0; f < frameCount; f++) {
    lines.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_${f}"]`);
    lines.push('atlas = ExtResource("1_strip")');
    lines.push(`region = Rect2(${f * frameW}, 0, ${frameW}, ${frameH})`);
    lines.push('');
  }

  lines.push('[resource]');
  lines.push('animations = [{');
  lines.push('"frames": [');
  for (let f = 0; f < frameCount; f++) {
    lines.push(
      `{"duration": 1.0, "texture": SubResource("AtlasTexture_${f}")}${f < frameCount - 1 ? ',' : ''}`,
    );
  }
  lines.push('],');
  lines.push('"loop": false,');
  lines.push('"name": &"destroy",');
  lines.push(`"speed": ${fps.toFixed(1)}`);
  lines.push('}]');
  return lines.join('\n');
}
