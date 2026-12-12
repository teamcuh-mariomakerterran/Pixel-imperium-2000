import type { SmokeEmitterGizmo, TileAnimationConfig } from '../types/studio';
import { parseHexColor } from './paletteQuantizer';

function pixelHash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

/**
 * Layer 3A: Pixel-Snapped Foliage, Grass & Banner Shear-Wave Sway.
 * Keeps root/base pixels pinned and bends upper/outer masked pixels strictly by integer pixels
 * along the wind axis with exact 0..2π periodic loop closure.
 */
export function applyWindSwayPass(
  buffer: ImageData,
  tile: TileAnimationConfig,
  phaseRad: number,
): { windPixelCount: number } {
  const { width, height, windMask, wind } = tile;
  if (!wind.enabled) return { windPixelCount: 0 };

  let windPixelCount = 0;
  // Find bottom-most (pinned root) and top-most Y per column inside windMask
  const colBottom = new Int16Array(width).fill(-1);
  const colTop = new Int16Array(width).fill(height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!windMask[idx]) continue;
      if (buffer.data[idx * 4 + 3] < 128) continue;
      windPixelCount++;
      if (y > colBottom[x]) colBottom[x] = y;
      if (y < colTop[x]) colTop[x] = y;
    }
  }

  if (windPixelCount === 0) return { windPixelCount: 0 };

  // Snapshot pre-wind pixels so we can safely forward/backward shear without tearing
  const snapshot = new Uint8ClampedArray(buffer.data);
  const dst = buffer.data;

  // First clear swayed wind pixels that will be relocated (keep background/sky/alpha clean,
  // or preserve underlying pixel when windMask covers the silhouette)
  const amp = Math.max(1, Math.min(3, Math.round(wind.amplitude)));
  const cycles = Math.max(1, Math.round(wind.gustCycles));
  const dir = wind.direction;

  // Backward pull-sampling within the expanded sway region (zero holes, strictly integer snapped!)
  const expand = amp + 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      // Check if this pixel or its horizontal neighbors are part of the wind canopy
      let nearWind = windMask[idx] === 1;
      let refCol = x;
      if (!nearWind) {
        for (let dx = -expand; dx <= expand; dx++) {
          const nx = x + dx;
          if (nx >= 0 && nx < width && windMask[y * width + nx]) {
            nearWind = true;
            refCol = nx;
            break;
          }
        }
      }
      if (!nearWind) continue;

      const rootY = colBottom[refCol] >= 0 ? colBottom[refCol] : height - 1;
      const topY = colTop[refCol] < height ? colTop[refCol] : 0;
      const span = Math.max(2, rootY - topY);
      // Height factor: 0 at pinned base/trunk -> 1 at swaying canopy tip / banner tail
      const hFactor = Math.max(0, Math.min(1, (rootY - y) / span));

      // Travelling gust wave across x and y, locked strictly to 0..2π
      const wave = Math.sin(
        phaseRad * cycles - x * 0.22 * dir + y * 0.16,
      );
      const shiftX = Math.round(wave * amp * hFactor * dir);
      const shiftY = wind.verticalWave
        ? Math.round(Math.cos(phaseRad * cycles + x * 0.3) * 0.65 * hFactor)
        : 0;

      const sx = x - shiftX;
      const sy = y - shiftY;
      const di = idx * 4;

      if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
        const sIdx = sy * width + sx;
        if (windMask[sIdx] && snapshot[sIdx * 4 + 3] >= 128) {
          dst[di] = snapshot[sIdx * 4];
          dst[di + 1] = snapshot[sIdx * 4 + 1];
          dst[di + 2] = snapshot[sIdx * 4 + 2];
          dst[di + 3] = snapshot[sIdx * 4 + 3];
          continue;
        }
      }

      // If original pixel was windMask and moved away, clear to alpha (unless adjacent static trunk)
      if (windMask[idx]) {
        dst[di + 3] = 0;
      }
    }
  }

  return { windPixelCount };
}

/**
 * Layer 3B: Looping Pixel-Art Chimney Smoke, Steam & Ember Plumes.
 * Every puff's lifecycle t ∈ [0, 1) wraps strictly modulo 1 across `frameCount` frames,
 * guaranteeing frame N ≡ frame 0 with zero jump or pop.
 */
export function applySmokeEmittersPass(
  buffer: ImageData,
  emissionBuffer: ImageData,
  emitters: SmokeEmitterGizmo[],
  phase01: number,
): { smokePixelCount: number } {
  const active = emitters.filter((e) => e.enabled);
  if (active.length === 0) return { smokePixelCount: 0 };

  const { width, height, data } = buffer;
  const emData = emissionBuffer.data;
  let smokePixelCount = 0;

  for (let ei = 0; ei < active.length; ei++) {
    const em = active[ei];
    const count = Math.max(2, Math.min(12, Math.round(em.puffCount)));
    const rise = Math.max(6, Math.round(em.riseHeight));

    // Paint oldest puffs first so crisp young puffs layer on top
    for (let p = 0; p < count; p++) {
      // Exact periodic lifecycle t in [0, 1)
      const t = (phase01 + p / count) % 1;
      const px = Math.round(
        em.x + em.driftX * t + Math.sin(t * Math.PI * 2 + p * 1.7 + ei) * 1.6,
      );
      const py = Math.round(em.y - rise * t);

      // Radius grows gently then dissipates at top of plume
      const lifeEnv = Math.sin(t * Math.PI);
      const r = Math.max(
        1,
        Math.round(em.puffRadius * (0.55 + lifeEnv * 0.75)),
      );

      // Color ramp by style and age t
      let col: [number, number, number];
      let isEmissiveSpark = false;
      if (em.style === 'steam') {
        col = t < 0.45 ? [232, 244, 252] : t < 0.78 ? [184, 206, 224] : [132, 152, 174];
      } else if (em.style === 'embers') {
        isEmissiveSpark = t < 0.65;
        col = t < 0.3 ? [255, 232, 118] : t < 0.65 ? [246, 120, 42] : [142, 62, 48];
      } else {
        // Classic industrial chimney smoke
        col = t < 0.35 ? [146, 154, 168] : t < 0.7 ? [108, 116, 130] : [76, 84, 98];
      }

      // Draw pixel-snapped circle puff with dither dissipation near top
      const ditherDrop = t > 0.72 ? (t - 0.72) / 0.28 : 0;
      for (let dy = -r; dy <= r; dy++) {
        const y = py + dy;
        if (y < 0 || y >= height) continue;
        for (let dx = -r; dx <= r; dx++) {
          const x = px + dx;
          if (x < 0 || x >= width) continue;
          if (dx * dx + dy * dy > r * r + 0.4) continue;
          if (ditherDrop > 0 && pixelHash(x, y, p * 13 + ei * 7) < ditherDrop * 0.75) {
            continue;
          }

          const idx = (y * width + x) * 4;
          // Crisp highlight on top-left pixel of puff
          const shade = dx + dy < -r * 0.4 ? 22 : dx + dy > r * 0.6 ? -18 : 0;
          data[idx] = Math.min(255, Math.max(0, col[0] + shade));
          data[idx + 1] = Math.min(255, Math.max(0, col[1] + shade));
          data[idx + 2] = Math.min(255, Math.max(0, col[2] + shade));
          data[idx + 3] = 255;
          smokePixelCount++;

          if (isEmissiveSpark) {
            emData[idx] = data[idx];
            emData[idx + 1] = data[idx + 1];
            emData[idx + 2] = data[idx + 2];
            emData[idx + 3] = 255;
          }
        }
      }
    }
  }

  return { smokePixelCount };
}

/**
 * Auto-detects bright / highly saturated neon or lit pixels on a sprite so users can
 * highlight neon signage, glowing eyes, or bright screens with 1 click.
 */
export function autoDetectNeonMask(source: ImageData): Uint8Array {
  const { width, height, data } = source;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    if (data[p + 3] < 128) continue;
    const r = data[p] / 255;
    const g = data[p + 1] / 255;
    const b = data[p + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max > 0 ? (max - min) / max : 0;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;

    // Catch vivid neon tubes (high saturation + bright) OR super bright hot cores/screens
    if ((sat >= 0.48 && max >= 0.62) || luma >= 0.78) {
      mask[i] = 1;
    }
  }
  return mask;
}

/**
 * Layer 4: Emissive Glow, Cyberpunk Neon Buzz, TV Static, CRT Screens,
 * Night-Lit Building Windows & Full-Object Sci-Fi Hologram Projection.
 * Populates BOTH the albedo buffer AND the dedicated pure `emissionBuffer`
 * (ready for Godot 4 CanvasTexture / HDR Glow shader export).
 */
export function applyEmissivePass(
  albedoBuffer: ImageData,
  emissionBuffer: ImageData,
  tile: TileAnimationConfig,
  frameIndex: number,
  phaseRad: number,
): { emissivePixelCount: number } {
  const { width, height, emissiveMask, emissive } = tile;
  if (!emissive.enabled) return { emissivePixelCount: 0 };

  const alb = albedoBuffer.data;
  const em = emissionBuffer.data;
  const tint = parseHexColor(emissive.colorHex) ?? [56, 189, 248];
  const baseStrength = emissive.intensity / 100;
  const cycles = Math.max(1, Math.round(emissive.cycles));
  const safeFrame = ((frameIndex % tile.frameCount) + tile.frameCount) % tile.frameCount;

  let emissivePixelCount = 0;

  // === FULL-OBJECT SCI-FI HOLOGRAM PROJECTION MODE ===
  if (emissive.hologramMode) {
    const srcSnap = new Uint8ClampedArray(alb);
    const scanPeriod = 10;
    const scanOffset = Math.round((safeFrame / tile.frameCount) * cycles * scanPeriod);
    const showCrt = emissive.crtScanlines !== false;

    for (let y = 0; y < height; y++) {
      // Periodic horizontal glitch-jitter on select rows (strictly integer snapped!)
      const rowHash = pixelHash(safeFrame * 17, Math.floor(y / 2), 91);
      const glitchShift = rowHash < 0.07 ? (rowHash < 0.035 ? -2 : 2) : rowHash < 0.12 ? 1 : 0;
      const scanBand = (((y - scanOffset) % scanPeriod) + scanPeriod) % scanPeriod;
      const scanWave = scanBand < 2 ? 1.28 : scanBand === 2 ? 1.08 : 0.86;
      const crtMul = showCrt && (y & 1) === 1 ? 0.56 : 1.0;

      for (let x = 0; x < width; x++) {
        const dstIdx = y * width + x;
        const dp = dstIdx * 4;
        const sx = x - glitchShift;
        if (sx < 0 || sx >= width) {
          alb[dp + 3] = 0;
          continue;
        }
        const sp = (y * width + sx) * 4;
        if (srcSnap[sp + 3] < 128) {
          alb[dp + 3] = 0;
          continue;
        }

        emissivePixelCount++;

        // Detect silhouette rim pixel for crisp bright hologram edge outline!
        const isRim =
          sx === 0 ||
          sx === width - 1 ||
          y === 0 ||
          y === height - 1 ||
          srcSnap[(y * width + (sx - 1)) * 4 + 3] < 128 ||
          srcSnap[(y * width + (sx + 1)) * 4 + 3] < 128 ||
          srcSnap[((y - 1) * width + sx) * 4 + 3] < 128 ||
          srcSnap[((y + 1) * width + sx) * 4 + 3] < 128;

        const luma =
          (0.299 * srcSnap[sp] + 0.587 * srcSnap[sp + 1] + 0.114 * srcSnap[sp + 2]) / 255;
        const shimmer = 0.92 + 0.12 * Math.sin(phaseRad * cycles + y * 0.35);
        const energy =
          (isRim ? 1.32 : 0.38 + luma * 0.78) * scanWave * crtMul * shimmer * (0.55 + baseStrength * 0.55);

        const hr = Math.min(255, Math.round(tint[0] * energy + (isRim ? 65 : 14)));
        const hg = Math.min(255, Math.round(tint[1] * energy + (isRim ? 65 : 18)));
        const hb = Math.min(255, Math.round(tint[2] * energy + (isRim ? 75 : 22)));

        alb[dp] = hr;
        alb[dp + 1] = hg;
        alb[dp + 2] = hb;
        alb[dp + 3] = 255;

        const emScale = Math.min(1, energy * 0.95);
        em[dp] = Math.min(255, Math.round(hr * emScale));
        em[dp + 1] = Math.min(255, Math.round(hg * emScale));
        em[dp + 2] = Math.min(255, Math.round(hb * emScale));
        em[dp + 3] = 255;
      }
    }

    return { emissivePixelCount };
  }

  // Compute spatial/temporal modulation factor in [0.12 .. 1.1] strictly periodic over 0..2π
  const evalMod = (x: number, y: number): number => {
    switch (emissive.pattern) {
      case 'pulse':
        return 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(phaseRad * cycles));
      case 'flicker': {
        const h = pixelHash(safeFrame, Math.floor(x / 6), 41);
        const wave = 0.65 + 0.35 * Math.sin(phaseRad * cycles + y * 0.25);
        return h < 0.14 ? 0.22 : Math.min(1, wave + h * 0.25);
      }
      case 'neon_flicker': {
        // Authentic cyberpunk neon signage hum with brief erratic power-dip buzz
        const frameDip = pixelHash(safeFrame, 7, 193);
        const tubeBuzz = 0.92 + 0.08 * Math.sin(phaseRad * cycles * 3);
        if (frameDip < 0.16) return 0.18;
        if (frameDip < 0.28) return 0.52;
        return tubeBuzz;
      }
      case 'scanline': {
        const period = 8;
        const offset = Math.round((safeFrame / tile.frameCount) * cycles * period);
        const band = (((y - offset) % period) + period) % period;
        return band < 2 ? 1.0 : band < 4 ? 0.68 : 0.35;
      }
      case 'crt_glow': {
        const period = 10;
        const offset = Math.round((safeFrame / tile.frameCount) * cycles * period);
        const band = (((y - offset) % period) + period) % period;
        const sweep = band < 2 ? 1.12 : band === 2 ? 0.92 : 0.78;
        const grain = 0.9 + 0.16 * pixelHash(x, y, safeFrame * 29 + 11);
        return sweep * grain;
      }
      case 'tv_static': {
        return 0.35 + 0.65 * pixelHash(x, y, safeFrame * 53 + 17);
      }
      case 'window_warm': {
        // Warm cozy lit interior building windows with subtle gentle flicker
        return 0.86 + 0.14 * Math.sin(phaseRad * cycles + Math.floor(x / 8) * 1.1);
      }
      case 'lava_flow': {
        const w =
          Math.sin(phaseRad * cycles + (x + y * 2) * 0.32) * 0.5 +
          Math.cos(phaseRad * cycles - (y * 2 - x) * 0.24) * 0.5;
        return 0.35 + 0.65 * (0.5 + 0.5 * w);
      }
    }
  };

  const applyCrtLines =
    emissive.crtScanlines === true ||
    (emissive.crtScanlines !== false &&
      (emissive.pattern === 'tv_static' || emissive.pattern === 'crt_glow'));

  for (let y = 0; y < height; y++) {
    const crtDim = applyCrtLines && (y & 1) === 1 ? 0.62 : 1.0;

    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!emissiveMask[idx]) continue;
      const p = idx * 4;
      if (alb[p + 3] < 128) continue;

      emissivePixelCount++;
      const rawMod = evalMod(x, y);
      const mod = rawMod * baseStrength * crtDim;

      let targetR: number;
      let targetG: number;
      let targetB: number;

      if (emissive.pattern === 'tv_static') {
        // Crisp monochrome or softly tinted animated pixel TV snow!
        const snow = Math.round((36 + rawMod * 219) * crtDim);
        if (emissive.useSourceColor) {
          targetR = snow;
          targetG = snow;
          targetB = snow;
        } else {
          targetR = Math.min(255, Math.round(snow * 0.55 + tint[0] * rawMod * 0.55 * crtDim));
          targetG = Math.min(255, Math.round(snow * 0.55 + tint[1] * rawMod * 0.55 * crtDim));
          targetB = Math.min(255, Math.round(snow * 0.55 + tint[2] * rawMod * 0.55 * crtDim));
        }
      } else if (emissive.pattern === 'crt_glow') {
        const phosphor = Math.min(1.25, mod * 1.1);
        targetR = Math.min(255, Math.round(tint[0] * phosphor + 10));
        targetG = Math.min(255, Math.round(tint[1] * phosphor + 14));
        targetB = Math.min(255, Math.round(tint[2] * phosphor + 16));
      } else if (emissive.pattern === 'window_warm') {
        const wMix = Math.min(1, 0.55 + mod * 0.5);
        targetR = Math.min(255, Math.round(alb[p] * (1 - wMix) + tint[0] * wMix + 18 * mod));
        targetG = Math.min(255, Math.round(alb[p + 1] * (1 - wMix) + tint[1] * wMix + 12 * mod));
        targetB = Math.min(255, Math.round(alb[p + 2] * (1 - wMix) + tint[2] * wMix));
      } else {
        targetR = emissive.useSourceColor
          ? Math.min(255, Math.round(alb[p] * (0.8 + mod * 0.65) + mod * 42))
          : Math.min(255, Math.round(alb[p] * (1 - mod * 0.72) + tint[0] * (mod * 0.92)));
        targetG = emissive.useSourceColor
          ? Math.min(255, Math.round(alb[p + 1] * (0.8 + mod * 0.65) + mod * 42))
          : Math.min(255, Math.round(alb[p + 1] * (1 - mod * 0.72) + tint[1] * (mod * 0.92)));
        targetB = emissive.useSourceColor
          ? Math.min(255, Math.round(alb[p + 2] * (0.8 + mod * 0.65) + mod * 42))
          : Math.min(255, Math.round(alb[p + 2] * (1 - mod * 0.72) + tint[2] * (mod * 0.92)));
      }

      alb[p] = targetR;
      alb[p + 1] = targetG;
      alb[p + 2] = targetB;

      // Write pure emission pixel for Godot 4 emission texture
      const emScale = Math.max(0.15, Math.min(1, mod * 1.15));
      const useTargetForEm =
        emissive.useSourceColor ||
        emissive.pattern === 'tv_static' ||
        emissive.pattern === 'crt_glow' ||
        emissive.pattern === 'window_warm';
      em[p] = Math.min(255, Math.round((useTargetForEm ? targetR : tint[0]) * emScale));
      em[p + 1] = Math.min(255, Math.round((useTargetForEm ? targetG : tint[1]) * emScale));
      em[p + 2] = Math.min(255, Math.round((useTargetForEm ? targetB : tint[2]) * emScale));
      em[p + 3] = 255;
    }
  }

  // Optional crisp 1px pixel-art bloom halo around glowing emissive edges
  if (emissive.bloomHalo && emissivePixelCount > 0) {
    const haloFactor = Math.min(0.45, baseStrength * 0.38);
    const haloTint = tint;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (emissiveMask[idx]) continue;
        const p = idx * 4;
        if (alb[p + 3] < 128) continue;

        const adjEmissive =
          (x > 0 && emissiveMask[idx - 1]) ||
          (x < width - 1 && emissiveMask[idx + 1]) ||
          (y > 0 && emissiveMask[idx - width]) ||
          (y < height - 1 && emissiveMask[idx + width]);

        if (!adjEmissive) continue;
        const mod = evalMod(x, y) * haloFactor;
        const hr = emissive.useSourceColor ? Math.min(255, alb[p] + 70) : haloTint[0];
        const hg = emissive.useSourceColor ? Math.min(255, alb[p + 1] + 60) : haloTint[1];
        const hb = emissive.useSourceColor ? Math.min(255, alb[p + 2] + 50) : haloTint[2];

        alb[p] = Math.min(255, Math.round(alb[p] * (1 - mod) + hr * mod));
        alb[p + 1] = Math.min(255, Math.round(alb[p + 1] * (1 - mod) + hg * mod));
        alb[p + 2] = Math.min(255, Math.round(alb[p + 2] * (1 - mod) + hb * mod));

        // Soft bloom pixel in emission map too
        em[p] = Math.min(255, Math.round(hr * mod * 1.1));
        em[p + 1] = Math.min(255, Math.round(hg * mod * 1.1));
        em[p + 2] = Math.min(255, Math.round(hb * mod * 1.1));
        em[p + 3] = 255;
      }
    }
  }

  return { emissivePixelCount };
}
