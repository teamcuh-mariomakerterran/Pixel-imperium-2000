import type {
  MaterialId,
  MotionCategory,
  RotorGizmo,
  TileAnimationConfig,
  TreadGizmo,
} from '../types/studio';
import {
  getRotorMatrix,
  invertMatrix2x2,
  sampleClosedCatmullRom,
} from './mechanicalAnimator';

export interface MaterialPresetInfo {
  id: MaterialId;
  name: string;
  shortLabel: string;
  desc: string;
  swatchHex: string;
  overlayRgb: [number, number, number];
}

export const MATERIAL_PRESETS: MaterialPresetInfo[] = [
  {
    id: 0,
    name: 'Matte Rock / Grass',
    shortLabel: 'Matte',
    desc: 'Chiseled micro-bevel normals · dull 6% specular',
    swatchHex: '#78716C',
    overlayRgb: [148, 138, 126],
  },
  {
    id: 1,
    name: 'Glossy Water / Wet',
    shortLabel: 'Water',
    desc: 'Smooth animated wave slopes · crisp white 94% specular',
    swatchHex: '#38BDF8',
    overlayRgb: [56, 189, 248],
  },
  {
    id: 2,
    name: 'Tinted Metal / Mech',
    shortLabel: 'Metal',
    desc: 'Crisp iso face bevels · albedo-tinted metallic reflection',
    swatchHex: '#F59E0B',
    overlayRgb: [245, 158, 11],
  },
  {
    id: 3,
    name: 'Soft Character / Organic',
    shortLabel: 'Char',
    desc: 'Rounded pillow silhouette normals · soft 12% skin/cloth sheen',
    swatchHex: '#F472B6',
    overlayRgb: [244, 114, 182],
  },
  {
    id: 4,
    name: 'Polished Glass / Gem',
    shortLabel: 'Glass',
    desc: 'Smooth flat plane · pure bright 100% specular glint',
    swatchHex: '#E2E8F0',
    overlayRgb: [226, 232, 240],
  },
];

/**
 * Automatically computes a smart per-pixel MaterialId map from the tile's masks, gizmos,
 * and category so water gets glossy wave normals, rotors/treads get tinted metal,
 * and rock/grass/wood stay genuinely dull/matte out of the box.
 */
export function computeAutoMaterialMask(params: {
  sourceImageData: ImageData;
  waterMask: Uint8Array;
  windMask: Uint8Array;
  waterLayerEnabled: boolean;
  mechanicalLayerEnabled: boolean;
  motionCategory: MotionCategory;
  rotors: RotorGizmo[];
  treads: TreadGizmo[];
  defaultMaterial?: MaterialId;
}): Uint8Array {
  const {
    sourceImageData,
    waterMask,
    windMask,
    waterLayerEnabled,
    mechanicalLayerEnabled,
    motionCategory,
    rotors,
    treads,
    defaultMaterial = 0,
  } = params;
  const { width, height, data } = sourceImageData;
  const mask = new Uint8Array(width * height);
  mask.fill(defaultMaterial);

  const activeRotors = mechanicalLayerEnabled
    ? rotors
        .filter((r) => r.enabled)
        .map((r) => ({ rotor: r, inv: invertMatrix2x2(getRotorMatrix(r)) }))
    : [];

  const activeTreads = mechanicalLayerEnabled
    ? treads
        .filter((t) => t.enabled && t.points.length >= 3)
        .map((t) => ({
          tread: t,
          samples: sampleClosedCatmullRom(t.points, 12).samples,
          halfW: Math.max(1.5, t.trackWidth * 0.5 + 1),
        }))
    : [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (data[p + 3] < 128) continue;

      if (waterLayerEnabled && waterMask[idx]) {
        mask[idx] = 1; // Glossy Water
        continue;
      }

      if (windMask[idx]) {
        mask[idx] = 0; // Matte foliage / fabric banner
        continue;
      }

      // Check mechanical rotors
      let isMech = false;
      for (let ri = 0; ri < activeRotors.length; ri++) {
        const { rotor, inv } = activeRotors[ri];
        if (!inv) continue;
        const dx = x - rotor.cx;
        const dy = y - rotor.cy;
        const u = inv.m00 * dx + inv.m01 * dy;
        const v = inv.m10 * dx + inv.m11 * dy;
        if (Math.hypot(u, v) <= rotor.outerRadius + 1.5) {
          // Keep wooden brown waterwheels matte, metallic fans & rims metallic
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const isWarmWood = r > g + 18 && g > b + 12;
          if (!isWarmWood) {
            isMech = true;
          }
          break;
        }
      }

      if (!isMech && activeTreads.length > 0) {
        for (let ti = 0; ti < activeTreads.length; ti++) {
          const { samples, halfW } = activeTreads[ti];
          const halfW2 = halfW * halfW;
          for (let si = 0; si < samples.length; si++) {
            const dx = x - samples[si].x;
            const dy = y - samples[si].y;
            if (dx * dx + dy * dy <= halfW2) {
              isMech = true;
              break;
            }
          }
          if (isMech) break;
        }
      }

      if (isMech) {
        mask[idx] = 2; // Tinted Metal
        continue;
      }

      // On purely mechanical props (HVAC units, tanks, rovers), assign metallic to cool steel/chassis pixels
      if (motionCategory === 'mechanical' && defaultMaterial === 0) {
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
        // Bright cyan windshields -> glass, neutral/cool chassis -> metal
        if (b > 180 && g > 160 && r < 150) {
          mask[idx] = 4; // Glass
        } else if (sat < 0.35 || b >= r) {
          mask[idx] = 2; // Metal
        }
      }
    }
  }

  return mask;
}

/**
 * Computes a smooth pillowed height-field from the sprite's opaque alpha silhouette
 * (4-pass separable box blur) so Soft Character / Organic materials get smooth, rounded normals
 * instead of chiseled rock bevels.
 */
function buildSoftSilhouetteHeightField(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  let curr = new Float32Array(width * height);
  let next = new Float32Array(width * height);

  for (let i = 0; i < width * height; i++) {
    curr[i] = data[i * 4 + 3] >= 128 ? 1.0 : 0.0;
  }

  // 4 separable 3x3 smoothing passes create a gentle rounded dome from silhouette edges inward
  for (let pass = 0; pass < 4; pass++) {
    // Horizontal
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const l = x > 0 ? curr[row + x - 1] : 0;
        const c = curr[row + x];
        const r = x < width - 1 ? curr[row + x + 1] : 0;
        next[row + x] = (l + c * 2 + r) * 0.25;
      }
    }
    // Vertical
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const t = y > 0 ? next[(y - 1) * width + x] : 0;
        const c = next[y * width + x];
        const b = y < height - 1 ? next[(y + 1) * width + x] : 0;
        curr[y * width + x] = (t + c * 2 + b) * 0.25;
      }
    }
  }

  return curr;
}

/**
 * Generates paired Material-Aware 2:1 Isometric Normal Map (`_normal.png`) AND
 * Godot 4 CanvasTexture RGB Specular Map (`_specular.png`) for any animated frame.
 *
 * Surface material differentiation:
 *  - Matte Rock/Grass/Wood (0): strong Sobel micro-bevel + iso faces, dark 6% specular (dull)
 *  - Glossy Water (1): smooth upward normals + animated wave slopes (no rocky noise), bright white 94% specular
 *  - Tinted Metal (2): clean architectural faces + blade tilts, high albedo-tinted RGB specular
 *  - Soft Character (3): smooth rounded silhouette pillow normals, gentle 12% specular
 *  - Polished Glass (4): smooth flat bevel, pure bright 100% white specular
 */
export function generateIsometricNormalAndSpecularMaps(
  albedoFrame: ImageData,
  tile: TileAnimationConfig,
  frameIndex: number,
): { normalImageData: ImageData; specularImageData: ImageData } {
  const { width, height, data } = albedoFrame;
  const normalOut = new ImageData(width, height);
  const specOut = new ImageData(width, height);
  const nDst = normalOut.data;
  const sDst = specOut.data;

  const strength = Math.max(0.2, tile.normalMap.strength);
  const specMult = Math.max(0, tile.normalMap.specularStrength ?? 1.0);
  const phase01 =
    (((frameIndex % tile.frameCount) + tile.frameCount) % tile.frameCount) /
    tile.frameCount;
  const phaseRad = phase01 * Math.PI * 2;

  const matMask = tile.materialMask;
  let hasCharacterPixels = false;

  // Precompute luminance map & opaque vertical bounds for isometric face estimation
  const lum = new Float32Array(width * height);
  let minY = height;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (data[p + 3] < 128) continue;
      lum[idx] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (matMask && matMask[idx] === 3) {
        hasCharacterPixels = true;
      }
    }
  }

  const softDome = hasCharacterPixels
    ? buildSoftSilhouetteHeightField(data, width, height)
    : null;

  const spanY = Math.max(1, maxY - minY);
  const midX = width * 0.5;
  const activeRotors =
    tile.mechanicalLayerEnabled && tile.normalMap.animateRotorNormals
      ? tile.rotors
          .filter((r) => r.enabled)
          .map((r) => ({ rotor: r, inv: invertMatrix2x2(getRotorMatrix(r)) }))
      : [];

  const sampleLum = (x: number, y: number, fallback: number): number => {
    if (x < 0 || x >= width || y < 0 || y >= height) return fallback;
    const idx = y * width + x;
    if (data[idx * 4 + 3] < 128) return fallback;
    return lum[idx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (data[p + 3] < 128) {
        nDst[p] = 128;
        nDst[p + 1] = 128;
        nDst[p + 2] = 255;
        nDst[p + 3] = 0;

        sDst[p] = 0;
        sDst[p + 1] = 0;
        sDst[p + 2] = 0;
        sDst[p + 3] = 0;
        continue;
      }

      const matId: MaterialId = (matMask ? matMask[idx] : 0) as MaterialId;
      const cLum = lum[idx];

      // Sobel height-field micro-bevel gradient
      const tl = sampleLum(x - 1, y - 1, cLum);
      const t = sampleLum(x, y - 1, cLum);
      const tr = sampleLum(x + 1, y - 1, cLum);
      const l = sampleLum(x - 1, y, cLum);
      const r = sampleLum(x + 1, y, cLum);
      const bl = sampleLum(x - 1, y + 1, cLum);
      const b = sampleLum(x, y + 1, cLum);
      const br = sampleLum(x + 1, y + 1, cLum);

      const gx = (tr + 2 * r + br - (tl + 2 * l + bl)) * 0.5;
      const gy = (bl + 2 * b + br - (tl + 2 * t + tr)) * 0.5;

      // Material-specific normal profile
      let sobelWeight = 1.45;
      if (matId === 1) {
        // Water: smooth skyward surface without harsh stone Sobel noise
        sobelWeight = 0.18;
      } else if (matId === 2) {
        // Metal: clean architectural bevels
        sobelWeight = 0.95;
      } else if (matId === 3) {
        // Soft Character: gentle subtle detail over smooth pillow silhouette
        sobelWeight = 0.36;
      } else if (matId === 4) {
        // Polished Glass: crisp clean surface
        sobelWeight = 0.45;
      }

      let nx = -gx * strength * sobelWeight;
      let ny = -gy * strength * sobelWeight;
      let nz = 1.0;

      // Soft Character / Organic: add smooth rounded pillow normal from blurred alpha dome
      if (matId === 3 && softDome) {
        const dl = x > 0 ? softDome[idx - 1] : 0;
        const dr = x < width - 1 ? softDome[idx + 1] : 0;
        const dt = y > 0 ? softDome[idx - width] : 0;
        const db = y < height - 1 ? softDome[idx + width] : 0;
        const domeGx = (dr - dl) * 2.4;
        const domeGy = (db - dt) * 2.4;
        nx += -domeGx * Math.min(2.0, strength);
        ny += -domeGy * Math.min(2.0, strength);
      }

      // Optional 2:1 isometric cube face base orientation (skip for Soft Character so sprites stay organic!)
      if (tile.normalMap.isoBevel && matId !== 3) {
        const normX = Math.abs(x - midX) / Math.max(1, midX);
        const frontSeamEst = minY + spanY * (0.76 - normX * 0.26);
        if (y > frontSeamEst && matId !== 1 && !tile.waterMask[idx]) {
          // Front-left or front-right vertical wall plane
          nx += x < midX ? -0.48 : 0.48;
          ny += -0.22;
        } else {
          // Top isometric face tilts gently skyward
          ny += 0.14;
        }
      }

      // Dynamic water wave slopes (works on either waterMask or painted Water material!)
      const isWaterPixel =
        matId === 1 || (tile.waterLayerEnabled && tile.waterMask[idx] === 1);
      if (tile.normalMap.animateWaterNormals && isWaterPixel) {
        const u = x + 2 * y;
        const v = 2 * y - x;
        const k = (Math.PI * 2) / Math.max(8, tile.wavelength * 2);
        const wx = Math.cos(u * k - phaseRad * tile.flowCycles) * 0.36 * strength;
        const wy = Math.cos(v * k + phaseRad * tile.flowCycles) * 0.36 * strength;
        nx += wx;
        ny += wy;
      }

      // Dynamic rotor blade normals for spinning fans & tires
      for (let ri = 0; ri < activeRotors.length; ri++) {
        const { rotor, inv } = activeRotors[ri];
        if (!inv) continue;
        const dx = x - rotor.cx;
        const dy = y - rotor.cy;
        const u = inv.m00 * dx + inv.m01 * dy;
        const v = inv.m10 * dx + inv.m11 * dy;
        const dist = Math.hypot(u, v);
        if (dist <= rotor.outerRadius && dist >= rotor.innerHubRadius) {
          const sym = Math.max(1, rotor.symmetryCycles);
          const rotAng = rotor.direction * ((Math.PI * 2) / sym) * phase01;
          const theta = Math.atan2(v, u) - rotAng;
          const bladeSlope = Math.cos(theta * Math.max(2, sym)) * 0.44 * strength;
          nx += Math.cos(theta) * bladeSlope;
          ny += Math.sin(theta) * bladeSlope;
        }
      }

      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      // Encode tangent-space normal [-1, 1] -> [0, 255] (Godot 4 OpenGL/Y-up convention)
      nDst[p] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      nDst[p + 1] = Math.max(0, Math.min(255, Math.round((-ny * 0.5 + 0.5) * 255)));
      nDst[p + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      nDst[p + 3] = 255;

      // =====================================================================
      // GODOT 4 CANVASTEXTURE RGB SPECULAR MAP (`_specular.png`)
      // =====================================================================
      const ar = data[p];
      const ag = data[p + 1];
      const ab = data[p + 2];
      const isFrothyFoam =
        tile.waterLayerEnabled && tile.foamMask[idx] === 1 && cLum > 0.78;

      let sr = 14;
      let sg = 14;
      let sb = 14;

      if (isFrothyFoam) {
        // Aerated white foam is matte/diffusive, not glassy
        sr = 24;
        sg = 26;
        sb = 28;
      } else if (matId === 0) {
        // Matte Rock, Dirt, Grass, Wood -> dull near-black specular
        sr = 15;
        sg = 15;
        sb = 15;
      } else if (matId === 1) {
        // Glossy Water -> bright neutral/cool white specular (reflects light color, NOT metallic tint!)
        const waveBoost = 0.86 + Math.min(0.14, Math.hypot(nx, ny) * 0.25);
        sr = Math.round(234 * waveBoost);
        sg = Math.round(244 * waveBoost);
        sb = Math.round(255 * waveBoost);
      } else if (matId === 2) {
        // Tinted Metal -> strong metallic reflection tinted by the sprite's own albedo color!
        const lift = 68;
        sr = Math.min(255, Math.round(ar * 0.85 + lift));
        sg = Math.min(255, Math.round(ag * 0.85 + lift));
        sb = Math.min(255, Math.round(ab * 0.85 + lift));
      } else if (matId === 3) {
        // Soft Character / Organic -> subtle low skin/fabric sheen
        sr = 32;
        sg = 30;
        sb = 32;
      } else if (matId === 4) {
        // Polished Glass / Gem -> crisp pure 100% white specular glint
        sr = 255;
        sg = 255;
        sb = 255;
      }

      sDst[p] = Math.max(0, Math.min(255, Math.round(sr * specMult)));
      sDst[p + 1] = Math.max(0, Math.min(255, Math.round(sg * specMult)));
      sDst[p + 2] = Math.max(0, Math.min(255, Math.round(sb * specMult)));
      sDst[p + 3] = 255;
    }
  }

  return { normalImageData: normalOut, specularImageData: specOut };
}

export interface PointLightOptions {
  lightZ?: number;
  ambient?: number;
  intensity?: number;
  radiusScale?: number;
  lightColor?: [number, number, number];
  /** Godot 4 CanvasTexture.specular_shininess (0.05..1.0) */
  shininess?: number;
}

/**
 * Simulates a live Godot 4 PointLight2D + CanvasTexture (Diffuse + Normal + RGB Specular + Emission)
 * preview on the CPU using orthographic 2D Blinn-Phong shading:
 *  - Matte rocks/grass stay genuinely dull (dark specular map -> diffuse only)
 *  - Glossy water flashes crisp white/light-colored glints off moving wave normals
 *  - Tinted metal reflects rich albedo-colored highlights
 *  - Soft characters catch smooth rounded volume lighting
 */
export function renderPointLightPreview(
  albedo: ImageData,
  normal: ImageData,
  emission: ImageData,
  lightX: number,
  lightY: number,
  options: PointLightOptions = {},
  specular?: ImageData | null,
): ImageData {
  const {
    lightZ = 22,
    ambient = 0.24,
    intensity = 1.25,
    radiusScale = 1.0,
    lightColor = [255, 224, 178],
    shininess = 0.45,
  } = options;

  const { width, height } = albedo;
  const out = new ImageData(width, height);
  const aData = albedo.data;
  const nData = normal.data;
  const eData = emission.data;
  const sData = specular?.data ?? null;
  const dst = out.data;

  const radius = Math.max(width, height) * 1.05 * Math.max(0.25, radiusScale);
  const lr = lightColor[0] / 255;
  const lg = lightColor[1] / 255;
  const lb = lightColor[2] / 255;

  // Map Godot's 0..1 specular_shininess to Blinn-Phong exponent [6 .. 96]
  const clampedShininess = Math.max(0.05, Math.min(1.0, shininess));
  const specExponent = 6 + clampedShininess * 90;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (aData[p + 3] < 128) {
        dst[p + 3] = 0;
        continue;
      }

      const nx = (nData[p] / 255) * 2 - 1;
      const ny = -((nData[p + 1] / 255) * 2 - 1);
      const nz = (nData[p + 2] / 255) * 2 - 1;

      const lxRaw = lightX - x;
      const lyRaw = lightY - y;
      const lzRaw = Math.max(2, lightZ);
      const dist = Math.hypot(lxRaw, lyRaw, lzRaw) || 1;
      const lx = lxRaw / dist;
      const ly = lyRaw / dist;
      const lz = lzRaw / dist;

      const atten = Math.max(0, 1 - Math.hypot(lxRaw, lyRaw) / radius);
      const smoothAtten = atten * atten * (3 - 2 * atten);

      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
      const diffBoost = ndotl * smoothAtten * intensity;

      // Orthographic 2D Blinn-Phong half-vector H = normalize(L + (0, 0, 1))
      const hxRaw = lx;
      const hyRaw = ly;
      const hzRaw = lz + 1.0;
      const hLen = Math.hypot(hxRaw, hyRaw, hzRaw) || 1;
      const ndoth = Math.max(0, (nx * hxRaw + ny * hyRaw + nz * hzRaw) / hLen);

      const rawSpec =
        ndotl > 0
          ? Math.pow(ndoth, specExponent) * smoothAtten * intensity * 0.92
          : 0;

      // Modulate specular by RGB Specular Map (or neutral fallback if none supplied)
      const specR = sData ? sData[p] / 255 : 0.25;
      const specG = sData ? sData[p + 1] / 255 : 0.25;
      const specB = sData ? sData[p + 2] / 255 : 0.25;

      // Add self-illuminated emission map directly (unaffected by darkness!)
      const emR = eData[p + 3] > 0 ? eData[p] * 0.98 : 0;
      const emG = eData[p + 3] > 0 ? eData[p + 1] * 0.98 : 0;
      const emB = eData[p + 3] > 0 ? eData[p + 2] * 0.98 : 0;

      const rLit =
        aData[p] * (ambient + diffBoost * lr) +
        rawSpec * specR * lightColor[0] +
        emR;
      const gLit =
        aData[p + 1] * (ambient + diffBoost * lg) +
        rawSpec * specG * lightColor[1] +
        emG;
      const bLit =
        aData[p + 2] * (ambient + diffBoost * lb) +
        rawSpec * specB * lightColor[2] +
        emB;

      dst[p] = Math.min(255, Math.round(rLit));
      dst[p + 1] = Math.min(255, Math.round(gLit));
      dst[p + 2] = Math.min(255, Math.round(bLit));
      dst[p + 3] = aData[p + 3];
    }
  }

  return out;
}
