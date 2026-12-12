export type MaterialZoneId = 0 | 1 | 2 | 3;
// 0 = Primary Armor Plating, 1 = Dark Chassis / Trim, 2 = Glowing Optics / Plasma, 3 = Crisp 1px Outlines

export type FactionPresetId =
  | 'original'
  | 'arctic_vanguard'
  | 'desert_scorpions'
  | 'neon_syndicate'
  | 'biohazard_ops'
  | 'obsidian_royal';

export type BounceLightPresetId =
  | 'none'
  | 'lava_underglow'
  | 'muzzle_flash'
  | 'cyber_neon'
  | 'arctic_sky';

export interface FactionPaletteDef {
  id: FactionPresetId;
  name: string;
  shortName: string;
  armorHex: string;
  chassisHex: string;
  opticHex: string;
  saturationBoost: number; // 0.6..1.5
  contrastBoost: number; // 0.8..1.35
}

export const FACTION_PRESETS: FactionPaletteDef[] = [
  {
    id: 'original',
    name: 'Original Spec-Ops',
    shortName: 'Original',
    armorHex: '#7CC6E8',
    chassisHex: '#25313E',
    opticHex: '#FF334B',
    saturationBoost: 1.0,
    contrastBoost: 1.0,
  },
  {
    id: 'arctic_vanguard',
    name: 'Arctic Vanguard',
    shortName: 'Arctic',
    armorHex: '#E6F2FA',
    chassisHex: '#334E68',
    opticHex: '#22D3EE',
    saturationBoost: 1.05,
    contrastBoost: 1.08,
  },
  {
    id: 'desert_scorpions',
    name: 'Desert Scorpions',
    shortName: 'Desert Ops',
    armorHex: '#D9B684',
    chassisHex: '#464232',
    opticHex: '#FB923C',
    saturationBoost: 1.05,
    contrastBoost: 1.05,
  },
  {
    id: 'neon_syndicate',
    name: 'Neon Syndicate',
    shortName: 'Syndicate',
    armorHex: '#7E5CE6',
    chassisHex: '#1F1B33',
    opticHex: '#F43FE6',
    saturationBoost: 1.2,
    contrastBoost: 1.12,
  },
  {
    id: 'biohazard_ops',
    name: 'Bio-Hazard Division',
    shortName: 'Bio-Hazard',
    armorHex: '#758E4F',
    chassisHex: '#242B22',
    opticHex: '#A3E635',
    saturationBoost: 1.15,
    contrastBoost: 1.08,
  },
  {
    id: 'obsidian_royal',
    name: 'Stealth Obsidian & Gold',
    shortName: 'Obsidian',
    armorHex: '#D8A648',
    chassisHex: '#181C24',
    opticHex: '#FF3B5C',
    saturationBoost: 1.15,
    contrastBoost: 1.15,
  },
];

export interface ChromaRelightConfig {
  factionId: FactionPresetId;
  customArmorHex: string;
  customChassisHex: string;
  customOpticHex: string;
  useCustomColors: boolean;
  recolorStrength: number; // 0..100%
  // 2.5D Height-Extruded Cast Shadow & Rim Relighting
  castShadowEnabled: boolean;
  sunAzimuthDeg: number; // 0..360
  sunElevationDeg: number; // 15..75
  shadowOpacity: number; // 20..85%
  shadowDither: boolean;
  relightEnabled: boolean;
  keyLightStrength: number; // 0..140%
  rimLightStrength: number; // 0..150%
  bouncePreset: BounceLightPresetId;
  bounceStrength: number; // 0..150%
  ambientDarken: number; // 0..65% (darkens shadow side for moody sci-fi lighting)
}

export interface SegmentedSpriteAnalysis {
  zoneMap: Uint8Array; // 0=armor, 1=chassis, 2=optic/glow, 3=outline, 255=transparent
  counts: { armor: number; chassis: number; optic: number; outline: number };
}

export interface RenderedChromaFrame {
  imageData: ImageData;
  zonePreviewData: ImageData;
  emissionData: ImageData;
  counts: { armor: number; chassis: number; optic: number; outline: number };
}

const BAYER_2X2 = [
  [0, 2],
  [3, 1],
];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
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

function rgbToLuma(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function rgbToSat(r: number, g: number, b: number): number {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  return maxC > 0 ? (maxC - minC) / maxC : 0;
}

/**
 * Perceptual semantic material clustering for pixel-art sci-fi sprites:
 * cleanly separates Primary Armor Plating, Dark Chassis/Trim, Glowing Optics/Plasma, and 1px Ink Outlines.
 */
export function segmentSpriteMaterialZones(source: ImageData): SegmentedSpriteAnalysis {
  const { width, height, data } = source;
  const zoneMap = new Uint8Array(width * height).fill(255);
  const counts = { armor: 0, chassis: 0, optic: 0, outline: 0 };

  // Compute adaptive luminance midpoint across non-outline opaque pixels so both dark-armor infantry
  // (Recon 09) and ivory-armor mechs/tanks (Boss 68, Tank 37) segment cleanly!
  let lumaSum = 0;
  let lumaN = 0;
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    if (data[p + 3] < 128) continue;
    const lum = rgbToLuma(data[p], data[p + 1], data[p + 2]);
    if (lum > 0.14) {
      lumaSum += lum;
      lumaN++;
    }
  }
  const avgLuma = lumaN > 0 ? lumaSum / lumaN : 0.45;
  const armorLumaThreshold = Math.max(0.32, Math.min(0.62, avgLuma * 0.92));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p = i * 4;
      if (data[p + 3] < 128) continue;

      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const lum = rgbToLuma(r, g, b);
      const sat = rgbToSat(r, g, b);

      // 1. Protect crisp dark ink outlines
      if (lum < 0.13 && sat < 0.45) {
        zoneMap[i] = 3;
        counts.outline++;
        continue;
      }

      // 2. Detect glowing Optics / Visors / Plasma / Neon Reactors
      const isCrimson = r > 140 && g < 80 && b < 85 && sat > 0.48;
      const isMagenta = r > 155 && b > 145 && g < 125 && sat > 0.35;
      const isNeonCyan = b > 190 && g > 175 && r < 110 && sat > 0.45;
      const isAcid = g > 175 && r < 155 && b < 110 && sat > 0.45;
      if (isCrimson || isMagenta || isNeonCyan || isAcid) {
        zoneMap[i] = 2;
        counts.optic++;
        continue;
      }

      // 3. Separate Primary Armor Plating vs Dark Chassis/Undersuit
      // Ice-blue armor plates (Recon 09) or bright ivory/cream armor (Boss 68 / Tank 37)
      const isColoredArmorPlate = sat > 0.22 && lum >= 0.28;
      if (lum >= armorLumaThreshold || isColoredArmorPlate) {
        zoneMap[i] = 0;
        counts.armor++;
      } else {
        zoneMap[i] = 1;
        counts.chassis++;
      }
    }
  }

  return { zoneMap, counts };
}

/**
 * Remaps a pixel's shading ramp cleanly into a target faction color while preserving
 * highlight/shadow luminance contrast and pixel-art crispness.
 */
function remapColorRamp(
  origR: number,
  origG: number,
  origB: number,
  targetRgb: [number, number, number],
  zone: MaterialZoneId,
  strength: number,
  contrast: number,
): [number, number, number] {
  const lum = rgbToLuma(origR, origG, origB);
  const [tr, tg, tb] = targetRgb;

  let rr: number;
  let rg: number;
  let rb: number;

  if (zone === 2) {
    // Emissive optics: boost core brightness cleanly while preserving bright hotspot core
    const hot = Math.max(0, (lum - 0.52) * 1.45);
    const scale = 0.58 + lum * 0.78;
    rr = clampByte(tr * scale + hot * (255 - tr));
    rg = clampByte(tg * scale + hot * (255 - tg));
    rb = clampByte(tb * scale + hot * (255 - tb));
  } else if (zone === 0) {
    // Primary Armor Plating: normalize around midtone 0.58 so highlights crisp up and shadows stay rich
    const centered = (lum - 0.52) * contrast + 0.56;
    const ramp = Math.max(0.22, Math.min(1.38, centered / 0.58));
    // Cool shadow hue-shift slightly for pro pixel-art shading depth
    const shadowShift = Math.max(0, 0.55 - lum) * 14;
    rr = clampByte(tr * ramp - shadowShift * 0.45);
    rg = clampByte(tg * ramp - shadowShift * 0.15);
    rb = clampByte(tb * ramp + shadowShift * 0.55);
  } else {
    // Dark Chassis / Undersuit
    const ramp = Math.max(0.25, Math.min(1.55, (lum / 0.28) * contrast));
    rr = clampByte(tr * ramp);
    rg = clampByte(tg * ramp);
    rb = clampByte(tb * ramp);
  }

  return [
    clampByte(origR + (rr - origR) * strength),
    clampByte(origG + (rg - origG) * strength),
    clampByte(origB + (rb - origB) * strength),
  ];
}

function getBounceColor(preset: BounceLightPresetId): { rgb: [number, number, number]; dirY: number; dirX: number } {
  switch (preset) {
    case 'lava_underglow':
      return { rgb: [255, 98, 28], dirX: 0, dirY: 1 }; // glowing upward from beneath
    case 'muzzle_flash':
      return { rgb: [255, 214, 110], dirX: 0.75, dirY: 0.35 };
    case 'cyber_neon':
      return { rgb: [244, 63, 230], dirX: -0.85, dirY: -0.25 };
    case 'arctic_sky':
      return { rgb: [72, 219, 255], dirX: 0.2, dirY: -0.95 };
    default:
      return { rgb: [0, 0, 0], dirX: 0, dirY: 0 };
  }
}

/**
 * Applies Semantic Faction Recolor + 2.5D Height-Extruded Ground Shadows + Multi-Light Rim Relighting
 * to any input sprite cleanly at native pixel resolution (with shadow padding if cast shadows are enabled).
 */
export function renderChromaAndRelight(
  source: ImageData,
  config: ChromaRelightConfig,
): RenderedChromaFrame {
  const sw = source.width;
  const sh = source.height;
  const srcData = source.data;
  const analysis = segmentSpriteMaterialZones(source);
  const { zoneMap, counts } = analysis;

  const preset =
    FACTION_PRESETS.find((p) => p.id === config.factionId) ?? FACTION_PRESETS[0];
  const armorRgb = hexToRgb(config.useCustomColors ? config.customArmorHex : preset.armorHex);
  const chassisRgb = hexToRgb(config.useCustomColors ? config.customChassisHex : preset.chassisHex);
  const opticRgb = hexToRgb(config.useCustomColors ? config.customOpticHex : preset.opticHex);
  const recolorStr =
    !config.useCustomColors && config.factionId === 'original'
      ? 0
      : config.recolorStrength / 100;

  // Pad canvas slightly so projected 2.5D shadows never clip at sprite bounds
  const pad = config.castShadowEnabled ? 18 : 4;
  const cw = sw + pad * 2;
  const ch = sh + pad * 2;
  const outImg = new ImageData(cw, ch);
  const emImg = new ImageData(cw, ch);
  const zonePrevImg = new ImageData(cw, ch);
  const outD = outImg.data;
  const emD = emImg.data;
  const zpD = zonePrevImg.data;

  // Find silhouette bounds & lowest ground foot pixel for accurate 2.5D height extrusion!
  let minY = sh;
  let maxY = 0;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (srcData[(y * sw + x) * 4 + 3] >= 128) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const spriteH = Math.max(4, maxY - minY + 1);
  const groundY = pad + maxY;

  // 1. Cast Height-Extruded 2.5D Pixel Shadow onto ground plane
  if (config.castShadowEnabled && maxY >= minY) {
    const azRad = (config.sunAzimuthDeg * Math.PI) / 180;
    const elevRad = Math.max(0.22, Math.min(1.32, (config.sunElevationDeg * Math.PI) / 180));
    const stretch = Math.min(1.85, 0.85 / Math.tan(elevRad));
    const dirX = Math.cos(azRad);
    const dirY = Math.sin(azRad) * 0.5; // 2:1 isometric ground plane squash
    const shadowAlpha = clampByte((config.shadowOpacity / 100) * 255);

    for (let y = minY; y <= maxY; y++) {
      const hAboveGround = maxY - y;
      for (let x = 0; x < sw; x++) {
        if (srcData[(y * sw + x) * 4 + 3] < 128) continue;
        const sx = Math.round(pad + x + dirX * hAboveGround * stretch);
        const sy = Math.round(groundY + dirY * hAboveGround * stretch - (maxY - y) * 0.12);
        if (sx < 0 || sx >= cw || sy < 0 || sy >= ch) continue;

        if (config.shadowDither) {
          const distFade = hAboveGround / spriteH;
          if (distFade > 0.65 && BAYER_2X2[sy & 1][sx & 1] > 1) continue;
        }

        const op = (sy * cw + sx) * 4;
        outD[op] = 7;
        outD[op + 1] = 11;
        outD[op + 2] = 22;
        outD[op + 3] = shadowAlpha;
      }
    }
  }

  // 2. Compute smooth 2.5D sprite height/normal field & apply Faction Recolor + Dynamic Multi-Light Relighting!
  const sunRad = (config.sunAzimuthDeg * Math.PI) / 180;
  // Light comes FROM opposite of cast shadow direction
  const keyLx = -Math.cos(sunRad);
  const keyLy = -Math.sin(sunRad) * 0.7 - 0.35;
  const keyLz = Math.sin((config.sunElevationDeg * Math.PI) / 180);
  const keyLen = Math.hypot(keyLx, keyLy, keyLz) || 1;
  const klx = keyLx / keyLen;
  const kly = keyLy / keyLen;
  const klz = keyLz / keyLen;

  const bounce = getBounceColor(config.bouncePreset);
  const keyStr = config.keyLightStrength / 100;
  const rimStr = config.rimLightStrength / 100;
  const bounceStr = config.bounceStrength / 100;
  const ambDark = config.ambientDarken / 100;

  const sampleAlpha = (x: number, y: number): number => {
    if (x < 0 || x >= sw || y < 0 || y >= sh) return 0;
    return srcData[(y * sw + x) * 4 + 3] >= 128 ? 1 : 0;
  };

  const sampleLuma = (x: number, y: number): number => {
    if (x < 0 || x >= sw || y < 0 || y >= sh) return 0;
    const p = (y * sw + x) * 4;
    if (srcData[p + 3] < 128) return 0;
    return rgbToLuma(srcData[p], srcData[p + 1], srcData[p + 2]);
  };

  const ZONE_PREVIEW_RGB: Record<MaterialZoneId, [number, number, number]> = {
    0: [56, 189, 248], // Sky Blue = Primary Armor
    1: [148, 163, 184], // Slate = Dark Chassis
    2: [251, 113, 133], // Crimson/Rose = Optics / Emissive
    3: [15, 23, 42], // Deep Ink = Outlines
  };

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = y * sw + x;
      const p = i * 4;
      if (srcData[p + 3] < 128) continue;

      const zone = (zoneMap[i] <= 3 ? zoneMap[i] : 1) as MaterialZoneId;
      let r = srcData[p];
      let g = srcData[p + 1];
      let b = srcData[p + 2];

      // Step A: Semantic Faction Recolor
      if (recolorStr > 0 && zone !== 3) {
        const targetRgb = zone === 0 ? armorRgb : zone === 1 ? chassisRgb : opticRgb;
        [r, g, b] = remapColorRamp(
          r,
          g,
          b,
          targetRgb,
          zone,
          recolorStr,
          preset.contrastBoost,
        );
      }

      // Step B: 2.5D Silhouette Normal + Multi-Light Rim & Bounce Relighting
      if (config.relightEnabled && zone !== 3 && zone !== 2) {
        // Compute local silhouette gradient + luma micro-relief normal
        const aL = sampleAlpha(x - 1, y);
        const aR = sampleAlpha(x + 1, y);
        const aU = sampleAlpha(x, y - 1);
        const aD = sampleAlpha(x, y + 1);
        const isSilhouetteEdge = aL + aR + aU + aD < 4;

        const lL = sampleLuma(x - 1, y);
        const lR = sampleLuma(x + 1, y);
        const lU = sampleLuma(x, y - 1);
        const lD = sampleLuma(x, y + 1);

        let nx = (aL - aR) * 0.72 + (lL - lR) * 0.9;
        let ny = (aU - aD) * 0.72 + (lU - lD) * 0.9;
        let nz = 0.85;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        const ndotl = Math.max(0, nx * klx + ny * kly + nz * klz);
        const baseShade = (1 - ambDark) + ndotl * 0.58 * keyStr;

        // Crisp 1px pixel-art directional rim catchlight on sun-facing silhouette edges
        const rimHit = isSilhouetteEdge ? Math.max(0, nx * klx + ny * kly) * rimStr : 0;

        // Secondary bounce light (e.g., lava underglow hits bottom edges & lower body!)
        let bounceAddR = 0;
        let bounceAddG = 0;
        let bounceAddB = 0;
        if (config.bouncePreset !== 'none' && bounceStr > 0) {
          const heightFrac = (y - minY) / spriteH; // 0 = top, 1 = bottom feet
          const directional = Math.max(0, nx * bounce.dirX + ny * bounce.dirY + 0.32);
          const posWeight =
            config.bouncePreset === 'lava_underglow'
              ? Math.pow(heightFrac, 1.3)
              : config.bouncePreset === 'arctic_sky'
                ? Math.pow(1 - heightFrac, 1.2)
                : isSilhouetteEdge
                  ? 1.0
                  : 0.45;
          const bFactor = directional * posWeight * bounceStr * 0.52;
          bounceAddR = bounce.rgb[0] * bFactor;
          bounceAddG = bounce.rgb[1] * bFactor;
          bounceAddB = bounce.rgb[2] * bFactor;
        }

        r = clampByte(r * baseShade + rimHit * 92 + bounceAddR);
        g = clampByte(g * baseShade + rimHit * 98 + bounceAddG);
        b = clampByte(b * baseShade + rimHit * 110 + bounceAddB);
      }

      const op = ((y + pad) * cw + (x + pad)) * 4;
      outD[op] = r;
      outD[op + 1] = g;
      outD[op + 2] = b;
      outD[op + 3] = 255;

      // Emissive map (optics/plasma glow!)
      if (zone === 2) {
        emD[op] = r;
        emD[op + 1] = g;
        emD[op + 2] = b;
        emD[op + 3] = 255;
      }

      // Material Zone Mask visualization
      const [zr, zg, zb] = ZONE_PREVIEW_RGB[zone];
      zpD[op] = zr;
      zpD[op + 1] = zg;
      zpD[op + 2] = zb;
      zpD[op + 3] = 255;
    }
  }

  return {
    imageData: outImg,
    zonePreviewData: zonePrevImg,
    emissionData: emImg,
    counts,
  };
}

/**
 * Builds a 256x6 Faction Palette Lookup Texture (LUT) canvas for Godot 4 GPU palette swapping:
 * Row y = faction index (0..5), columns encode Armor ramp (0..84), Chassis ramp (85..169), Optic ramp (170..255).
 */
export function buildGodotFactionLutCanvas(): HTMLCanvasElement {
  const w = 256;
  const h = FACTION_PRESETS.length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = new ImageData(w, h);
  const d = img.data;

  FACTION_PRESETS.forEach((faction, row) => {
    const armor = hexToRgb(faction.armorHex);
    const chassis = hexToRgb(faction.chassisHex);
    const optic = hexToRgb(faction.opticHex);

    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      if (x < 85) {
        const t = x / 84;
        const ramp = 0.3 + t * 1.05;
        r = clampByte(armor[0] * ramp);
        g = clampByte(armor[1] * ramp);
        b = clampByte(armor[2] * ramp);
      } else if (x < 170) {
        const t = (x - 85) / 84;
        const ramp = 0.25 + t * 1.15;
        r = clampByte(chassis[0] * ramp);
        g = clampByte(chassis[1] * ramp);
        b = clampByte(chassis[2] * ramp);
      } else {
        const t = (x - 170) / 85;
        const hot = Math.max(0, (t - 0.55) * 1.6);
        r = clampByte(optic[0] * (0.55 + t * 0.75) + hot * (255 - optic[0]));
        g = clampByte(optic[1] * (0.55 + t * 0.75) + hot * (255 - optic[1]));
        b = clampByte(optic[2] * (0.55 + t * 0.75) + hot * (255 - optic[2]));
      }
      const p = (row * w + x) * 4;
      d[p] = r;
      d[p + 1] = g;
      d[p + 2] = b;
      d[p + 3] = 255;
    }
  });

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Generates a production-ready Godot 4 CanvasItem shader that swaps all 6 factions on GPU
 * at zero extra VRAM using the exported Faction LUT texture!
 */
export function buildGodotFactionSwapShader(assetSlug: string): string {
  return `shader_type canvas_item;
// Auto-generated by IsoTide Studio Chroma & Relight Lab for ${assetSlug}
// Render unlimited team/faction armies from ONE sprite sheet using the exported 256x6 LUT PNG!

uniform sampler2D faction_lut : filter_nearest, repeat_clamp;
uniform int faction_index : hint_range(0, 5) = 0;
uniform float recolor_strength : hint_range(0.0, 1.0) = 1.0;
uniform float emissive_boost : hint_range(1.0, 2.5) = 1.35;

void fragment() {
\tvec4 src = texture(TEXTURE, UV);
\tif (src.a < 0.1) {
\t\tdiscard;
\t}

\tfloat lum = dot(src.rgb, vec3(0.299, 0.587, 0.114));
\tfloat max_c = max(src.r, max(src.g, src.b));
\tfloat min_c = min(src.r, min(src.g, src.b));
\tfloat sat = max_c > 0.0 ? (max_c - min_c) / max_c : 0.0;

\t// Protect crisp 1px dark ink outlines
\tif (lum < 0.13 && sat < 0.45) {
\t\tCOLOR = src;
\t} else {
\t\tbool is_optic = (src.r > 0.55 && src.g < 0.31 && src.b < 0.33 && sat > 0.48)
\t\t\t|| (src.r > 0.60 && src.b > 0.56 && src.g < 0.49)
\t\t\t|| (src.b > 0.74 && src.g > 0.68 && src.r < 0.43);

\t\tfloat lut_u = 0.0;
\t\tif (is_optic) {
\t\t\tlut_u = mix(170.0 / 255.0, 1.0, clamp(lum, 0.0, 1.0));
\t\t} else if (lum >= 0.38 || (sat > 0.22 && lum >= 0.28)) {
\t\t\tlut_u = mix(0.0, 84.0 / 255.0, clamp(lum, 0.0, 1.0));
\t\t} else {
\t\t\tlut_u = mix(85.0 / 255.0, 169.0 / 255.0, clamp(lum * 2.2, 0.0, 1.0));
\t\t}

\t\tfloat lut_v = (float(faction_index) + 0.5) / 6.0;
\t\tvec3 swapped = texture(faction_lut, vec2(lut_u, lut_v)).rgb;
\t\tvec3 final_rgb = mix(src.rgb, swapped, recolor_strength);
\t\tif (is_optic) {
\t\t\tfinal_rgb *= emissive_boost;
\t\t}
\t\tCOLOR = vec4(final_rgb, src.a);
\t}
}
`;
}
