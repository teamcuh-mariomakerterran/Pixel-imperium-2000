import type {
  CastShadowConfig,
  CombatFxConfig,
  CombatFxState,
  DestructionConfig,
  DestructionStyle,
  PlacedWorldVfx,
  ReflectionWaterTheme,
  RenderedForgeFrame,
  TileAnimationConfig,
  WaterReflectionConfig,
} from '../types/studio';
import { parseHexColor } from './paletteQuantizer';

function hash1(n: number, seed: number): number {
  let h = (n * 374761393 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function getOpaqueBounds(img: ImageData): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  hasPixels: boolean;
} {
  const { width, height, data } = img;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    minX: maxX >= 0 ? minX : Math.floor(width * 0.25),
    maxX: maxX >= 0 ? maxX : Math.floor(width * 0.75),
    minY: maxY >= 0 ? minY : Math.floor(height * 0.25),
    maxY: maxY >= 0 ? maxY : Math.floor(height * 0.75),
    hasPixels: maxX >= 0,
  };
}

function plotPx(
  img: ImageData,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255,
  emImg?: ImageData,
  isEmissive = false,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= img.width || iy < 0 || iy >= img.height) return;
  const p = (iy * img.width + ix) * 4;
  if (a >= 250 || img.data[p + 3] < 128) {
    img.data[p] = clampByte(r);
    img.data[p + 1] = clampByte(g);
    img.data[p + 2] = clampByte(b);
    img.data[p + 3] = clampByte(a);
  } else {
    const f = a / 255;
    img.data[p] = clampByte(img.data[p] * (1 - f) + r * f);
    img.data[p + 1] = clampByte(img.data[p + 1] * (1 - f) + g * f);
    img.data[p + 2] = clampByte(img.data[p + 2] * (1 - f) + b * f);
    img.data[p + 3] = Math.min(255, Math.max(img.data[p + 3], a));
  }
  if (isEmissive && emImg) {
    emImg.data[p] = Math.max(emImg.data[p], clampByte(r));
    emImg.data[p + 1] = Math.max(emImg.data[p + 1], clampByte(g));
    emImg.data[p + 2] = Math.max(emImg.data[p + 2], clampByte(b));
    emImg.data[p + 3] = 255;
  }
}

function plotBlock(
  img: ImageData,
  x: number,
  y: number,
  sz: number,
  rgb: [number, number, number],
  emImg?: ImageData,
  isEmissive = false,
): void {
  const half = Math.floor((sz - 1) / 2);
  for (let dy = 0; dy < sz; dy++) {
    for (let dx = 0; dx < sz; dx++) {
      plotPx(img, x - half + dx, y - half + dy, rgb[0], rgb[1], rgb[2], 255, emImg, isEmissive);
    }
  }
}

// ============================================================================
// BUILT-IN PIXEL-ART TEST SPRITES FOR IMMEDIATE FORGE TESTING
// ============================================================================

/**
 * Generates a crisp 96x96 pixel-art isometric Combat Mech sprite for immediate testing
 * of Combat FX (Muzzle Recoil, Hex Shield, Stealth Cloak), Destruction, Shadows & Reflections.
 */
export function buildDemoCombatMechSprite(size = 96): ImageData {
  const img = new ImageData(size, size);
  const cx = Math.floor(size / 2);
  const cy = Math.floor(size * 0.56);

  const rect = (
    x0: number,
    y0: number,
    w: number,
    h: number,
    rgb: [number, number, number],
  ) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        plotPx(img, x, y, rgb[0], rgb[1], rgb[2], 255);
      }
    }
  };

  // Dark outline + armored mech legs
  rect(cx - 11, cy + 8, 8, 13, [30, 41, 59]);
  rect(cx - 10, cy + 9, 6, 11, [71, 85, 105]);
  rect(cx - 10, cy + 9, 3, 10, [100, 116, 139]);
  rect(cx - 13, cy + 18, 10, 4, [51, 65, 85]);

  rect(cx + 3, cy + 8, 8, 13, [30, 41, 59]);
  rect(cx + 4, cy + 9, 6, 11, [71, 85, 105]);
  rect(cx + 4, cy + 9, 3, 10, [100, 116, 139]);
  rect(cx + 3, cy + 18, 10, 4, [51, 65, 85]);

  // Pelvis & hydraulic hip block
  rect(cx - 9, cy + 3, 18, 7, [45, 55, 72]);
  rect(cx - 7, cy + 4, 14, 4, [94, 108, 130]);

  // Heavy Torso Chassis (2:1 isometric shaded armor)
  rect(cx - 14, cy - 14, 28, 18, [24, 33, 47]);
  rect(cx - 13, cy - 13, 26, 16, [71, 85, 105]);
  rect(cx - 13, cy - 13, 14, 15, [120, 136, 160]); // sun-lit left armor face
  rect(cx - 11, cy - 15, 22, 4, [148, 163, 184]); // top hull bevel

  // Glowing Cyan Cockpit Visor
  rect(cx - 6, cy - 9, 12, 5, [14, 116, 144]);
  rect(cx - 5, cy - 8, 10, 3, [56, 189, 248]);
  rect(cx - 4, cy - 8, 4, 2, [224, 247, 255]);

  // Chest Reactor Vent
  rect(cx - 3, cy - 2, 6, 3, [251, 146, 60]);
  rect(cx - 2, cy - 1, 4, 1, [254, 240, 138]);

  // Left Shoulder Shield Pauldron (orange tactical stripe)
  rect(cx - 20, cy - 13, 8, 14, [30, 41, 59]);
  rect(cx - 19, cy - 12, 6, 12, [100, 116, 139]);
  rect(cx - 19, cy - 8, 6, 3, [234, 88, 12]);

  // Right Shoulder Twin Autocannon Arm
  rect(cx + 12, cy - 13, 8, 13, [30, 41, 59]);
  rect(cx + 13, cy - 12, 6, 11, [71, 85, 105]);
  rect(cx + 18, cy - 9, 10, 4, [51, 65, 85]);
  rect(cx + 18, cy - 9, 9, 2, [148, 163, 184]);
  rect(cx + 26, cy - 9, 2, 4, [249, 115, 22]); // hot barrel tip

  // Shoulder Missile Pod + Antenna
  rect(cx - 12, cy - 21, 9, 6, [51, 65, 85]);
  rect(cx - 11, cy - 20, 7, 4, [220, 38, 38]);
  rect(cx + 8, cy - 24, 2, 9, [148, 163, 184]);
  rect(cx + 8, cy - 25, 2, 2, [56, 189, 248]);

  return img;
}

/**
 * Generates a crisp 96x96 pixel-art isometric Cyberpunk Neon Storefront for immediate
 * testing of Water Reflections + Neon Shimmer, Cast Shadows, and Building Destruction.
 */
export function buildDemoNeonShopSprite(size = 96): ImageData {
  const img = new ImageData(size, size);
  const cx = Math.floor(size / 2);
  const baseY = Math.floor(size * 0.68);
  const halfW = 24;
  const wallH = 26;

  // Draw 2:1 isometric building block (left wall, right wall, flat roof)
  for (let dx = -halfW; dx <= halfW; dx++) {
    const absX = Math.abs(dx);
    const isoBotY = baseY - Math.round(absX * 0.5);
    const isoTopY = isoBotY - wallH;
    const isLeft = dx < 0;

    for (let y = isoTopY; y <= isoBotY; y++) {
      const shade = isLeft ? [54, 65, 88] : [34, 42, 60];
      const brick = ((y + dx) & 3) === 0 ? -6 : 0;
      plotPx(img, cx + dx, y, shade[0] + brick, shade[1] + brick, shade[2] + brick, 255);
    }

    // Crisp outline edges
    if (absX === halfW || dx === 0) {
      for (let y = isoTopY; y <= isoBotY; y++) {
        plotPx(img, cx + dx, y, 16, 22, 34, 255);
      }
    }
  }

  // Flat isometric roof diamond
  const roofCenterY = baseY - wallH - Math.round(halfW * 0.5);
  for (let dy = -12; dy <= 12; dy++) {
    const span = (12 - Math.abs(dy)) * 2;
    for (let dx = -span; dx <= span; dx++) {
      const rim = Math.abs(dx) >= span - 1;
      plotPx(
        img,
        cx + dx,
        roofCenterY + dy,
        rim ? 98 : 74,
        rim ? 112 : 88,
        rim ? 138 : 112,
        255,
      );
    }
  }

  // Warm glowing street windows on left wall
  for (let wy = 0; wy < 6; wy++) {
    for (let wx = -16; wx <= -5; wx++) {
      const y = baseY - 12 - Math.round(Math.abs(wx) * 0.5) + wy;
      if (wx === -10 || wx === -11) continue; // window frame divider
      plotPx(img, cx + wx, y, 255, 206, 86, 255);
    }
  }

  // Blazing Magenta Cyberpunk Neon Sign mounted on right facade!
  for (let ny = 0; ny < 5; ny++) {
    for (let nx = 5; nx <= 18; nx++) {
      const y = baseY - 18 - Math.round(nx * 0.5) + ny;
      const isBorder = ny === 0 || ny === 4 || nx === 5 || nx === 18;
      const isGlyph = ny === 2 && nx % 3 !== 0;
      if (isBorder) {
        plotPx(img, cx + nx, y, 236, 72, 153, 255);
      } else if (isGlyph) {
        plotPx(img, cx + nx, y, 253, 242, 248, 255);
      } else {
        plotPx(img, cx + nx, y, 80, 16, 56, 255);
      }
    }
  }

  // Glowing Cyan Holoboard on roof
  for (let y = roofCenterY - 10; y <= roofCenterY - 2; y++) {
    for (let x = cx - 8; x <= cx + 8; x++) {
      const border = y === roofCenterY - 10 || y === roofCenterY - 2 || x === cx - 8 || x === cx + 8;
      plotPx(
        img,
        x,
        y,
        border ? 56 : 14,
        border ? 225 : 165,
        border ? 255 : 233,
        255,
      );
    }
  }

  return img;
}

// ============================================================================
// ENGINE 1: DESTRUCTION & BATTLE-DAMAGE LAB (EXPLOSION + CRATER RUBBLE TILE)
// ============================================================================

export const DESTRUCTION_STYLE_META: Array<{
  id: DestructionStyle;
  label: string;
  desc: string;
  accent: string;
}> = [
  { id: 'explosive_blast', label: 'Explosive Blast', desc: 'Fireball, shockwave & flying gibs', accent: '#F97316' },
  { id: 'structural_crumble', label: 'Building Collapse', desc: 'Pancake crumble + billowing dust', accent: '#94A3B8' },
  { id: 'plasma_vaporize', label: 'Plasma Overcharge', desc: 'Arc lightning + neon vapor burst', accent: '#38BDF8' },
  { id: 'timber_shatter', label: 'Forest / Timber Shatter', desc: 'Splintering wood & leaf explosion', accent: '#84CC16' },
];

export const DEFAULT_DESTRUCTION_CONFIG: DestructionConfig = {
  style: 'explosive_blast',
  frameCount: 12,
  fps: 12,
  blastPower: 76,
  debrisCount: 72,
  craterDepth: 75,
  fireAftermath: true,
  accentHex: '#F97316',
  seed: 42,
};

function sampleSpritePalette(source: ImageData, maxColors = 16): Array<[number, number, number]> {
  const cols: Array<[number, number, number]> = [];
  const { width, height, data } = source;
  const step = Math.max(1, Math.floor((width * height) / 140));
  for (let i = 0; i < width * height; i += step) {
    const p = i * 4;
    if (data[p + 3] < 128) continue;
    cols.push([data[p], data[p + 1], data[p + 2]]);
    if (cols.length >= maxColors) break;
  }
  return cols.length > 0 ? cols : [[110, 120, 134], [76, 84, 96], [156, 166, 180]];
}

/**
 * Generates a permanent battle-scarred Rubble & Crater aftermath tile sampled
 * directly from the original sprite's real material colors!
 */
export function renderRubbleAftermathTile(
  source: ImageData,
  cfg: DestructionConfig,
): RenderedForgeFrame {
  const w = source.width;
  const h = source.height;
  const out = new ImageData(w, h);
  const em = new ImageData(w, h);

  const bounds = getOpaqueBounds(source);
  const cx = Math.round((bounds.minX + bounds.maxX) * 0.5);
  const footY = bounds.maxY - Math.round((bounds.maxY - bounds.minY) * 0.14);
  const rx = Math.max(10, Math.round((bounds.maxX - bounds.minX) * 0.52));
  const ry = Math.max(5, Math.round(rx * 0.5));
  const palette = sampleSpritePalette(source, 20);
  const accent = parseHexColor(cfg.accentHex) ?? [249, 115, 22];

  // 1. Scorched 2:1 isometric crater ring + dark pit
  if (cfg.craterDepth > 5) {
    const depthFrac = cfg.craterDepth / 100;
    for (let dy = -ry - 2; dy <= ry + 2; dy++) {
      for (let dx = -rx - 2; dx <= rx + 2; dx++) {
        const dNorm = Math.hypot(dx / Math.max(1, rx), dy / Math.max(1, ry));
        if (dNorm > 1.08) continue;
        const n = hash2(cx + dx, footY + dy, cfg.seed + 11);
        if (dNorm > 0.88 && n < (dNorm - 0.88) * 5) continue;

        if (dNorm < 0.55) {
          // Deep scorched blast pit
          const pit = Math.round(18 + n * 16 * (1 - depthFrac * 0.45));
          plotPx(out, cx + dx, footY + dy, pit, pit - 2, pit + 2, 255);
        } else if (dNorm < 0.85) {
          // Charred crater wall
          const wall = Math.round(38 + n * 24);
          plotPx(out, cx + dx, footY + dy, wall + 6, wall, wall - 2, 255);
        } else {
          // Outer dirt / ash rim
          const rim = Math.round(58 + n * 26);
          plotPx(out, cx + dx, footY + dy, rim + 8, rim + 3, rim - 4, 255);
        }
      }
    }
  }

  // 2. Scattered pixel-snapped rubble chunks sampled directly from the sprite's true colors!
  const chunkCount = Math.max(14, Math.round(48 * (cfg.debrisCount / 100)));
  for (let i = 0; i < chunkCount; i++) {
    const a = hash1(i * 5 + 1, cfg.seed) * Math.PI * 2;
    const rad = Math.sqrt(hash1(i * 5 + 2, cfg.seed)) * 0.95;
    const px = Math.round(cx + Math.cos(a) * rx * rad);
    const py = Math.round(footY + Math.sin(a) * ry * rad - hash1(i * 5 + 3, cfg.seed) * 3);
    const baseCol = palette[i % palette.length];
    const charMul = cfg.style === 'plasma_vaporize' ? 0.65 : 0.72;
    const darkRgb: [number, number, number] = [
      clampByte(baseCol[0] * charMul * 0.65),
      clampByte(baseCol[1] * charMul * 0.65),
      clampByte(baseCol[2] * charMul * 0.65),
    ];
    const litRgb: [number, number, number] = [
      clampByte(baseCol[0] * charMul * 1.1),
      clampByte(baseCol[1] * charMul * 1.1),
      clampByte(baseCol[2] * charMul * 1.1),
    ];
    const sz = hash1(i * 5 + 4, cfg.seed) > 0.55 ? 3 : 2;
    plotBlock(out, px, py, sz, darkRgb);
    plotPx(out, px - Math.floor(sz / 2), py - Math.floor(sz / 2), litRgb[0], litRgb[1], litRgb[2], 255);
  }

  // 3. Smoldering glowing embers inside the crater
  if (cfg.fireAftermath) {
    const emberCount = Math.max(5, Math.round(14 * (cfg.blastPower / 100)));
    for (let i = 0; i < emberCount; i++) {
      const a = hash1(i * 7 + 31, cfg.seed) * Math.PI * 2;
      const rad = hash1(i * 7 + 32, cfg.seed) * 0.65;
      const ex = Math.round(cx + Math.cos(a) * rx * rad);
      const ey = Math.round(footY + Math.sin(a) * ry * rad);
      const hot = i % 3 === 0;
      plotPx(
        out,
        ex,
        ey,
        hot ? 255 : accent[0],
        hot ? 236 : accent[1],
        hot ? 130 : accent[2],
        255,
        em,
        true,
      );
    }
  }

  return { imageData: out, emissionImageData: em };
}

/**
 * Generates a full multi-frame pixel-snapped Destruction & Collapse animation sequence
 * with color-sampled 3D bouncing debris chunks, shockwaves, smoke/fireballs, and crater aftermath!
 */
export function renderDestructionSequence(
  source: ImageData,
  cfg: DestructionConfig,
): { frames: RenderedForgeFrame[]; rubbleTile: RenderedForgeFrame } {
  const w = source.width;
  const h = source.height;
  const bounds = getOpaqueBounds(source);
  const cx = Math.round((bounds.minX + bounds.maxX) * 0.5);
  const cy = Math.round((bounds.minY + bounds.maxY) * 0.52);
  const footY = bounds.maxY - Math.round((bounds.maxY - bounds.minY) * 0.14);
  const spanW = Math.max(12, bounds.maxX - bounds.minX);
  const spanH = Math.max(12, bounds.maxY - bounds.minY);
  const accent = parseHexColor(cfg.accentHex) ?? [249, 115, 22];

  const rubbleTile = renderRubbleAftermathTile(source, cfg);

  // Extract real pixel debris chunks (gibs) sampled directly from the sprite!
  interface GibChunk {
    sx: number;
    sy: number;
    vx: number;
    vy: number;
    vz: number;
    rgb: [number, number, number];
    size: 1 | 2 | 3;
  }
  const gibs: GibChunk[] = [];
  const targetGibs = Math.max(12, Math.round(64 * (cfg.debrisCount / 100)));
  const powerScale = 0.45 + (cfg.blastPower / 100) * 1.15;

  for (let i = 0; i < targetGibs * 4 && gibs.length < targetGibs; i++) {
    const gx = Math.round(bounds.minX + hash1(i * 4 + 1, cfg.seed) * spanW);
    const gy = Math.round(bounds.minY + hash1(i * 4 + 2, cfg.seed) * spanH);
    const sp = (gy * w + gx) * 4;
    if (source.data[sp + 3] < 128) continue;

    const ang = Math.atan2(gy - cy, gx - cx) + (hash1(i * 4 + 3, cfg.seed) - 0.5) * 0.8;
    const outSpd =
      (cfg.style === 'structural_crumble' ? 12 : 28) *
      powerScale *
      (0.45 + 0.85 * hash1(i * 4 + 4, cfg.seed));
    gibs.push({
      sx: gx,
      sy: gy,
      vx: Math.cos(ang) * outSpd,
      vy: Math.sin(ang) * outSpd * 0.5,
      vz:
        (cfg.style === 'structural_crumble' ? 14 : 42) *
        powerScale *
        (0.5 + 0.7 * hash1(i * 7 + 9, cfg.seed)),
      rgb: [source.data[sp], source.data[sp + 1], source.data[sp + 2]],
      size: hash1(i * 9 + 2, cfg.seed) > 0.65 ? 3 : 2,
    });
  }

  const frames: RenderedForgeFrame[] = [];

  for (let f = 0; f < cfg.frameCount; f++) {
    const t = cfg.frameCount > 1 ? f / (cfg.frameCount - 1) : 0;
    const out = new ImageData(w, h);
    const em = new ImageData(w, h);

    // 1. Once blast starts (t >= 0.22), progressively reveal the scorched crater & rubble underneath!
    if (t >= 0.22) {
      const reveal = Math.min(1, (t - 0.22) / 0.28);
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        if (rubbleTile.imageData.data[p + 3] < 128) continue;
        if (reveal < 0.99 && hash1(i, cfg.seed + 77) > reveal) continue;
        out.data[p] = rubbleTile.imageData.data[p];
        out.data[p + 1] = rubbleTile.imageData.data[p + 1];
        out.data[p + 2] = rubbleTile.imageData.data[p + 2];
        out.data[p + 3] = 255;
        if (rubbleTile.emissionImageData.data[p + 3] >= 128) {
          em.data[p] = rubbleTile.emissionImageData.data[p];
          em.data[p + 1] = rubbleTile.emissionImageData.data[p + 1];
          em.data[p + 2] = rubbleTile.emissionImageData.data[p + 2];
          em.data[p + 3] = 255;
        }
      }
    }

    // 2. Original sprite collapsing / shaking / breaking apart during t < 0.42
    if (t < 0.42) {
      const breakT = Math.max(0, (t - 0.1) / 0.32);
      const shakeX = t < 0.25 ? Math.round((hash1(f * 13, cfg.seed) - 0.5) * 4) : 0;
      const collapseDrop =
        cfg.style === 'structural_crumble' ? Math.round(breakT * spanH * 0.55) : 0;

      for (let y = bounds.minY; y <= bounds.maxY; y++) {
        for (let x = bounds.minX; x <= bounds.maxX; x++) {
          const sp = (y * w + x) * 4;
          if (source.data[sp + 3] < 128) continue;

          const normY = (y - bounds.minY) / Math.max(1, spanH);
          const crackNoise = hash2(Math.floor(x / 3), Math.floor(y / 3), cfg.seed + 5);
          if (breakT > 0 && crackNoise < breakT * 1.15) continue;

          const dx = x + shakeX;
          const dy = Math.min(bounds.maxY, y + Math.round(collapseDrop * (1 - normY * 0.35)));
          const isFlashEdge = breakT > 0.05 && crackNoise < breakT * 1.15 + 0.14;

          if (isFlashEdge && cfg.style !== 'structural_crumble') {
            plotPx(out, dx, dy, 255, 245, 190, 255, em, true);
          } else {
            const flashWhite = t >= 0.12 && t <= 0.22 && cfg.style === 'explosive_blast';
            plotPx(
              out,
              dx,
              dy,
              flashWhite ? Math.min(255, source.data[sp] + 95) : source.data[sp],
              flashWhite ? Math.min(255, source.data[sp + 1] + 65) : source.data[sp + 1],
              flashWhite ? Math.min(255, source.data[sp + 2] + 35) : source.data[sp + 2],
              255,
              em,
              flashWhite,
            );
          }
        }
      }
    }

    // 3. Expanding 2:1 Isometric Blast Shockwave Ring (t in 0.12..0.52)
    if (t >= 0.12 && t <= 0.54) {
      const u = (t - 0.12) / 0.42;
      const ringR = (6 + u * spanW * 0.85) * (0.7 + powerScale * 0.35);
      const segs = Math.max(24, Math.round(ringR * 2.2));
      for (let s = 0; s < segs; s++) {
        if (u > 0.65 && (s + f) % 2 === 0) continue;
        const a = (s / segs) * Math.PI * 2;
        const px = cx + Math.cos(a) * ringR;
        const py = footY + Math.sin(a) * ringR * 0.5;
        const isHot = u < 0.38;
        const col: [number, number, number] =
          cfg.style === 'structural_crumble'
            ? [180, 174, 164]
            : isHot
              ? [255, 246, 186]
              : accent;
        plotPx(out, px, py, col[0], col[1], col[2], 255, em, cfg.style !== 'structural_crumble');
      }
    }

    // 4. 3D Parabolic Bouncing Pixel Gibs (t >= 0.14)
    if (t >= 0.14) {
      const u = (t - 0.14) / 0.86;
      const grav = 105;
      for (let i = 0; i < gibs.length; i++) {
        const g = gibs[i];
        let z = g.vz * u - 0.5 * grav * u * u;
        let bounceDamp = 1;
        // Single crisp ground bounce!
        if (z < 0) {
          const tLand = (2 * g.vz) / grav;
          const u2 = Math.max(0, u - tLand);
          const vBounce = g.vz * 0.38;
          z = Math.max(0, vBounce * u2 - 0.5 * grav * u2 * u2);
          bounceDamp = 0.72;
        }
        const gx = g.sx + g.vx * u * bounceDamp;
        const gy = g.sy + g.vy * u * bounceDamp - z;
        const sz = u > 0.75 ? 1 : g.size;
        plotBlock(out, gx, gy, sz, g.rgb);
        // Trailing spark on explosive/plasma gibs
        if (u < 0.55 && cfg.style !== 'structural_crumble' && i % 3 === 0) {
          plotPx(out, gx - g.vx * 0.04, gy + 1, accent[0], accent[1], accent[2], 255, em, true);
        }
      }
    }

    // 5. Volumetric Pixel-Art Explosion Fireball & Rising Smoke Plumes (t in 0.14..0.92)
    if (t >= 0.14 && t <= 0.94) {
      const u = (t - 0.14) / 0.8;
      const puffCount = Math.max(7, Math.round(16 * powerScale));
      for (let i = 0; i < puffCount; i++) {
        const a = hash1(i * 6 + 1, cfg.seed + 3) * Math.PI * 2;
        const dist = hash1(i * 6 + 2, cfg.seed + 3) * spanW * 0.42 * (0.35 + u * 0.95);
        const rise = u * spanH * (0.45 + 0.65 * hash1(i * 6 + 3, cfg.seed + 3));
        const px = Math.round(cx + Math.cos(a) * dist);
        const py = Math.round(cy + Math.sin(a) * dist * 0.5 - rise);
        const puffR = Math.max(
          1,
          Math.round((3 + hash1(i * 6 + 4, cfg.seed) * 5) * Math.sin(u * Math.PI) * powerScale),
        );
        const isFirePhase =
          u < 0.42 && cfg.style !== 'structural_crumble' && cfg.style !== 'timber_shatter';

        for (let dy = -puffR; dy <= puffR; dy++) {
          for (let dx = -puffR; dx <= puffR; dx++) {
            if (dx * dx + dy * dy > puffR * puffR + 0.4) continue;
            if (u > 0.58 && hash2(px + dx, py + dy, f * 17 + i) < (u - 0.58) * 2.1) continue;

            if (isFirePhase) {
              const hotCore = dx * dx + dy * dy < puffR * puffR * 0.35 && u < 0.25;
              const col: [number, number, number] = hotCore
                ? [255, 252, 210]
                : dx + dy < 0
                  ? accent
                  : [153, 27, 27];
              plotPx(out, px + dx, py + dy, col[0], col[1], col[2], 255, em, true);
            } else {
              const sm =
                cfg.style === 'timber_shatter'
                  ? dx + dy < 0
                    ? [132, 168, 92]
                    : [74, 98, 54]
                  : dx + dy < 0
                    ? [118, 126, 140]
                    : [54, 60, 72];
              plotPx(out, px + dx, py + dy, sm[0], sm[1], sm[2], 255);
            }
          }
        }
      }
    }

    frames.push({ imageData: out, emissionImageData: em });
  }

  return { frames, rubbleTile };
}

// ============================================================================
// ENGINE 2: UNIT & MECH COMBAT FX STUDIO
// ============================================================================

export const COMBAT_FX_META: Array<{
  id: CombatFxState;
  label: string;
  desc: string;
}> = [
  { id: 'idle_breathe', label: 'Idle Breathe', desc: 'Pinned feet + 1px torso breath & reactor hum' },
  { id: 'walk_bob', label: 'Walk / March Bob', desc: '2-beat isometric stride bounce + dust puffs' },
  { id: 'hover_thruster', label: 'Hover & Thruster', desc: 'Smooth levitation + underside plasma jets' },
  { id: 'muzzle_recoil', label: 'Muzzle Flash & Recoil', desc: 'Aimed weapon blast + 2px recoil kickback' },
  { id: 'hex_shield', label: 'Hex Energy Shield', desc: '3D hexagonal shield dome + impact ripples' },
  { id: 'stealth_cloak', label: 'Optical Stealth Cloak', desc: 'Predator camo scanwave & refraction dither' },
  { id: 'hit_flash_stun', label: 'Hit-Flash & Stun Arc', desc: 'Damage knockback flash + electric stun bolts' },
];

export const DEFAULT_COMBAT_FX_CONFIG: CombatFxConfig = {
  state: 'hex_shield',
  frameCount: 12,
  fps: 12,
  intensity: 80,
  aimDir: 'SE',
  accentHex: '#38BDF8',
  seed: 19,
};

export function renderCombatFxFrames(
  source: ImageData,
  cfg: CombatFxConfig,
): RenderedForgeFrame[] {
  const w = source.width;
  const h = source.height;
  const bounds = getOpaqueBounds(source);
  const cx = Math.round((bounds.minX + bounds.maxX) * 0.5);
  const cy = Math.round((bounds.minY + bounds.maxY) * 0.5);
  const spanW = Math.max(10, bounds.maxX - bounds.minX);
  const spanH = Math.max(10, bounds.maxY - bounds.minY);
  const accent = parseHexColor(cfg.accentHex) ?? [56, 189, 248];
  const inten = cfg.intensity / 100;

  const frames: RenderedForgeFrame[] = [];

  for (let f = 0; f < cfg.frameCount; f++) {
    const phase01 = f / cfg.frameCount;
    const phaseRad = phase01 * Math.PI * 2;
    const out = new ImageData(w, h);
    const em = new ImageData(w, h);

    // Helper: copy source sprite shifted by integer (ox, oy) with optional per-pixel transform
    const blitSprite = (
      ox: number,
      oy: number,
      opts?: {
        whiteFlash?: number;
        breatheSplitY?: number;
        breatheDy?: number;
        cloakScanY?: number;
        cloakActive?: boolean;
      },
    ) => {
      for (let y = bounds.minY; y <= bounds.maxY; y++) {
        for (let x = bounds.minX; x <= bounds.maxX; x++) {
          const sp = (y * w + x) * 4;
          if (source.data[sp + 3] < 128) continue;

          const extraY =
            opts?.breatheSplitY !== undefined && y < opts.breatheSplitY ? (opts.breatheDy ?? 0) : 0;
          const dx = x + ox;
          const dy = y + oy + extraY;

          let r = source.data[sp];
          let g = source.data[sp + 1];
          let b = source.data[sp + 2];

          // Stealth Cloak Mode!
          if (opts?.cloakActive && opts.cloakScanY !== undefined) {
            const distScan = y - opts.cloakScanY;
            const isRim =
              x === bounds.minX ||
              x === bounds.maxX ||
              y === bounds.minY ||
              y === bounds.maxY ||
              source.data[(y * w + (x - 1)) * 4 + 3] < 128 ||
              source.data[(y * w + (x + 1)) * 4 + 3] < 128;

            if (Math.abs(distScan) <= 1) {
              plotPx(out, dx, dy, 235, 252, 255, 255, em, true);
              continue;
            }
            if (distScan < 0) {
              // Cloaked region: translucent Predator refraction dither + shimmer rim!
              if (isRim) {
                const rimSh = ((x + y + f) % 3) === 0;
                plotPx(
                  out,
                  dx,
                  dy,
                  rimSh ? 224 : accent[0],
                  rimSh ? 248 : accent[1],
                  rimSh ? 255 : accent[2],
                  195,
                  em,
                  rimSh,
                );
              } else if (((x + y + f) & 3) === 0) {
                // Sparse refracted shimmer pixels
                plotPx(
                  out,
                  dx + (((y + f) & 1) === 0 ? 1 : -1),
                  dy,
                  Math.round(r * 0.35 + accent[0] * 0.55),
                  Math.round(g * 0.35 + accent[1] * 0.55),
                  Math.round(b * 0.35 + accent[2] * 0.55),
                  135,
                );
              }
              continue;
            }
          }

          if (opts?.whiteFlash && opts.whiteFlash > 0) {
            const wf = opts.whiteFlash;
            r = clampByte(r * (1 - wf) + 255 * wf);
            g = clampByte(g * (1 - wf) + 255 * wf);
            b = clampByte(b * (1 - wf) + 255 * wf);
            plotPx(out, dx, dy, r, g, b, 255, em, wf > 0.5);
          } else {
            plotPx(out, dx, dy, r, g, b, 255);
          }
        }
      }
    };

    if (cfg.state === 'idle_breathe') {
      const splitY = bounds.minY + Math.round(spanH * 0.65);
      const breathDy = Math.sin(phaseRad) > 0.2 ? -1 : 0;
      blitSprite(0, 0, { breatheSplitY: splitY, breatheDy: breathDy });

      // Subtle glowing reactor / visor pulse on bright pixels
      const pulse = 0.5 + 0.5 * Math.sin(phaseRad);
      for (let y = bounds.minY; y <= splitY; y++) {
        for (let x = bounds.minX; x <= bounds.maxX; x++) {
          const sp = (y * w + x) * 4;
          if (source.data[sp + 3] < 128) continue;
          const maxC = Math.max(source.data[sp], source.data[sp + 1], source.data[sp + 2]);
          const minC = Math.min(source.data[sp], source.data[sp + 1], source.data[sp + 2]);
          if (maxC >= 180 && maxC - minC >= 90) {
            plotPx(
              out,
              x,
              y + breathDy,
              clampByte(source.data[sp] + pulse * 45 * inten),
              clampByte(source.data[sp + 1] + pulse * 45 * inten),
              clampByte(source.data[sp + 2] + pulse * 45 * inten),
              255,
              em,
              true,
            );
          }
        }
      }
    } else if (cfg.state === 'walk_bob') {
      // 2-beat crisp march bounce + alternating subtle lean + footstep dust puffs!
      const stepWave = Math.abs(Math.sin(phaseRad));
      const bobY = -Math.round(stepWave * (1 + inten * 1.4));
      const swayX = Math.round(Math.sin(phaseRad) * (inten > 0.65 ? 1 : 0));
      blitSprite(swayX, bobY);

      // Tiny pixel dust puff at foot contact moments (phase ~ 0 and 0.5)
      const contactPhase = (phase01 * 2) % 1;
      if (contactPhase < 0.45) {
        const puffT = contactPhase / 0.45;
        const footSide = phase01 < 0.5 ? -1 : 1;
        const fx = cx + footSide * Math.round(spanW * 0.16) - footSide * Math.round(puffT * 5);
        const fy = bounds.maxY - Math.round(puffT * 3);
        plotBlock(out, fx, fy, puffT < 0.5 ? 2 : 1, [186, 178, 166]);
      }
    } else if (cfg.state === 'hover_thruster') {
      const hoverY = -Math.round(2 + Math.sin(phaseRad) * (1.8 + inten * 1.6));
      // Ground heat/thruster ripple underneath
      const ringR = Math.round(spanW * 0.25 + ((phase01 * 2) % 1) * spanW * 0.25);
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        if ((k + f) % 2 === 0) continue;
        plotPx(
          out,
          cx + Math.cos(a) * ringR,
          bounds.maxY + 2 + Math.sin(a) * ringR * 0.45,
          accent[0],
          accent[1],
          accent[2],
          200,
          em,
          true,
        );
      }

      // Twin glowing underside hover plasma jets
      const jetLen = Math.round(5 + inten * 6 + Math.sin(phaseRad * 3) * 2);
      for (const jx of [cx - Math.round(spanW * 0.15), cx + Math.round(spanW * 0.15)]) {
        for (let z = 0; z < jetLen; z++) {
          const halfW = z < jetLen * 0.4 ? 2 : z < jetLen * 0.75 ? 1 : 0;
          for (let dx = -halfW; dx <= halfW; dx++) {
            const hot = z < 3 && Math.abs(dx) <= 1;
            plotPx(
              out,
              jx + dx,
              bounds.maxY + hoverY + z,
              hot ? 255 : accent[0],
              hot ? 252 : accent[1],
              hot ? 225 : accent[2],
              255,
              em,
              true,
            );
          }
        }
      }

      blitSprite(0, hoverY);
    } else if (cfg.state === 'muzzle_recoil') {
      // Aim vector in 2:1 isometric screen space
      const aimMap = {
        NE: { vx: 2, vy: -1 },
        NW: { vx: -2, vy: -1 },
        SE: { vx: 2, vy: 1 },
        SW: { vx: -2, vy: 1 },
      };
      const av = aimMap[cfg.aimDir];
      const len = Math.hypot(av.vx, av.vy);
      const ux = av.vx / len;
      const uy = av.vy / len;

      // Fire burst at phase 0.1..0.38 with crisp kickback recoil!
      const isFiring = phase01 >= 0.1 && phase01 <= 0.38;
      const recoilStrength = isFiring
        ? Math.sin(((phase01 - 0.1) / 0.28) * Math.PI) * (1.8 + inten * 1.8)
        : 0;
      const rx = -Math.round(ux * recoilStrength);
      const ry = -Math.round(uy * recoilStrength);

      blitSprite(rx, ry, { whiteFlash: isFiring && phase01 < 0.2 ? 0.22 : 0 });

      if (isFiring) {
        const fireU = (phase01 - 0.1) / 0.28;
        const mx = Math.round(cx + ux * (spanW * 0.48)) + rx;
        const my = Math.round(cy - spanH * 0.08 + uy * (spanH * 0.35)) + ry;
        const flashR = Math.max(2, Math.round((4 + inten * 5) * Math.sin(fireU * Math.PI)));

        // Crisp multi-ray pixel starburst muzzle flash + tracer bolt!
        for (let d = 0; d <= flashR * 2; d++) {
          const tx = mx + ux * d;
          const ty = my + uy * d;
          const hot = d < flashR * 0.9;
          plotBlock(
            out,
            tx,
            ty,
            hot ? 2 : 1,
            hot ? [255, 250, 200] : [251, 146, 60],
            em,
            true,
          );
        }
        // Perpendicular muzzle flare spikes
        for (let s = -flashR; s <= flashR; s++) {
          const hot = Math.abs(s) <= 2;
          plotPx(
            out,
            mx - uy * s * 0.75,
            my + ux * s * 0.75,
            hot ? 255 : 249,
            hot ? 245 : 115,
            hot ? 180 : 22,
            255,
            em,
            true,
          );
        }

        // Ejected hot brass shell casing arcing backward!
        const shX = mx - ux * (4 + fireU * 10);
        const shY = my - Math.sin(fireU * Math.PI) * 7 + fireU * 4;
        plotPx(out, shX, shY, 250, 204, 21, 255, em, true);
      }
    } else if (cfg.state === 'hex_shield') {
      const shieldRx = Math.round(spanW * 0.62);
      const shieldRy = Math.round(spanH * 0.62);

      // 1. Rear shield rim behind unit
      for (let y = cy - shieldRy; y <= cy + shieldRy; y++) {
        for (let x = cx - shieldRx; x <= cx + shieldRx; x++) {
          const d = Math.hypot((x - cx) / Math.max(1, shieldRx), (y - cy) / Math.max(1, shieldRy));
          if (d > 0.88 && d <= 1.0 && y < cy) {
            plotPx(out, x, y, accent[0], accent[1], accent[2], 180, em, true);
          }
        }
      }

      // 2. Unit sprite inside shield
      blitSprite(0, 0);

      // 3. Front translucent Hexagonal Honeycomb Energy Shield + Impact Ripple Wave!
      const impactWave = phase01 * 1.4;
      for (let y = cy - shieldRy; y <= cy + shieldRy; y++) {
        for (let x = cx - shieldRx; x <= cx + shieldRx; x++) {
          const d = Math.hypot((x - cx) / Math.max(1, shieldRx), (y - cy) / Math.max(1, shieldRy));
          if (d > 1.0) continue;

          // Crisp pixel-art hexagonal cell pattern
          const hx = ((x % 6) + 6) % 6;
          const hy = (((y + (Math.floor(x / 6) & 1) * 3) % 6) + 6) % 6;
          const isHexEdge = hx === 0 || hy === 0;
          const isOuterRim = d > 0.88;

          // Concentric expanding ripple from front-right impact point
          const impDist = Math.hypot((x - (cx + shieldRx * 0.35)) / shieldRx, (y - cy) / shieldRy);
          const isRipple = Math.abs(impDist - impactWave) < 0.12;

          if (isOuterRim || isRipple) {
            const bright = isRipple || d > 0.94;
            plotPx(
              out,
              x,
              y,
              bright ? 235 : accent[0],
              bright ? 250 : accent[1],
              bright ? 255 : accent[2],
              bright ? 235 : 175,
              em,
              true,
            );
          } else if (isHexEdge && ((x + y + f) & 1) === 0 && inten > 0.35) {
            plotPx(out, x, y, accent[0], accent[1], accent[2], Math.round(95 * inten), em, true);
          }
        }
      }
    } else if (cfg.state === 'stealth_cloak') {
      // Smooth periodic cloak sweep down -> stay cloaked -> decloak sweep up!
      let scanY = bounds.minY - 4;
      if (phase01 < 0.35) {
        scanY = Math.round(bounds.minY + (phase01 / 0.35) * spanH);
      } else if (phase01 < 0.65) {
        scanY = bounds.maxY + 4;
      } else {
        scanY = Math.round(bounds.maxY - ((phase01 - 0.65) / 0.35) * spanH);
      }
      blitSprite(0, 0, { cloakActive: true, cloakScanY: scanY });
    } else if (cfg.state === 'hit_flash_stun') {
      const flashAmt = phase01 < 0.22 ? 0.95 : phase01 < 0.35 ? 0.45 : 0;
      const shakeX = phase01 < 0.35 ? (f % 2 === 0 ? -2 : 2) : 0;
      blitSprite(shakeX, 0, { whiteFlash: flashAmt });

      // Jagged electric stun lightning bolts snapping across silhouette!
      const boltCount = Math.max(2, Math.round(4 * inten));
      for (let b = 0; b < boltCount; b++) {
        let bx = bounds.minX + Math.round(hash1(b * 11 + f * 7, cfg.seed) * spanW);
        let by = bounds.minY + Math.round(hash1(b * 11 + f * 7 + 1, cfg.seed) * spanH * 0.4);
        for (let step = 0; step < 8; step++) {
          const hot = step % 2 === 0;
          plotPx(
            out,
            bx,
            by,
            hot ? 255 : accent[0],
            hot ? 255 : accent[1],
            hot ? 255 : accent[2],
            255,
            em,
            true,
          );
          bx += Math.round((hash1(b * 37 + step * 5 + f * 19, cfg.seed) - 0.5) * 4);
          by += 2;
        }
      }
    }

    frames.push({ imageData: out, emissionImageData: em });
  }

  return frames;
}

// ============================================================================
// ENGINE 3: ISOMETRIC CAST-SHADOW & 24-HOUR SUN-CYCLE ENGINE
// ============================================================================

export const DEFAULT_CAST_SHADOW_CONFIG: CastShadowConfig = {
  sunHour: 16.5,
  useCustomAngle: false,
  azimuthDeg: 40,
  stretch: 105,
  opacity: 58,
  softDither: true,
  shadowTintHex: '#0B132B',
  animateSunCycle: false,
  frameCount: 12,
  fps: 6,
};

export function computeSunStateFromHour(hour: number): {
  label: string;
  azimuthDeg: number;
  stretchFactor: number;
  ambientRgb: [number, number, number];
  ambientBrightness: number;
  shadowOpacityMul: number;
  isNight: boolean;
} {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 8.5) {
    const t = (h - 5) / 3.5;
    return {
      label: 'Dawn',
      azimuthDeg: -115 + t * 45,
      stretchFactor: 1.55 - t * 0.55,
      ambientRgb: [255, Math.round(176 + t * 54), Math.round(135 + t * 85)],
      ambientBrightness: 0.72 + t * 0.24,
      shadowOpacityMul: 0.85,
      isNight: false,
    };
  }
  if (h >= 8.5 && h < 16) {
    const t = (h - 8.5) / 7.5;
    return {
      label: h < 11.5 ? 'Morning' : h < 14 ? 'High Noon' : 'Afternoon',
      azimuthDeg: -70 + t * 140,
      stretchFactor: 0.45 + Math.abs(t - 0.5) * 1.15,
      ambientRgb: [255, 250, 240],
      ambientBrightness: 1.0,
      shadowOpacityMul: 1.0,
      isNight: false,
    };
  }
  if (h >= 16 && h < 19.5) {
    const t = (h - 16) / 3.5;
    return {
      label: t < 0.6 ? 'Golden Hour' : 'Dusk',
      azimuthDeg: 70 + t * 52,
      stretchFactor: 1.0 + t * 0.75,
      ambientRgb: [255, Math.round(215 - t * 95), Math.round(165 - t * 65)],
      ambientBrightness: 0.94 - t * 0.36,
      shadowOpacityMul: 0.9,
      isNight: t > 0.75,
    };
  }
  // Moonlit Night (19.5..24 and 0..5)
  const nightProg = h >= 19.5 ? (h - 19.5) / 9.5 : (h + 4.5) / 9.5;
  return {
    label: 'Moonlit Night',
    azimuthDeg: -85 + nightProg * 170,
    stretchFactor: 1.15,
    ambientRgb: [96, 134, 212],
    ambientBrightness: 0.44,
    shadowOpacityMul: 0.65,
    isNight: true,
  };
}

/**
 * Projects a crisp, pixel-snapped 2:1 isometric ground shadow directly from any sprite's
 * opaque silhouette onto the ground plane below its footprint!
 */
export function renderIsometricShadowFrame(
  source: ImageData,
  cfg: CastShadowConfig,
  hourOverride?: number,
): RenderedForgeFrame {
  const sw = source.width;
  const sh = source.height;
  // Give comfortable padding around sprite so long dawn/dusk cast shadows never clip!
  const padX = Math.round(sw * 0.38);
  const padY = Math.round(sh * 0.22);
  const outW = sw + padX * 2;
  const outH = sh + padY * 2;

  const composited = new ImageData(outW, outH);
  const shadowOnly = new ImageData(outW, outH);
  const em = new ImageData(outW, outH);

  const bounds = getOpaqueBounds(source);
  const sun = computeSunStateFromHour(hourOverride ?? cfg.sunHour);
  const azDeg = cfg.useCustomAngle ? cfg.azimuthDeg : sun.azimuthDeg;
  const azRad = (azDeg * Math.PI) / 180;
  const stretch = (cfg.stretch / 100) * (cfg.useCustomAngle ? 1.0 : sun.stretchFactor);

  // 2:1 Isometric projection vectors for cast ground shadow
  const shearXPerY = Math.sin(azRad) * stretch;
  const shearYPerY = Math.cos(azRad) * stretch * 0.5;

  const baseY = bounds.maxY;
  const shadowTint = parseHexColor(cfg.shadowTintHex) ?? [11, 19, 43];
  const shadowAlpha = Math.round(
    255 * Math.min(0.95, (cfg.opacity / 100) * (cfg.useCustomAngle ? 1.0 : sun.shadowOpacityMul)),
  );

  // 1. Project every opaque sprite pixel onto the 2:1 ground plane!
  const shadowHit = new Uint8Array(outW * outH);
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    const hAboveBase = baseY - y;
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      if (source.data[(y * sw + x) * 4 + 3] < 128) continue;

      const projX = Math.round(padX + x + hAboveBase * shearXPerY);
      const projY = Math.round(padY + baseY + hAboveBase * shearYPerY);
      if (projX < 0 || projX >= outW || projY < 0 || projY >= outH) continue;

      // Fill slight 1px gap on steep diagonal shear so shadow silhouette stays solid & crisp
      shadowHit[projY * outW + projX] = 1;
      if (Math.abs(shearXPerY) > 0.9 && projX + 1 < outW) {
        shadowHit[projY * outW + (projX + 1)] = 1;
      }
    }
  }

  // Write shadow pixels (with optional Bayer 4x4 pixel-art dither edge softening!)
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const idx = y * outW + x;
      if (!shadowHit[idx]) continue;

      const isEdge =
        x === 0 ||
        x === outW - 1 ||
        y === 0 ||
        y === outH - 1 ||
        !shadowHit[idx - 1] ||
        !shadowHit[idx + 1] ||
        !shadowHit[idx - outW] ||
        !shadowHit[idx + outW];

      if (cfg.softDither && isEdge && BAYER_4X4[y & 3][x & 3] > 0.45) {
        continue;
      }

      plotPx(shadowOnly, x, y, shadowTint[0], shadowTint[1], shadowTint[2], shadowAlpha);
      plotPx(composited, x, y, shadowTint[0], shadowTint[1], shadowTint[2], shadowAlpha);
    }
  }

  // 2. Composite original sprite cleanly on top with subtle sun-hour ambient tint!
  const tintR = cfg.useCustomAngle ? 1 : (sun.ambientRgb[0] / 255) * sun.ambientBrightness;
  const tintG = cfg.useCustomAngle ? 1 : (sun.ambientRgb[1] / 255) * sun.ambientBrightness;
  const tintB = cfg.useCustomAngle ? 1 : (sun.ambientRgb[2] / 255) * sun.ambientBrightness;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const sp = (y * sw + x) * 4;
      if (source.data[sp + 3] < 128) continue;
      const r = source.data[sp];
      const g = source.data[sp + 1];
      const b = source.data[sp + 2];

      // Preserve bright emissive neon/window pixels at night!
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const isLit = sun.isNight && ((maxC >= 185 && maxC - minC >= 75) || maxC >= 230);

      if (isLit) {
        plotPx(composited, padX + x, padY + y, r, g, b, 255, em, true);
      } else {
        plotPx(
          composited,
          padX + x,
          padY + y,
          clampByte(r * (0.35 + tintR * 0.65)),
          clampByte(g * (0.35 + tintG * 0.65)),
          clampByte(b * (0.35 + tintB * 0.65)),
          255,
        );
      }
    }
  }

  return { imageData: composited, emissionImageData: em, auxImageData: shadowOnly };
}

export function renderSunCycleShadowFrames(
  source: ImageData,
  cfg: CastShadowConfig,
): RenderedForgeFrame[] {
  if (!cfg.animateSunCycle) {
    return [renderIsometricShadowFrame(source, cfg)];
  }
  const frames: RenderedForgeFrame[] = [];
  for (let f = 0; f < cfg.frameCount; f++) {
    // Sweep smoothly across Dawn (5.5) -> Noon (12) -> Dusk (19) -> Moonlit Night (23)
    const hour = 5.5 + (f / cfg.frameCount) * 18;
    frames.push(renderIsometricShadowFrame(source, { ...cfg, useCustomAngle: false }, hour));
  }
  return frames;
}

// ============================================================================
// ENGINE 4: LIVE WATER REFLECTIONS & NEON SHIMMER ENGINE
// ============================================================================

export const REFLECTION_THEMES: Array<{
  id: ReflectionWaterTheme;
  label: string;
  tintHex: string;
}> = [
  { id: 'ocean', label: 'Ocean / River', tintHex: '#0C4A6E' },
  { id: 'puddle', label: 'Wet Asphalt Puddle', tintHex: '#1E293B' },
  { id: 'swamp', label: 'Swamp / Plague', tintHex: '#14532D' },
  { id: 'neon_cyber', label: 'Cyber Neon Rain', tintHex: '#31104C' },
];

export const DEFAULT_WATER_REFLECTION_CONFIG: WaterReflectionConfig = {
  theme: 'neon_cyber',
  frameCount: 12,
  fps: 10,
  waterlineOffset: 0,
  waveAmplitude: 2,
  waveFrequency: 6,
  depthFade: 62,
  neonShimmer: true,
  shorelineDarken: true,
  waterTintHex: '#31104C',
};

/**
 * Generates seamless looping pixel-snapped flipped Water Reflections with horizontal
 * scanline ripple distortion, shoreline occlusion, and shimmering neon light ribbons!
 */
export function renderWaterReflectionFrames(
  source: ImageData,
  cfg: WaterReflectionConfig,
): RenderedForgeFrame[] {
  const sw = source.width;
  const sh = source.height;
  const bounds = getOpaqueBounds(source);
  const spriteH = Math.max(8, bounds.maxY - bounds.minY + 1);
  const reflH = Math.min(sh, Math.round(spriteH * 0.88));
  const outW = sw;
  const outH = sh + Math.max(12, reflH - (sh - bounds.maxY));

  const waterTint = parseHexColor(cfg.waterTintHex) ?? [12, 74, 110];
  const fadeStrength = cfg.depthFade / 100;
  const frames: RenderedForgeFrame[] = [];

  for (let f = 0; f < cfg.frameCount; f++) {
    const phaseRad = (f / cfg.frameCount) * Math.PI * 2;
    const comp = new ImageData(outW, outH);
    const reflOnly = new ImageData(outW, outH);
    const em = new ImageData(outW, outH);

    const waterlineY = Math.max(4, Math.min(outH - 6, bounds.maxY + cfg.waterlineOffset));

    // 1. Subtle water mirror surface backdrop below waterline
    for (let y = waterlineY; y < outH; y++) {
      const depth = (y - waterlineY) / Math.max(1, outH - waterlineY);
      const rippleBand = Math.sin(phaseRad + depth * cfg.waveFrequency * 2.2) > 0.65 ? 14 : 0;
      for (let x = 0; x < outW; x++) {
        // Subtle 2:1 diagonal shimmer across water surface
        const glint =
          rippleBand > 0 && ((x + Math.round(depth * 18) + f) % 7) === 0 ? 18 : 0;
        plotPx(
          comp,
          x,
          y,
          clampByte(waterTint[0] * (0.7 + depth * 0.25) + rippleBand + glint),
          clampByte(waterTint[1] * (0.7 + depth * 0.25) + rippleBand + glint),
          clampByte(waterTint[2] * (0.75 + depth * 0.25) + rippleBand + glint),
          215,
        );
      }
    }

    // 2. Vertically flipped, strictly integer-snapped ripple-distorted reflection!
    for (let d = 0; d < reflH; d++) {
      const ry = waterlineY + d;
      if (ry < 0 || ry >= outH) continue;
      // Mirror upward into source sprite (slight vertical compression 0.85 for 2:1 foreshortening!)
      const sy = Math.round(bounds.maxY - d * 1.08);
      if (sy < bounds.minY || sy >= sh) continue;

      const depthNorm = d / Math.max(1, reflH);
      // Horizontal scanline ripple shift (strictly integer snapped!)
      const waveShift = Math.round(
        Math.sin(phaseRad - d * (cfg.waveFrequency * 0.14)) *
          cfg.waveAmplitude *
          (0.35 + depthNorm * 0.85),
      );
      // Periodic horizontal wave slice break for authentic retro pixel water feel
      const sliceBreak = Math.sin(phaseRad * 2 + d * 0.65) > 0.84 && d > 3;

      for (let x = bounds.minX; x <= bounds.maxX; x++) {
        const sp = (sy * sw + x) * 4;
        if (source.data[sp + 3] < 128) continue;

        const r = source.data[sp];
        const g = source.data[sp + 1];
        const b = source.data[sp + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const isBrightNeon =
          cfg.neonShimmer && ((maxC >= 185 && maxC - minC >= 70) || maxC >= 232);

        if (sliceBreak && !isBrightNeon) continue;

        const dx = x + waveShift;
        if (dx < 0 || dx >= outW) continue;

        const shoreMul = cfg.shorelineDarken && d < 3 ? 0.62 + d * 0.12 : 1.0;
        const tintMix = Math.min(0.85, (0.22 + depthNorm * 0.68) * fadeStrength);
        const reflAlpha = Math.round(255 * Math.max(0.15, 0.88 - depthNorm * fadeStrength * 0.72));

        let rr: number;
        let rg: number;
        let rb: number;

        if (isBrightNeon) {
          // Bright neon & windows stay vivid and stretch downward into shimmering vertical ribbons!
          rr = clampByte(r * (0.95 - depthNorm * 0.25) + waterTint[0] * 0.12);
          rg = clampByte(g * (0.95 - depthNorm * 0.25) + waterTint[1] * 0.12);
          rb = clampByte(b * (0.95 - depthNorm * 0.25) + waterTint[2] * 0.12);
          plotPx(comp, dx, ry, rr, rg, rb, Math.min(255, reflAlpha + 45), em, true);
          plotPx(reflOnly, dx, ry, rr, rg, rb, Math.min(255, reflAlpha + 45));
          // Vertical neon shimmer trail pixel 1-2px below on wave crests
          if (ry + 1 < outH && ((x + f) & 1) === 0) {
            plotPx(comp, dx + (waveShift >= 0 ? 1 : -1), ry + 1, rr, rg, rb, 190, em, true);
            plotPx(reflOnly, dx + (waveShift >= 0 ? 1 : -1), ry + 1, rr, rg, rb, 190);
          }
        } else {
          rr = clampByte((r * (1 - tintMix) + waterTint[0] * tintMix) * shoreMul);
          rg = clampByte((g * (1 - tintMix) + waterTint[1] * tintMix) * shoreMul);
          rb = clampByte((b * (1 - tintMix) + waterTint[2] * tintMix) * shoreMul);
          plotPx(comp, dx, ry, rr, rg, rb, reflAlpha);
          plotPx(reflOnly, dx, ry, rr, rg, rb, reflAlpha);
        }
      }
    }

    // 3. Crisp 1px bright water meniscus line right along shoreline contact
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      if (source.data[(bounds.maxY * sw + x) * 4 + 3] >= 128 && ((x + f) % 3 !== 0)) {
        plotPx(
          comp,
          x,
          waterlineY,
          clampByte(waterTint[0] + 85),
          clampByte(waterTint[1] + 105),
          clampByte(waterTint[2] + 125),
          190,
        );
      }
    }

    // 4. Composite original solid sprite cleanly above the waterline
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const sp = (y * sw + x) * 4;
        if (source.data[sp + 3] < 128) continue;
        const r = source.data[sp];
        const g = source.data[sp + 1];
        const b = source.data[sp + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const isNeon = cfg.neonShimmer && ((maxC >= 185 && maxC - minC >= 70) || maxC >= 232);
        plotPx(comp, x, y, r, g, b, 255, em, isNeon);
      }
    }

    frames.push({ imageData: comp, emissionImageData: em, auxImageData: reflOnly });
  }

  return frames;
}

// ============================================================================
// GODOT 4 STRIP BUILDERS, SPRITEFRAMES (.tres), SHADERS (.gdshader) & WORLD (.tscn)
// ============================================================================

export function buildForgeStripCanvas(
  frames: RenderedForgeFrame[],
  channel: 'imageData' | 'emissionImageData' | 'auxImageData' = 'imageData',
): HTMLCanvasElement {
  const first = frames[0]?.[channel] ?? frames[0]?.imageData;
  const w = first?.width ?? 64;
  const h = first?.height ?? 64;
  const canvas = document.createElement('canvas');
  canvas.width = w * Math.max(1, frames.length);
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  frames.forEach((fr, idx) => {
    const img = fr[channel] ?? fr.imageData;
    ctx.putImageData(img, idx * w, 0);
  });
  return canvas;
}

/**
 * Generates a ready-to-drop Godot 4 SpriteFrames (.tres) resource for Combat FX or Destruction!
 */
export function buildGodotSpriteFramesTres(
  animName: string,
  stripTextureFilename: string,
  frameW: number,
  frameH: number,
  frameCount: number,
  fps: number,
  loop: boolean,
): string {
  const atlasSubs: string[] = [];
  const frameEntries: string[] = [];

  for (let i = 0; i < frameCount; i++) {
    atlasSubs.push(
      `[sub_resource type="AtlasTexture" id="AtlasTexture_${i}"]\natlas = ExtResource("1_strip")\nregion = Rect2(${i * frameW}, 0, ${frameW}, ${frameH})`,
    );
    frameEntries.push(
      `{\n"duration": 1.0,\n"texture": SubResource("AtlasTexture_${i}")\n}`,
    );
  }

  return `[gd_resource type="SpriteFrames" load_steps=${frameCount + 2} format=3]

[ext_resource type="Texture2D" path="res://assets/${stripTextureFilename}" id="1_strip"]

${atlasSubs.join('\n\n')}

[resource]
animations = [{
"frames": [${frameEntries.join(', ')}],
"loop": ${loop ? 'true' : 'false'},
"name": &"${animName}",
"speed": ${fps.toFixed(1)}
}]
`;
}

/**
 * Generates a ready-to-paste Godot 4 canvas_item .gdshader that projects live
 * pixel-snapped 2:1 isometric ground shadows driven by a global sun_azimuth_deg uniform!
 */
export function buildGodotDynamicShadowShader(): string {
  return `shader_type canvas_item;
// IsoTide Studio — Live 2:1 Isometric Pixel-Snapped Cast Ground Shadow Shader (Godot 4)
// Attach to a duplicate Sprite2D placed directly behind your prop/unit (z_index = -1).

uniform float sun_azimuth_deg : hint_range(-180.0, 180.0) = 45.0;
uniform float shadow_stretch : hint_range(0.2, 2.2) = 1.05;
uniform vec4 shadow_color : source_color = vec4(0.04, 0.08, 0.18, 0.58);
uniform bool bayer_dither_edge = true;

void vertex() {
\tfloat rad = radians(sun_azimuth_deg);
\t// Anchor shadow bottom to sprite feet (UV.y == 1.0) and shear top vertices along 2:1 sun ray
\tfloat height_factor = 1.0 - UV.y;
\tvec2 tex_size = 1.0 / TEXTURE_PIXEL_SIZE;
\tfloat h_px = height_factor * tex_size.y;
\tVERTEX.x += floor(h_px * sin(rad) * shadow_stretch + 0.5);
\tVERTEX.y += floor(h_px * (1.0 + cos(rad) * shadow_stretch * 0.5) + 0.5);
}

void fragment() {
\tvec4 tex = texture(TEXTURE, UV);
\tif (tex.a < 0.5) {
\t\tdiscard;
\t}
\tif (bayer_dither_edge) {
\t\tivec2 px = ivec2(floor(UV / TEXTURE_PIXEL_SIZE));
\t\tbool near_edge =
\t\t\ttexture(TEXTURE, UV + vec2(TEXTURE_PIXEL_SIZE.x, 0.0)).a < 0.5 ||
\t\t\ttexture(TEXTURE, UV - vec2(TEXTURE_PIXEL_SIZE.x, 0.0)).a < 0.5;
\t\tif (near_edge && ((px.x + px.y) & 1) == 1) {
\t\t\tdiscard;
\t\t}
\t}
\tCOLOR = shadow_color;
}
`;
}

/**
 * Generates a ready-to-paste Godot 4 canvas_item .gdshader for real-time
 * pixel-snapped rippling Water Reflections & Neon Shimmer!
 */
export function buildGodotWaterReflectionShader(): string {
  return `shader_type canvas_item;
// IsoTide Studio — Live Pixel-Snapped Water Reflection & Neon Shimmer Shader (Godot 4)
// Attach to a flipped Sprite2D (flip_v = true) positioned below any building, tree, or unit near water!

uniform float wave_amplitude_px : hint_range(0.0, 4.0) = 2.0;
uniform float wave_frequency : hint_range(1.0, 16.0) = 6.0;
uniform float wave_speed : hint_range(0.5, 10.0) = 3.2;
uniform vec4 water_tint : source_color = vec4(0.08, 0.24, 0.38, 1.0);
uniform float depth_fade : hint_range(0.1, 1.0) = 0.65;
uniform float neon_shimmer_boost : hint_range(0.0, 2.0) = 1.35;

void fragment() {
\tvec2 tex_size = 1.0 / TEXTURE_PIXEL_SIZE;
\tfloat row_px = floor(UV.y * tex_size.y);
\t// Strictly integer pixel horizontal ripple shift!
\tfloat shift_px = floor(
\t\tsin(TIME * wave_speed - row_px * (wave_frequency * 0.14))
\t\t* wave_amplitude_px * (0.35 + UV.y * 0.85) + 0.5
\t);
\tvec2 sample_uv = vec2(UV.x + shift_px * TEXTURE_PIXEL_SIZE.x, UV.y);
\tvec4 src = texture(TEXTURE, sample_uv);
\tif (src.a < 0.5) {
\t\tdiscard;
\t}

\tfloat max_c = max(src.r, max(src.g, src.b));
\tfloat min_c = min(src.r, min(src.g, src.b));
\tbool is_neon = (max_c > 0.72 && (max_c - min_c) > 0.28) || max_c > 0.92;

\tif (is_neon) {
\t\tCOLOR = vec4(src.rgb * neon_shimmer_boost, clamp(0.92 - UV.y * 0.4, 0.2, 1.0));
\t} else {
\t\tfloat tint_mix = clamp((0.22 + UV.y * 0.68) * depth_fade, 0.0, 0.85);
\t\tvec3 col = mix(src.rgb, water_tint.rgb, tint_mix);
\t\tfloat alpha = clamp(0.85 - UV.y * depth_fade * 0.72, 0.12, 0.9);
\t\tCOLOR = vec4(col, alpha);
\t}
}
`;
}

/**
 * Generates a complete Godot 4 World Scene (.tscn) from the Isometric World Director,
 * including placed tiles, dropped 3D Particle VFX prefabs, and live 24h Day/Night CanvasModulate!
 */
export function buildGodotWorldSceneTscn(
  sceneName: string,
  grid: (string | null)[][],
  tiles: TileAnimationConfig[],
  placedVfx: PlacedWorldVfx[],
  sunHour: number,
  halfStepX: number,
  halfStepY: number,
): string {
  const slug = sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'isotide_world';
  const sun = computeSunStateFromHour(sunHour);
  const modR = ((sun.ambientRgb[0] / 255) * sun.ambientBrightness).toFixed(3);
  const modG = ((sun.ambientRgb[1] / 255) * sun.ambientBrightness).toFixed(3);
  const modB = ((sun.ambientRgb[2] / 255) * sun.ambientBrightness).toFixed(3);

  const uniqueVfxPresets = Array.from(new Set(placedVfx.map((v) => v.presetId)));
  const extLines: string[] = [];
  const extIdMap = new Map<string, string>();
  uniqueVfxPresets.forEach((pid, idx) => {
    const eid = `${idx + 1}_${pid}`;
    extIdMap.set(pid, eid);
    extLines.push(`[ext_resource type="PackedScene" path="res://vfx/${pid}_vfx.tscn" id="${eid}"]`);
  });

  const vfxNodeLines: string[] = placedVfx.map((v, idx) => {
    const px = (v.c - v.r) * halfStepX;
    const py = (v.c + v.r) * halfStepY;
    const eid = extIdMap.get(v.presetId) ?? '1_vfx';
    return `[node name="VFX_${idx + 1}_${v.presetId}" parent="YSortWorld" instance=ExtResource("${eid}")]
position = Vector2(${px}, ${py})
scale = Vector2(${v.scale.toFixed(2)}, ${v.scale.toFixed(2)})`;
  });

  let placedTileCount = 0;
  grid.forEach((row) => row.forEach((cell) => { if (cell) placedTileCount++; }));

  return `[gd_scene load_steps=${uniqueVfxPresets.length + 1} format=3]

; Generated by IsoTide Studio — Isometric World Director
; Map Size: ${grid.length}x${grid.length} | Placed Tiles: ${placedTileCount} | 3D VFX Prefabs: ${placedVfx.length}
; Initial Sun Clock: ${sunHour.toFixed(1)}h (${sun.label})

${extLines.join('\n')}

[node name="${slug}" type="Node2D"]

[node name="DayNightModulate" type="CanvasModulate" parent="."]
color = Color(${modR}, ${modG}, ${modB}, 1)

[node name="YSortWorld" type="Node2D" parent="."]
y_sort_enabled = true

[node name="IsoTileLayer" type="TileMapLayer" parent="YSortWorld"]
y_sort_enabled = true
; Assign your exported IsoTide .tres TileSet here (${tiles.length} animated tiles ready)

${vfxNodeLines.join('\n\n')}
`;
}
