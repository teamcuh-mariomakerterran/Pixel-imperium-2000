import type { BiomeTransitionStyle } from '../types/studio';

export interface AutoTileGenerationOptions {
  style: BiomeTransitionStyle;
  /** Output cell size (strictly nearest-neighbor normalized) */
  targetSize: 64 | 128;
  /** Width of organic dither / shoreline transition zone (4..40) */
  seamWidth: number;
  /** Organic wobble / jaggedness along seams (0..100) */
  noiseRoughness: number;
  /** Deterministic pattern seed (1..99) */
  seed: number;
  /** Vertical pixel alignment tweak for Biome A (-32..+32) */
  offsetAY: number;
  /** Vertical pixel alignment tweak for Biome B (-32..+32) */
  offsetBY: number;
  /** Whether Biome A has tall vertical canopy/cliff overhang above the top diamond */
  biomeAHasOverhang: boolean;
  /** Whether Biome B is a water body (enables wet foam / splash colors) */
  biomeBIsWater: boolean;
  /** Optional override for isometric diamond center Y (in targetSize coordinates) */
  diamondCenterY: number;
}

export interface GeneratedTransitionTile {
  cornerMask: number; // 0..15 (bit0=N, bit1=E, bit2=S, bit3=W)
  row: number; // 0..3 in 4x4 grid
  col: number; // 0..3 in 4x4 grid
  label: string;
  imageData: ImageData;
  /** 1 where Biome A is visible, 0 where Biome B is visible */
  biomeAMask: Uint8Array;
  /** 1 along generated shoreline foam or waterfall splash pixels */
  seamFoamMask: Uint8Array;
}

export interface GeneratedAutoTileSet {
  width: number; // 4 * cellSize
  height: number; // 4 * cellSize
  cellSize: number;
  sheetImageData: ImageData;
  tiles: GeneratedTransitionTile[];
}

// Crisp 4x4 Bayer ordered dithering matrix normalized to [0..1)
const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

const CORNER_MASK_LABELS: Record<number, string> = {
  0: 'Pure Base (B)',
  1: 'Corner N',
  2: 'Corner E',
  3: 'Edge NE',
  4: 'Corner S',
  5: 'Bridge N+S',
  6: 'Edge SE',
  7: 'Inner Cut W',
  8: 'Corner W',
  9: 'Edge NW',
  10: 'Bridge E+W',
  11: 'Inner Cut S',
  12: 'Edge SW',
  13: 'Inner Cut E',
  14: 'Inner Cut N',
  15: 'Pure Primary (A)',
};

/**
 * Deterministic hash in [-1, 1] for integer coordinates.
 */
function hash2i(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return (((h ^ (h >> 16)) >>> 0) / 4294967295) * 2 - 1;
}

/**
 * Smooth 1D value noise in [-1, 1] that vanishes at endpoints (0 and 1)
 * so shared isometric edges match pixel-for-pixel across adjacent tiles!
 */
function symmetricEdgeNoise(t: number, freq: number, seed: number): number {
  const ct = Math.max(0, Math.min(1, t));
  const envelope = Math.sin(ct * Math.PI); // 0 at both corners -> pins corners strictly
  const pos = ct * freq;
  const i0 = Math.floor(pos);
  const f = pos - i0;
  const s = f * f * (3 - 2 * f);
  const n0 = hash2i(i0, 11, seed);
  const n1 = hash2i(i0 + 1, 11, seed);
  return (n0 + (n1 - n0) * s) * envelope;
}

/**
 * Smooth 2D interior noise in [-1, 1] that vanishes on all 4 diamond borders
 * so tile seams remain 100% seamless while interiors feel organic.
 */
function interiorNoise2D(u: number, v: number, freq: number, seed: number): number {
  const cu = Math.max(0, Math.min(1, u));
  const cv = Math.max(0, Math.min(1, v));
  const env = Math.sin(cu * Math.PI) * Math.sin(cv * Math.PI);
  if (env <= 0.001) return 0;

  const px = cu * freq;
  const py = cv * freq;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2i(x0, y0, seed + 37);
  const n10 = hash2i(x0 + 1, y0, seed + 37);
  const n01 = hash2i(x0, y0 + 1, seed + 37);
  const n11 = hash2i(x0 + 1, y0 + 1, seed + 37);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return (nx0 + (nx1 - nx0) * sy) * env;
}

/**
 * Scales a tile strictly using nearest-neighbor sampling (zero blur/anti-aliasing)
 * and applies an integer vertical shift so two different biomes align at their isometric diamond rim.
 */
export function normalizeTileNearest(
  src: ImageData,
  targetSize: number,
  shiftY: number,
): ImageData {
  const out = new ImageData(targetSize, targetSize);
  const sData = src.data;
  const dData = out.data;
  const sw = src.width;
  const sh = src.height;
  const intShiftY = Math.round(shiftY);

  for (let y = 0; y < targetSize; y++) {
    const shiftedY = y - intShiftY;
    if (shiftedY < 0 || shiftedY >= targetSize) continue;
    const sy = Math.min(sh - 1, Math.floor((shiftedY * sh) / targetSize));
    for (let x = 0; x < targetSize; x++) {
      const sx = Math.min(sw - 1, Math.floor((x * sw) / targetSize));
      const sp = (sy * sw + sx) * 4;
      if (sData[sp + 3] < 128) continue;
      const dp = (y * targetSize + x) * 4;
      dData[dp] = sData[sp];
      dData[dp + 1] = sData[sp + 1];
      dData[dp + 2] = sData[sp + 2];
      dData[dp + 3] = 255;
    }
  }
  return out;
}

/**
 * Computes the edge-seamless dual-biome scalar field `f` in [~0..1] for isometric coordinates (u, v).
 * Returns >= 0.5 where Biome A dominates, < 0.5 where Biome B dominates.
 */
function evalTransitionField(
  uRaw: number,
  vRaw: number,
  cornerMask: number,
  roughness: number,
  seed: number,
  style: BiomeTransitionStyle,
): number {
  const u = Math.max(0, Math.min(1, uRaw));
  const v = Math.max(0, Math.min(1, vRaw));

  const cN = (cornerMask & 1) !== 0 ? 1 : 0; // (u=0, v=0)
  const cE = (cornerMask & 2) !== 0 ? 1 : 0; // (u=1, v=0)
  const cS = (cornerMask & 4) !== 0 ? 1 : 0; // (u=1, v=1)
  const cW = (cornerMask & 8) !== 0 ? 1 : 0; // (u=0, v=1)

  const base =
    cN * (1 - u) * (1 - v) +
    cE * u * (1 - v) +
    cS * u * v +
    cW * (1 - u) * v;

  // Keep pure tiles 100% untouched
  if (cornerMask === 0) return 0;
  if (cornerMask === 15) return 1;

  // Shared edge noise ensures adjacent tiles match seamlessly at u=0/1 and v=0/1
  const roughNorm = roughness / 100;
  const edgeFreq = style === 'cracked_curb' ? 9 : 5;
  const intFreq = style === 'cracked_curb' ? 12 : 6;

  // Only wobble along edges that actually transition (one corner 0, one corner 1)
  const edgeNWActive = cN !== cW ? 1 : 0;
  const edgeSEActive = cE !== cS ? 1 : 0;
  const edgeNEActive = cN !== cE ? 1 : 0;
  const edgeSWActive = cW !== cS ? 1 : 0;

  const wU =
    (1 - u) * edgeNWActive * symmetricEdgeNoise(v, edgeFreq, seed + 101) +
    u * edgeSEActive * symmetricEdgeNoise(v, edgeFreq, seed + 101);
  const wV =
    (1 - v) * edgeNEActive * symmetricEdgeNoise(u, edgeFreq, seed + 211) +
    v * edgeSWActive * symmetricEdgeNoise(u, edgeFreq, seed + 211);

  const interior =
    interiorNoise2D(u, v, intFreq, seed) * 0.7 +
    interiorNoise2D(u, v, intFreq * 2, seed + 53) * 0.3;

  const amp = (style === 'cracked_curb' ? 0.14 : 0.24) * roughNorm;
  return base + (wU * 0.65 + wV * 0.65 + interior) * amp;
}

/**
 * Generates a single transition tile for a given 4-corner bitmask (0..15).
 */
function renderTransitionTile(
  normA: ImageData,
  normB: ImageData,
  cornerMask: number,
  opts: AutoTileGenerationOptions,
): GeneratedTransitionTile {
  const size = opts.targetSize;
  const out = new ImageData(size, size);
  const aData = normA.data;
  const bData = normB.data;
  const dst = out.data;

  const biomeAMask = new Uint8Array(size * size);
  const seamFoamMask = new Uint8Array(size * size);

  const row = Math.floor(cornerMask / 4);
  const col = cornerMask % 4;

  // Pure Biome B (mask 0) or Pure Biome A (mask 15) — exact pixel copy!
  if (cornerMask === 0 || cornerMask === 15) {
    const src = cornerMask === 15 ? aData : bData;
    for (let i = 0; i < size * size; i++) {
      const p = i * 4;
      dst[p] = src[p];
      dst[p + 1] = src[p + 1];
      dst[p + 2] = src[p + 2];
      dst[p + 3] = src[p + 3];
      if (src[p + 3] >= 128 && cornerMask === 15) {
        biomeAMask[i] = 1;
      }
    }
    return {
      cornerMask,
      row,
      col,
      label: CORNER_MASK_LABELS[cornerMask],
      imageData: out,
      biomeAMask,
      seamFoamMask,
    };
  }

  const cx = (size - 1) * 0.5;
  const rx = size * 0.5;
  const ry = size * 0.25;
  const cy = opts.diamondCenterY;

  // Transition band width in normalized [0..1] field units
  const bandHalf = Math.max(0.03, (opts.seamWidth / 100) * 0.42);
  const overhangShiftPx = opts.biomeAHasOverhang ? Math.round(size * 0.16) : 0;

  // Precompute ground surface decision per (x, y)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const aAlpha = aData[p + 3] >= 128;
      const bAlpha = bData[p + 3] >= 128;
      if (!aAlpha && !bAlpha) continue;

      const dx = (x - cx) / rx;
      const absDx = Math.abs(dx);
      const topRimY = cy - ry * (1 - absDx);
      const bottomRimY = cy + ry * (1 - absDx);

      const isAboveTopDiamond = y < topRimY;
      const isDepthWall = y > bottomRimY;

      let evalY = y;
      if (isDepthWall) {
        // Clamp depth wall vertically up to the front isometric rim so walls match top edges cleanly
        evalY = bottomRimY;
      } else if (isAboveTopDiamond) {
        // Project tall tree canopies / mountain peaks down onto their ground root inside the diamond
        evalY = Math.min(bottomRimY, Math.max(topRimY, y + overhangShiftPx));
      }

      const dy = (evalY - cy) / ry;
      const u = (dx + dy + 1) * 0.5;
      const v = (dy - dx + 1) * 0.5;

      const f = evalTransitionField(
        u,
        v,
        cornerMask,
        opts.noiseRoughness,
        opts.seed,
        opts.style,
      );

      // Determine pixel choice based on Transition Style
      const bayer = BAYER_4X4[y & 3][x & 3];
      let useA = false;
      let tintMode: 'none' | 'embankment' | 'shadow' | 'foam' | 'waterfall_mist' | 'curb_crack' =
        'none';

      if (opts.style === 'organic_dither') {
        const t = (f - (0.5 - bandHalf)) / Math.max(0.001, bandHalf * 2);
        useA = t > bayer;
      } else if (opts.style === 'canopy_feather') {
        if (isAboveTopDiamond) {
          // Tall forest canopy: keep leafy silhouette clusters wherever ground beneath is Biome A
          const canopyT = (f - 0.38) / 0.24;
          useA = aAlpha && canopyT > bayer * 0.72;
        } else {
          const t = (f - (0.5 - bandHalf)) / Math.max(0.001, bandHalf * 2);
          useA = t > bayer;
          // Cast a subtle 1-2px canopy contact shadow onto Biome B right next to forest boundary
          if (!useA && f > 0.5 - bandHalf * 1.45 && !isDepthWall) {
            tintMode = 'shadow';
          }
        }
      } else if (opts.style === 'shoreline_foam') {
        const lipZone = Math.max(0.04, bandHalf * 0.45);
        const foamZone = Math.max(0.04, bandHalf * 0.55);
        if (f >= 0.5) {
          useA = true;
          if (!isDepthWall && !isAboveTopDiamond && f < 0.5 + lipZone) {
            tintMode = 'embankment';
          }
        } else {
          useA = false;
          if (!isDepthWall && f > 0.5 - foamZone) {
            // Crisp dithered shoreline foam edge on the water side
            const foamStrength = (f - (0.5 - foamZone)) / foamZone;
            if (foamStrength > bayer * 0.85 + 0.12) {
              tintMode = 'foam';
            }
          }
        }
      } else if (opts.style === 'cliff_waterfall') {
        const rockRim = Math.max(0.045, bandHalf * 0.48);
        const mistZone = Math.max(0.06, bandHalf * 0.75);
        if (isAboveTopDiamond) {
          // Preserve tall rocky mountain peaks on the Biome A half
          useA = aAlpha && f >= 0.42;
        } else if (f >= 0.5) {
          useA = true;
          if (!isDepthWall && f < 0.5 + rockRim) {
            tintMode = 'embankment';
          }
        } else {
          useA = false;
          if (!isDepthWall && f > 0.5 - mistZone) {
            const mistT = (f - (0.5 - mistZone)) / mistZone;
            if (mistT > bayer * 0.78 + 0.15) {
              tintMode = opts.biomeBIsWater ? 'waterfall_mist' : 'shadow';
            }
          }
        }
      } else {
        // 'cracked_curb' (Asphalt / Concrete -> Grass / Desert / Plague)
        const curbShadow = Math.max(0.035, bandHalf * 0.42);
        const crackBand = Math.max(0.04, bandHalf * 0.5);
        if (f >= 0.5) {
          useA = true;
          if (!isDepthWall && f < 0.5 + crackBand) {
            const h = hash2i(x, y, opts.seed + 77);
            if (h > 0.55) tintMode = 'curb_crack';
          }
        } else {
          useA = false;
          if (!isDepthWall && f > 0.5 - curbShadow) {
            tintMode = 'shadow';
          }
        }
      }

      // Guard transparency so empty overhang space on one tile cleanly reveals the other tile
      if (useA && !aAlpha) {
        if (isAboveTopDiamond) continue; // transparent sky above Biome A
        useA = false;
      } else if (!useA && !bAlpha) {
        if (isAboveTopDiamond) continue;
        if (aAlpha && !isDepthWall) {
          useA = true;
        } else {
          continue;
        }
      }

      let r = useA ? aData[p] : bData[p];
      let g = useA ? aData[p + 1] : bData[p + 1];
      let b = useA ? aData[p + 2] : bData[p + 2];

      if (tintMode === 'embankment') {
        // Darkened earth/rock lip where land drops into water or cliff edge
        r = Math.round(r * 0.62);
        g = Math.round(g * 0.58);
        b = Math.round(b * 0.56);
      } else if (tintMode === 'shadow') {
        // Crisp 24% pixel-art contact shadow on lower biome
        r = Math.round(r * 0.74);
        g = Math.round(g * 0.74);
        b = Math.round(b * 0.78);
      } else if (tintMode === 'curb_crack') {
        r = Math.round(r * 0.52);
        g = Math.round(g * 0.52);
        b = Math.round(b * 0.56);
      } else if (tintMode === 'foam') {
        // Crisp pale cyan/white pixel-art shoreline froth blended cleanly with dark or bright water
        const bright = ((x + y) & 1) === 0;
        r = bright ? 196 : 118;
        g = bright ? 236 : 186;
        b = bright ? 248 : 212;
        seamFoamMask[idx] = 1;
      } else if (tintMode === 'waterfall_mist') {
        // Frothy cascading waterfall plunge pool mist
        const bright = hash2i(x, y, opts.seed + 19) > -0.1;
        r = bright ? 226 : 148;
        g = bright ? 244 : 204;
        b = bright ? 255 : 228;
        seamFoamMask[idx] = 1;
      }

      dst[p] = r;
      dst[p + 1] = g;
      dst[p + 2] = b;
      dst[p + 3] = 255;

      if (useA) {
        biomeAMask[idx] = 1;
      }
    }
  }

  return {
    cornerMask,
    row,
    col,
    label: CORNER_MASK_LABELS[cornerMask],
    imageData: out,
    biomeAMask,
    seamFoamMask,
  };
}

/**
 * Generates the complete 16-tile (4×4) 2:1 Isometric Dual-Biome Wang Auto-Tile Sheet.
 */
export function generateIsometricAutoTileSet(
  tileA: ImageData,
  tileB: ImageData,
  opts: AutoTileGenerationOptions,
): GeneratedAutoTileSet {
  const size = opts.targetSize;
  const normA = normalizeTileNearest(tileA, size, opts.offsetAY);
  const normB = normalizeTileNearest(tileB, size, opts.offsetBY);

  const tiles: GeneratedTransitionTile[] = [];
  const sheetW = size * 4;
  const sheetH = size * 4;
  const sheetImageData = new ImageData(sheetW, sheetH);
  const sDst = sheetImageData.data;

  for (let mask = 0; mask < 16; mask++) {
    const generated = renderTransitionTile(normA, normB, mask, opts);
    tiles.push(generated);

    const ox = generated.col * size;
    const oy = generated.row * size;
    const src = generated.imageData.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sp = (y * size + x) * 4;
        const dp = ((oy + y) * sheetW + (ox + x)) * 4;
        sDst[dp] = src[sp];
        sDst[dp + 1] = src[sp + 1];
        sDst[dp + 2] = src[sp + 2];
        sDst[dp + 3] = src[sp + 3];
      }
    }
  }

  return {
    width: sheetW,
    height: sheetH,
    cellSize: size,
    sheetImageData,
    tiles,
  };
}

/**
 * Computes the 4-corner bitmask for a tile at isometric grid (r, c) given a (gridN+1)×(gridN+1)
 * boolean vertex grid where `vertices[vr][vc] === true` means Biome A and `false` means Biome B.
 *
 * Isometric vertex mapping for cell (r, c):
 *  - North (top) corner:    (r, c)
 *  - East  (right) corner:  (r, c + 1)
 *  - South (bottom) corner: (r + 1, c + 1)
 *  - West  (left) corner:   (r + 1, c)
 */
export function getCornerBitmaskForCell(
  vertices: boolean[][],
  r: number,
  c: number,
): number {
  const n = vertices[r]?.[c] ? 1 : 0;
  const e = vertices[r]?.[c + 1] ? 2 : 0;
  const s = vertices[r + 1]?.[c + 1] ? 4 : 0;
  const w = vertices[r + 1]?.[c] ? 8 : 0;
  return n | e | s | w;
}
