import type {
  FrameDebugInfo,
  IsoAxis,
  RenderedTileFrame,
  SplinePoint,
  TileAnimationConfig,
} from '../types/studio';
import { extractWaterPalette } from './colorMath';
import { applyMechanicalPass } from './mechanicalAnimator';
import { generateIsometricNormalAndSpecularMaps } from './normalMapGenerator';
import { quantizeImageDataToPalette, resolveActivePalette } from './paletteQuantizer';
import {
  applyEmissivePass,
  applySmokeEmittersPass,
  applyWindSwayPass,
} from './windEmissiveAnimator';
import {
  applyWeatherAndSeasonPass,
  applyWeatherSpecularAdjustments,
} from './weatherAnimator';

interface SplineSample {
  x: number;
  y: number;
  s: number; // cumulative arc length in pixels
  tx: number; // unit tangent x
  ty: number; // unit tangent y
}

/**
 * Evaluates a Catmull-Rom spline into dense arc-length parameterized samples.
 */
export function sampleCatmullRomSpline(
  points: SplinePoint[],
  samplesPerSegment = 24,
): SplineSample[] {
  if (points.length < 2) return [];

  const raw: Array<{ x: number; y: number }> = [];
  const n = points.length;

  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];

    for (let j = 0; j < samplesPerSegment; j++) {
      const t = j / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      raw.push({ x, y });
    }
  }
  raw.push({ x: points[n - 1].x, y: points[n - 1].y });

  const result: SplineSample[] = [];
  let totalS = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) {
      totalS += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    }
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    result.push({
      x: raw[i].x,
      y: raw[i].y,
      s: totalS,
      tx: dx / len,
      ty: dy / len,
    });
  }
  return result;
}

/**
 * 26.57° isometric 2:1 axis vectors (exact integer lattice steps).
 */
export function getIsoAxisVector(axis: IsoAxis): { vx: number; vy: number } {
  switch (axis) {
    case 'NE':
      return { vx: 2, vy: -1 };
    case 'NW':
      return { vx: -2, vy: -1 };
    case 'SE':
      return { vx: 2, vy: 1 };
    case 'SW':
      return { vx: -2, vy: 1 };
  }
}

/**
 * Deterministic integer hash in [0, 1) for crisp pixel-art sparkles and foam.
 */
function pixelHash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

/**
 * Finds the nearest valid water pixel when an integer displacement steps onto land or out of bounds.
 * Guarantees locked land/bridges/depth-walls NEVER bleed into animated water.
 */
function sampleWaterPixelSafe(
  srcData: Uint8ClampedArray,
  waterMask: Uint8Array,
  width: number,
  height: number,
  targetX: number,
  targetY: number,
  fallbackX: number,
  fallbackY: number,
): [number, number, number, number] {
  const tx = Math.round(targetX);
  const ty = Math.round(targetY);
  if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
    const idx = ty * width + tx;
    if (waterMask[idx] && srcData[idx * 4 + 3] >= 128) {
      const p = idx * 4;
      return [srcData[p], srcData[p + 1], srcData[p + 2], srcData[p + 3]];
    }
  }
  // Try half-step back toward origin pixel before falling back
  const hx = Math.round((tx + fallbackX) * 0.5);
  const hy = Math.round((ty + fallbackY) * 0.5);
  if (hx >= 0 && hx < width && hy >= 0 && hy < height) {
    const hIdx = hy * width + hx;
    if (waterMask[hIdx] && srcData[hIdx * 4 + 3] >= 128) {
      const p = hIdx * 4;
      return [srcData[p], srcData[p + 1], srcData[p + 2], srcData[p + 3]];
    }
  }
  const fi = (fallbackY * width + fallbackX) * 4;
  return [srcData[fi], srcData[fi + 1], srcData[fi + 2], srcData[fi + 3]];
}

/**
 * Quantized pixel-art brightness step (snaps to discrete luminance offsets, zero smooth blurring).
 */
function tintPixelStepped(
  r: number,
  g: number,
  b: number,
  step: -1 | 0 | 1 | 2,
  brightColor: [number, number, number],
  deepColor: [number, number, number],
): [number, number, number] {
  if (step === 0) return [r, g, b];
  if (step === -1) {
    return [
      Math.round(r * 0.72 + deepColor[0] * 0.28),
      Math.round(g * 0.72 + deepColor[1] * 0.28),
      Math.round(b * 0.76 + deepColor[2] * 0.24),
    ];
  }
  if (step === 1) {
    return [
      Math.round(r * 0.55 + brightColor[0] * 0.45),
      Math.round(g * 0.55 + brightColor[1] * 0.45),
      Math.round(b * 0.55 + brightColor[2] * 0.45),
    ];
  }
  // step === 2 (crest highlight)
  return [
    Math.min(255, Math.round(brightColor[0] * 0.72 + 72)),
    Math.min(255, Math.round(brightColor[1] * 0.75 + 68)),
    Math.min(255, Math.round(brightColor[2] * 0.78 + 64)),
  ];
}

/**
 * Renders a single strictly pixel-snapped, periodic-phase animation frame for a tile
 * using the unified Multi-Layer Compositing pipeline:
 *  1. Water & Foam (if waterLayerEnabled)
 *  2. Mechanical Rotors & Treads (if mechanicalLayerEnabled)
 *  3. Wind Foliage/Banner Sway (if wind.enabled)
 *  4. Looping Smoke / Steam / Ember Emitters (if any emitter enabled)
 *  5. Emissive Glow / Neon / Scanline / Torchlight (if emissive.enabled)
 *  6. Strict Indexed Palette Lock (if paletteLock.mode !== 'off')
 *  7. 2:1 Isometric Tangent-Space Normal Map generation
 */
export function renderTileFrame(
  tile: TileAnimationConfig,
  frameIndex: number,
): RenderedTileFrame {
  const { width, height, sourceImageData, waterMask, foamMask, frameCount } = tile;
  const srcData = sourceImageData.data;
  const out = new ImageData(new Uint8ClampedArray(srcData), width, height);
  const emissionBuffer = new ImageData(width, height);
  const dst = out.data;

  const safeFrame = ((frameIndex % frameCount) + frameCount) % frameCount;
  const phase01 = safeFrame / frameCount; // exact rational in [0, 1)
  const phaseRad = phase01 * Math.PI * 2;
  const phaseDeg = phase01 * 360;

  let totalOpaquePixels = 0;
  for (let i = 0; i < width * height; i++) {
    if (srcData[i * 4 + 3] >= 128) totalOpaquePixels++;
  }

  let waterPixelCount = 0;
  let foamPixelCount = 0;
  let shorelinePixelCount = 0;
  let primaryOffsetX = 0;
  let primaryOffsetY = 0;
  let waterlineBobY = 0;
  const activeLayers: string[] = [];

  // =========================================================================
  // LAYER 1: ISOMETRIC WATER, SHORELINE & FOAM
  // =========================================================================
  if (tile.waterLayerEnabled) {
    activeLayers.push('Water');
    const palette = extractWaterPalette(sourceImageData, waterMask);

    const shorelineMap = new Uint8Array(width * height);
    const frontSeamY = new Int16Array(width).fill(-1);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const isOpaque = srcData[idx * 4 + 3] >= 128;

        if (foamMask[idx]) foamPixelCount++;
        if (!waterMask[idx] || !isOpaque) continue;

        waterPixelCount++;
        if (y > frontSeamY[x]) {
          frontSeamY[x] = y;
        }

        let touchesLand = false;
        if (x > 0 && !waterMask[idx - 1] && srcData[(idx - 1) * 4 + 3] >= 128) touchesLand = true;
        else if (x < width - 1 && !waterMask[idx + 1] && srcData[(idx + 1) * 4 + 3] >= 128)
          touchesLand = true;
        else if (y > 0 && !waterMask[idx - width] && srcData[(idx - width) * 4 + 3] >= 128)
          touchesLand = true;
        else if (y < height - 1 && !waterMask[idx + width] && srcData[(idx + width) * 4 + 3] >= 128)
          touchesLand = true;

        if (touchesLand) {
          shorelineMap[idx] = 1;
          shorelinePixelCount++;
        }
      }
    }

    const splineSamples =
      tile.motionMode === 'spline_flow' && tile.splinePoints.length >= 2
        ? sampleCatmullRomSpline(tile.splinePoints, 20)
        : [];

    const wavePeriod = Math.max(6, Math.round(tile.wavelength));
    const amp = Math.max(0, Math.round(tile.amplitude));
    const flowCycles = Math.max(1, Math.round(tile.flowCycles));
    const axisVec = getIsoAxisVector(tile.isoAxis);

    if (tile.motionMode === 'diamond_ripple') {
      primaryOffsetX = Math.round(Math.sin(phaseRad) * amp);
      primaryOffsetY = Math.round(Math.cos(phaseRad) * Math.max(1, Math.floor(amp * 0.5)));
    } else if (tile.motionMode === 'directional_flow') {
      const stepCount = Math.round(phase01 * flowCycles * Math.max(2, Math.round(wavePeriod / 2)));
      primaryOffsetX = axisVec.vx * stepCount;
      primaryOffsetY = axisVec.vy * stepCount;
    } else if (tile.motionMode === 'spline_flow') {
      const travel = Math.round(phase01 * flowCycles * wavePeriod);
      primaryOffsetX = travel;
      primaryOffsetY = Math.round(Math.sin(phaseRad) * amp);
    } else if (tile.motionMode === 'radial_swirl') {
      primaryOffsetX = Math.round(Math.cos(phaseRad * tile.swirlDirection) * amp);
      primaryOffsetY = Math.round(Math.sin(phaseRad * tile.swirlDirection) * amp);
    }

    waterlineBobY = tile.waterlineBob ? Math.round(Math.sin(phaseRad)) : 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (!waterMask[idx] || srcData[idx * 4 + 3] < 128) continue;

        let sx = x;
        let sy = y;
        let colorStep: -1 | 0 | 1 | 2 = 0;
        let sparkleTrigger = false;

        if (tile.motionMode === 'diamond_ripple') {
          const u = x + 2 * y;
          const v = 2 * y - x;

          const kU = (Math.PI * 2) / (wavePeriod * 2);
          const kV = (Math.PI * 2) / (wavePeriod * 2);

          const wave1 = Math.sin(u * kU - phaseRad * flowCycles);
          const wave2 = Math.sin(v * kV + phaseRad * flowCycles);
          const combined = (wave1 + wave2) * 0.5;

          const dispStep = Math.round(wave1 * amp);
          sx = x + dispStep;
          sy = y + Math.round(wave2 * Math.max(0, Math.floor(amp * 0.5)));

          if (combined > 0.62) colorStep = 2;
          else if (combined > 0.28) colorStep = 1;
          else if (combined < -0.52) colorStep = -1;

          if (tile.sparkleIntensity > 0) {
            const cellU = Math.floor(u / 4);
            const cellV = Math.floor(v / 4);
            const h = pixelHash(cellU, cellV, 17);
            const glintWave = Math.sin(phaseRad + h * Math.PI * 2);
            const threshold = 1 - (tile.sparkleIntensity / 100) * 0.24;
            if (glintWave > 0.88 && h > threshold && ((x + y) & 1) === 0) {
              sparkleTrigger = true;
            }
          }
        } else if (tile.motionMode === 'directional_flow') {
          const along = x * axisVec.vx + y * axisVec.vy * 4;
          const across = x * -axisVec.vy + y * axisVec.vx;

          const spatialPeriod = wavePeriod * 4;
          const scrollPhase = (along / spatialPeriod) * Math.PI * 2 - phaseRad * flowCycles;
          const laneMod = Math.sin((across / Math.max(4, wavePeriod * 0.7)) * Math.PI * 2);

          const latticeStep = Math.round(Math.sin(scrollPhase + laneMod) * amp);
          sx = x - Math.sign(axisVec.vx) * latticeStep;
          sy = y - Math.sign(axisVec.vy) * Math.round(latticeStep * 0.5);

          const streakVal =
            Math.sin(scrollPhase) * 0.65 + Math.sin(scrollPhase * 2 + laneMod * 2) * 0.35;
          if (streakVal > 0.68) colorStep = 2;
          else if (streakVal > 0.25) colorStep = 1;
          else if (streakVal < -0.55) colorStep = -1;

          if (tile.sparkleIntensity > 0) {
            const stepShift = Math.round(phase01 * flowCycles * wavePeriod);
            const gx = x - axisVec.vx * stepShift;
            const gy = y - axisVec.vy * stepShift;
            const wrapSpan = Math.max(4, wavePeriod * 2);
            const mx = ((gx % wrapSpan) + wrapSpan) % wrapSpan;
            const my = ((gy % wrapSpan) + wrapSpan) % wrapSpan;
            const h = pixelHash(Math.floor(mx / 2), my, 31);
            if (h > 1 - (tile.sparkleIntensity / 100) * 0.08 && streakVal > 0.15) {
              sparkleTrigger = true;
            }
          }
        } else if (tile.motionMode === 'spline_flow') {
          if (splineSamples.length >= 2) {
            let bestDistSq = Infinity;
            let bestSample = splineSamples[0];
            for (let i = 0; i < splineSamples.length; i++) {
              const sp = splineSamples[i];
              const dx = x - sp.x;
              const dy = (y - sp.y) * 2;
              const d2 = dx * dx + dy * dy;
              if (d2 < bestDistSq) {
                bestDistSq = d2;
                bestSample = sp;
              }
            }

            const dist = Math.sqrt(bestDistSq);
            const cross = (x - bestSample.x) * -bestSample.ty + (y - bestSample.y) * bestSample.tx;
            const flowPhase =
              (bestSample.s / wavePeriod) * Math.PI * 2 - phaseRad * flowCycles;
            const laneRipple = Math.sin((cross / Math.max(3, wavePeriod * 0.45)) * Math.PI * 2);

            const adv = Math.round(Math.sin(flowPhase + laneRipple * 0.6) * amp);
            sx = x - Math.round(bestSample.tx * adv);
            sy = y - Math.round(bestSample.ty * adv);

            const bankFalloff = Math.max(0.35, 1 - dist / Math.max(12, width * 0.65));
            const waveVal =
              (Math.sin(flowPhase) * 0.65 + Math.cos(flowPhase * 2 + cross * 0.45) * 0.35) *
              bankFalloff;

            if (waveVal > 0.56) colorStep = 2;
            else if (waveVal > 0.22) colorStep = 1;
            else if (waveVal < -0.45) colorStep = -1;

            if (tile.sparkleIntensity > 0) {
              const sBucket = Math.floor(
                ((bestSample.s - phase01 * flowCycles * wavePeriod) % wavePeriod + wavePeriod) %
                  wavePeriod,
              );
              const cBucket = Math.round(cross * 0.5);
              const h = pixelHash(sBucket, cBucket, 53);
              if (h > 1 - (tile.sparkleIntensity / 100) * 0.1 && waveVal > 0.15) {
                sparkleTrigger = true;
              }
            }
          }
        } else if (tile.motionMode === 'radial_swirl') {
          const cx = tile.swirlCenter.x;
          const cy = tile.swirlCenter.y;
          const dx = x - cx;
          const dyIso = (y - cy) * 2;
          const r = Math.hypot(dx, dyIso);
          const angle = Math.atan2(dyIso, dx);
          const dir = tile.swirlDirection;
          const arms = 3;
          const twist = tile.swirlTwist * 0.24;

          const spiralPhase = arms * angle + r * twist - dir * phaseRad * flowCycles;
          const spiralVal = Math.sin(spiralPhase);

          if (r > 1.5) {
            const tx = -dyIso / r;
            const ty = dx / (r * 2);
            const shift = Math.round(Math.sin(spiralPhase) * amp * dir);
            sx = x + Math.round(tx * shift);
            sy = y + Math.round(ty * shift);
          }

          if (r < 3.5) {
            colorStep = -1;
          } else if (spiralVal > 0.66) {
            colorStep = 2;
          } else if (spiralVal > 0.24) {
            colorStep = 1;
          } else if (spiralVal < -0.58) {
            colorStep = -1;
          }

          if (tile.sparkleIntensity > 0 && r > 3.5) {
            const rotAngle = angle - dir * phaseRad * flowCycles;
            const sector = ((Math.floor((rotAngle / (Math.PI * 2)) * 24) % 24) + 24) % 24;
            const ring = Math.floor(r / 3);
            const h = pixelHash(sector, ring, 79);
            if (h > 1 - (tile.sparkleIntensity / 100) * 0.12 && spiralVal > 0.2) {
              sparkleTrigger = true;
            }
          }
        }

        const [sr, sg, sb, sa] = sampleWaterPixelSafe(
          srcData,
          waterMask,
          width,
          height,
          sx,
          sy,
          x,
          y,
        );

        let [fr, fg, fb] = tintPixelStepped(
          sr,
          sg,
          sb,
          colorStep,
          palette.bright,
          palette.deep,
        );

        if (sparkleTrigger) {
          [fr, fg, fb] = palette.glint;
        }

        if (tile.shorelineHighlights && shorelineMap[idx]) {
          const shorePhase = Math.sin(phaseRad * flowCycles + (x * 0.55 + y * 0.85));
          if (shorePhase > 0.42) {
            [fr, fg, fb] = palette.foamBright;
          } else if (shorePhase > 0.05) {
            [fr, fg, fb] = palette.foamCyan;
          }
        }

        const di = idx * 4;
        dst[di] = fr;
        dst[di + 1] = fg;
        dst[di + 2] = fb;
        dst[di + 3] = sa;
      }
    }

    if (tile.waterlineBob && tile.motionMode === 'diamond_ripple') {
      for (let x = 0; x < width; x++) {
        const seamY = frontSeamY[x];
        if (seamY <= 0 || seamY >= height - 1) continue;

        const belowIdx = (seamY + 1) * width + x;
        const hasDepthWallBelow = !waterMask[belowIdx] && srcData[belowIdx * 4 + 3] >= 128;
        if (!hasDepthWallBelow) continue;

        const localBob = Math.round(Math.sin(phaseRad * flowCycles + x * 0.28));
        const seamIdx = seamY * width + x;

        if (localBob > 0) {
          const di = belowIdx * 4;
          dst[di] = palette.bright[0];
          dst[di + 1] = palette.bright[1];
          dst[di + 2] = palette.bright[2];
          dst[di + 3] = 255;
        } else if (localBob < 0) {
          const wallP = belowIdx * 4;
          const seamP = seamIdx * 4;
          dst[seamP] = srcData[wallP];
          dst[seamP + 1] = srcData[wallP + 1];
          dst[seamP + 2] = srcData[wallP + 2];
          dst[seamP + 3] = srcData[wallP + 3];

          if (seamY > 1 && waterMask[(seamY - 1) * width + x]) {
            const aboveP = ((seamY - 1) * width + x) * 4;
            dst[aboveP] = palette.bright[0];
            dst[aboveP + 1] = palette.bright[1];
            dst[aboveP + 2] = palette.bright[2];
          }
        }
      }
    }

    if (tile.foamDensity > 0 && foamPixelCount > 0) {
      const densityNorm = tile.foamDensity / 100;
      const cascadePeriod = 8;
      const cascadeOffset = Math.round(phase01 * flowCycles * cascadePeriod);

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x;
          if (!foamMask[idx]) continue;
          const p = idx * 4;
          if (srcData[p + 3] < 128) continue;

          const hasFoamAbove = y > 0 && foamMask[idx - width] === 1;
          const hasFoamBelow = y < height - 1 && foamMask[idx + width] === 1;
          const isVerticalDrop = hasFoamAbove && hasFoamBelow;

          const shiftedY = isVerticalDrop
            ? (((y - cascadeOffset) % cascadePeriod) + cascadePeriod) % cascadePeriod
            : y;

          const bubbleWave = Math.sin(
            phaseRad * flowCycles + (x * 0.9 + shiftedY * 1.15) + pixelHash(x, shiftedY, 91) * 4,
          );
          const h = pixelHash(x, shiftedY, 103);

          const whiteCut = 0.65 - densityNorm * 0.48;
          const cyanCut = 0.2 - densityNorm * 0.45;

          if (bubbleWave > whiteCut || h > 1 - densityNorm * 0.34) {
            dst[p] = palette.foamBright[0];
            dst[p + 1] = palette.foamBright[1];
            dst[p + 2] = palette.foamBright[2];
            dst[p + 3] = 255;
          } else if (bubbleWave > cyanCut) {
            dst[p] = palette.foamCyan[0];
            dst[p + 1] = palette.foamCyan[1];
            dst[p + 2] = palette.foamCyan[2];
            dst[p + 3] = 255;
          }
        }
      }
    }
  }

  // =========================================================================
  // LAYER 2: MECHANICAL ROTORS & CLOSED-LOOP TREADS
  // =========================================================================
  let mechStats = {
    rotorPixelCount: 0,
    treadPixelCount: 0,
    totalAnimatedMech: 0,
    activeRotorCount: 0,
    activeTreadCount: 0,
    primaryRotorAngleDeg: 0,
    primaryRotorSymmetry: 1,
    primaryTreadShiftPx: 0,
  };
  if (tile.mechanicalLayerEnabled) {
    mechStats = applyMechanicalPass(out, tile, safeFrame);
    if (mechStats.activeRotorCount > 0 || mechStats.activeTreadCount > 0) {
      activeLayers.push('Mech');
    }
  }

  // =========================================================================
  // LAYER 3A: PIXEL-SNAPPED WIND SWAY (FOLIAGE / BANNERS)
  // =========================================================================
  const { windPixelCount } = applyWindSwayPass(out, tile, phaseRad);
  if (tile.wind.enabled && windPixelCount > 0) {
    activeLayers.push('Wind');
  }

  // =========================================================================
  // LAYER 3B: LOOPING CHIMNEY SMOKE / STEAM / EMBERS
  // =========================================================================
  const { smokePixelCount } = applySmokeEmittersPass(
    out,
    emissionBuffer,
    tile.smokeEmitters,
    phase01,
  );
  if (smokePixelCount > 0) {
    activeLayers.push('Smoke');
  }

  // =========================================================================
  // LAYER 4: EMISSIVE GLOW / NEON FLICKER / SCANLINE / TORCHLIGHT
  // =========================================================================
  const { emissivePixelCount } = applyEmissivePass(
    out,
    emissionBuffer,
    tile,
    safeFrame,
    phaseRad,
  );
  if (tile.emissive.enabled && emissivePixelCount > 0) {
    activeLayers.push('Glow');
  }

  // =========================================================================
  // LAYER 4B: DYNAMIC WEATHER, SEASONS & TIME-OF-DAY ATMOSPHERIC PASS
  // =========================================================================
  const weatherResult = applyWeatherAndSeasonPass(out, emissionBuffer, tile, phase01);
  if (weatherResult.activeLabel) {
    activeLayers.push(weatherResult.activeLabel);
  }

  // =========================================================================
  // LAYER 5: STRICT INDEXED PALETTE LOCK & QUANTIZATION
  // =========================================================================
  let paletteColorCount = 0;
  if (tile.paletteLock.mode !== 'off') {
    const activePalette = resolveActivePalette(sourceImageData, tile.paletteLock);
    paletteColorCount = quantizeImageDataToPalette(out, activePalette);
    if (paletteColorCount > 0) {
      activeLayers.push(`Pal(${paletteColorCount})`);
    }
  }

  // =========================================================================
  // LAYER 6: AUTO-GENERATED 2:1 ISOMETRIC NORMAL + RGB SPECULAR MAPS
  // =========================================================================
  const { normalImageData, specularImageData } =
    generateIsometricNormalAndSpecularMaps(out, tile, safeFrame);

  if (tile.weather?.enabled) {
    applyWeatherSpecularAdjustments(
      specularImageData,
      weatherResult.wetSpecularBoost,
      weatherResult.matteOverrideMask,
    );
  }

  const animatedCount = Math.min(
    totalOpaquePixels,
    waterPixelCount + mechStats.totalAnimatedMech + windPixelCount + emissivePixelCount,
  );

  const debug: FrameDebugInfo = {
    frameIndex: safeFrame,
    frameCount,
    phaseRad,
    phaseDeg,
    primaryOffsetX: tile.waterLayerEnabled ? primaryOffsetX : mechStats.primaryTreadShiftPx,
    primaryOffsetY,
    waterlineBobY,
    waterPixelCount,
    foamPixelCount,
    shorelinePixelCount,
    lockedPixelCount: Math.max(0, totalOpaquePixels - animatedCount),
    totalOpaquePixels,
    loopClosed: true,
    category: tile.motionCategory,
    activeLayers: activeLayers.length > 0 ? activeLayers : ['Static'],
    rotorPixelCount: mechStats.rotorPixelCount,
    treadPixelCount: mechStats.treadPixelCount,
    activeRotorCount: mechStats.activeRotorCount,
    activeTreadCount: mechStats.activeTreadCount,
    primaryRotorAngleDeg: mechStats.primaryRotorAngleDeg,
    primaryRotorSymmetry: mechStats.primaryRotorSymmetry,
    primaryTreadShiftPx: mechStats.primaryTreadShiftPx,
    windPixelCount,
    smokePixelCount,
    emissivePixelCount,
    weatherPixelCount: weatherResult.weatherPixelCount,
    paletteColorCount,
  };

  return {
    imageData: out,
    emissionImageData: emissionBuffer,
    normalImageData,
    specularImageData,
    debug,
  };
}

/**
 * Renders all frames [0 .. frameCount-1] for a given tile configuration.
 */
export function renderAllTileFrames(tile: TileAnimationConfig): RenderedTileFrame[] {
  const frames: RenderedTileFrame[] = [];
  for (let f = 0; f < tile.frameCount; f++) {
    frames.push(renderTileFrame(tile, f));
  }
  return frames;
}
