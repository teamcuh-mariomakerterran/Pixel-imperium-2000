import type {
  BgRemovalMode,
  HsvColor,
  HsvMaskSettings,
  RgbColor,
  SliceConfig,
} from '../types/studio';

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;

  return { h, s, v };
}

export function hueDistance(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

export function colorDistanceRgb(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Normalize to 0..100 scale
  return (Math.sqrt(dr * dr + dg * dg + db * db) / 441.67295593) * 100;
}

/**
 * Removes background color via either global color-key or border-connected magic wand flood fill.
 */
export function applyBackgroundRemoval(
  source: ImageData,
  enabled: boolean,
  mode: BgRemovalMode,
  bgColor: RgbColor,
  tolerance: number,
): ImageData {
  const { width, height, data } = source;
  const out = new ImageData(new Uint8ClampedArray(data), width, height);
  if (!enabled) return out;

  const outData = out.data;

  if (mode === 'color_key') {
    for (let i = 0; i < outData.length; i += 4) {
      if (outData[i + 3] === 0) continue;
      const dist = colorDistanceRgb(
        outData[i],
        outData[i + 1],
        outData[i + 2],
        bgColor.r,
        bgColor.g,
        bgColor.b,
      );
      if (dist <= tolerance) {
        outData[i + 3] = 0;
      }
    }
    return out;
  }

  // Magic wand flood fill starting from all border pixels matching bgColor
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const matches = (idx: number): boolean => {
    const p = idx * 4;
    if (outData[p + 3] === 0) return true;
    const dist = colorDistanceRgb(
      outData[p],
      outData[p + 1],
      outData[p + 2],
      bgColor.r,
      bgColor.g,
      bgColor.b,
    );
    return dist <= tolerance;
  };

  const enqueue = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (matches(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    outData[idx * 4 + 3] = 0;
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) enqueue(x - 1, y);
    if (x < width - 1) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y < height - 1) enqueue(x, y + 1);
  }

  return out;
}

/**
 * Slices a source sheet (with optional bg removal already applied) into cell ImageData array.
 */
export function sliceImageToCells(
  cleanedSource: ImageData,
  config: SliceConfig,
): Array<{ row: number; col: number; imageData: ImageData }> {
  const { width: srcW, height: srcH, data: srcData } = cleanedSource;

  if (config.mode === 'single') {
    return [
      {
        row: 0,
        col: 0,
        imageData: new ImageData(new Uint8ClampedArray(srcData), srcW, srcH),
      },
    ];
  }

  const cells: Array<{ row: number; col: number; imageData: ImageData }> = [];
  const cw = Math.max(4, Math.floor(config.cellWidth));
  const ch = Math.max(4, Math.floor(config.cellHeight));
  const pad = Math.max(0, Math.floor(config.padding));
  const ox = Math.max(0, Math.floor(config.offsetX));
  const oy = Math.max(0, Math.floor(config.offsetY));

  for (let r = 0; r < config.rows; r++) {
    for (let c = 0; c < config.cols; c++) {
      const startX = ox + c * (cw + pad);
      const startY = oy + r * (ch + pad);
      const cell = new ImageData(cw, ch);
      const dst = cell.data;

      for (let y = 0; y < ch; y++) {
        const sy = startY + y;
        if (sy < 0 || sy >= srcH) continue;
        for (let x = 0; x < cw; x++) {
          const sx = startX + x;
          if (sx < 0 || sx >= srcW) continue;
          const si = (sy * srcW + sx) * 4;
          const di = (y * cw + x) * 4;
          dst[di] = srcData[si];
          dst[di + 1] = srcData[si + 1];
          dst[di + 2] = srcData[si + 2];
          dst[di + 3] = srcData[si + 3];
        }
      }

      cells.push({ row: r, col: c, imageData: cell });
    }
  }

  return cells;
}

/**
 * Computes water-only mask using HSV target and tolerances.
 * Optional protectDepthWalls excludes dark lower front-left/front-right isometric block faces.
 */
export function computeWaterMaskFromHsv(
  imageData: ImageData,
  hsv: HsvMaskSettings,
): Uint8Array {
  const { width, height, data } = imageData;
  const mask = new Uint8Array(width * height);

  // First pass: find bounding box of opaque pixels to help protect lower depth walls if enabled
  let minY = height;
  let maxY = 0;
  let totalWaterV = 0;
  let roughMatches = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (data[p + 3] < 128) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const c = rgbToHsv(data[p], data[p + 1], data[p + 2]);
      const dh = hueDistance(c.h, hsv.targetH);
      const ds = Math.abs(c.s - hsv.targetS);
      const dv = Math.abs(c.v - hsv.targetV);

      if (dh <= hsv.hTolerance && ds <= hsv.sTolerance && dv <= hsv.vTolerance) {
        mask[idx] = 1;
        totalWaterV += c.v;
        roughMatches++;
      }
    }
  }

  if (hsv.protectDepthWalls && roughMatches > 0) {
    const avgV = totalWaterV / roughMatches;
    const spanY = Math.max(1, maxY - minY);
    // Lower isometric depth walls sit in the bottom ~38% of the tile and are noticeably darker than the top diamond
    const wallYThreshold = minY + spanY * 0.52;
    const darkVThreshold = Math.max(18, avgV * 0.72);

    for (let y = Math.floor(wallYThreshold); y <= maxY; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (!mask[idx]) continue;
        const p = idx * 4;
        const c = rgbToHsv(data[p], data[p + 1], data[p + 2]);
        // Also check if pixel sits below the standard 2:1 front V seam of an iso block
        const normX = Math.abs(x - width / 2) / (width / 2);
        const expectedFrontEdgeY = minY + spanY * (0.78 - normX * 0.28);
        if (c.v < darkVThreshold && y >= expectedFrontEdgeY - 2) {
          mask[idx] = 0;
        }
      }
    }
  }

  return mask;
}

export interface WaterPalette {
  deep: [number, number, number];
  mid: [number, number, number];
  bright: [number, number, number];
  glint: [number, number, number];
  foamBright: [number, number, number];
  foamCyan: [number, number, number];
}

/**
 * Extracts palette colors from the masked water pixels so highlights & ripples stay cohesive with the sprite's palette.
 */
export function extractWaterPalette(
  imageData: ImageData,
  waterMask: Uint8Array,
): WaterPalette {
  const { data } = imageData;
  const samples: Array<{ r: number; g: number; b: number; lum: number }> = [];

  for (let i = 0; i < waterMask.length; i++) {
    if (!waterMask[i]) continue;
    const p = i * 4;
    if (data[p + 3] < 128) continue;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    samples.push({ r, g, b, lum });
  }

  if (samples.length === 0) {
    return {
      deep: [22, 86, 138],
      mid: [38, 136, 186],
      bright: [98, 206, 232],
      glint: [224, 249, 255],
      foamBright: [242, 252, 255],
      foamCyan: [130, 230, 245],
    };
  }

  samples.sort((a, b) => a.lum - b.lum);
  const pick = (q: number): [number, number, number] => {
    const s = samples[Math.min(samples.length - 1, Math.floor(samples.length * q))];
    return [s.r, s.g, s.b];
  };

  const deep = pick(0.15);
  const mid = pick(0.5);
  const brightSample = pick(0.88);
  const bright: [number, number, number] = [
    Math.min(255, Math.round(brightSample[0] * 1.12 + 12)),
    Math.min(255, Math.round(brightSample[1] * 1.12 + 18)),
    Math.min(255, Math.round(brightSample[2] * 1.08 + 20)),
  ];
  const glint: [number, number, number] = [
    Math.min(255, Math.round(bright[0] * 0.45 + 145)),
    Math.min(255, Math.round(bright[1] * 0.45 + 152)),
    Math.min(255, Math.round(bright[2] * 0.35 + 170)),
  ];

  return {
    deep,
    mid,
    bright,
    glint,
    foamBright: [242, 252, 255],
    foamCyan: [
      Math.min(255, Math.round(bright[0] * 0.6 + 62)),
      Math.min(255, Math.round(bright[1] * 0.65 + 88)),
      Math.min(255, Math.round(bright[2] * 0.55 + 115)),
    ],
  };
}
