import type { BiomeTransitionStyle, MaterialId } from '../types/studio';

export interface BiomeSheetDefinition {
  id: string;
  name: string;
  shortName: string;
  url: string;
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  padding: number;
  /** Number of valid non-empty cells in row-major order */
  tileCount: number;
  /** Default tile index to select when this biome is chosen */
  defaultTileIndex: number;
  /** Y coordinate (in native cell px) of the isometric diamond bottom tip, used to align biomes */
  diamondTopY: number;
  diamondBottomY: number;
  /** Hint flags for smart transition styling & animation handoff */
  isWater: boolean;
  isFoliage: boolean;
  isElevated: boolean;
  isUrban: boolean;
  isToxic: boolean;
  defaultMaterial: MaterialId;
  tileLabels: string[];
}

export const BUILTIN_BIOME_SHEETS: BiomeSheetDefinition[] = [
  {
    id: 'dense_forest',
    name: 'Dense Forest',
    shortName: 'Forest',
    url: '/assets/aistudio/dense_forest_completely_filled_with_tall_trees__3__55b80b64.png',
    cols: 4,
    rows: 4,
    cellWidth: 64,
    cellHeight: 64,
    padding: 1,
    tileCount: 16,
    defaultTileIndex: 2,
    diamondTopY: 12,
    diamondBottomY: 44,
    isWater: false,
    isFoliage: true,
    isElevated: false,
    isUrban: false,
    isToxic: false,
    defaultMaterial: 0,
    tileLabels: [
      'Pine Grove',
      'Oak Canopy',
      'Lush Canopy',
      'Ancient Woods',
      'Deep Pines',
      'Mixed Thicket',
      'Broadleaf Woods',
      'Dense Brush',
      'Mossy Canopy',
      'Old Growth',
      'Forest Glade',
      'Tall Timber',
      'Fern Woods',
      'High Pines',
      'Emerald Woods',
      'Wild Thicket',
    ],
  },
  {
    id: 'grasslands',
    name: 'Grasslands',
    shortName: 'Grasslands',
    url: '/assets/aistudio/grasslands__2__5b34f7c4.png',
    cols: 4,
    rows: 2,
    cellWidth: 128,
    cellHeight: 128,
    padding: 1,
    tileCount: 6,
    defaultTileIndex: 0,
    diamondTopY: 24,
    diamondBottomY: 88,
    isWater: false,
    isFoliage: false,
    isElevated: false,
    isUrban: false,
    isToxic: false,
    defaultMaterial: 0,
    tileLabels: [
      'Flat Meadow',
      'Dirt Path',
      'Tall Grass & Bushes',
      'Wildflowers',
      'Fern Meadow',
      'Grassy Knoll',
    ],
  },
  {
    id: 'plaguelands',
    name: 'Plaguelands',
    shortName: 'Plaguelands',
    url: '/assets/aistudio/plaguelands_1_toxic_grass_2_toxic_hills_3_de__3__87c4dcef.png',
    cols: 4,
    rows: 3,
    cellWidth: 128,
    cellHeight: 128,
    padding: 1,
    tileCount: 10,
    defaultTileIndex: 2,
    diamondTopY: 29,
    diamondBottomY: 93,
    isWater: false,
    isFoliage: false,
    isElevated: false,
    isUrban: false,
    isToxic: true,
    defaultMaterial: 0,
    tileLabels: [
      'Blighted Dirt',
      'Dead Stumps',
      'Toxic Grass',
      'Spore Brush',
      'Blighted Peaks',
      'Toxic Crater',
      'Bleached Flats',
      'Acid Pools',
      'Dead Forest',
      'Corrupted Path',
    ],
  },
  {
    id: 'dark_ocean',
    name: 'Dark Ocean Water',
    shortName: 'Dark Ocean',
    url: '/assets/aistudio/dark_ocean_water__1__de4a6feb.png',
    cols: 4,
    rows: 3,
    cellWidth: 128,
    cellHeight: 128,
    padding: 1,
    tileCount: 9,
    defaultTileIndex: 0,
    diamondTopY: 24,
    diamondBottomY: 88,
    isWater: true,
    isFoliage: false,
    isElevated: false,
    isUrban: false,
    isToxic: false,
    defaultMaterial: 1,
    tileLabels: [
      'Deep Swell',
      'Whitecap Ripples',
      'Calm Abyss',
      'Choppy Tide',
      'Dark Whirlpool',
      'Current Drift',
      'Storm Surge',
      'Abyssal Flow',
      'Moonlit Waves',
    ],
  },
  {
    id: 'sahara_desert',
    name: 'Sahara Desert',
    shortName: 'Desert',
    url: '/assets/aistudio/saharah_desert__2__478165a4.png',
    cols: 4,
    rows: 3,
    cellWidth: 128,
    cellHeight: 128,
    padding: 1,
    tileCount: 9,
    defaultTileIndex: 1,
    diamondTopY: 24,
    diamondBottomY: 88,
    isWater: false,
    isFoliage: false,
    isElevated: false,
    isUrban: false,
    isToxic: false,
    defaultMaterial: 0,
    tileLabels: [
      'Smooth Sand',
      'Wind Ripples',
      'Dry Bones & Rocks',
      'Pebbled Sand',
      'Dune Ridges',
      'Shallow Basin',
      'Rocky Dunes',
      'High Dune',
      'Sunbaked Flat',
    ],
  },
  {
    id: 'mountain_cliffs',
    name: 'Mountain Cliffs & Waterfall',
    shortName: 'Mountains',
    url: '/assets/aistudio/mountainous_cliffs_1_high_rocky_mountains_2_moun__1__8c8eec77.png',
    cols: 4,
    rows: 2,
    cellWidth: 128,
    cellHeight: 128,
    padding: 1,
    tileCount: 6,
    defaultTileIndex: 3,
    diamondTopY: 22,
    diamondBottomY: 86,
    isWater: false,
    isFoliage: false,
    isElevated: true,
    isUrban: false,
    isToxic: false,
    defaultMaterial: 0,
    tileLabels: [
      'Snowy Peaks',
      'Alpine Lake',
      'Mountain River',
      'Cliff Waterfall',
      'Mountain Bunker',
      'Rocky Cliffside',
    ],
  },
  {
    id: 'wet_asphalt',
    name: 'Wet Asphalt & Concrete',
    shortName: 'Asphalt',
    url: '/assets/aistudio/wet_asphalt_1_asphalt_2_water_puddles_on_asphalt__2__cd412f94.png',
    cols: 4,
    rows: 2,
    cellWidth: 128,
    cellHeight: 128,
    padding: 1,
    tileCount: 6,
    defaultTileIndex: 1,
    diamondTopY: 0,
    diamondBottomY: 64,
    isWater: false,
    isFoliage: false,
    isElevated: false,
    isUrban: true,
    isToxic: false,
    defaultMaterial: 0,
    tileLabels: [
      'Wet Road',
      'Puddled Asphalt',
      'Cracked Pavement',
      'Concrete Slab',
      'Concrete Steps L',
      'Concrete Steps R',
    ],
  },
];

export interface QuickBiomePairing {
  id: string;
  label: string;
  biomeAId: string;
  tileAIdx: number;
  biomeBId: string;
  tileBIdx: number;
  style: BiomeTransitionStyle;
  seamWidth: number;
  noiseRoughness: number;
}

export const QUICK_BIOME_PAIRINGS: QuickBiomePairing[] = [
  {
    id: 'forest_grass',
    label: 'Forest → Grasslands',
    biomeAId: 'dense_forest',
    tileAIdx: 2,
    biomeBId: 'grasslands',
    tileBIdx: 0,
    style: 'canopy_feather',
    seamWidth: 18,
    noiseRoughness: 68,
  },
  {
    id: 'forest_plague',
    label: 'Forest → Plaguelands',
    biomeAId: 'dense_forest',
    tileAIdx: 0,
    biomeBId: 'plaguelands',
    tileBIdx: 2,
    style: 'canopy_feather',
    seamWidth: 22,
    noiseRoughness: 74,
  },
  {
    id: 'forest_ocean',
    label: 'Forest → Dark Ocean',
    biomeAId: 'dense_forest',
    tileAIdx: 2,
    biomeBId: 'dark_ocean',
    tileBIdx: 0,
    style: 'shoreline_foam',
    seamWidth: 16,
    noiseRoughness: 62,
  },
  {
    id: 'grass_desert',
    label: 'Grasslands → Desert',
    biomeAId: 'grasslands',
    tileAIdx: 0,
    biomeBId: 'sahara_desert',
    tileBIdx: 1,
    style: 'organic_dither',
    seamWidth: 26,
    noiseRoughness: 70,
  },
  {
    id: 'waterfall_ocean',
    label: 'Waterfall → Ocean',
    biomeAId: 'mountain_cliffs',
    tileAIdx: 3,
    biomeBId: 'dark_ocean',
    tileBIdx: 1,
    style: 'cliff_waterfall',
    seamWidth: 18,
    noiseRoughness: 58,
  },
  {
    id: 'asphalt_grass',
    label: 'Wet Asphalt → Grass',
    biomeAId: 'wet_asphalt',
    tileAIdx: 1,
    biomeBId: 'grasslands',
    tileBIdx: 0,
    style: 'cracked_curb',
    seamWidth: 14,
    noiseRoughness: 46,
  },
  {
    id: 'plague_acid_grass',
    label: 'Plague Acid → Grass',
    biomeAId: 'plaguelands',
    tileAIdx: 7,
    biomeBId: 'grasslands',
    tileBIdx: 0,
    style: 'organic_dither',
    seamWidth: 24,
    noiseRoughness: 78,
  },
  {
    id: 'desert_ocean',
    label: 'Desert → Dark Ocean',
    biomeAId: 'sahara_desert',
    tileAIdx: 0,
    biomeBId: 'dark_ocean',
    tileBIdx: 0,
    style: 'shoreline_foam',
    seamWidth: 18,
    noiseRoughness: 60,
  },
];

export interface LoadedBiomeSheet {
  def: BiomeSheetDefinition;
  cells: ImageData[];
}

const sheetCache = new Map<string, Promise<LoadedBiomeSheet>>();

/**
 * Loads an image from a URL and slices all valid cells using exact padding & nearest-neighbor extraction.
 */
export function loadBiomeSheet(def: BiomeSheetDefinition): Promise<LoadedBiomeSheet> {
  const cached = sheetCache.get(def.id);
  if (cached) return cached;

  const promise = new Promise<LoadedBiomeSheet>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = img.naturalWidth;
      fullCanvas.height = img.naturalHeight;
      const ctx = fullCanvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not acquire 2D canvas context'));
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);

      const cells: ImageData[] = [];
      let count = 0;
      for (let r = 0; r < def.rows; r++) {
        for (let c = 0; c < def.cols; c++) {
          if (count >= def.tileCount) break;
          const sx = c * (def.cellWidth + def.padding);
          const sy = r * (def.cellHeight + def.padding);
          const cw = Math.min(def.cellWidth, img.naturalWidth - sx);
          const ch = Math.min(def.cellHeight, img.naturalHeight - sy);
          if (cw <= 0 || ch <= 0) continue;
          const cell = ctx.getImageData(sx, sy, cw, ch);
          cells.push(cell);
          count++;
        }
      }
      resolve({ def, cells });
    };
    img.onerror = () => reject(new Error(`Failed to load biome sheet: ${def.url}`));
    img.src = def.url;
  });

  sheetCache.set(def.id, promise);
  return promise;
}
