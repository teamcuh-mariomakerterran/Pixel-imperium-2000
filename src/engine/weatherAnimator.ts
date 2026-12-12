import type {
  SurfaceSeason,
  TileAnimationConfig,
  TimeOfDayPreset,
  WeatherConfig,
  WeatherType,
} from '../types/studio';

export const DEFAULT_WEATHER_CONFIG: WeatherConfig = {
  enabled: false,
  weatherType: 'none',
  intensity: 68,
  windSlant: -1,
  puddleRipples: true,
  season: 'default',
  surfaceCoverage: 68,
  timeOfDay: 'daylight',
  gradeStrength: 70,
};

export interface WeatherWorldPreset {
  id: string;
  label: string;
  config: WeatherConfig;
}

export const WEATHER_WORLD_PRESETS: WeatherWorldPreset[] = [
  {
    id: 'rainstorm',
    label: 'Rainstorm',
    config: {
      enabled: true,
      weatherType: 'rain',
      intensity: 76,
      windSlant: -1,
      puddleRipples: true,
      season: 'wet_puddles',
      surfaceCoverage: 72,
      timeOfDay: 'dusk',
      gradeStrength: 34,
    },
  },
  {
    id: 'winter_snow',
    label: 'Winter Snow',
    config: {
      enabled: true,
      weatherType: 'snow',
      intensity: 72,
      windSlant: -1,
      puddleRipples: false,
      season: 'snow_cap',
      surfaceCoverage: 74,
      timeOfDay: 'daylight',
      gradeStrength: 0,
    },
  },
  {
    id: 'autumn_dusk',
    label: 'Autumn Dusk',
    config: {
      enabled: true,
      weatherType: 'none',
      intensity: 40,
      windSlant: 1,
      puddleRipples: false,
      season: 'autumn',
      surfaceCoverage: 85,
      timeOfDay: 'golden_hour',
      gradeStrength: 68,
    },
  },
  {
    id: 'acid_storm',
    label: 'Acid Storm',
    config: {
      enabled: true,
      weatherType: 'acid_rain',
      intensity: 78,
      windSlant: -1,
      puddleRipples: true,
      season: 'plague_blight',
      surfaceCoverage: 70,
      timeOfDay: 'toxic_storm',
      gradeStrength: 64,
    },
  },
  {
    id: 'scorched_night',
    label: 'Scorched Embers',
    config: {
      enabled: true,
      weatherType: 'ash_embers',
      intensity: 74,
      windSlant: 1,
      puddleRipples: false,
      season: 'scorched',
      surfaceCoverage: 76,
      timeOfDay: 'blood_moon',
      gradeStrength: 58,
    },
  },
  {
    id: 'sandstorm',
    label: 'Sandstorm',
    config: {
      enabled: true,
      weatherType: 'sandstorm',
      intensity: 82,
      windSlant: -1,
      puddleRipples: false,
      season: 'default',
      surfaceCoverage: 50,
      timeOfDay: 'golden_hour',
      gradeStrength: 55,
    },
  },
  {
    id: 'moonlit_night',
    label: 'Moonlit Night',
    config: {
      enabled: true,
      weatherType: 'none',
      intensity: 0,
      windSlant: 0,
      puddleRipples: false,
      season: 'default',
      surfaceCoverage: 0,
      timeOfDay: 'moonlit_night',
      gradeStrength: 82,
    },
  },
  {
    id: 'clear',
    label: 'Clear',
    config: { ...DEFAULT_WEATHER_CONFIG },
  },
];

const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

function hash2u(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D value noise in [0, 1] for deterministic organic snow drifts & puddles */
function valueNoise2D(x: number, y: number, scale: number, seed: number): number {
  const px = x / scale;
  const py = y / scale;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2u(x0, y0, seed);
  const n10 = hash2u(x0 + 1, y0, seed);
  const n01 = hash2u(x0, y0 + 1, seed);
  const n11 = hash2u(x0 + 1, y0 + 1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function getTimeOfDayPalette(preset: TimeOfDayPreset): {
  shadowRgb: [number, number, number];
  highlightRgb: [number, number, number];
  brightness: number;
} {
  switch (preset) {
    case 'golden_hour':
      return {
        shadowRgb: [78, 46, 86],
        highlightRgb: [255, 198, 118],
        brightness: 1.02,
      };
    case 'dusk':
      return {
        shadowRgb: [38, 34, 78],
        highlightRgb: [198, 122, 168],
        brightness: 0.78,
      };
    case 'moonlit_night':
      return {
        shadowRgb: [16, 28, 66],
        highlightRgb: [118, 162, 224],
        brightness: 0.48,
      };
    case 'toxic_storm':
      return {
        shadowRgb: [18, 42, 34],
        highlightRgb: [148, 224, 134],
        brightness: 0.72,
      };
    case 'blood_moon':
      return {
        shadowRgb: [46, 14, 24],
        highlightRgb: [224, 92, 74],
        brightness: 0.56,
      };
    default:
      return {
        shadowRgb: [128, 128, 128],
        highlightRgb: [255, 255, 255],
        brightness: 1.0,
      };
  }
}

export interface WeatherPassResult {
  weatherPixelCount: number;
  /** 1 where wet rain puddles boost specular shininess to glossy water */
  wetSpecularBoost: Uint8Array;
  /** 1 where powdery snow caps override specular down to soft matte */
  matteOverrideMask: Uint8Array;
  activeLabel: string | null;
}

/**
 * Applies strictly pixel-snapped, seamlessly looping Weather, Surface Seasons & Time-of-Day Grading
 * directly onto `out` and `emissionBuffer`.
 */
export function applyWeatherAndSeasonPass(
  out: ImageData,
  emissionBuffer: ImageData,
  tile: TileAnimationConfig,
  phase01: number,
): WeatherPassResult {
  const { width, height, weather } = tile;
  const totalPx = width * height;
  const wetSpecularBoost = new Uint8Array(totalPx);
  const matteOverrideMask = new Uint8Array(totalPx);

  if (
    !weather?.enabled ||
    (weather.weatherType === 'none' &&
      weather.season === 'default' &&
      weather.timeOfDay === 'daylight')
  ) {
    return {
      weatherPixelCount: 0,
      wetSpecularBoost,
      matteOverrideMask,
      activeLabel: null,
    };
  }

  const dst = out.data;
  const em = emissionBuffer.data;
  const covNorm = Math.max(0, Math.min(1, weather.surfaceCoverage / 100));
  const intNorm = Math.max(0, Math.min(1, weather.intensity / 100));
  const gradeNorm = Math.max(0, Math.min(1, weather.gradeStrength / 100));

  // Precompute column silhouette bounds (topmost & bottommost opaque pixel per X)
  // and detect front isometric depth wall so snow & puddles stay cleanly on upward surfaces!
  const minY = new Int16Array(width).fill(height);
  const maxY = new Int16Array(width).fill(-1);
  const topSurfaceMask = new Uint8Array(totalPx);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (dst[idx * 4 + 3] >= 128) {
        if (y < minY[x]) minY[x] = y;
        if (y > maxY[x]) maxY[x] = y;
      }
    }
  }

  // Classify upward-facing top surfaces vs vertical front depth wall
  const cx = (width - 1) * 0.5;
  const rx = width * 0.5;
  const ry = width * 0.25;
  const estBottomTip = Math.max(...Array.from(maxY));
  const wallDepthEst = Math.max(6, Math.round(height * 0.14));
  const approxDiamondCy =
    estBottomTip > 0 ? Math.min(height * 0.56, estBottomTip - wallDepthEst - ry * 0.6) : height * 0.44;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (dst[p + 3] < 128) continue;

      const absDx = Math.abs((x - cx) / rx);
      const bottomRimY = approxDiamondCy + ry * (1 - absDx);
      const nearBottomWall = maxY[x] >= 0 && y > Math.max(bottomRimY, maxY[x] - wallDepthEst);

      const aboveTransparent = y === 0 || dst[(idx - width) * 4 + 3] < 128;
      const above2Transparent = y <= 1 || dst[(idx - width * 2) * 4 + 3] < 128;
      const lum = 0.299 * dst[p] + 0.587 * dst[p + 1] + 0.114 * dst[p + 2];

      if (!nearBottomWall && (aboveTransparent || above2Transparent || lum > 44)) {
        topSurfaceMask[idx] = 1;
      }
    }
  }

  let weatherPixelCount = 0;

  // =========================================================================
  // PASS A: SURFACE SEASONAL / WORLD-STATE TRANSFORMATION
  // =========================================================================
  if (weather.season !== 'default' && covNorm > 0.01) {
    const scale = Math.max(5, Math.round(width / 10));

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const p = idx * 4;
        if (dst[p + 3] < 128) continue;

        // Leave already-bright emissive pixels untouched so neon/torches remain vivid
        if (em[p + 3] >= 128 || tile.emissiveMask[idx]) continue;

        const r = dst[p];
        const g = dst[p + 1];
        const b = dst[p + 2];
        const isTop = topSurfaceMask[idx] === 1;
        const isWater = tile.waterMask[idx] === 1 && tile.waterLayerEnabled;
        const bayer = BAYER_4X4[y & 3][x & 3];
        const n = valueNoise2D(x, y, scale, 41);

        if (weather.season === 'wet_puddles') {
          // Physical wet darkening on porous stone/earth/asphalt/wood
          const dark = 1 - 0.2 * covNorm;
          let nr = r * dark;
          let ng = g * dark;
          let nb = b * (dark + 0.05 * covNorm);

          // Organic reflective puddles on upward flat surfaces
          if (isTop && !isWater) {
            const puddleVal = n * 0.72 + valueNoise2D(x, y, scale * 0.5, 97) * 0.28;
            const threshold = 1 - covNorm * 0.52;
            if (puddleVal > threshold) {
              // Cool sky-reflecting wet puddle film
              const blend = puddleVal > threshold + 0.08 ? 0.45 : 0.25;
              nr = nr * (1 - blend) + 76 * blend;
              ng = ng * (1 - blend) + 114 * blend;
              nb = nb * (1 - blend) + 148 * blend;
              wetSpecularBoost[idx] = 1;
              weatherPixelCount++;
            } else if (covNorm > 0.4) {
              // Damp sheen on surrounding wet ground
              wetSpecularBoost[idx] = 1;
            }
          }
          dst[p] = clampByte(nr);
          dst[p + 1] = clampByte(ng);
          dst[p + 2] = clampByte(nb);
        } else if (weather.season === 'snow_cap') {
          if (isWater) continue;
          const aboveClear = y === 0 || dst[(idx - width) * 4 + 3] < 128;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

          // Snow settles heavily on upward roofs/canopies/ground tops and 1px upper lips
          if (isTop) {
            const snowScore =
              covNorm * 1.12 +
              (aboveClear ? 0.35 : 0) +
              (lum - 0.35) * 0.32 +
              (n - 0.5) * 0.45;
            if (snowScore > 0.52 + bayer * 0.36) {
              // 3-tone crisp pixel-art snow shading
              const shade = lum + (aboveClear ? 0.25 : 0) + (n - 0.5) * 0.2;
              if (shade > 0.58) {
                dst[p] = 240;
                dst[p + 1] = 247;
                dst[p + 2] = 255;
              } else if (shade > 0.34) {
                dst[p] = 204;
                dst[p + 1] = 220;
                dst[p + 2] = 238;
              } else {
                dst[p] = 152;
                dst[p + 1] = 176;
                dst[p + 2] = 204;
              }
              matteOverrideMask[idx] = 1;
              weatherPixelCount++;
            }
          } else if (y > 0 && matteOverrideMask[idx - width] === 1 && hash2u(x, y, 71) < covNorm * 0.55) {
            // Crisp 1px overhanging frost lip on vertical edge right beneath snow cap
            dst[p] = 166;
            dst[p + 1] = 190;
            dst[p + 2] = 216;
            matteOverrideMask[idx] = 1;
          }
        } else if (weather.season === 'autumn') {
          // Remap green foliage & grass into golden-amber / burnt-orange / crimson clusters
          const isGreenish = g > r * 1.04 && g > b * 1.12 && g > 48;
          if (isGreenish) {
            const patch = valueNoise2D(x, y, Math.max(6, scale * 1.1), 131);
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            let tr: number;
            let tg: number;
            let tb: number;
            if (patch > 0.64) {
              // Deep autumn crimson
              tr = 214 * lum + 28;
              tg = 64 * lum + 8;
              tb = 42 * lum + 6;
            } else if (patch > 0.34) {
              // Burnt maple orange
              tr = 236 * lum + 22;
              tg = 122 * lum + 12;
              tb = 36 * lum + 6;
            } else {
              // Golden birch amber
              tr = 242 * lum + 18;
              tg = 178 * lum + 14;
              tb = 54 * lum + 8;
            }
            dst[p] = clampByte(r * (1 - covNorm) + tr * covNorm);
            dst[p + 1] = clampByte(g * (1 - covNorm) + tg * covNorm);
            dst[p + 2] = clampByte(b * (1 - covNorm) + tb * covNorm);
            weatherPixelCount++;
          }
        } else if (weather.season === 'scorched') {
          if (isWater) continue;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const charFactor = covNorm * (0.65 + n * 0.35);
          const soot = lum * 0.42;
          dst[p] = clampByte(r * (1 - charFactor) + (soot + 8) * charFactor);
          dst[p + 1] = clampByte(g * (1 - charFactor) + (soot + 4) * charFactor);
          dst[p + 2] = clampByte(b * (1 - charFactor) + (soot + 2) * charFactor);

          // Glowing smoldering ember cracks on dark scorched crevices
          if (isTop && lum < 75 && n > 0.72 && hash2u(x, y, 211) > 0.94 - covNorm * 0.05) {
            const pulse = 0.65 + 0.35 * Math.sin(phase01 * Math.PI * 2 + (x + y) * 0.7);
            const er = clampByte(255 * pulse);
            const eg = clampByte(126 * pulse);
            const eb = clampByte(28 * pulse);
            dst[p] = er;
            dst[p + 1] = eg;
            dst[p + 2] = eb;
            em[p] = er;
            em[p + 1] = eg;
            em[p + 2] = eb;
            em[p + 3] = 255;
          }
          weatherPixelCount++;
        } else if (weather.season === 'plague_blight') {
          if (isWater) continue;
          const isGreenish = g >= r && g > b * 1.05;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          if (isGreenish) {
            // Sickly toxic olive-lime blight
            const tr = 136 * lum + 18;
            const tg = 168 * lum + 14;
            const tb = 52 * lum + 8;
            dst[p] = clampByte(r * (1 - covNorm) + tr * covNorm);
            dst[p + 1] = clampByte(g * (1 - covNorm) + tg * covNorm);
            dst[p + 2] = clampByte(b * (1 - covNorm) + tb * covNorm);
          } else {
            // Corrupted ashen violet-brown soil
            const tr = 94 * lum + 14;
            const tg = 86 * lum + 12;
            const tb = 98 * lum + 16;
            dst[p] = clampByte(r * (1 - covNorm * 0.7) + tr * covNorm * 0.7);
            dst[p + 1] = clampByte(g * (1 - covNorm * 0.7) + tg * covNorm * 0.7);
            dst[p + 2] = clampByte(b * (1 - covNorm * 0.7) + tb * covNorm * 0.7);
          }

          // Pulsing radioactive green plague spores / veins into emission map!
          if (isTop && n > 0.68 && hash2u(x, y, 307) > 0.96 - covNorm * 0.04) {
            const pulse = 0.7 + 0.3 * Math.sin(phase01 * Math.PI * 2 + x * 0.5);
            const er = clampByte(162 * pulse);
            const eg = clampByte(246 * pulse);
            const eb = clampByte(66 * pulse);
            dst[p] = er;
            dst[p + 1] = eg;
            dst[p + 2] = eb;
            em[p] = er;
            em[p + 1] = eg;
            em[p + 2] = eb;
            em[p + 3] = 255;
          }
          weatherPixelCount++;
        }
      }
    }
  }

  // =========================================================================
  // PASS B: TIME-OF-DAY ATMOSPHERIC COLOR GRADING (EMISSIVE-PRESERVING)
  // =========================================================================
  if (weather.timeOfDay !== 'daylight' && gradeNorm > 0.01) {
    const pal = getTimeOfDayPalette(weather.timeOfDay);
    for (let i = 0; i < totalPx; i++) {
      const p = i * 4;
      if (dst[p + 3] < 128) continue;

      // Keep glowing windows, torches, neon & acid veins un-darkened at night!
      if (em[p + 3] >= 128 || (tile.emissive.enabled && tile.emissiveMask[i])) {
        continue;
      }

      const r = dst[p];
      const g = dst[p + 1];
      const b = dst[p + 2];
      const lum = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));

      const tintR = pal.shadowRgb[0] + (pal.highlightRgb[0] - pal.shadowRgb[0]) * lum;
      const tintG = pal.shadowRgb[1] + (pal.highlightRgb[1] - pal.shadowRgb[1]) * lum;
      const tintB = pal.shadowRgb[2] + (pal.highlightRgb[2] - pal.shadowRgb[2]) * lum;

      const multR = (r * (tintR / 255) * 1.15 + pal.shadowRgb[0] * 0.12) * pal.brightness;
      const multG = (g * (tintG / 255) * 1.15 + pal.shadowRgb[1] * 0.12) * pal.brightness;
      const multB = (b * (tintB / 255) * 1.15 + pal.shadowRgb[2] * 0.12) * pal.brightness;

      dst[p] = clampByte(r * (1 - gradeNorm) + multR * gradeNorm);
      dst[p + 1] = clampByte(g * (1 - gradeNorm) + multG * gradeNorm);
      dst[p + 2] = clampByte(b * (1 - gradeNorm) + multB * gradeNorm);
    }
  }

  // Helper to plot a crisp pixel only on or cleanly above the sprite's isometric column silhouette
  const canDrawParticle = (px: number, py: number, airMargin = 8): boolean => {
    if (px < 0 || px >= width || py < 0 || py >= height) return false;
    if (maxY[px] < 0) return false;
    return py >= minY[px] - airMargin && py <= maxY[px];
  };

  const plotPx = (
    px: number,
    py: number,
    r: number,
    g: number,
    b: number,
    alphaBlend = 1,
    writeEmission = false,
  ) => {
    const ix = Math.round(px);
    const iy = Math.round(py);
    if (!canDrawParticle(ix, iy)) return;
    const p = (iy * width + ix) * 4;
    if (alphaBlend >= 0.99 || dst[p + 3] < 128) {
      dst[p] = r;
      dst[p + 1] = g;
      dst[p + 2] = b;
      dst[p + 3] = 255;
    } else {
      dst[p] = clampByte(dst[p] * (1 - alphaBlend) + r * alphaBlend);
      dst[p + 1] = clampByte(dst[p + 1] * (1 - alphaBlend) + g * alphaBlend);
      dst[p + 2] = clampByte(dst[p + 2] * (1 - alphaBlend) + b * alphaBlend);
      dst[p + 3] = 255;
    }
    if (writeEmission) {
      em[p] = r;
      em[p + 1] = g;
      em[p + 2] = b;
      em[p + 3] = 255;
    }
    weatherPixelCount++;
  };

  // =========================================================================
  // PASS C: SEAMLESS LOOPING ISOMETRIC WEATHER PARTICLES & PUDDLE RIPPLES
  // =========================================================================
  if (weather.weatherType !== 'none' && intNorm > 0.01) {
    const slant = weather.windSlant; // -1, 0, +1
    const scaleFactor = Math.max(1, (width * height) / (64 * 64));

    if (weather.weatherType === 'rain' || weather.weatherType === 'acid_rain') {
      const isAcid = weather.weatherType === 'acid_rain';
      const dropCount = Math.max(6, Math.round(20 * intNorm * Math.sqrt(scaleFactor)));
      const streakLen = width >= 128 ? 5 : 3;

      for (let i = 0; i < dropCount; i++) {
        const seedX = hash2u(i, 13, 501);
        const seedPhase = hash2u(i, 29, 501);
        const speedMult = hash2u(i, 47, 501) > 0.5 ? 2 : 1; // integer cycles per loop!
        const t = (phase01 * speedMult + seedPhase) % 1;

        const baseX = Math.floor(seedX * width);
        const py = Math.floor(t * height);
        const px = ((baseX + Math.round(t * height * 0.35 * slant)) % width + width) % width;

        for (let s = 0; s < streakLen; s++) {
          const sx = px - Math.round(s * 0.5 * slant);
          const sy = py - s;
          if (isAcid) {
            const head = s === 0;
            plotPx(
              sx,
              sy,
              head ? 210 : 124,
              head ? 255 : 228,
              head ? 110 : 72,
              head ? 0.95 : 0.65,
              true,
            );
          } else {
            const head = s === 0;
            plotPx(
              sx,
              sy,
              head ? 212 : 148,
              head ? 238 : 204,
              head ? 255 : 244,
              head ? 0.85 : 0.48,
              false,
            );
          }
        }
      }

      // 2:1 Isometric Expanding Puddle Splash Ripples on Upward Surfaces!
      if (weather.puddleRipples) {
        const rippleCount = Math.max(3, Math.round(9 * intNorm * Math.sqrt(scaleFactor)));
        for (let i = 0; i < rippleCount; i++) {
          const rxCenter = Math.floor(hash2u(i, 61, 809) * width);
          const ryCenter = Math.floor(hash2u(i, 73, 809) * height);
          const cIdx = ryCenter * width + rxCenter;
          if (!topSurfaceMask[cIdx]) continue;

          const t = (phase01 + hash2u(i, 89, 809)) % 1;
          if (t > 0.72) continue; // brief pause between splashes

          const stage = Math.floor((t / 0.72) * 3); // 0 = center drop, 1 = small oval, 2 = wider 2:1 ring
          const ringR = isAcid ? 186 : 210;
          const ringG = isAcid ? 252 : 242;
          const ringB = isAcid ? 96 : 255;

          if (stage === 0) {
            plotPx(rxCenter, ryCenter, ringR, ringG, ringB, 0.95, isAcid);
          } else {
            const radX = stage === 1 ? 2 : 4;
            const radY = stage === 1 ? 1 : 2;
            const alpha = stage === 1 ? 0.8 : 0.48;
            for (let dy = -radY; dy <= radY; dy++) {
              for (let dx = -radX; dx <= radX; dx++) {
                const dist = Math.abs(dx) / radX + Math.abs(dy) / radY;
                if (dist >= 0.75 && dist <= 1.15) {
                  const tx = rxCenter + dx;
                  const ty = ryCenter + dy;
                  if (tx >= 0 && tx < width && ty >= 0 && ty < height && topSurfaceMask[ty * width + tx]) {
                    plotPx(tx, ty, ringR, ringG, ringB, alpha, isAcid);
                  }
                }
              }
            }
          }
        }
      }
    } else if (weather.weatherType === 'snow') {
      const flakeCount = Math.max(8, Math.round(28 * intNorm * Math.sqrt(scaleFactor)));
      for (let i = 0; i < flakeCount; i++) {
        const seedX = hash2u(i, 17, 613);
        const seedPhase = hash2u(i, 31, 613);
        const isLarge = hash2u(i, 59, 613) > 0.74;
        const t = (phase01 + seedPhase) % 1;

        const sway = Math.round(Math.sin((t + seedX) * Math.PI * 2) * 2);
        const drift = Math.round(t * width * 0.25 * slant);
        const px = ((Math.floor(seedX * width) + sway + drift) % width + width) % width;
        const py = Math.floor(t * height);

        plotPx(px, py, 242, 249, 255, 0.95, false);
        if (isLarge) {
          plotPx(px + 1, py, 206, 226, 245, 0.75, false);
        }
      }
    } else if (weather.weatherType === 'sandstorm') {
      const streakCount = Math.max(8, Math.round(24 * intNorm * Math.sqrt(scaleFactor)));
      const dir = slant === 0 ? -1 : slant;
      const len = width >= 128 ? 9 : 5;
      for (let i = 0; i < streakCount; i++) {
        const seedY = hash2u(i, 23, 733);
        const seedPhase = hash2u(i, 41, 733);
        const speedMult = hash2u(i, 67, 733) > 0.45 ? 2 : 1;
        const t = (phase01 * speedMult + seedPhase) % 1;

        const px = ((Math.floor(t * width * dir) + Math.floor(seedY * width)) % width + width) % width;
        const py = ((Math.floor(seedY * height) + Math.round(t * height * 0.25)) % height + height) % height;

        for (let s = 0; s < len; s++) {
          const sx = px - s * dir;
          const sy = py - Math.round(s * 0.5);
          const bright = s < 2;
          plotPx(
            sx,
            sy,
            bright ? 250 : 216,
            bright ? 214 : 162,
            bright ? 132 : 84,
            bright ? 0.72 : 0.38,
            false,
          );
        }
      }
    } else if (weather.weatherType === 'ash_embers') {
      const count = Math.max(8, Math.round(22 * intNorm * Math.sqrt(scaleFactor)));
      for (let i = 0; i < count; i++) {
        const seedX = hash2u(i, 19, 919);
        const seedPhase = hash2u(i, 37, 919);
        const isEmber = hash2u(i, 53, 919) > 0.36;
        const t = (phase01 + seedPhase) % 1;

        const sway = Math.round(Math.sin((t + seedX * 2) * Math.PI * 2) * 2);
        const drift = Math.round(t * width * 0.3 * slant);
        const px = ((Math.floor(seedX * width) + sway + drift) % width + width) % width;
        // Embers float upward, grey ash drifts downward
        const py = isEmber
          ? Math.floor((1 - t) * height)
          : Math.floor(t * height);

        if (isEmber) {
          const hot = Math.sin(t * Math.PI * 4 + i) > 0;
          plotPx(px, py, 255, hot ? 212 : 124, hot ? 76 : 32, 1, true);
        } else {
          plotPx(px, py, 148, 144, 152, 0.75, false);
        }
      }
    }
  }

  // Construct concise active layer tag for Debug Inspector
  const tags: string[] = [];
  const weatherLabels: Record<WeatherType, string> = {
    none: '',
    rain: 'Rain',
    snow: 'Snow',
    acid_rain: 'Acid',
    sandstorm: 'Sand',
    ash_embers: 'Embers',
  };
  const seasonLabels: Record<SurfaceSeason, string> = {
    default: '',
    wet_puddles: 'Wet',
    snow_cap: 'SnowCap',
    autumn: 'Autumn',
    scorched: 'Scorched',
    plague_blight: 'Blight',
  };
  if (weather.weatherType !== 'none') tags.push(weatherLabels[weather.weatherType]);
  else if (weather.season !== 'default') tags.push(seasonLabels[weather.season]);
  else if (weather.timeOfDay !== 'daylight') tags.push('Grade');

  return {
    weatherPixelCount,
    wetSpecularBoost,
    matteOverrideMask,
    activeLabel: tags[0] ?? null,
  };
}

/**
 * Adjusts the generated RGB Specular map so wet rain puddles gleam like glossy water
 * while powdery snow caps stay soft matte under Godot 4 PointLight2D!
 */
export function applyWeatherSpecularAdjustments(
  specularImageData: ImageData,
  wetSpecularBoost: Uint8Array,
  matteOverrideMask: Uint8Array,
): void {
  const sData = specularImageData.data;
  const count = wetSpecularBoost.length;

  for (let i = 0; i < count; i++) {
    const p = i * 4;
    if (sData[p + 3] < 128) continue;

    if (matteOverrideMask[i]) {
      // Powdery snow: low soft dull specular
      sData[p] = Math.min(sData[p], 28);
      sData[p + 1] = Math.min(sData[p + 1], 32);
      sData[p + 2] = Math.min(sData[p + 2], 40);
    } else if (wetSpecularBoost[i]) {
      // Wet puddle / soaked asphalt: crisp glossy dielectric specular boost
      sData[p] = Math.max(sData[p], 195);
      sData[p + 1] = Math.max(sData[p + 1], 210);
      sData[p + 2] = Math.max(sData[p + 2], 235);
    }
  }
}
