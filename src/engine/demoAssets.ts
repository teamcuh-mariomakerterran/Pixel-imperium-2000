import type {
  EmissiveConfig,
  MotionCategory,
  MotionMode,
  NormalMapConfig,
  PaletteLockConfig,
  RotorGizmo,
  SheetSource,
  SliceConfig,
  SmokeEmitterGizmo,
  SplinePoint,
  TileAnimationConfig,
  TreadGizmo,
  WindConfig,
} from '../types/studio';
import { applyBackgroundRemoval, computeWaterMaskFromHsv, sliceImageToCells } from './colorMath';
import { getPlanePresetParams, getRotorMatrix, invertMatrix2x2 } from './mechanicalAnimator';
import { computeAutoMaterialMask } from './normalMapGenerator';
import { DEFAULT_WEATHER_CONFIG } from './weatherAnimator';

export interface DemoPreset {
  id: string;
  name: string;
  subtitle: string;
  source: SheetSource;
  sliceConfig: SliceConfig;
  tileOverrides?: Record<
    string,
    Partial<
      Pick<
        TileAnimationConfig,
        | 'label'
        | 'motionCategory'
        | 'waterLayerEnabled'
        | 'mechanicalLayerEnabled'
        | 'motionMode'
        | 'isoAxis'
        | 'splinePoints'
        | 'swirlCenter'
        | 'waterlineBob'
        | 'shorelineHighlights'
        | 'foamDensity'
        | 'wavelength'
        | 'amplitude'
        | 'frameCount'
        | 'fps'
        | 'rotors'
        | 'treads'
        | 'wind'
        | 'smokeEmitters'
        | 'emissive'
        | 'paletteLock'
        | 'normalMap'
      >
    > & {
      presetFoamRects?: Array<{ x: number; y: number; w: number; h: number }>;
      presetWindRects?: Array<{ x: number; y: number; w: number; h: number }>;
      presetEmissiveRects?: Array<{ x: number; y: number; w: number; h: number }>;
    }
  >;
}

/** Helper to plot crisp pixel-art pixels directly onto ImageData */
class PixelPainter {
  data: Uint8ClampedArray;
  width: number;
  height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  fill(r: number, g: number, b: number, a = 255) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = r;
      this.data[i + 1] = g;
      this.data[i + 2] = b;
      this.data[i + 3] = a;
    }
  }

  setPx(x: number, y: number, r: number, g: number, b: number, a = 255) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    const p = (iy * this.width + ix) * 4;
    this.data[p] = r;
    this.data[p + 1] = g;
    this.data[p + 2] = b;
    this.data[p + 3] = a;
  }

  fillRect(x: number, y: number, w: number, h: number, r: number, g: number, b: number) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.setPx(x + dx, y + dy, r, g, b);
      }
    }
  }

  toImageData(): ImageData {
    return new ImageData(new Uint8ClampedArray(this.data), this.width, this.height);
  }
}

/**
 * Checks if (lx, ly) lies inside a 2:1 isometric diamond centered at (cx, cy) with half-width rx, half-height ry.
 */
function insideDiamond(lx: number, ly: number, cx: number, cy: number, rx: number, ry: number): boolean {
  return Math.abs(lx - cx) / rx + Math.abs(ly - cy) / ry <= 1.001;
}

/**
 * Draws a crisp 64×64 2:1 isometric block (top diamond + front-left & front-right depth walls).
 */
function drawIsoWaterBlock(
  painter: PixelPainter,
  ox: number,
  oy: number,
  variant: number,
) {
  const cx = 32;
  const cy = 22;
  const rx = 28;
  const ry = 14;
  const wallDepth = 15;

  // Palette per ocean variant
  const shallow = variant === 1 || variant === 3 || variant === 7;
  const deep = variant === 4 || variant === 11;

  const baseWater: [number, number, number] = shallow
    ? [34, 162, 196]
    : deep
      ? [20, 82, 146]
      : [28, 126, 184];
  const waveLight: [number, number, number] = shallow
    ? [76, 204, 224]
    : deep
      ? [42, 118, 182]
      : [56, 168, 214];
  const waveDark: [number, number, number] = shallow
    ? [24, 132, 168]
    : deep
      ? [14, 62, 118]
      : [20, 102, 156];

  // Dark front-left and front-right depth walls (locked — never distorted by ripple)
  const leftWall: [number, number, number] = [14, 52, 92];
  const leftWallDeep: [number, number, number] = [10, 40, 74];
  const rightWall: [number, number, number] = [10, 38, 72];
  const rightWallDeep: [number, number, number] = [8, 28, 56];

  // 1. Draw front-left and front-right depth walls below the lower V of the diamond
  for (let x = cx - rx; x <= cx + rx; x++) {
    const dx = Math.abs(x - cx);
    const frontEdgeY = Math.round(cy + ry * (1 - dx / rx));
    const isLeft = x < cx;
    for (let d = 1; d <= wallDepth; d++) {
      const y = frontEdgeY + d;
      const shade = d > wallDepth - 4 || ((x + d) % 7 === 0);
      const col = isLeft
        ? shade
          ? leftWallDeep
          : leftWall
        : shade
          ? rightWallDeep
          : rightWall;
      painter.setPx(ox + x, oy + y, col[0], col[1], col[2]);
    }
    // Crisp dark outline along bottom edges
    painter.setPx(ox + x, oy + frontEdgeY + wallDepth, 7, 20, 42);
  }

  // 2. Draw top 2:1 isometric water diamond
  for (let y = cy - ry; y <= cy + ry; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      if (!insideDiamond(x, y, cx, cy, rx, ry)) continue;
      // Subtle pixel-art isometric wave texture
      const band = Math.sin((x + y * 2) * 0.35 + variant) + Math.cos((y * 2 - x) * 0.28);
      let col = baseWater;
      if (band > 0.75) col = waveLight;
      else if (band < -0.75) col = waveDark;

      // Subtle top rim bevel on back-left / back-right edges
      const edgeDist = Math.abs(x - cx) / rx + Math.abs(y - cy) / ry;
      if (edgeDist > 0.93 && y < cy) {
        col = [
          Math.min(255, col[0] + 24),
          Math.min(255, col[1] + 26),
          Math.min(255, col[2] + 24),
        ];
      }

      painter.setPx(ox + x, oy + y, col[0], col[1], col[2]);
    }
  }

  // 3. Variant features (islands, coral, rocks, wooden pier, sandbar, whirlpool ring)
  if (variant === 1) {
    // Turquoise coral shoal patches
    for (let y = cy - 6; y <= cy + 6; y++) {
      for (let x = cx - 12; x <= cx + 12; x++) {
        if (Math.hypot((x - cx) * 0.7, (y - cy) * 1.4) < 6 && insideDiamond(x, y, cx, cy, rx - 3, ry - 2)) {
          const coral = (x + y) % 3 === 0 ? [224, 122, 108] : [206, 168, 114];
          painter.setPx(ox + x, oy + y, coral[0], coral[1], coral[2]);
        }
      }
    }
  } else if (variant === 2 || variant === 8) {
    // Grassy rocky islet in center (static locked land!)
    for (let y = cy - 7; y <= cy + 5; y++) {
      for (let x = cx - 11; x <= cx + 11; x++) {
        const d = Math.hypot((x - cx) * 0.85, (y - cy + 1) * 1.65);
        if (d < 8.5) {
          if (y > cy + 1) {
            // Brown dirt cliff skirt
            const c = x < cx ? [130, 88, 56] : [102, 68, 42];
            painter.setPx(ox + x, oy + y, c[0], c[1], c[2]);
          } else {
            // Lush green grass cap
            const g = (x + y) % 4 === 0 ? [96, 178, 72] : [68, 148, 56];
            painter.setPx(ox + x, oy + y, g[0], g[1], g[2]);
          }
        }
      }
    }
    if (variant === 8) {
      // Little stone crag tower on islet
      painter.fillRect(ox + cx - 3, oy + cy - 11, 6, 8, 148, 152, 158);
      painter.fillRect(ox + cx, oy + cy - 11, 3, 8, 112, 118, 126);
      painter.fillRect(ox + cx - 2, oy + cy - 13, 4, 2, 198, 76, 62);
    }
  } else if (variant === 3) {
    // Sandbar beach corner (locked sand)
    for (let y = cy - ry; y <= cy + 2; y++) {
      for (let x = cx - rx; x <= cx + 2; x++) {
        if (!insideDiamond(x, y, cx, cy, rx, ry)) continue;
        if (x + y * 1.9 < cx + cy * 1.9 - 12) {
          const sand = (x + y) % 5 === 0 ? [232, 206, 144] : [214, 184, 122];
          painter.setPx(ox + x, oy + y, sand[0], sand[1], sand[2]);
        }
      }
    }
  } else if (variant === 5) {
    // Wooden pier / dock over ocean block (tests locked wood pixels!)
    for (let i = -14; i <= 6; i++) {
      const px = cx + i;
      const py = cy + Math.round(i * 0.5) - 3;
      for (let w = -3; w <= 3; w++) {
        const plank = i % 3 === 0 ? [126, 82, 46] : [168, 114, 68];
        painter.setPx(ox + px - w, oy + py + Math.round(w * 0.5), plank[0], plank[1], plank[2]);
      }
    }
    // Dock pilings
    painter.fillRect(ox + cx + 4, oy + cy - 3, 2, 7, 94, 58, 32);
    painter.fillRect(ox + cx - 1, oy + cy, 2, 7, 94, 58, 32);
  } else if (variant === 6 || variant === 9) {
    // Mossy boulders / sunken ruins
    const stones = [
      { x: cx - 7, y: cy - 2, r: 4 },
      { x: cx + 6, y: cy + 1, r: 3.5 },
      { x: cx + 1, y: cy - 5, r: 3 },
    ];
    for (const s of stones) {
      for (let dy = -5; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
          if (Math.hypot(dx, dy * 1.3) <= s.r) {
            const c = dy < -1 ? [146, 154, 160] : dx < 0 ? [112, 120, 128] : [86, 94, 104];
            painter.setPx(ox + s.x + dx, oy + s.y + dy, c[0], c[1], c[2]);
          }
        }
      }
    }
  } else if (variant === 11) {
    // Whirlpool eddy markings
    for (let y = cy - 10; y <= cy + 10; y++) {
      for (let x = cx - 20; x <= cx + 20; x++) {
        if (!insideDiamond(x, y, cx, cy, rx - 2, ry - 1)) continue;
        const r = Math.hypot(x - cx, (y - cy) * 2);
        if (r < 4.5) {
          painter.setPx(ox + x, oy + y, 10, 44, 88);
        } else if (Math.abs(r - 9) < 1.3 || Math.abs(r - 15) < 1.2) {
          painter.setPx(ox + x, oy + y, 86, 188, 224);
        }
      }
    }
  }
}

/**
 * Draws an isometric river tile (64×64) embedded in grass & brown cliff banks.
 */
function drawIsoRiverTile(
  painter: PixelPainter,
  ox: number,
  oy: number,
  kind:
    | 'straight_ne'
    | 'straight_nw'
    | 'corner_sw_se'
    | 'corner_nw_ne'
    | 'wood_bridge'
    | 'stone_bridge'
    | 'rapids'
    | 'waterfall',
) {
  const cx = 32;
  const cy = 24;
  const rx = 28;
  const ry = 14;
  const wallDepth = 13;

  // Draw earthen isometric block sides (locked)
  for (let x = cx - rx; x <= cx + rx; x++) {
    const dx = Math.abs(x - cx);
    const frontEdgeY = Math.round(cy + ry * (1 - dx / rx));
    const isLeft = x < cx;
    for (let d = 1; d <= wallDepth; d++) {
      const y = frontEdgeY + d;
      const col = isLeft
        ? d < 3
          ? [68, 134, 52]
          : [118, 82, 52]
        : d < 3
          ? [52, 108, 42]
          : [92, 62, 40];
      painter.setPx(ox + x, oy + y, col[0], col[1], col[2]);
    }
    painter.setPx(ox + x, oy + frontEdgeY + wallDepth, 42, 28, 18);
  }

  // Helper to check if (x, y) is river water for this tile kind
  const isRiver = (x: number, y: number): boolean => {
    // 2:1 isometric normalized coordinates u, v in [-1, 1]
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    const u = dx + dy; // NE-SW axis
    const v = dy - dx; // NW-SE axis

    switch (kind) {
      case 'straight_ne':
      case 'wood_bridge':
      case 'rapids':
        return Math.abs(v) < 0.44;
      case 'straight_nw':
      case 'stone_bridge':
        return Math.abs(u) < 0.44;
      case 'corner_sw_se': {
        // Curved 90° bend entering from SW (u < 0, v ≈ 0) and curving to SE (v > 0, u ≈ 0)
        // Center of arc around (u = -0.9, v = 0.9) in iso space
        const dist = Math.hypot(u + 0.85, v - 0.85);
        return dist > 0.48 && dist < 1.24;
      }
      case 'corner_nw_ne': {
        // Curved 90° bend entering from NW (v < 0, u ≈ 0) and curving to NE (u > 0, v ≈ 0)
        const dist = Math.hypot(u - 0.85, v + 0.85);
        return dist > 0.48 && dist < 1.24;
      }
      case 'waterfall':
        return Math.abs(v) < 0.46 && u < 0.82;
    }
  };

  // Fill top grass diamond + carved river channel
  for (let y = cy - ry; y <= cy + ry; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      if (!insideDiamond(x, y, cx, cy, rx, ry)) continue;

      if (isRiver(x, y)) {
        // Check bank rim
        const bank = !isRiver(x, y - 2) || !isRiver(x - 2, y);
        if (bank) {
          painter.setPx(ox + x, oy + y, 98, 72, 48); // muddy bank lip
        } else {
          const wWave = (x + y * 2) % 7 === 0;
          const col = wWave ? [66, 178, 218] : [30, 134, 192];
          painter.setPx(ox + x, oy + y, col[0], col[1], col[2]);
        }
      } else {
        const grass = (x * 3 + y * 5) % 9 === 0 ? [96, 176, 68] : [72, 148, 56];
        painter.setPx(ox + x, oy + y, grass[0], grass[1], grass[2]);
      }
    }
  }

  // Waterfall cascade down the front-right depth wall
  if (kind === 'waterfall') {
    for (let x = cx + 4; x <= cx + 18; x++) {
      const dx = Math.abs(x - cx);
      const frontEdgeY = Math.round(cy + ry * (1 - dx / rx));
      for (let d = -2; d <= wallDepth - 1; d++) {
        const y = frontEdgeY + d;
        const streak = (x + d) % 3 === 0 ? [128, 224, 248] : [48, 168, 218];
        painter.setPx(ox + x, oy + y, streak[0], streak[1], streak[2]);
      }
      // Splash pool at bottom
      painter.setPx(ox + x, oy + frontEdgeY + wallDepth - 1, 212, 246, 255);
    }
  }

  // Wooden plank bridge crossing the river (100% locked when water is masked!)
  if (kind === 'wood_bridge') {
    for (let t = -10; t <= 10; t++) {
      const bx = cx + t;
      const by = cy + Math.round(t * 0.5);
      for (let w = -4; w <= 4; w++) {
        const px = bx + w;
        const py = by - Math.round(w * 0.5) - 1;
        const isRail = Math.abs(w) === 4;
        const plank = isRail
          ? [104, 66, 36]
          : Math.abs(t) % 3 === 0
            ? [134, 88, 48]
            : [176, 122, 72];
        painter.setPx(ox + px, oy + py, plank[0], plank[1], plank[2]);
      }
    }
  }

  // Stone arch bridge
  if (kind === 'stone_bridge') {
    for (let t = -10; t <= 10; t++) {
      const bx = cx + t;
      const by = cy - Math.round(t * 0.5);
      for (let w = -4; w <= 4; w++) {
        const px = bx + w;
        const py = by + Math.round(w * 0.5) - 2;
        const isWall = Math.abs(w) === 4;
        const stone = isWall
          ? [104, 112, 122]
          : (t + w) % 4 === 0
            ? [164, 170, 178]
            : [138, 144, 154];
        painter.setPx(ox + px, oy + py, stone[0], stone[1], stone[2]);
      }
    }
  }

  // Rapids rocks inside channel
  if (kind === 'rapids') {
    const rocks = [
      { x: cx - 5, y: cy + 2 },
      { x: cx + 4, y: cy - 2 },
    ];
    for (const rk of rocks) {
      painter.fillRect(ox + rk.x - 2, oy + rk.y - 2, 5, 4, 122, 128, 136);
      painter.fillRect(ox + rk.x - 1, oy + rk.y - 2, 3, 2, 162, 168, 176);
    }
  }
}

/**
 * Generates Preset 1: 4×3 Ocean Blocks Sprite Sheet (256×192, 64×64 cells).
 */
export function buildOceanBlocksPreset(): DemoPreset {
  const cols = 4;
  const rows = 3;
  const cw = 64;
  const ch = 64;
  const painter = new PixelPainter(cols * cw, rows * ch);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      drawIsoWaterBlock(painter, c * cw, r * ch, idx);
    }
  }

  const labels = [
    'Open Ocean',
    'Coral Shoal',
    'Grassy Islet',
    'Sandbar Cove',
    'Deep Trench',
    'Wooden Pier',
    'Mossy Rocks',
    'Shallow Reef',
    'Crag Tower',
    'Sunken Ruins',
    'Tidal Basin',
    'Whirlpool Eddy',
  ];

  const tileOverrides: DemoPreset['tileOverrides'] = {};
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const key = `${r}_${c}`;
      tileOverrides[key] = {
        label: labels[idx],
        motionMode: idx === 11 ? 'radial_swirl' : 'diamond_ripple',
        waterlineBob: true,
        shorelineHighlights: idx === 2 || idx === 3 || idx === 5 || idx === 6 || idx === 8 || idx === 9,
        swirlCenter: { x: 32, y: 22 },
        presetFoamRects:
          idx === 5
            ? [
                { x: 34, y: 22, w: 6, h: 4 },
                { x: 29, y: 24, w: 6, h: 4 },
              ]
            : undefined,
      };
    }
  }

  return {
    id: 'ocean_blocks_4x3',
    name: 'Ocean Blocks (4×3 Sheet)',
    subtitle: '12 isometric 64×64 ocean & islet blocks with depth walls',
    source: {
      name: 'ocean_blocks_4x3.png',
      width: cols * cw,
      height: rows * ch,
      rawImageData: painter.toImageData(),
    },
    sliceConfig: {
      mode: 'sheet',
      rows,
      cols,
      cellWidth: cw,
      cellHeight: ch,
      padding: 0,
      offsetX: 0,
      offsetY: 0,
      bgRemoveEnabled: false,
      bgRemovalMode: 'magic_wand',
      bgColor: { r: 255, g: 0, b: 255 },
      bgTolerance: 14,
    },
    tileOverrides,
  };
}

/**
 * Generates Preset 2: 4×2 River & Bridges Sprite Sheet (256×128, 64×64 cells).
 */
export function buildRiverTilesPreset(): DemoPreset {
  const cols = 4;
  const rows = 2;
  const cw = 64;
  const ch = 64;
  const painter = new PixelPainter(cols * cw, rows * ch);

  const kinds: Array<Parameters<typeof drawIsoRiverTile>[3]> = [
    'straight_ne',
    'straight_nw',
    'corner_sw_se',
    'corner_nw_ne',
    'wood_bridge',
    'stone_bridge',
    'rapids',
    'waterfall',
  ];

  const labels = [
    'River NE Axis',
    'River NW Axis',
    '90° Bend SW→SE',
    '90° Bend NW→NE',
    'Wooden Bridge',
    'Stone Bridge',
    'River Rapids',
    'Waterfall Drop',
  ];

  kinds.forEach((kind, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    drawIsoRiverTile(painter, c * cw, r * ch, kind);
  });

  const tileOverrides: DemoPreset['tileOverrides'] = {
    '0_0': {
      label: labels[0],
      motionMode: 'directional_flow',
      isoAxis: 'NE',
      waterlineBob: false,
      shorelineHighlights: true,
    },
    '0_1': {
      label: labels[1],
      motionMode: 'directional_flow',
      isoAxis: 'NW',
      waterlineBob: false,
      shorelineHighlights: true,
    },
    '0_2': {
      label: labels[2],
      motionMode: 'spline_flow',
      waterlineBob: false,
      shorelineHighlights: true,
      splinePoints: [
        { x: 16, y: 31 },
        { x: 25, y: 24 },
        { x: 35, y: 23 },
        { x: 46, y: 31 },
      ],
    },
    '0_3': {
      label: labels[3],
      motionMode: 'spline_flow',
      waterlineBob: false,
      shorelineHighlights: true,
      splinePoints: [
        { x: 18, y: 17 },
        { x: 29, y: 24 },
        { x: 38, y: 24 },
        { x: 48, y: 17 },
      ],
    },
    '1_0': {
      label: labels[4],
      motionMode: 'directional_flow',
      isoAxis: 'SW',
      waterlineBob: false,
      shorelineHighlights: true,
      presetFoamRects: [
        { x: 24, y: 25, w: 5, h: 4 },
        { x: 35, y: 20, w: 5, h: 4 },
      ],
    },
    '1_1': {
      label: labels[5],
      motionMode: 'directional_flow',
      isoAxis: 'SE',
      waterlineBob: false,
      shorelineHighlights: true,
    },
    '1_2': {
      label: labels[6],
      motionMode: 'directional_flow',
      isoAxis: 'SW',
      waterlineBob: false,
      shorelineHighlights: true,
      foamDensity: 75,
      presetFoamRects: [
        { x: 25, y: 23, w: 6, h: 5 },
        { x: 33, y: 19, w: 6, h: 5 },
      ],
    },
    '1_3': {
      label: labels[7],
      motionMode: 'directional_flow',
      isoAxis: 'SE',
      waterlineBob: false,
      shorelineHighlights: true,
      foamDensity: 88,
      presetFoamRects: [{ x: 36, y: 26, w: 14, h: 17 }],
    },
  };

  return {
    id: 'river_bridges_4x2',
    name: 'River & Bridges (4×2 Sheet)',
    subtitle: '8 isometric river, curved corner, bridge & waterfall tiles',
    source: {
      name: 'river_bridges_4x2.png',
      width: cols * cw,
      height: rows * ch,
      rawImageData: painter.toImageData(),
    },
    sliceConfig: {
      mode: 'sheet',
      rows,
      cols,
      cellWidth: cw,
      cellHeight: ch,
      padding: 0,
      offsetX: 0,
      offsetY: 0,
      bgRemoveEnabled: false,
      bgRemovalMode: 'magic_wand',
      bgColor: { r: 255, g: 0, b: 255 },
      bgTolerance: 14,
    },
    tileOverrides,
  };
}

/**
 * Generates Preset 3: Standalone Irregular Multi-Tile Lake Sprite (128×96) on a magenta key background
 * to demonstrate standalone sprite loading + color-key / magic wand removal + waterfall foam.
 */
export function buildLakeSpritePreset(): DemoPreset {
  const w = 128;
  const h = 96;
  const painter = new PixelPainter(w, h);
  // Fill magenta key background (#FF00FF) to showcase background removal
  painter.fill(255, 0, 255, 255);

  const cx = 64;
  const cy = 48;

  // Draw irregular multi-tile grassy cliff island silhouette
  for (let y = 10; y < 86; y++) {
    for (let x = 8; x < 120; x++) {
      const d1 = Math.hypot((x - cx) * 0.85, (y - cy) * 1.6);
      const d2 = Math.hypot((x - (cx - 18)) * 0.9, (y - (cy - 4)) * 1.65);
      const d3 = Math.hypot((x - (cx + 16)) * 0.9, (y - (cy + 4)) * 1.65);
      const inIsland = d1 < 44 || d2 < 28 || d3 < 28;
      if (!inIsland) continue;

      const isLowerCliff = y > cy + 12 && (d1 > 34 || y > cy + 20);
      if (isLowerCliff) {
        const cliff = x < cx ? [116, 82, 54] : [88, 60, 40];
        painter.setPx(x, y, cliff[0], cliff[1], cliff[2]);
      } else {
        const grass = (x * 7 + y * 3) % 11 === 0 ? [96, 176, 68] : [68, 146, 56];
        painter.setPx(x, y, grass[0], grass[1], grass[2]);
      }
    }
  }

  // Carve multi-lobe isometric lake
  for (let y = 18; y < 74; y++) {
    for (let x = 18; x < 110; x++) {
      const lake1 = Math.hypot((x - (cx - 6)) * 0.88, (y - (cy - 2)) * 1.75) < 28;
      const lake2 = Math.hypot((x - (cx + 18)) * 0.95, (y - (cy + 5)) * 1.85) < 18;
      if (!lake1 && !lake2) continue;

      const wave = (x + y * 2) % 9 === 0;
      const col = wave ? [74, 186, 224] : [30, 138, 196];
      painter.setPx(x, y, col[0], col[1], col[2]);
    }
  }

  // Raised rocky waterfall cliff at upper-left of the lake
  painter.fillRect(34, 14, 24, 14, 114, 118, 126);
  painter.fillRect(36, 12, 20, 6, 78, 158, 62);
  // Cascading waterfall stream into lake
  for (let y = 18; y <= 36; y++) {
    for (let x = 42; x <= 50; x++) {
      const col = (x + y) % 3 === 0 ? [146, 232, 250] : [54, 178, 224];
      painter.setPx(x, y, col[0], col[1], col[2]);
    }
  }

  // Wooden jetty projecting into lake
  for (let i = 0; i < 16; i++) {
    const jx = 76 + i;
    const jy = 38 + Math.round(i * 0.5);
    for (let k = -2; k <= 2; k++) {
      const wood = i % 3 === 0 ? [126, 80, 44] : [172, 118, 68];
      painter.setPx(jx - k, jy + Math.round(k * 0.5), wood[0], wood[1], wood[2]);
    }
  }

  // Small mossy boulder inside the lake
  painter.fillRect(62, 46, 7, 5, 118, 126, 134);
  painter.fillRect(63, 45, 5, 2, 92, 168, 72);

  return {
    id: 'waterfall_lake_single',
    name: 'Waterfall Lake (Single Sprite)',
    subtitle: '128×96 irregular multi-tile lake with magenta key background',
    source: {
      name: 'waterfall_lake_sprite.png',
      width: w,
      height: h,
      rawImageData: painter.toImageData(),
    },
    sliceConfig: {
      mode: 'single',
      rows: 1,
      cols: 1,
      cellWidth: w,
      cellHeight: h,
      padding: 0,
      offsetX: 0,
      offsetY: 0,
      bgRemoveEnabled: true,
      bgRemovalMode: 'magic_wand',
      bgColor: { r: 255, g: 0, b: 255 },
      bgTolerance: 18,
    },
    tileOverrides: {
      '0_0': {
        label: 'Cliffside Waterfall Lake',
        motionMode: 'diamond_ripple',
        waterlineBob: false,
        shorelineHighlights: true,
        foamDensity: 82,
        wavelength: 12,
        amplitude: 1,
        presetFoamRects: [{ x: 41, y: 18, w: 11, h: 21 }],
      },
    },
  };
}

/**
 * Helper to paint a perspective-correct isometric fan or tire directly onto a PixelPainter
 * using the exact same plane matrix as RotorGizmo so demo sprites match pixel-for-pixel!
 */
function paintIsoRotorSprite(
  painter: PixelPainter,
  ox: number,
  oy: number,
  rotor: RotorGizmo,
  style: 'fan' | 'tire',
  bladeCount: number,
) {
  const M = getRotorMatrix(rotor);
  const invM = invertMatrix2x2(M);
  if (!invM) return;

  const rOuter = rotor.outerRadius;
  const rInner = rotor.innerHubRadius;
  const extX = Math.ceil(rOuter * (Math.abs(M.m00) + Math.abs(M.m01)) + 3);
  const extY = Math.ceil(rOuter * (Math.abs(M.m10) + Math.abs(M.m11)) + 3);

  for (let ly = Math.floor(rotor.cy - extY); ly <= Math.ceil(rotor.cy + extY); ly++) {
    for (let lx = Math.floor(rotor.cx - extX); lx <= Math.ceil(rotor.cx + extX); lx++) {
      const dx = lx - rotor.cx;
      const dy = ly - rotor.cy;
      const u = invM.m00 * dx + invM.m01 * dy;
      const v = invM.m10 * dx + invM.m11 * dy;
      const r = Math.hypot(u, v);

      if (r > rOuter + 1.4) continue;

      if (r > rOuter) {
        // Metallic shroud / fender housing rim (stays static outside rOuter!)
        painter.setPx(ox + lx, oy + ly, 46, 54, 66);
        continue;
      }

      if (r <= rInner) {
        // Static center hub cap / lug nut
        if (style === 'fan') {
          const isHighlight = u + v < -0.5;
          painter.setPx(
            ox + lx,
            oy + ly,
            isHighlight ? 178 : 112,
            isHighlight ? 188 : 122,
            isHighlight ? 202 : 136,
          );
        } else {
          painter.setPx(ox + lx, oy + ly, 168, 176, 188);
        }
        continue;
      }

      const angle = Math.atan2(v, u);
      const bladePhase = Math.sin(angle * bladeCount + r * (style === 'fan' ? 0.14 : 0));

      if (style === 'fan') {
        if (bladePhase > 0.18) {
          // Bright metallic blade face with specular edge
          const edge = bladePhase > 0.72;
          painter.setPx(
            ox + lx,
            oy + ly,
            edge ? 196 : 138,
            edge ? 210 : 154,
            edge ? 224 : 172,
          );
        } else {
          // Dark vent cavity behind blades
          painter.setPx(ox + lx, oy + ly, 24, 30, 40);
        }
      } else {
        // Vehicle tire: dark rubber tread rim + spoked steel alloy rim
        const normR = r / rOuter;
        if (normR > 0.68) {
          // Rubber tread notches
          const notch = Math.sin(angle * (bladeCount * 2)) > 0.1;
          painter.setPx(
            ox + lx,
            oy + ly,
            notch ? 68 : 34,
            notch ? 74 : 38,
            notch ? 84 : 46,
          );
        } else {
          // Spoked wheel rim
          if (bladePhase > 0.25) {
            painter.setPx(ox + lx, oy + ly, 186, 194, 206);
          } else {
            painter.setPx(ox + lx, oy + ly, 48, 54, 64);
          }
        }
      }
    }
  }
}

/**
 * Draws a crisp isometric metal box (top diamond + left wall + right wall).
 */
function drawIsoMetalBox(
  painter: PixelPainter,
  ox: number,
  oy: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  wallH: number,
  topCol: [number, number, number],
  leftCol: [number, number, number],
  rightCol: [number, number, number],
) {
  // Side walls
  for (let x = cx - rx; x <= cx + rx; x++) {
    const dx = Math.abs(x - cx);
    const frontY = Math.round(cy + ry * (1 - dx / rx));
    const isLeft = x < cx;
    const base = isLeft ? leftCol : rightCol;
    for (let d = 1; d <= wallH; d++) {
      const y = frontY + d;
      const seam = d === wallH || Math.abs(x - cx) === rx || x === cx;
      painter.setPx(
        ox + x,
        oy + y,
        seam ? Math.max(0, base[0] - 28) : base[0],
        seam ? Math.max(0, base[1] - 28) : base[1],
        seam ? Math.max(0, base[2] - 28) : base[2],
      );
    }
  }

  // Top 2:1 diamond
  for (let y = cy - ry; y <= cy + ry; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      if (!insideDiamond(x, y, cx, cy, rx, ry)) continue;
      const edge = Math.abs(x - cx) / rx + Math.abs(y - cy) / ry > 0.93;
      const rivet = (x % 8 === 0 && y % 4 === 0);
      const bump = edge ? 18 : rivet ? -12 : 0;
      painter.setPx(
        ox + x,
        oy + y,
        Math.min(255, Math.max(0, topCol[0] + bump)),
        Math.min(255, Math.max(0, topCol[1] + bump)),
        Math.min(255, Math.max(0, topCol[2] + bump)),
      );
    }
  }
}

/**
 * Generates Preset 4: Mechanical Rotors & Tank Treads (2×2 Sheet, 64×64 cells).
 * Demonstrates:
 *  - (0,0) Rooftop Dual HVAC Fans (2 independent Top Face 2:1 horizontal ellipses)
 *  - (1,0) Industrial Wall Vent Unit (Left Wall + Right Wall vertical iso planes)
 *  - (0,1) Armored Iso Rover (2 Left Wall tires with static lug hubs)
 *  - (1,1) Isometric Tank Unit (Closed-loop tank tread + 3 spinning road wheels)
 */
export function buildMechanicalPropsPreset(): DemoPreset {
  const cols = 2;
  const rows = 2;
  const cw = 64;
  const ch = 64;
  const painter = new PixelPainter(cols * cw, rows * ch);

  const topP = getPlanePresetParams('top_face');
  const leftP = getPlanePresetParams('left_wall');
  const rightP = getPlanePresetParams('right_wall');

  // --- Tile (0,0): Rooftop Dual HVAC Exhaust Fans ---
  drawIsoMetalBox(painter, 0, 0, 32, 24, 26, 13, 14, [118, 128, 142], [86, 96, 110], [64, 72, 86]);
  const hvacRotorA: RotorGizmo = {
    id: 'rotor_hvac_1',
    name: 'Exhaust Fan A',
    enabled: true,
    planePreset: 'top_face',
    cx: 22,
    cy: 24,
    innerHubRadius: 2,
    outerRadius: 9,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 35,
    ...topP,
  };
  const hvacRotorB: RotorGizmo = {
    id: 'rotor_hvac_2',
    name: 'Exhaust Fan B',
    enabled: true,
    planePreset: 'top_face',
    cx: 42,
    cy: 24,
    innerHubRadius: 2,
    outerRadius: 9,
    direction: -1,
    symmetryCycles: 6,
    specularStreaks: 35,
    ...topP,
  };
  paintIsoRotorSprite(painter, 0, 0, hvacRotorA, 'fan', 4);
  paintIsoRotorSprite(painter, 0, 0, hvacRotorB, 'fan', 6);

  // --- Tile (1,0): Factory Wall Vent Bank (Left Wall + Right Wall) ---
  drawIsoMetalBox(painter, cw, 0, 32, 20, 26, 13, 24, [132, 138, 148], [108, 92, 84], [84, 70, 64]);
  const wallRotorLeft: RotorGizmo = {
    id: 'rotor_wall_l',
    name: 'Left Intake Vent',
    enabled: true,
    planePreset: 'left_wall',
    cx: 19,
    cy: 39,
    innerHubRadius: 2,
    outerRadius: 9,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 25,
    ...leftP,
  };
  const wallRotorRight: RotorGizmo = {
    id: 'rotor_wall_r',
    name: 'Right Exhaust Vent',
    enabled: true,
    planePreset: 'right_wall',
    cx: 45,
    cy: 39,
    innerHubRadius: 2,
    outerRadius: 9,
    direction: -1,
    symmetryCycles: 4,
    specularStreaks: 25,
    ...rightP,
  };
  paintIsoRotorSprite(painter, cw, 0, wallRotorLeft, 'fan', 4);
  paintIsoRotorSprite(painter, cw, 0, wallRotorRight, 'fan', 4);

  // --- Tile (0,1): Armored Iso Rover (2 Left Wall Wheels with static center hubs) ---
  // Chassis body aligned along left-wall axis (down-right 2:1)
  drawIsoMetalBox(painter, 0, ch, 32, 24, 24, 12, 14, [96, 126, 98], [72, 98, 76], [52, 74, 58]);
  // Cabin windshield strip
  painter.fillRect(28, ch + 18, 10, 4, 120, 198, 232);
  const wheelFront: RotorGizmo = {
    id: 'rotor_wheel_1',
    name: 'Rear Tire',
    enabled: true,
    planePreset: 'left_wall',
    cx: 17,
    cy: 39,
    innerHubRadius: 2,
    outerRadius: 7,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 0,
    ...leftP,
  };
  const wheelRear: RotorGizmo = {
    id: 'rotor_wheel_2',
    name: 'Front Tire',
    enabled: true,
    planePreset: 'left_wall',
    cx: 34,
    cy: 47,
    innerHubRadius: 2,
    outerRadius: 7,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 0,
    ...leftP,
  };
  paintIsoRotorSprite(painter, 0, ch, wheelFront, 'tire', 4);
  paintIsoRotorSprite(painter, 0, ch, wheelRear, 'tire', 4);

  // --- Tile (1,1): Isometric Tank with Closed-Loop Tread + 3 Road Wheels ---
  // Upper hull & turret
  drawIsoMetalBox(painter, cw, ch, 34, 20, 22, 11, 11, [104, 116, 86], [82, 92, 68], [62, 70, 52]);
  // Turret block + cannon barrel
  drawIsoMetalBox(painter, cw, ch, 34, 14, 11, 6, 6, [122, 134, 102], [94, 106, 78], [72, 82, 60]);
  for (let t = 0; t < 16; t++) {
    painter.fillRect(cw + 39 + t, ch + 14 + Math.round(t * 0.5), 2, 2, 78, 86, 70);
  }

  // Paint dark steel lugged tank tread along left-wall isometric stadium loop
  const treadPts: SplinePoint[] = [
    { x: 12, y: 31 },
    { x: 25, y: 37 },
    { x: 38, y: 44 },
    { x: 40, y: 50 },
    { x: 26, y: 45 },
    { x: 11, y: 37 },
  ];
  // Draw solid tread belt + alternating metallic track lugs around the loop
  for (let i = 0; i < treadPts.length; i++) {
    const a = treadPts[i];
    const b = treadPts[(i + 1) % treadPts.length];
    const steps = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const px = Math.round(a.x + (b.x - a.x) * f);
      const py = Math.round(a.y + (b.y - a.y) * f);
      const isLug = ((px + py) % 4) === 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy > 5) continue;
          painter.setPx(
            cw + px + dx,
            ch + py + dy,
            isLug ? 118 : 42,
            isLug ? 124 : 46,
            isLug ? 132 : 52,
          );
        }
      }
    }
  }

  // 3 spinning bogie road wheels inside the tank tread
  const bogie1: RotorGizmo = {
    id: 'rotor_bogie_1',
    name: 'Bogie Wheel 1',
    enabled: true,
    planePreset: 'left_wall',
    cx: 15,
    cy: 36,
    innerHubRadius: 1,
    outerRadius: 4,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 0,
    ...leftP,
  };
  const bogie2: RotorGizmo = {
    id: 'rotor_bogie_2',
    name: 'Bogie Wheel 2',
    enabled: true,
    planePreset: 'left_wall',
    cx: 25,
    cy: 41,
    innerHubRadius: 1,
    outerRadius: 4,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 0,
    ...leftP,
  };
  const bogie3: RotorGizmo = {
    id: 'rotor_bogie_3',
    name: 'Bogie Wheel 3',
    enabled: true,
    planePreset: 'left_wall',
    cx: 35,
    cy: 46,
    innerHubRadius: 1,
    outerRadius: 4,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 0,
    ...leftP,
  };
  paintIsoRotorSprite(painter, cw, ch, bogie1, 'tire', 4);
  paintIsoRotorSprite(painter, cw, ch, bogie2, 'tire', 4);
  paintIsoRotorSprite(painter, cw, ch, bogie3, 'tire', 4);

  const tankTread: TreadGizmo = {
    id: 'tread_tank_main',
    name: 'Left Tank Tread',
    enabled: true,
    points: treadPts,
    trackWidth: 6,
    direction: 1,
    stepPixelsPerLoop: 8,
    fullLoopMode: false,
    treadRibHighlight: true,
  };

  return {
    id: 'mechanical_rotors_treads_2x2',
    name: 'Rotors & Treads (2×2 Sheet)',
    subtitle: 'Rooftop HVAC fans, wall vents, rover wheels & tank tread',
    source: {
      name: 'mechanical_rotors_treads_2x2.png',
      width: cols * cw,
      height: rows * ch,
      rawImageData: painter.toImageData(),
    },
    sliceConfig: {
      mode: 'sheet',
      rows,
      cols,
      cellWidth: cw,
      cellHeight: ch,
      padding: 0,
      offsetX: 0,
      offsetY: 0,
      bgRemoveEnabled: false,
      bgRemovalMode: 'magic_wand',
      bgColor: { r: 255, g: 0, b: 255 },
      bgTolerance: 14,
    },
    tileOverrides: {
      '0_0': {
        label: 'Rooftop Dual HVAC',
        motionCategory: 'mechanical',
        frameCount: 8,
        fps: 12,
        rotors: [hvacRotorA, hvacRotorB],
        treads: [],
      },
      '0_1': {
        label: 'Factory Wall Vents',
        motionCategory: 'mechanical',
        frameCount: 8,
        fps: 12,
        rotors: [wallRotorLeft, wallRotorRight],
        treads: [],
      },
      '1_0': {
        label: 'Armored Iso Rover',
        motionCategory: 'mechanical',
        frameCount: 8,
        fps: 10,
        rotors: [wheelFront, wheelRear],
        treads: [],
      },
      '1_1': {
        label: 'Tank Tread & Bogies',
        motionCategory: 'mechanical',
        frameCount: 8,
        fps: 10,
        rotors: [bogie1, bogie2, bogie3],
        treads: [tankTread],
      },
    },
  };
}

/**
 * Generates Preset 5: Multi-Layer Showcase (2×2 Sheet, 64×64 cells).
 * Demonstrates simultaneous Water + Mechanical + Wind/Smoke + Emissive Glow + Normal Maps:
 *  - (0,0) Waterwheel Mill: River flow + waterfall foam + spinning wooden waterwheel + swaying tree + chimney smoke + glowing windows
 *  - (0,1) Neon Rooftop Diner: Spinning HVAC fan + flickering cyan/magenta neon sign + glowing windows + rising steam vent
 *  - (1,0) Windy Watchtower: Swaying cypress & waving crimson banner + flickering torch brazier + rising ember sparks
 *  - (1,1) Magma Forge: Flowing glowing lava channels + spinning smelter fan + rising forge embers
 */
export function buildMultiLayerShowcasePreset(): DemoPreset {
  const cols = 2;
  const rows = 2;
  const cw = 64;
  const ch = 64;
  const painter = new PixelPainter(cols * cw, rows * ch);

  const topP = getPlanePresetParams('top_face');
  const leftP = getPlanePresetParams('left_wall');

  // --- Tile (0,0): Waterwheel Mill (ALL 4 LAYERS STACKED!) ---
  drawIsoRiverTile(painter, 0, 0, 'straight_ne');
  // Timber cottage on upper bank
  drawIsoMetalBox(painter, 0, 0, 26, 16, 13, 7, 13, [166, 74, 58], [148, 114, 82], [116, 86, 62]);
  // Brick chimney
  painter.fillRect(21, 5, 4, 8, 128, 72, 62);
  painter.fillRect(21, 5, 4, 2, 82, 48, 44);
  // Warm glowing cottage windows
  painter.fillRect(18, 22, 3, 4, 255, 212, 92);
  painter.fillRect(30, 21, 3, 4, 255, 212, 92);
  // Wooden waterwheel on front-left mill wall dipping into the river!
  const millWheel: RotorGizmo = {
    id: 'rotor_mill_wheel',
    name: 'Wooden Waterwheel',
    enabled: true,
    planePreset: 'left_wall',
    cx: 22,
    cy: 30,
    innerHubRadius: 2,
    outerRadius: 7,
    direction: 1,
    symmetryCycles: 6,
    specularStreaks: 0,
    ...leftP,
  };
  // Paint wooden spoked wheel
  {
    const M = getRotorMatrix(millWheel);
    const invM = invertMatrix2x2(M)!;
    for (let ly = 20; ly <= 40; ly++) {
      for (let lx = 12; lx <= 32; lx++) {
        const u = invM.m00 * (lx - millWheel.cx) + invM.m01 * (ly - millWheel.cy);
        const v = invM.m10 * (lx - millWheel.cx) + invM.m11 * (ly - millWheel.cy);
        const r = Math.hypot(u, v);
        if (r > millWheel.outerRadius + 0.5) continue;
        if (r <= millWheel.innerHubRadius) {
          painter.setPx(lx, ly, 92, 60, 34);
          continue;
        }
        const ang = Math.atan2(v, u);
        const isRim = r > millWheel.outerRadius - 1.6;
        const isPaddle = Math.sin(ang * 6) > 0.35;
        if (isRim || isPaddle) {
          const light = r > millWheel.outerRadius - 1.1;
          painter.setPx(lx, ly, light ? 178 : 134, light ? 126 : 88, light ? 74 : 48);
        }
      }
    }
  }
  // Pine tree beside cottage (trunk locked, leafy canopy swayed by wind!)
  painter.fillRect(46, 20, 2, 6, 98, 64, 38);
  for (let ty = 8; ty <= 20; ty++) {
    const half = Math.max(1, Math.round((ty - 7) * 0.45));
    for (let tx = 47 - half; tx <= 47 + half; tx++) {
      const shade = (tx + ty) % 3 === 0 ? [98, 186, 76] : [58, 138, 56];
      painter.setPx(tx, ty, shade[0], shade[1], shade[2]);
    }
  }

  // --- Tile (0,1): Neon Rooftop Diner (Mech Fan + Flickering Neon + Steam Vent) ---
  drawIsoMetalBox(painter, cw, 0, 32, 20, 24, 12, 22, [82, 92, 114], [58, 66, 86], [42, 48, 66]);
  const dinerFan: RotorGizmo = {
    id: 'rotor_diner_hvac',
    name: 'Rooftop Exhaust Fan',
    enabled: true,
    planePreset: 'top_face',
    cx: 24,
    cy: 20,
    innerHubRadius: 2,
    outerRadius: 8,
    direction: 1,
    symmetryCycles: 4,
    specularStreaks: 45,
    ...topP,
  };
  paintIsoRotorSprite(painter, cw, 0, dinerFan, 'fan', 4);
  // Steam vent pipe on roof
  painter.fillRect(cw + 41, 14, 4, 6, 134, 144, 162);
  // Glowing Cyan/Magenta Neon Sign strip along front-left wall
  for (let i = 0; i < 16; i++) {
    const nx = 14 + i;
    const ny = 29 + Math.round(i * 0.5);
    painter.fillRect(cw + nx, ny, 2, 3, i % 4 < 2 ? 56 : 244, i % 4 < 2 ? 236 : 86, i % 4 < 2 ? 255 : 212);
  }
  // Glowing storefront windows on front-right wall
  for (let w = 0; w < 3; w++) {
    const wx = 36 + w * 6;
    const wy = 40 - w * 3;
    painter.fillRect(cw + wx, wy, 4, 6, 255, 198, 86);
  }

  // --- Tile (1,0): Windy Watchtower (Banner + Swaying Foliage + Torch Embers) ---
  drawIsoMetalBox(painter, 0, ch, 32, 28, 24, 12, 12, [74, 146, 58], [108, 78, 52], [82, 58, 38]);
  // Stone watchtower keep
  drawIsoMetalBox(painter, 0, ch, 30, 14, 10, 5, 18, [146, 154, 166], [116, 124, 136], [88, 96, 108]);
  // Flagpole + waving crimson banner (wind swayed!)
  painter.fillRect(29, ch + 2, 1, 12, 178, 184, 194);
  painter.fillRect(30, ch + 2, 10, 5, 224, 58, 68);
  painter.fillRect(30, ch + 4, 8, 1, 252, 206, 92);
  // Swaying cypress tree on right side
  painter.fillRect(46, ch + 26, 2, 6, 94, 62, 38);
  for (let ty = 13; ty <= 26; ty++) {
    const half = Math.max(1, Math.round(3.5 - Math.abs(ty - 20) * 0.32));
    for (let tx = 47 - half; tx <= 47 + half; tx++) {
      const leaf = (tx + ty) % 3 === 0 ? [92, 184, 72] : [54, 134, 52];
      painter.setPx(tx, ch + ty, leaf[0], leaf[1], leaf[2]);
    }
  }
  // Flaming torch brazier on balcony
  painter.fillRect(18, ch + 25, 4, 3, 66, 72, 82);
  painter.fillRect(19, ch + 22, 3, 3, 255, 164, 48);
  painter.setPx(20, ch + 21, 255, 242, 138);

  // --- Tile (1,1): Magma Forge (Lava Flow Emissive + Smelter Fan + Embers) ---
  drawIsoMetalBox(painter, cw, ch, 32, 24, 26, 13, 14, [66, 62, 74], [48, 44, 54], [36, 32, 42]);
  // Glowing lava channel carved diagonally across obsidian deck
  for (let y = 12; y <= 36; y++) {
    for (let x = 8; x <= 56; x++) {
      if (!insideDiamond(x, y, 32, 24, 25, 12)) continue;
      const dx = (x - 32) / 26;
      const dy = (y - 24) / 13;
      const v = dy - dx;
      if (Math.abs(v) < 0.24) {
        const core = Math.abs(v) < 0.1;
        painter.setPx(
          cw + x,
          ch + y,
          core ? 255 : 244,
          core ? 220 : 108,
          core ? 88 : 34,
        );
      }
    }
  }
  // Industrial smelter intake fan on left foundry block
  const forgeFan: RotorGizmo = {
    id: 'rotor_forge_fan',
    name: 'Smelter Intake Fan',
    enabled: true,
    planePreset: 'top_face',
    cx: 21,
    cy: 21,
    innerHubRadius: 2,
    outerRadius: 6,
    direction: -1,
    symmetryCycles: 4,
    specularStreaks: 30,
    ...topP,
  };
  paintIsoRotorSprite(painter, cw, ch, forgeFan, 'fan', 4);

  return {
    id: 'multilayer_fx_showcase_2x2',
    name: 'Waterwheel & Neon FX (2×2)',
    subtitle: 'Stacked water, rotors, wind sway, smoke, emissive glow & normals',
    source: {
      name: 'waterwheel_neon_fx_2x2.png',
      width: cols * cw,
      height: rows * ch,
      rawImageData: painter.toImageData(),
    },
    sliceConfig: {
      mode: 'sheet',
      rows,
      cols,
      cellWidth: cw,
      cellHeight: ch,
      padding: 0,
      offsetX: 0,
      offsetY: 0,
      bgRemoveEnabled: false,
      bgRemovalMode: 'magic_wand',
      bgColor: { r: 255, g: 0, b: 255 },
      bgTolerance: 14,
    },
    tileOverrides: {
      '0_0': {
        label: 'Waterwheel Mill (4-Layer)',
        motionCategory: 'water',
        waterLayerEnabled: true,
        mechanicalLayerEnabled: true,
        motionMode: 'directional_flow',
        isoAxis: 'SW',
        waterlineBob: false,
        shorelineHighlights: true,
        foamDensity: 78,
        frameCount: 8,
        fps: 8,
        rotors: [millWheel],
        treads: [],
        wind: { enabled: true, amplitude: 1, direction: 1, gustCycles: 1, verticalWave: true },
        smokeEmitters: [
          {
            id: 'smoke_mill_chimney',
            name: 'Cottage Chimney',
            enabled: true,
            x: 22,
            y: 4,
            style: 'smoke',
            riseHeight: 14,
            driftX: 5,
            puffCount: 5,
            puffRadius: 2,
          },
        ],
        emissive: {
          enabled: true,
          pattern: 'pulse',
          intensity: 85,
          colorHex: '#FFC857',
          useSourceColor: true,
          bloomHalo: true,
          cycles: 1,
        },
        presetFoamRects: [{ x: 18, y: 34, w: 10, h: 5 }],
        presetWindRects: [{ x: 40, y: 7, w: 15, h: 14 }],
        presetEmissiveRects: [
          { x: 18, y: 22, w: 3, h: 4 },
          { x: 30, y: 21, w: 3, h: 4 },
        ],
      },
      '0_1': {
        label: 'Neon Rooftop Diner',
        motionCategory: 'emissive',
        waterLayerEnabled: false,
        mechanicalLayerEnabled: true,
        frameCount: 8,
        fps: 10,
        rotors: [dinerFan],
        treads: [],
        smokeEmitters: [
          {
            id: 'smoke_diner_steam',
            name: 'Kitchen Steam Vent',
            enabled: true,
            x: 42,
            y: 13,
            style: 'steam',
            riseHeight: 14,
            driftX: 4,
            puffCount: 6,
            puffRadius: 2,
          },
        ],
        emissive: {
          enabled: true,
          pattern: 'flicker',
          intensity: 95,
          colorHex: '#38E8FF',
          useSourceColor: true,
          bloomHalo: true,
          cycles: 2,
        },
        presetEmissiveRects: [
          { x: 13, y: 28, w: 19, h: 12 },
          { x: 35, y: 33, w: 18, h: 14 },
        ],
      },
      '1_0': {
        label: 'Windy Watchtower',
        motionCategory: 'wind',
        waterLayerEnabled: false,
        mechanicalLayerEnabled: false,
        frameCount: 8,
        fps: 8,
        rotors: [],
        treads: [],
        wind: { enabled: true, amplitude: 2, direction: 1, gustCycles: 1, verticalWave: true },
        smokeEmitters: [
          {
            id: 'smoke_tower_embers',
            name: 'Torch Brazier Embers',
            enabled: true,
            x: 20,
            y: 21,
            style: 'embers',
            riseHeight: 16,
            driftX: 6,
            puffCount: 6,
            puffRadius: 1,
          },
        ],
        emissive: {
          enabled: true,
          pattern: 'flicker',
          intensity: 92,
          colorHex: '#FF9E3B',
          useSourceColor: true,
          bloomHalo: true,
          cycles: 2,
        },
        presetWindRects: [
          { x: 30, y: 1, w: 11, h: 7 },
          { x: 42, y: 12, w: 11, h: 15 },
        ],
        presetEmissiveRects: [{ x: 18, y: 20, w: 5, h: 6 }],
      },
      '1_1': {
        label: 'Magma Forge Foundry',
        motionCategory: 'emissive',
        waterLayerEnabled: false,
        mechanicalLayerEnabled: true,
        frameCount: 8,
        fps: 10,
        rotors: [forgeFan],
        treads: [],
        smokeEmitters: [
          {
            id: 'smoke_forge_sparks',
            name: 'Lava Forge Sparks',
            enabled: true,
            x: 36,
            y: 23,
            style: 'embers',
            riseHeight: 18,
            driftX: -4,
            puffCount: 7,
            puffRadius: 1,
          },
        ],
        emissive: {
          enabled: true,
          pattern: 'lava_flow',
          intensity: 95,
          colorHex: '#FF7A29',
          useSourceColor: true,
          bloomHalo: true,
          cycles: 1,
        },
        presetEmissiveRects: [{ x: 10, y: 12, w: 46, h: 25 }],
      },
    },
  };
}

export const DEMO_PRESETS: DemoPreset[] = [
  buildOceanBlocksPreset(),
  buildRiverTilesPreset(),
  buildLakeSpritePreset(),
  buildMechanicalPropsPreset(),
  buildMultiLayerShowcasePreset(),
];

/**
 * Helper to create default TileAnimationConfig array from a source sheet and slice config.
 */
export function buildTilesFromSlice(
  source: SheetSource,
  sliceConfig: SliceConfig,
  overrides?: DemoPreset['tileOverrides'],
): TileAnimationConfig[] {
  const cleaned = applyBackgroundRemoval(
    source.rawImageData,
    sliceConfig.bgRemoveEnabled,
    sliceConfig.bgRemovalMode,
    sliceConfig.bgColor,
    sliceConfig.bgTolerance,
  );
  const cells = sliceImageToCells(cleaned, sliceConfig);

  return cells.map((cell, index) => {
    const key = `${cell.row}_${cell.col}`;
    const ov = overrides?.[key];
    const w = cell.imageData.width;
    const h = cell.imageData.height;

    const defaultHsv = {
      targetH: 198,
      targetS: 75,
      targetV: 72,
      hTolerance: 42,
      sTolerance: 48,
      vTolerance: 42,
      protectDepthWalls: true,
    };

    const waterMask = computeWaterMaskFromHsv(cell.imageData, defaultHsv);
    const foamMask = new Uint8Array(w * h);
    const windMask = new Uint8Array(w * h);
    const emissiveMask = new Uint8Array(w * h);

    const paintRectToMask = (
      target: Uint8Array,
      rects?: Array<{ x: number; y: number; w: number; h: number }>,
      filterColor?: (r: number, g: number, b: number) => boolean,
    ) => {
      if (!rects) return;
      for (const rect of rects) {
        for (let y = rect.y; y < rect.y + rect.h; y++) {
          for (let x = rect.x; x < rect.x + rect.w; x++) {
            if (x >= 0 && x < w && y >= 0 && y < h) {
              const idx = y * w + x;
              const p = idx * 4;
              if (cell.imageData.data[p + 3] >= 128) {
                if (
                  !filterColor ||
                  filterColor(
                    cell.imageData.data[p],
                    cell.imageData.data[p + 1],
                    cell.imageData.data[p + 2],
                  )
                ) {
                  target[idx] = 1;
                }
              }
            }
          }
        }
      }
    };

    paintRectToMask(foamMask, ov?.presetFoamRects);
    paintRectToMask(windMask, ov?.presetWindRects);
    // For emissive rects in demos, select bright/saturated pixels inside the rect so walls stay dark!
    paintRectToMask(emissiveMask, ov?.presetEmissiveRects, (r, g, b) => {
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      return maxC >= 185 && maxC - minC >= 45;
    });

    const defaultSpline: SplinePoint[] = ov?.splinePoints ?? [
      { x: Math.round(w * 0.25), y: Math.round(h * 0.5) },
      { x: Math.round(w * 0.5), y: Math.round(h * 0.36) },
      { x: Math.round(w * 0.75), y: Math.round(h * 0.5) },
    ];

    const motionCategory: MotionCategory = ov?.motionCategory ?? 'water';
    const motionMode: MotionMode = ov?.motionMode ?? 'diamond_ripple';

    const waterLayerEnabled =
      ov?.waterLayerEnabled !== undefined
        ? ov.waterLayerEnabled
        : motionCategory === 'water';

    const mechanicalLayerEnabled =
      ov?.mechanicalLayerEnabled !== undefined
        ? ov.mechanicalLayerEnabled
        : motionCategory === 'mechanical';

    const topDefaults = getPlanePresetParams('top_face');
    const defaultRotors: RotorGizmo[] = ov?.rotors ?? [
      {
        id: `rotor_${cell.row}_${cell.col}_1`,
        name: 'Rotor 1',
        enabled: true,
        planePreset: 'top_face',
        cx: Math.round(w * 0.5),
        cy: Math.round(h * 0.38),
        innerHubRadius: 2,
        outerRadius: Math.max(6, Math.round(Math.min(w, h) * 0.16)),
        direction: 1,
        symmetryCycles: 4,
        specularStreaks: 25,
        ...topDefaults,
      },
    ];

    const defaultTreads: TreadGizmo[] = ov?.treads ?? [];

    const defaultWind: WindConfig = ov?.wind ?? {
      enabled: false,
      amplitude: 1,
      direction: 1,
      gustCycles: 1,
      verticalWave: true,
    };

    const defaultSmoke: SmokeEmitterGizmo[] = ov?.smokeEmitters ?? [];

    const defaultEmissive: EmissiveConfig = ov?.emissive ?? {
      enabled: false,
      pattern: 'pulse',
      intensity: 85,
      colorHex: '#FFB84D',
      useSourceColor: true,
      bloomHalo: true,
      cycles: 1,
    };

    const defaultPaletteLock: PaletteLockConfig = ov?.paletteLock ?? {
      mode: 'off',
      presetId: 'sweetie16',
      customHexList: '',
    };

    const defaultNormalMap: NormalMapConfig = ov?.normalMap ?? {
      strength: 1.5,
      isoBevel: true,
      animateWaterNormals: true,
      animateRotorNormals: true,
      specularShininess: 0.45,
      specularStrength: 1.0,
      defaultMaterial: 0,
    };

    const materialMask = computeAutoMaterialMask({
      sourceImageData: cell.imageData,
      waterMask,
      windMask,
      waterLayerEnabled,
      mechanicalLayerEnabled,
      motionCategory,
      rotors: defaultRotors,
      treads: defaultTreads,
      defaultMaterial: defaultNormalMap.defaultMaterial,
    });

    return {
      id: `tile_${cell.row}_${cell.col}_${index}`,
      row: cell.row,
      col: cell.col,
      label:
        ov?.label ??
        (sliceConfig.mode === 'single'
          ? source.name.replace(/\.[^.]+$/, '')
          : `Tile (${cell.col}, ${cell.row})`),
      enabled: true,
      width: w,
      height: h,
      sourceImageData: cell.imageData,
      waterMask,
      foamMask,
      windMask,
      emissiveMask,
      materialMask,
      hsvMask: defaultHsv,
      motionCategory,
      waterLayerEnabled,
      mechanicalLayerEnabled,
      motionMode,
      frameCount: ov?.frameCount ?? 8,
      fps: ov?.fps ?? 8,
      amplitude: ov?.amplitude ?? 1,
      wavelength: ov?.wavelength ?? 12,
      sparkleIntensity: 48,
      waterlineBob: ov?.waterlineBob ?? true,
      isoAxis: ov?.isoAxis ?? 'NE',
      flowCycles: 1,
      splinePoints: defaultSpline,
      swirlCenter: ov?.swirlCenter ?? { x: Math.round(w * 0.5), y: Math.round(h * 0.36) },
      swirlDirection: 1,
      swirlTwist: 3,
      foamDensity: ov?.foamDensity ?? 68,
      shorelineHighlights: ov?.shorelineHighlights ?? false,
      rotors: defaultRotors,
      treads: defaultTreads,
      wind: defaultWind,
      smokeEmitters: defaultSmoke,
      emissive: defaultEmissive,
      paletteLock: defaultPaletteLock,
      normalMap: defaultNormalMap,
      weather: { ...DEFAULT_WEATHER_CONFIG },
    };
  });
}
