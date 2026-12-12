import type {
  ParticleSystemConfig,
  RenderedParticleFrame,
  SheetSource,
  SliceConfig,
  TileAnimationConfig,
} from '../types/studio';
import { renderAllTileFrames } from './waterAnimator';

export interface GodotTileMetadataEntry {
  id: string;
  label: string;
  grid_col: number;
  grid_row: number;
  atlas_row: number;
  atlas_y: number;
  cell_width: number;
  cell_height: number;
  frame_count: number;
  fps: number;
  frame_duration_sec: number;
  loop_duration_sec: number;
  motion_category: string;
  motion_mode: string;
  strip_width: number;
  strip_height: number;
  masked_water_pixels: number;
  foam_pixels: number;
  mechanical_gizmos?: {
    rotors: Array<{
      name: string;
      plane: string;
      center: [number, number];
      inner_hub_radius: number;
      outer_radius: number;
      direction: 'cw' | 'ccw';
      symmetry_cycles: number;
    }>;
    treads: Array<{
      name: string;
      vertex_count: number;
      track_width: number;
      direction: 'forward' | 'reverse';
      step_pixels_per_loop: number;
      full_loop: boolean;
    }>;
  };
  terrain_peering?: {
    terrain_set_name: string;
    biome_a: string;
    biome_b: string;
    corner_mask: number;
    top_corner: number;
    right_corner: number;
    bottom_corner: number;
    left_corner: number;
  };
  godot4_tileset_hints: {
    animation_columns: number;
    animation_separation: [number, number];
    animation_speed: number;
    tile_size: [number, number];
  };
}

export interface GodotExportMetadata {
  format: 'godot4_isotile_water_atlas';
  generator: 'IsoTide Studio';
  exported_at: string;
  source_name: string;
  source_mode: string;
  atlas_dimensions: {
    width: number;
    height: number;
    cell_width: number;
    cell_height: number;
    max_columns: number;
    rows: number;
  };
  tiles: GodotTileMetadataEntry[];
}

function createPixelCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
  return canvas;
}

export type ExportMapChannel = 'albedo' | 'normal' | 'specular' | 'emission';

/**
 * Renders a single tile as a horizontal strip PNG canvas: [cell_width * frame_count] x cell_height.
 * Supports 'albedo', 'normal' (_normal.png), 'specular' (_specular.png), and 'emission' (_emission.png) channels.
 */
export function buildTileHorizontalStripCanvas(
  tile: TileAnimationConfig,
  channel: ExportMapChannel = 'albedo',
): HTMLCanvasElement {
  const frames = renderAllTileFrames(tile);
  const stripWidth = tile.width * tile.frameCount;
  const stripHeight = tile.height;
  const canvas = createPixelCanvas(stripWidth, stripHeight);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  frames.forEach((frame, idx) => {
    const img =
      channel === 'normal'
        ? frame.normalImageData
        : channel === 'specular'
          ? frame.specularImageData
          : channel === 'emission'
            ? frame.emissionImageData
            : frame.imageData;
    ctx.putImageData(img, idx * tile.width, 0);
  });

  return canvas;
}

/**
 * Renders all enabled tiles into a single packed batch atlas canvas where each row is one tile's animation frames.
 * Supports 'albedo', 'normal' (_normal.png), and 'emission' (_emission.png) channels.
 */
export function buildBatchAtlasCanvas(
  tiles: TileAnimationConfig[],
  channel: ExportMapChannel = 'albedo',
): {
  canvas: HTMLCanvasElement;
  includedTiles: TileAnimationConfig[];
  maxFrames: number;
  cellWidth: number;
  cellHeight: number;
} {
  const includedTiles = tiles.filter((t) => t.enabled);
  const effectiveTiles = includedTiles.length > 0 ? includedTiles : tiles.slice(0, 1);

  const cellWidth = Math.max(...effectiveTiles.map((t) => t.width));
  const cellHeight = Math.max(...effectiveTiles.map((t) => t.height));
  const maxFrames = Math.max(...effectiveTiles.map((t) => t.frameCount));

  const atlasWidth = cellWidth * maxFrames;
  const atlasHeight = cellHeight * effectiveTiles.length;
  const canvas = createPixelCanvas(atlasWidth, atlasHeight);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  effectiveTiles.forEach((tile, rowIdx) => {
    const frames = renderAllTileFrames(tile);
    const yOff = rowIdx * cellHeight;
    frames.forEach((frame, fIdx) => {
      const img =
        channel === 'normal'
          ? frame.normalImageData
          : channel === 'specular'
            ? frame.specularImageData
            : channel === 'emission'
              ? frame.emissionImageData
              : frame.imageData;
      ctx.putImageData(img, fIdx * cellWidth, yOff);
    });
  });

  return {
    canvas,
    includedTiles: effectiveTiles,
    maxFrames,
    cellWidth,
    cellHeight,
  };
}

/**
 * Generates Godot 4 sidecar JSON metadata for automated TileSetAtlasSource / AnimatedSprite2D import scripts.
 */
export function buildGodotMetadataJson(
  source: SheetSource,
  sliceConfig: SliceConfig,
  tiles: TileAnimationConfig[],
): GodotExportMetadata {
  const includedTiles = tiles.filter((t) => t.enabled);
  const effectiveTiles = includedTiles.length > 0 ? includedTiles : tiles.slice(0, 1);

  const cellWidth = Math.max(...effectiveTiles.map((t) => t.width));
  const cellHeight = Math.max(...effectiveTiles.map((t) => t.height));
  const maxFrames = Math.max(...effectiveTiles.map((t) => t.frameCount));

  const entries: GodotTileMetadataEntry[] = effectiveTiles.map((tile, atlasRow) => {
    let waterPx = 0;
    let foamPx = 0;
    for (let i = 0; i < tile.waterMask.length; i++) {
      if (tile.waterMask[i]) waterPx++;
      if (tile.foamMask[i]) foamPx++;
    }
    const frameDur = Number((1 / Math.max(1, tile.fps)).toFixed(4));
    const loopDur = Number((tile.frameCount / Math.max(1, tile.fps)).toFixed(4));

    const activeLayerNames: string[] = [];
    if (tile.waterLayerEnabled) activeLayerNames.push('water');
    if (tile.mechanicalLayerEnabled) activeLayerNames.push('mechanical');
    if (tile.wind.enabled) activeLayerNames.push('wind');
    if (tile.smokeEmitters.some((s) => s.enabled)) activeLayerNames.push('smoke');
    if (tile.emissive.enabled) activeLayerNames.push('emissive');
    if (tile.weather?.enabled) {
      activeLayerNames.push(
        tile.weather.weatherType !== 'none'
          ? `weather_${tile.weather.weatherType}`
          : `season_${tile.weather.season}`,
      );
    }

    return {
      id: tile.id,
      label: tile.label,
      grid_col: tile.col,
      grid_row: tile.row,
      atlas_row: atlasRow,
      atlas_y: atlasRow * cellHeight,
      cell_width: tile.width,
      cell_height: tile.height,
      frame_count: tile.frameCount,
      fps: tile.fps,
      frame_duration_sec: frameDur,
      loop_duration_sec: loopDur,
      motion_category: activeLayerNames.join('+') || tile.motionCategory,
      motion_mode: tile.waterLayerEnabled ? tile.motionMode : 'mechanical_fx',
      strip_width: tile.width * tile.frameCount,
      strip_height: tile.height,
      masked_water_pixels: waterPx,
      foam_pixels: foamPx,
      ...(tile.mechanicalLayerEnabled
        ? {
            mechanical_gizmos: {
              rotors: tile.rotors
                .filter((r) => r.enabled)
                .map((r) => ({
                  name: r.name,
                  plane: r.planePreset,
                  center: [r.cx, r.cy] as [number, number],
                  inner_hub_radius: r.innerHubRadius,
                  outer_radius: r.outerRadius,
                  direction: (r.direction === 1 ? 'cw' : 'ccw') as 'cw' | 'ccw',
                  symmetry_cycles: r.symmetryCycles,
                })),
              treads: tile.treads
                .filter((t) => t.enabled)
                .map((t) => ({
                  name: t.name,
                  vertex_count: t.points.length,
                  track_width: t.trackWidth,
                  direction: (t.direction === 1 ? 'forward' : 'reverse') as
                    | 'forward'
                    | 'reverse',
                  step_pixels_per_loop: t.stepPixelsPerLoop,
                  full_loop: t.fullLoopMode,
                })),
            },
          }
        : {}),
      ...(tile.terrainPeering
        ? {
            terrain_peering: {
              terrain_set_name: tile.terrainPeering.terrainSetName,
              biome_a: tile.terrainPeering.biomeAName,
              biome_b: tile.terrainPeering.biomeBName,
              corner_mask: tile.terrainPeering.cornerMask,
              top_corner: (tile.terrainPeering.cornerMask & 1) !== 0 ? 0 : 1,
              right_corner: (tile.terrainPeering.cornerMask & 2) !== 0 ? 0 : 1,
              bottom_corner: (tile.terrainPeering.cornerMask & 4) !== 0 ? 0 : 1,
              left_corner: (tile.terrainPeering.cornerMask & 8) !== 0 ? 0 : 1,
            },
          }
        : {}),
      godot4_tileset_hints: {
        animation_columns: tile.frameCount,
        animation_separation: [0, 0],
        animation_speed: tile.fps,
        tile_size: [tile.width, tile.height],
      },
    };
  });

  return {
    format: 'godot4_isotile_water_atlas',
    generator: 'IsoTide Studio',
    exported_at: new Date().toISOString(),
    source_name: source.name,
    source_mode: sliceConfig.mode,
    atlas_dimensions: {
      width: cellWidth * maxFrames,
      height: cellHeight * effectiveTiles.length,
      cell_width: cellWidth,
      cell_height: cellHeight,
      max_columns: maxFrames,
      rows: effectiveTiles.length,
    },
    tiles: entries,
  };
}

/**
 * Generates a ready-to-drop Godot 4 SpriteFrames `.tres` resource for AnimatedSprite2D.
 * Optionally wires a CanvasTexture pairing Albedo + Normal Map + Specular Map & Shininess!
 */
export function buildGodotSpriteFramesTres(
  tile: TileAnimationConfig,
  stripFilename: string,
  includeNormalMap = false,
): string {
  const animName =
    tile.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'default';
  const normalFilename = stripFilename.replace(/\.png$/i, '_normal.png');
  const specularFilename = stripFilename.replace(/\.png$/i, '_specular.png');
  const shininess = Number((tile.normalMap.specularShininess ?? 0.45).toFixed(2));

  const lines: string[] = [];
  const loadSteps = tile.frameCount + (includeNormalMap ? 5 : 2);
  lines.push(`[gd_resource type="SpriteFrames" load_steps=${loadSteps} format=3]`);
  lines.push('');
  lines.push(`[ext_resource type="Texture2D" path="res://tiles/${stripFilename}" id="1_albedo"]`);
  if (includeNormalMap) {
    lines.push(`[ext_resource type="Texture2D" path="res://tiles/${normalFilename}" id="2_normal"]`);
    lines.push(
      `[ext_resource type="Texture2D" path="res://tiles/${specularFilename}" id="3_specular"]`,
    );
    lines.push('');
    lines.push('[sub_resource type="CanvasTexture" id="CanvasTexture_pbr"]');
    lines.push('diffuse_texture = ExtResource("1_albedo")');
    lines.push('normal_texture = ExtResource("2_normal")');
    lines.push('specular_texture = ExtResource("3_specular")');
    lines.push(`specular_shininess = ${shininess}`);
    lines.push('texture_filter = 1');
  }
  lines.push('');

  const atlasRef = includeNormalMap
    ? 'SubResource("CanvasTexture_pbr")'
    : 'ExtResource("1_albedo")';

  for (let f = 0; f < tile.frameCount; f++) {
    lines.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_f${f}"]`);
    lines.push(`atlas = ${atlasRef}`);
    lines.push(`region = Rect2(${f * tile.width}, 0, ${tile.width}, ${tile.height})`);
    lines.push('');
  }

  lines.push('[resource]');
  lines.push('animations = [{');
  lines.push('"frames": [');
  for (let f = 0; f < tile.frameCount; f++) {
    const comma = f < tile.frameCount - 1 ? ',' : '';
    lines.push('{');
    lines.push('"duration": 1.0,');
    lines.push(`"texture": SubResource("AtlasTexture_f${f}")`);
    lines.push(`}${comma}`);
  }
  lines.push('],');
  lines.push('"loop": true,');
  lines.push(`"name": &"${animName}",`);
  lines.push(`"speed": ${tile.fps.toFixed(1)}`);
  lines.push('}]');

  return lines.join('\n');
}

/**
 * Generates a ready-to-drop Godot 4 TileSet `.tres` resource configured for 2:1 Isometric TileMapLayer
 * with every tile's animated columns, frame count, frame durations, and optional CanvasTexture Normal + Specular maps.
 */
export function buildGodotTileSetTres(
  atlasFilename: string,
  tiles: TileAnimationConfig[],
  cellWidth: number,
  cellHeight: number,
  includeNormalMap = false,
): string {
  const includedTiles = tiles.filter((t) => t.enabled);
  const effectiveTiles = includedTiles.length > 0 ? includedTiles : tiles.slice(0, 1);
  const normalFilename = atlasFilename.replace(/\.png$/i, '_normal.png');
  const specularFilename = atlasFilename.replace(/\.png$/i, '_specular.png');
  const avgShininess = Number(
    (
      effectiveTiles.reduce((sum, t) => sum + (t.normalMap.specularShininess ?? 0.45), 0) /
      Math.max(1, effectiveTiles.length)
    ).toFixed(2),
  );

  // Standard 2:1 isometric tile_size for TileMapLayer (width = cellWidth, height = cellWidth / 2)
  const isoTileW = cellWidth;
  const isoTileH = Math.max(16, Math.round(cellWidth / 2));

  const lines: string[] = [];
  const loadSteps = includeNormalMap ? 5 : 3;
  lines.push(`[gd_resource type="TileSet" load_steps=${loadSteps} format=3]`);
  lines.push('');
  lines.push(`[ext_resource type="Texture2D" path="res://tiles/${atlasFilename}" id="1_atlas"]`);
  if (includeNormalMap) {
    lines.push(
      `[ext_resource type="Texture2D" path="res://tiles/${normalFilename}" id="2_atlas_normal"]`,
    );
    lines.push(
      `[ext_resource type="Texture2D" path="res://tiles/${specularFilename}" id="3_atlas_specular"]`,
    );
    lines.push('');
    lines.push('[sub_resource type="CanvasTexture" id="CanvasTexture_atlas"]');
    lines.push('diffuse_texture = ExtResource("1_atlas")');
    lines.push('normal_texture = ExtResource("2_atlas_normal")');
    lines.push('specular_texture = ExtResource("3_atlas_specular")');
    lines.push(`specular_shininess = ${avgShininess}`);
    lines.push('texture_filter = 1');
  }
  lines.push('');
  lines.push('[sub_resource type="TileSetAtlasSource" id="TileSetAtlasSource_isotide"]');
  lines.push(
    `texture = ${includeNormalMap ? 'SubResource("CanvasTexture_atlas")' : 'ExtResource("1_atlas")'}`,
  );
  lines.push(`texture_region_size = Vector2i(${cellWidth}, ${cellHeight})`);

  const firstPeering = effectiveTiles.find((t) => t.terrainPeering)?.terrainPeering;

  effectiveTiles.forEach((tile, rowIdx) => {
    const dur = Number((1 / Math.max(1, tile.fps)).toFixed(4));
    lines.push(`0:${rowIdx}/animation_columns = ${tile.frameCount}`);
    lines.push(`0:${rowIdx}/animation_speed = 1.0`);
    lines.push(`0:${rowIdx}/animation_frames_count = ${tile.frameCount}`);
    for (let f = 0; f < tile.frameCount; f++) {
      lines.push(`0:${rowIdx}/animation_frame_${f}/duration = ${dur}`);
    }
    lines.push(`0:${rowIdx}/0 = 0`);
    if (tile.terrainPeering) {
      const m = tile.terrainPeering.cornerMask;
      const centerTerrain = m === 15 ? 0 : m === 0 ? 1 : -1;
      lines.push(`0:${rowIdx}/0/terrain_set = 0`);
      if (centerTerrain !== -1) {
        lines.push(`0:${rowIdx}/0/terrain = ${centerTerrain}`);
      }
      lines.push(`0:${rowIdx}/0/terrains_peering_bit/top_corner = ${(m & 1) !== 0 ? 0 : 1}`);
      lines.push(`0:${rowIdx}/0/terrains_peering_bit/right_corner = ${(m & 2) !== 0 ? 0 : 1}`);
      lines.push(`0:${rowIdx}/0/terrains_peering_bit/bottom_corner = ${(m & 4) !== 0 ? 0 : 1}`);
      lines.push(`0:${rowIdx}/0/terrains_peering_bit/left_corner = ${(m & 8) !== 0 ? 0 : 1}`);
    }
  });

  lines.push('');
  lines.push('[resource]');
  lines.push('tile_shape = 1');
  lines.push('tile_layout = 0');
  lines.push(`tile_size = Vector2i(${isoTileW}, ${isoTileH})`);
  if (firstPeering) {
    lines.push('terrain_sets/0/mode = 1');
    lines.push(`terrain_sets/0/terrain_0/name = "${firstPeering.biomeAName}"`);
    lines.push('terrain_sets/0/terrain_0/color = Color(0.22, 0.74, 0.45, 1)');
    lines.push(`terrain_sets/0/terrain_1/name = "${firstPeering.biomeBName}"`);
    lines.push('terrain_sets/0/terrain_1/color = Color(0.18, 0.52, 0.88, 1)');
  }
  lines.push('sources/0 = SubResource("TileSetAtlasSource_isotide")');

  return lines.join('\n');
}

/**
 * Generates a standalone Godot 4 TileSet `.tres` for a static 4×4 (16-tile) Dual-Biome Wang Auto-Tile Sheet
 * with Isometric Match-Corners (terrain_sets/0/mode = 1) and all 16 tiles' peering bits pre-baked.
 */
export function buildGodotAutoTileTerrainTres(
  sheetFilename: string,
  biomeAName: string,
  biomeBName: string,
  cellSize: number,
): string {
  const isoTileW = cellSize;
  const isoTileH = Math.max(16, Math.round(cellSize / 2));

  const lines: string[] = [];
  lines.push('[gd_resource type="TileSet" load_steps=3 format=3]');
  lines.push('');
  lines.push(`[ext_resource type="Texture2D" path="res://tiles/${sheetFilename}" id="1_autotile"]`);
  lines.push('');
  lines.push('[sub_resource type="TileSetAtlasSource" id="TileSetAtlasSource_autotile"]');
  lines.push('texture = ExtResource("1_autotile")');
  lines.push(`texture_region_size = Vector2i(${cellSize}, ${cellSize})`);

  for (let mask = 0; mask < 16; mask++) {
    const col = mask % 4;
    const row = Math.floor(mask / 4);
    const centerTerrain = mask === 15 ? 0 : mask === 0 ? 1 : -1;
    lines.push(`${col}:${row}/0 = 0`);
    lines.push(`${col}:${row}/0/terrain_set = 0`);
    if (centerTerrain !== -1) {
      lines.push(`${col}:${row}/0/terrain = ${centerTerrain}`);
    }
    lines.push(`${col}:${row}/0/terrains_peering_bit/top_corner = ${(mask & 1) !== 0 ? 0 : 1}`);
    lines.push(`${col}:${row}/0/terrains_peering_bit/right_corner = ${(mask & 2) !== 0 ? 0 : 1}`);
    lines.push(`${col}:${row}/0/terrains_peering_bit/bottom_corner = ${(mask & 4) !== 0 ? 0 : 1}`);
    lines.push(`${col}:${row}/0/terrains_peering_bit/left_corner = ${(mask & 8) !== 0 ? 0 : 1}`);
  }

  lines.push('');
  lines.push('[resource]');
  lines.push('tile_shape = 1');
  lines.push('tile_layout = 0');
  lines.push(`tile_size = Vector2i(${isoTileW}, ${isoTileH})`);
  lines.push('terrain_sets/0/mode = 1');
  lines.push(`terrain_sets/0/terrain_0/name = "${biomeAName}"`);
  lines.push('terrain_sets/0/terrain_0/color = Color(0.22, 0.74, 0.45, 1)');
  lines.push(`terrain_sets/0/terrain_1/name = "${biomeBName}"`);
  lines.push('terrain_sets/0/terrain_1/color = Color(0.18, 0.52, 0.88, 1)');
  lines.push('sources/0 = SubResource("TileSetAtlasSource_autotile")');

  return lines.join('\n');
}

export function triggerCanvasPngDownload(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

export function triggerJsonDownload(data: object, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function triggerTextDownload(content: string, filename: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildGodotImportScriptSnippet(baseName: string): string {
  return `@tool
extends EditorScript
# Run in Godot 4 Script Editor (File -> Run) to wire Albedo + Normal + Specular maps from IsoTide Studio

const ATLAS_ALBEDO := "res://tiles/${baseName}_godot4_atlas.png"
const ATLAS_NORMAL := "res://tiles/${baseName}_godot4_atlas_normal.png"
const ATLAS_SPECULAR := "res://tiles/${baseName}_godot4_atlas_specular.png"
const METADATA_JSON := "res://tiles/${baseName}_godot4.json"

func _run() -> void:
\tvar meta: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(METADATA_JSON))
\tvar tex := CanvasTexture.new()
\ttex.diffuse_texture = load(ATLAS_ALBEDO)
\tif ResourceLoader.exists(ATLAS_NORMAL):
\t\ttex.normal_texture = load(ATLAS_NORMAL)
\tif ResourceLoader.exists(ATLAS_SPECULAR):
\t\ttex.specular_texture = load(ATLAS_SPECULAR)
\t\ttex.specular_shininess = 0.45
\ttex.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST

\tvar atlas := TileSetAtlasSource.new()
\tatlas.texture = tex
\tvar dims: Dictionary = meta["atlas_dimensions"]
\tatlas.texture_region_size = Vector2i(int(dims["cell_width"]), int(dims["cell_height"]))

\tfor entry in meta["tiles"]:
\t\tvar coords := Vector2i(0, int(entry["atlas_row"]))
\t\tatlas.create_tile(coords)
\t\tatlas.set_tile_animation_columns(coords, int(entry["frame_count"]))
\t\tatlas.set_tile_animation_frames_count(coords, int(entry["frame_count"]))
\t\tvar dur := float(entry["frame_duration_sec"])
\t\tfor f in range(int(entry["frame_count"])):
\t\t\tatlas.set_tile_animation_frame_duration(coords, f, dur)

\tprint("Configured %d animated isometric tiles with CanvasTexture Normal + Specular maps." % meta["tiles"].size())`;
}

/**
 * Generates a production-ready Godot 4 `canvas_item` `.gdshader` for runtime
 * Day/Night color grading (emissive-preserving!), wetness darkening, Bayer-dithered snow cap,
 * and pixel-snapped Weather overlays (Rain, Snow, Acid Rain, Embers).
 */
export function buildGodotWeatherLightingShader(tile: TileAnimationConfig): string {
  const wx = tile.weather;
  const wetDefault =
    wx?.enabled && wx.season === 'wet_puddles' ? (wx.surfaceCoverage / 100).toFixed(2) : '0.00';
  const snowDefault =
    wx?.enabled && wx.season === 'snow_cap' ? (wx.surfaceCoverage / 100).toFixed(2) : '0.00';
  const gradeDefault =
    wx?.enabled && wx.timeOfDay !== 'daylight' ? (wx.gradeStrength / 100).toFixed(2) : '0.00';
  const weatherModeInt =
    !wx?.enabled || wx.weatherType === 'none'
      ? 0
      : wx.weatherType === 'rain'
        ? 1
        : wx.weatherType === 'snow'
          ? 2
          : wx.weatherType === 'acid_rain'
            ? 3
            : 4;

  const shadowCol =
    wx?.timeOfDay === 'golden_hour'
      ? 'vec4(0.31, 0.18, 0.34, 1.0)'
      : wx?.timeOfDay === 'dusk'
        ? 'vec4(0.15, 0.13, 0.31, 1.0)'
        : wx?.timeOfDay === 'toxic_storm'
          ? 'vec4(0.07, 0.16, 0.13, 1.0)'
          : wx?.timeOfDay === 'blood_moon'
            ? 'vec4(0.18, 0.05, 0.09, 1.0)'
            : 'vec4(0.06, 0.11, 0.26, 1.0)';

  const highCol =
    wx?.timeOfDay === 'golden_hour'
      ? 'vec4(1.00, 0.78, 0.46, 1.0)'
      : wx?.timeOfDay === 'dusk'
        ? 'vec4(0.78, 0.48, 0.66, 1.0)'
        : wx?.timeOfDay === 'toxic_storm'
          ? 'vec4(0.58, 0.88, 0.53, 1.0)'
          : wx?.timeOfDay === 'blood_moon'
            ? 'vec4(0.88, 0.36, 0.29, 1.0)'
            : 'vec4(0.46, 0.64, 0.88, 1.0)';

  return `shader_type canvas_item;
// IsoTide Studio — Godot 4 Pixel-Snapped Weather, Seasons & Emissive-Safe Day/Night Shader
// Attach to any TileMapLayer, Sprite2D, or AnimatedSprite2D using IsoTide CanvasTextures.

uniform sampler2D emission_texture : filter_nearest, hint_default_black;
uniform float emission_boost : hint_range(0.0, 4.0) = 1.85;

group_uniforms Surface_Weather;
uniform float wetness : hint_range(0.0, 1.0) = ${wetDefault};
uniform float snow_amount : hint_range(0.0, 1.0) = ${snowDefault};
uniform int weather_mode : hint_range(0, 4) = ${weatherModeInt}; // 0=Off, 1=Rain, 2=Snow, 3=Acid, 4=Embers
uniform float weather_density : hint_range(0.0, 1.0) = ${((wx?.intensity ?? 70) / 100).toFixed(2)};
uniform float weather_speed : hint_range(0.2, 4.0) = 1.4;

group_uniforms Time_Of_Day_Grading;
uniform float grade_strength : hint_range(0.0, 1.0) = ${gradeDefault};
uniform vec4 shadow_tint : source_color = ${shadowCol};
uniform vec4 highlight_tint : source_color = ${highCol};
uniform float night_brightness : hint_range(0.2, 1.4) = ${wx?.timeOfDay === 'moonlit_night' ? '0.52' : '0.82'};

float hash21(vec2 p) {
\tp = fract(p * vec2(123.34, 456.21));
\tp += dot(p, p + 45.32);
\treturn fract(p.x * p.y);
}

float bayer4(vec2 px) {
\tint x = int(mod(px.x, 4.0));
\tint y = int(mod(px.y, 4.0));
\tint idx = y * 4 + x;
\tconst float m[16] = float[16](
\t\t0.0, 8.0, 2.0, 10.0,
\t\t12.0, 4.0, 14.0, 6.0,
\t\t3.0, 11.0, 1.0, 9.0,
\t\t15.0, 7.0, 13.0, 5.0
\t);
\treturn m[idx] / 16.0;
}

void fragment() {
\tvec4 tex = texture(TEXTURE, UV);
\tif (tex.a < 0.05) {
\t\tdiscard;
\t}

\tvec2 tex_size = vec2(textureSize(TEXTURE, 0));
\tvec2 px = floor(UV * tex_size);
\tvec4 em = texture(emission_texture, UV);
\tfloat is_emissive = step(0.1, em.a * max(em.r, max(em.g, em.b)));
\tvec3 col = tex.rgb;
\tfloat lum = dot(col, vec3(0.299, 0.587, 0.114));

\t// 1. Physical Wetness Darkening
\tif (wetness > 0.01 && is_emissive < 0.5) {
\t\tcol *= mix(1.0, 0.78, wetness);
\t\tcol.b += wetness * 0.04;
\t}

\t// 2. Pixel-Snapped Bayer Snow Accumulation on Upper Surfaces
\tif (snow_amount > 0.01 && is_emissive < 0.5) {
\t\tfloat above_alpha = texture(TEXTURE, UV - vec2(0.0, 1.0 / tex_size.y)).a;
\t\tfloat top_edge = 1.0 - step(0.5, above_alpha);
\t\tfloat snow_score = snow_amount * 1.1 + top_edge * 0.4 + (lum - 0.35) * 0.3;
\t\tif (snow_score > 0.55 + bayer4(px) * 0.35) {
\t\t\tcol = lum > 0.5 ? vec3(0.94, 0.97, 1.0) : vec3(0.76, 0.84, 0.93);
\t\t}
\t}

\t// 3. Emissive-Preserving Time-of-Day Color Grading
\tif (grade_strength > 0.01 && is_emissive < 0.5) {
\t\tvec3 tint = mix(shadow_tint.rgb, highlight_tint.rgb, clamp(lum, 0.0, 1.0));
\t\tvec3 graded = (col * tint * 1.15 + shadow_tint.rgb * 0.12) * night_brightness;
\t\tcol = mix(col, graded, grade_strength);
\t}

\t// 4. Pixel-Snapped Looping Weather Overlay (Rain / Snow / Acid / Embers)
\tif (weather_mode > 0 && weather_density > 0.01) {
\t\tfloat t = floor(TIME * 12.0 * weather_speed);
\t\tif (weather_mode == 1 || weather_mode == 3) {
\t\t\t// Slanted pixel rain or glowing acid rain
\t\t\tvec2 p = vec2(px.x + floor(px.y * 0.5) + t, px.y - t * 3.0);
\t\t\tfloat h = hash21(vec2(floor(p.x / 2.0), floor(p.y / 6.0)));
\t\t\tif (h > 1.0 - weather_density * 0.09 && mod(p.x, 2.0) < 1.0) {
\t\t\t\tvec3 drop_col = weather_mode == 3 ? vec3(0.72, 1.0, 0.35) * 1.4 : vec3(0.78, 0.92, 1.0);
\t\t\t\tcol = mix(col, drop_col, 0.75);
\t\t\t}
\t\t} else if (weather_mode == 2) {
\t\t\t// Drifting pixel snowflakes
\t\t\tvec2 p = vec2(px.x + floor(sin(TIME * 2.0 + px.y * 0.1) * 2.0), px.y - t);
\t\t\tfloat h = hash21(floor(p / 3.0));
\t\t\tif (h > 1.0 - weather_density * 0.08 && mod(p.x, 3.0) < 1.0 && mod(p.y, 3.0) < 1.0) {
\t\t\t\tcol = vec3(0.95, 0.98, 1.0);
\t\t\t}
\t\t} else if (weather_mode == 4) {
\t\t\t// Rising glowing embers
\t\t\tvec2 p = vec2(px.x - t * 0.5, px.y + t);
\t\t\tfloat h = hash21(floor(p / 4.0));
\t\t\tif (h > 1.0 - weather_density * 0.06 && mod(p.x, 4.0) < 1.0 && mod(p.y, 4.0) < 1.0) {
\t\t\t\tcol = vec3(1.0, 0.65, 0.2) * 1.8;
\t\t\t}
\t\t}
\t}

\t// 5. Re-inject HDR Emissive pixels (triggers Godot 4 WorldEnvironment Glow!)
\tcol += em.rgb * em.a * emission_boost;

\tCOLOR = vec4(col, tex.a);
}
`;
}

/**
 * Generates a ready-to-drop Godot 4 `.tscn` Scene Prefab for a 3D Depth-Split Particle VFX:
 *  - `BackLayer` (AnimatedSprite2D, z_index = -1) -> renders behind parent object/character
 *  - `FrontLayer` (AnimatedSprite2D, z_index = +1) -> renders in front of parent object/character
 *  - `ParticleLight2D` (PointLight2D with procedural GradientTexture2D radial falloff + height Z)
 *    so nearby tiles' Normal Maps & Specular Maps dynamically light up in Godot 4!
 */
export function buildGodotParticleSceneTscn(
  sys: ParticleSystemConfig,
  sampleFrame: RenderedParticleFrame,
  baseSlug: string,
): string {
  const size = sys.canvasSize;
  const fc = sys.frameCount;
  const hasLight = sys.layers.some((l) => l.enabled && l.emitsLight);
  const hasFlicker = sys.layers.some((l) => l.enabled && l.emitsLight && l.lightFlicker);
  const nodeName =
    sys.name
      .replace(/[^a-zA-Z0-9]+/g, '')
      .replace(/^[0-9]+/, '') || 'IsoVfx';

  const offsetX = Math.round(size / 2 - sys.anchorX);
  const offsetY = Math.round(size / 2 - sys.anchorY);

  const extCount = hasLight && hasFlicker ? 3 : 2;
  const subCount = fc * 2 + 2 + (hasLight ? 2 : 0);
  const loadSteps = extCount + subCount + 1;

  const lines: string[] = [];
  lines.push(`[gd_scene load_steps=${loadSteps} format=3]`);
  lines.push('');
  lines.push(`[ext_resource type="Texture2D" path="res://vfx/${baseSlug}_back.png" id="1_back"]`);
  lines.push(`[ext_resource type="Texture2D" path="res://vfx/${baseSlug}_front.png" id="2_front"]`);
  if (hasLight && hasFlicker) {
    lines.push(`[ext_resource type="Script" path="res://vfx/${baseSlug}_light.gd" id="3_script"]`);
  }
  lines.push('');

  // AtlasTexture frames for BackLayer
  for (let f = 0; f < fc; f++) {
    lines.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_b${f}"]`);
    lines.push('atlas = ExtResource("1_back")');
    lines.push(`region = Rect2(${f * size}, 0, ${size}, ${size})`);
    lines.push('');
  }

  lines.push('[sub_resource type="SpriteFrames" id="SpriteFrames_back"]');
  lines.push('animations = [{');
  lines.push('"frames": [');
  for (let f = 0; f < fc; f++) {
    lines.push(`{"duration": 1.0, "texture": SubResource("AtlasTexture_b${f}")}${f < fc - 1 ? ',' : ''}`);
  }
  lines.push('],');
  lines.push('"loop": true,');
  lines.push('"name": &"play",');
  lines.push(`"speed": ${sys.fps.toFixed(1)}`);
  lines.push('}]');
  lines.push('');

  // AtlasTexture frames for FrontLayer
  for (let f = 0; f < fc; f++) {
    lines.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_f${f}"]`);
    lines.push('atlas = ExtResource("2_front")');
    lines.push(`region = Rect2(${f * size}, 0, ${size}, ${size})`);
    lines.push('');
  }

  lines.push('[sub_resource type="SpriteFrames" id="SpriteFrames_front"]');
  lines.push('animations = [{');
  lines.push('"frames": [');
  for (let f = 0; f < fc; f++) {
    lines.push(`{"duration": 1.0, "texture": SubResource("AtlasTexture_f${f}")}${f < fc - 1 ? ',' : ''}`);
  }
  lines.push('],');
  lines.push('"loop": true,');
  lines.push('"name": &"play",');
  lines.push(`"speed": ${sys.fps.toFixed(1)}`);
  lines.push('}]');
  lines.push('');

  if (hasLight) {
    lines.push('[sub_resource type="Gradient" id="Gradient_light"]');
    lines.push('colors = PackedColorArray(1, 1, 1, 1, 1, 1, 1, 0.35, 0, 0, 0, 0)');
    lines.push('offsets = PackedFloat32Array(0, 0.45, 1)');
    lines.push('');
    lines.push('[sub_resource type="GradientTexture2D" id="GradientTexture2D_light"]');
    lines.push('gradient = SubResource("Gradient_light")');
    lines.push('width = 256');
    lines.push('height = 256');
    lines.push('fill = 1');
    lines.push('fill_from = Vector2(0.5, 0.5)');
    lines.push('fill_to = Vector2(0.5, 0)');
    lines.push('');
  }

  lines.push(`[node name="${nodeName}" type="Node2D"]`);
  lines.push('');
  lines.push('[node name="BackLayer" type="AnimatedSprite2D" parent="."]');
  lines.push('z_index = -1');
  lines.push('texture_filter = 1');
  lines.push('sprite_frames = SubResource("SpriteFrames_back")');
  lines.push('animation = &"play"');
  lines.push('autoplay = "play"');
  if (offsetX !== 0 || offsetY !== 0) {
    lines.push(`offset = Vector2(${offsetX}, ${offsetY})`);
  }
  lines.push('');
  lines.push('[node name="FrontLayer" type="AnimatedSprite2D" parent="."]');
  lines.push('z_index = 1');
  lines.push('texture_filter = 1');
  lines.push('sprite_frames = SubResource("SpriteFrames_front")');
  lines.push('animation = &"play"');
  lines.push('autoplay = "play"');
  if (offsetX !== 0 || offsetY !== 0) {
    lines.push(`offset = Vector2(${offsetX}, ${offsetY})`);
  }

  if (hasLight) {
    const lr = (sampleFrame.light.rgb[0] / 255).toFixed(3);
    const lg = (sampleFrame.light.rgb[1] / 255).toFixed(3);
    const lb = (sampleFrame.light.rgb[2] / 255).toFixed(3);
    const energy = Math.max(0.3, sampleFrame.light.intensity).toFixed(2);
    const scale = Math.max(0.5, (sampleFrame.light.radius * 2) / 256).toFixed(2);
    const lightOffY = Math.round(sampleFrame.light.y - sys.anchorY);

    lines.push('');
    lines.push('[node name="ParticleLight2D" type="PointLight2D" parent="."]');
    if (lightOffY !== 0) {
      lines.push(`position = Vector2(0, ${lightOffY})`);
    }
    lines.push(`color = Color(${lr}, ${lg}, ${lb}, 1)`);
    lines.push(`energy = ${energy}`);
    lines.push(`height = ${Math.round(sampleFrame.light.z)}.0`);
    lines.push('texture = SubResource("GradientTexture2D_light")');
    lines.push(`texture_scale = ${scale}`);
    if (hasFlicker) {
      lines.push('script = ExtResource("3_script")');
    }
  }

  return lines.join('\n');
}

/**
 * Generates an optional lightweight Godot 4 GDScript to pulse/flicker the particle's PointLight2D
 * so nearby Normal Maps and Specular Maps shimmer dynamically in sync with the VFX loop!
 */
export function buildGodotParticleLightScript(
  sys: ParticleSystemConfig,
  sampleFrame: RenderedParticleFrame,
): string {
  const baseEnergy = Math.max(0.3, sampleFrame.light.intensity).toFixed(2);
  const flicker = sys.layers.some((l) => l.enabled && l.emitsLight && l.lightFlicker);
  const loopHz = (sys.fps / Math.max(1, sys.frameCount)).toFixed(2);

  return `extends PointLight2D
# Auto-generated by IsoTide Studio — syncs PointLight2D shimmer with ${sys.name}

@export var base_energy: float = ${baseEnergy}
@export var pulse_amount: float = ${flicker ? '0.24' : '0.08'}
@export var loop_hz: float = ${loopHz}

var _t: float = 0.0

func _process(delta: float) -> void:
\t_t += delta * loop_hz * TAU
\tenergy = base_energy * (1.0 + sin(_t) * pulse_amount + cos(_t * 2.3) * (pulse_amount * 0.45))
`;
}
