import type { PaletteLockConfig } from '../types/studio';

export interface NamedPalette {
  id: string;
  name: string;
  colors: string[];
}

export const BUILTIN_PALETTES: NamedPalette[] = [
  {
    id: 'sweetie16',
    name: 'Sweetie 16',
    colors: [
      '#1a1c2c', '#5d275d', '#b13e53', '#ef7d57',
      '#ffcd75', '#a7f070', '#38b764', '#257179',
      '#29366f', '#3b5dc9', '#41a6f6', '#73eff7',
      '#f4f4f4', '#94b0c2', '#566c86', '#333c57',
    ],
  },
  {
    id: 'pico8',
    name: 'PICO-8 (16)',
    colors: [
      '#000000', '#1d2b53', '#7e2553', '#008751',
      '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8',
      '#ff004d', '#ffa300', '#ffec27', '#00e436',
      '#29adff', '#83769c', '#ff77a8', '#ffccaa',
    ],
  },
  {
    id: 'endesga32',
    name: 'Endesga 32',
    colors: [
      '#be4a2f', '#d77643', '#ead4aa', '#e4a672',
      '#b86f50', '#733e39', '#3e2731', '#a22633',
      '#e43b44', '#f77622', '#feae34', '#fee761',
      '#63c74d', '#3e8948', '#265c42', '#193c3e',
      '#124e89', '#0099db', '#2ce8f5', '#ffffff',
      '#c0cbdc', '#8b9bb4', '#5a6988', '#3a4466',
      '#262b44', '#181425', '#ff0044', '#68386c',
      '#b55088', '#f6757a', '#e8b796', '#c28569',
    ],
  },
  {
    id: 'gameboy4',
    name: 'Pocket DM-4',
    colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
  },
];

export type RgbTuple = [number, number, number];

export function parseHexColor(hex: string): RgbTuple | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function parseHexPaletteString(input: string): RgbTuple[] {
  const tokens = input.match(/#?[0-9a-fA-F]{6}/g) ?? [];
  const out: RgbTuple[] = [];
  const seen = new Set<string>();
  for (const tok of tokens) {
    const rgb = parseHexColor(tok);
    if (!rgb) continue;
    const key = `${rgb[0]},${rgb[1]},${rgb[2]}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(rgb);
    }
  }
  return out;
}

/**
 * Extracts every unique opaque RGB color present in the source tile sprite.
 */
export function extractSourcePalette(sourceImageData: ImageData): RgbTuple[] {
  const { data } = sourceImageData;
  const seen = new Set<number>();
  const colors: RgbTuple[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    if (!seen.has(key)) {
      seen.add(key);
      colors.push([data[i], data[i + 1], data[i + 2]]);
      if (colors.length >= 256) break;
    }
  }
  return colors;
}

/**
 * Resolves the active target palette for a tile given its PaletteLockConfig.
 */
export function resolveActivePalette(
  sourceImageData: ImageData,
  config: PaletteLockConfig,
): RgbTuple[] {
  if (config.mode === 'off') return [];
  if (config.mode === 'source_palette') {
    return extractSourcePalette(sourceImageData);
  }
  const customParsed = parseHexPaletteString(config.customHexList);
  if (customParsed.length >= 2) return customParsed;

  const preset =
    BUILTIN_PALETTES.find((p) => p.id === config.presetId) ?? BUILTIN_PALETTES[0];
  return preset.colors
    .map(parseHexColor)
    .filter((c): c is RgbTuple => c !== null);
}

/**
 * Snaps every opaque pixel in `imageData` strictly to the nearest color in `palette`
 * using perceptual weighted RGB distance. Returns the number of palette colors used.
 */
export function quantizeImageDataToPalette(
  imageData: ImageData,
  palette: RgbTuple[],
): number {
  if (palette.length === 0) return 0;
  const data = imageData.data;
  const cache = new Map<number, RgbTuple>();

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = (r << 16) | (g << 8) | b;

    let best = cache.get(key);
    if (!best) {
      let bestDist = Infinity;
      best = palette[0];
      for (let p = 0; p < palette.length; p++) {
        const pr = palette[p][0];
        const pg = palette[p][1];
        const pb = palette[p][2];
        const dr = r - pr;
        const dg = g - pg;
        const db = b - pb;
        // Weighted perceptual RGB distance for crisp pixel-art hue preservation
        const d = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
        if (d < bestDist) {
          bestDist = d;
          best = palette[p];
          if (d === 0) break;
        }
      }
      cache.set(key, best);
    }

    data[i] = best[0];
    data[i + 1] = best[1];
    data[i + 2] = best[2];
  }

  return palette.length;
}
