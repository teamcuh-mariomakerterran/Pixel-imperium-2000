import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BrickWall,
  Clock,
  CloudRain,
  Crosshair,
  Download,
  Eraser,
  Eye,
  Flame,
  Layers,
  Lightbulb,
  Navigation,
  Pause,
  Play,
  Shield,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BuiltinUnitId,
  CompassDir8,
  ParticlePresetCategory,
  PlacedWorldUnit,
  PlacedWorldVfx,
  RenderedParticleFrame,
  RenderedTileFrame,
  TileAnimationConfig,
  WeatherConfig,
  WorldPointLight,
} from '../types/studio';
import { renderAllTileFrames } from '../engine/waterAnimator';
import { renderPointLightPreview } from '../engine/normalMapGenerator';
import { WEATHER_WORLD_PRESETS } from '../engine/weatherAnimator';
import {
  PARTICLE_SYSTEM_PRESETS,
  renderAllParticleFrames,
} from '../engine/particleEngine';
import { computeSunStateFromHour } from '../engine/spriteForgeEngine';
import {
  buildGodotWorldWithOccludersTscn,
  buildOccluderSegments,
  drawIsometricOccluderWallBlock,
  renderRaycastLightsAndFogOverlay,
} from '../engine/raycastLightingEngine';
import {
  BUILTIN_UNIT_PACKS,
  COMPASS_DIRS_8,
  loadBuiltinUnitPack,
} from '../engine/unitLibrary';
import { triggerTextDownload } from '../engine/godotExporter';
import {
  computeReachableCells,
  findTacticalPathAStar,
  generateProceduralTacticalArena,
  gridStepToCompassDir,
  traceTacticalFiringLine,
  type GridCell,
  type TacticalArenaLayoutId,
} from '../engine/tacticalArenaEngine';

interface SceneSandboxViewProps {
  tiles: TileAnimationConfig[];
  selectedTileId: string;
  onSelectTile: (tileId: string) => void;
  onApplyWeatherToAll: (weather: WeatherConfig) => void;
}

type SandboxViewChannel = 'albedo' | 'light2d' | 'normal' | 'specular' | 'emission';
type DirectorToolMode =
  | 'playtest'
  | 'paint_tile'
  | 'drop_vfx'
  | 'wall_occluder'
  | 'place_light'
  | 'place_unit'
  | 'erase';

const ARENA_LAYOUTS: Array<{ id: TacticalArenaLayoutId; label: string }> = [
  { id: 'outpost_crossfire', label: 'Outpost Crossfire' },
  { id: 'reactor_courtyard', label: 'Reactor Courtyard' },
  { id: 'sniper_alley', label: 'Sniper Alley' },
  { id: 'bunker_siege', label: 'Bunker Siege' },
];

const LIGHT_PRESETS: Array<{ name: string; hex: string; rgb: [number, number, number] }> = [
  { name: 'Cyan Reactor', hex: '#38F0FF', rgb: [56, 240, 255] },
  { name: 'Magenta Plasma', hex: '#F43FE6', rgb: [244, 63, 230] },
  { name: 'Torch', hex: '#FFD28E', rgb: [255, 210, 142] },
  { name: 'Amber Lamp', hex: '#FF9E44', rgb: [255, 158, 68] },
  { name: 'Toxic Green', hex: '#4ADE80', rgb: [74, 222, 128] },
];

function buildTacticalOccluderGrid(gridSize: number): boolean[][] {
  const g: boolean[][] = Array.from({ length: gridSize }, () =>
    Array.from({ length: gridSize }, () => false),
  );
  // Pre-seed tactical bunker wall cover so raycast shadows & LOS look dramatic immediately
  const presets: Array<[number, number]> = [
    [1, 3],
    [2, 3],
    [3, 1],
  ];
  for (const [r, c] of presets) {
    if (r < gridSize && c < gridSize) g[r][c] = true;
  }
  return g;
}

const VFX_CATEGORIES: Array<{ id: ParticlePresetCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'arcane', label: 'Arcane' },
  { id: 'nature', label: 'Nature' },
  { id: 'industrial', label: 'Steam/Mech' },
  { id: 'ambient', label: 'Ambient' },
];

function formatSunClock(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const MiniPaletteThumb: React.FC<{ imageData: ImageData }> = ({ imageData }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = imageData.width;
    c.height = imageData.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.putImageData(imageData, 0, 0);
  }, [imageData]);

  return (
    <canvas
      ref={ref}
      className="pixelated block"
      style={{ width: 38, height: 38, objectFit: 'contain' }}
    />
  );
};

function buildAutoSceneGrid(tiles: TileAnimationConfig[], gridSize: number): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: gridSize }, () =>
    Array.from({ length: gridSize }, () => null),
  );
  if (tiles.length === 0) return grid;

  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (tiles.length === 1) {
        grid[r][c] = tiles[0].id;
      } else if (tiles.length <= 4) {
        const idx = (r * 2 + c) % tiles.length;
        grid[r][c] = tiles[idx].id;
      } else {
        const isEdge = r === 0 || c === 0 || r === gridSize - 1 || c === gridSize - 1;
        const idx = isEdge ? 0 : (r * 3 + c * 5) % tiles.length;
        grid[r][c] = tiles[idx].id;
      }
    }
  }
  return grid;
}

export const SceneSandboxView: React.FC<SceneSandboxViewProps> = ({
  tiles,
  selectedTileId,
  onSelectTile,
  onApplyWeatherToAll,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gridSize, setGridSize] = useState<4 | 6 | 8>(6);
  const [toolMode, setToolMode] = useState<DirectorToolMode>('paint_tile');
  const [brushTileId, setBrushTileId] = useState<string | null>(
    selectedTileId || tiles[0]?.id || null,
  );
  const [grid, setGrid] = useState<(string | null)[][]>(() => buildAutoSceneGrid(tiles, 6));

  // Dropped 3D Particle VFX Prefabs on Isometric Cells!
  const [selectedVfxPresetId, setSelectedVfxPresetId] = useState<string>(
    PARTICLE_SYSTEM_PRESETS[0]?.id ?? 'arcane_chrono_vortex',
  );
  const [vfxCategory, setVfxCategory] = useState<ParticlePresetCategory>('all');
  const [vfxScale, setVfxScale] = useState<number>(0.85);
  const [placedVfx, setPlacedVfx] = useState<PlacedWorldVfx[]>(() => {
    const first = PARTICLE_SYSTEM_PRESETS[0];
    if (!first) return [];
    return [
      {
        id: 'vfx_init_center',
        presetId: first.id,
        label: first.label,
        r: 2,
        c: 2,
        scale: 0.85,
      },
    ];
  });

  // Wall Occluders, Multi-Bounce Dynamic Raycast Lights, Fog-of-War & Real Boss_68/Tank_37 Units!
  const [occluderGrid, setOccluderGrid] = useState<boolean[][]>(() =>
    buildTacticalOccluderGrid(6),
  );
  const [lights, setLights] = useState<WorldPointLight[]>([
    {
      id: 'lt_cyan_reactor',
      label: 'Cyan Reactor',
      r: 1,
      c: 1,
      hex: '#38F0FF',
      rgb: [56, 240, 255],
      radiusPx: 145,
      intensity: 1.25,
      flicker: true,
    },
    {
      id: 'lt_magenta_plasma',
      label: 'Magenta Plasma',
      r: 4,
      c: 4,
      hex: '#F43FE6',
      rgb: [244, 63, 230],
      radiusPx: 135,
      intensity: 1.2,
      flicker: true,
    },
  ]);
  const [newLightPresetIdx, setNewLightPresetIdx] = useState<number>(0);
  const [newLightRadius, setNewLightRadius] = useState<number>(140);
  const [newLightIntensity, setNewLightIntensity] = useState<number>(125);
  const [newLightFlicker, setNewLightFlicker] = useState<boolean>(true);

  const [placedUnits, setPlacedUnits] = useState<PlacedWorldUnit[]>([
    { id: 'unit_recon_sniper_1', unitId: 'recon_sniper', dir: 'SE', r: 2, c: 1 },
    { id: 'unit_boss68_1', unitId: 'boss_68', dir: 'SE', r: 2, c: 2 },
    { id: 'unit_tank37_1', unitId: 'tank_37', dir: 'SW', r: 3, c: 4 },
  ]);
  const [brushUnitId, setBrushUnitId] = useState<BuiltinUnitId>('recon_sniper');
  const [brushUnitDir, setBrushUnitDir] = useState<CompassDir8>('SE');
  const [unitSprites, setUnitSprites] = useState<
    Partial<Record<BuiltinUnitId, Partial<Record<CompassDir8, ImageData>>>>
  >({});

  // Raycast Tactical Line-of-Sight Fog-of-War & Multi-Bounce GI controls
  const [fogOfWarEnabled, setFogOfWarEnabled] = useState<boolean>(true);
  const [fogFollowsCursor, setFogFollowsCursor] = useState<boolean>(false);
  const [multiBounceEnabled, setMultiBounceEnabled] = useState<boolean>(true);

  // 24-Hour Day/Night Sun Clock & Dynamic Cast Shadows (Dusk default so raycast lights pop!)
  const [sunCycleEnabled, setSunCycleEnabled] = useState<boolean>(true);
  const [sunHour, setSunHour] = useState<number>(20.5);
  const [autoCycleSun, setAutoCycleSun] = useState<boolean>(false);
  const [castShadowsEnabled, setCastShadowsEnabled] = useState<boolean>(true);

  const [zoom, setZoom] = useState<number>(2);
  const [isoSpanPct, setIsoSpanPct] = useState<number>(88);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [fps, setFps] = useState<number>(10);
  const [tick, setTick] = useState<number>(0);

  // Lighting & channel inspection controls
  const [channel, setChannel] = useState<SandboxViewChannel>('albedo');
  const [ambientPct, setAmbientPct] = useState<number>(22);
  const [lightZ, setLightZ] = useState<number>(28);
  const [lightIntensity, setLightIntensity] = useState<number>(135);
  const [lightColorRgb, setLightColorRgb] = useState<[number, number, number]>([255, 210, 142]);
  const [autoOrbitLight, setAutoOrbitLight] = useState<boolean>(false);
  const [cursorLightPos, setCursorLightPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);
  const isPaintingRef = useRef<boolean>(false);

  // Live Tactical Playtest & Procedural Arena Generator state
  const [selectedPlayUnitId, setSelectedPlayUnitId] = useState<string>('unit_recon_sniper_1');
  const [playtestAction, setPlaytestAction] = useState<'move' | 'fire_los'>('move');
  const [moveRangeTiles, setMoveRangeTiles] = useState<number>(4);
  const [walkingPath, setWalkingPath] = useState<GridCell[]>([]);
  const [arenaLayout, setArenaLayout] = useState<TacticalArenaLayoutId>('outpost_crossfire');
  const [arenaSeed, setArenaSeed] = useState<number>(7);

  const selectedPlayUnit = useMemo(
    () => placedUnits.find((u) => u.id === selectedPlayUnitId) ?? placedUnits[0] ?? null,
    [placedUnits, selectedPlayUnitId],
  );

  // Step-by-step A* movement animation (rotates 8-dir unit sprite & sweeps Fog-of-War live!)
  useEffect(() => {
    if (walkingPath.length === 0 || !selectedPlayUnit) return;
    const timer = window.setTimeout(() => {
      const [nextStep, ...rest] = walkingPath;
      const dr = nextStep.r - selectedPlayUnit.r;
      const dc = nextStep.c - selectedPlayUnit.c;
      const nextDir = dr === 0 && dc === 0 ? selectedPlayUnit.dir : gridStepToCompassDir(dr, dc);
      setPlacedUnits((prev) =>
        prev.map((u) =>
          u.id === selectedPlayUnit.id ? { ...u, r: nextStep.r, c: nextStep.c, dir: nextDir } : u,
        ),
      );
      setWalkingPath(rest);
    }, 170);
    return () => window.clearTimeout(timer);
  }, [walkingPath, selectedPlayUnit]);

  const reachableCells = useMemo(() => {
    if (toolMode !== 'playtest' || !selectedPlayUnit) return new Set<string>();
    return computeReachableCells(
      { r: selectedPlayUnit.r, c: selectedPlayUnit.c },
      moveRangeTiles,
      gridSize,
      occluderGrid,
      placedUnits.map((u) => ({ r: u.r, c: u.c })),
    );
  }, [toolMode, selectedPlayUnit, moveRangeTiles, gridSize, occluderGrid, placedUnits]);

  const hoverAStarPath = useMemo(() => {
    if (toolMode !== 'playtest' || playtestAction !== 'move' || !selectedPlayUnit || !hoverCell) {
      return null;
    }
    return findTacticalPathAStar(
      { r: selectedPlayUnit.r, c: selectedPlayUnit.c },
      hoverCell,
      gridSize,
      occluderGrid,
      placedUnits.map((u) => ({ r: u.r, c: u.c })),
      true,
    );
  }, [toolMode, playtestAction, selectedPlayUnit, hoverCell, gridSize, occluderGrid, placedUnits]);

  const hoverFiringLine = useMemo(() => {
    if (toolMode !== 'playtest' || playtestAction !== 'fire_los' || !selectedPlayUnit || !hoverCell) {
      return null;
    }
    return traceTacticalFiringLine(
      { r: selectedPlayUnit.r, c: selectedPlayUnit.c },
      hoverCell,
      occluderGrid,
    );
  }, [toolMode, playtestAction, selectedPlayUnit, hoverCell, occluderGrid]);

  const handleGenerateArena = (layoutId: TacticalArenaLayoutId, nextSeed?: number) => {
    const useSeed = nextSeed ?? arenaSeed;
    setArenaLayout(layoutId);
    if (nextSeed !== undefined) setArenaSeed(nextSeed);
    const gen = generateProceduralTacticalArena(layoutId, gridSize, useSeed);
    setGrid(buildAutoSceneGrid(tiles, gridSize));
    setOccluderGrid(gen.occluderGrid);
    setLights(gen.lights);
    setPlacedUnits(gen.units);
    setPlacedVfx(gen.vfx);
    setSunHour(gen.sunHour);
    setSunCycleEnabled(true);
    setFogOfWarEnabled(true);
    setSelectedPlayUnitId(gen.units[0]?.id ?? '');
    setWalkingPath([]);
    setToolMode('playtest');
  };

  // Load user's real 8-direction unit sprites once on mount!
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      BUILTIN_UNIT_PACKS.map(async (pack) => {
        const loadedPack = await loadBuiltinUnitPack(pack);
        return { id: pack.id, frames: loadedPack.frames };
      }),
    ).then((loaded) => {
      if (cancelled) return;
      const next: Partial<Record<BuiltinUnitId, Partial<Record<CompassDir8, ImageData>>>> = {};
      for (const item of loaded) {
        next[item.id] = item.frames;
      }
      setUnitSprites(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset grid whenever the loaded tile set or gridSize changes
  const tilesSignature = useMemo(() => tiles.map((t) => t.id).join('|'), [tiles]);
  useEffect(() => {
    setGrid(buildAutoSceneGrid(tiles, gridSize));
    setBrushTileId(tiles[0]?.id ?? null);
    setOccluderGrid((prev) => {
      if (prev.length === gridSize) return prev;
      return buildTacticalOccluderGrid(gridSize);
    });
    setPlacedVfx((prev) => prev.filter((v) => v.r < gridSize && v.c < gridSize));
    setLights((prev) => prev.filter((l) => l.r < gridSize && l.c < gridSize));
    setPlacedUnits((prev) => prev.filter((u) => u.r < gridSize && u.c < gridSize));
  }, [tilesSignature, gridSize]);

  // Pre-render all frames for every tile currently placed in the scene
  const placedTileIds = useMemo(() => {
    const set = new Set<string>();
    grid.forEach((row) =>
      row.forEach((id) => {
        if (id) set.add(id);
      }),
    );
    return set;
  }, [grid]);

  const frameCache = useMemo(() => {
    const map = new Map<string, RenderedTileFrame[]>();
    for (const tile of tiles) {
      if (placedTileIds.has(tile.id)) {
        map.set(tile.id, renderAllTileFrames(tile));
      }
    }
    return map;
  }, [tiles, placedTileIds]);

  // Pre-render 3D Particle VFX frames only for unique placed presetIds!
  const placedVfxPresetIds = useMemo(
    () => Array.from(new Set(placedVfx.map((v) => v.presetId))),
    [placedVfx],
  );

  const vfxFrameCache = useMemo(() => {
    const map = new Map<string, RenderedParticleFrame[]>();
    for (const pid of placedVfxPresetIds) {
      const preset = PARTICLE_SYSTEM_PRESETS.find((p) => p.id === pid);
      if (preset) {
        map.set(pid, renderAllParticleFrames(preset.config));
      }
    }
    return map;
  }, [placedVfxPresetIds]);

  // Synchronized global playback ticker (+ optional smooth 24h sun cycle advance)
  useEffect(() => {
    if (!isPlaying) return;
    const ms = Math.max(30, Math.round(1000 / Math.max(1, fps)));
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 960);
      if (autoCycleSun && sunCycleEnabled) {
        setSunHour((h) => (h + 0.15) % 24);
      }
    }, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, fps, autoCycleSun, sunCycleEnabled]);

  // Tile geometry metrics
  const baseTile = tiles[0];
  const cellW = baseTile?.width ?? 64;
  const cellH = baseTile?.height ?? 64;
  const halfStepX = Math.round((cellW * (isoSpanPct / 100)) / 2);
  const halfStepY = Math.round(halfStepX / 2);

  // Extra vertical headroom so tall 3D Particle VFX plumes never clip at top of map!
  const topHeadroom = 42;
  const mosaicW = halfStepX * 2 * gridSize + cellW + 48;
  const mosaicH = halfStepY * 2 * gridSize + cellH + topHeadroom + 24;
  const originX = Math.floor(mosaicW / 2 - cellW / 2);
  const originY = topHeadroom;

  const sunState = computeSunStateFromHour(sunHour);

  // Render full multi-layer Isometric World (Tiles + 3D Back/Front VFX + Cast Shadows + 24h Sun Clock + PointLight2D)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = mosaicW;
    canvas.height = mosaicH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, mosaicW, mosaicH);

    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = mosaicW;
    albedoCanvas.height = mosaicH;
    const albCtx = albedoCanvas.getContext('2d')!;
    albCtx.imageSmoothingEnabled = false;

    const normalCanvas =
      channel === 'light2d' || channel === 'normal' ? document.createElement('canvas') : null;
    if (normalCanvas) {
      normalCanvas.width = mosaicW;
      normalCanvas.height = mosaicH;
    }
    const normCtx = normalCanvas?.getContext('2d') ?? null;
    if (normCtx) normCtx.imageSmoothingEnabled = false;

    const specularCanvas =
      channel === 'light2d' || channel === 'specular' ? document.createElement('canvas') : null;
    if (specularCanvas) {
      specularCanvas.width = mosaicW;
      specularCanvas.height = mosaicH;
    }
    const specCtx = specularCanvas?.getContext('2d') ?? null;
    if (specCtx) specCtx.imageSmoothingEnabled = false;

    const emissionCanvas =
      channel === 'light2d' || channel === 'emission' || (sunCycleEnabled && channel === 'albedo')
        ? document.createElement('canvas')
        : null;
    if (emissionCanvas) {
      emissionCanvas.width = mosaicW;
      emissionCanvas.height = mosaicH;
    }
    const emCtx = emissionCanvas?.getContext('2d') ?? null;
    if (emCtx) emCtx.imageSmoothingEnabled = false;

    const scratch = document.createElement('canvas');
    scratch.width = cellW;
    scratch.height = cellH;
    const sCtx = scratch.getContext('2d')!;
    sCtx.imageSmoothingEnabled = false;

    const vfxScratch = document.createElement('canvas');
    const vsCtx = vfxScratch.getContext('2d')!;
    vsCtx.imageSmoothingEnabled = false;

    // Index placed VFX by "r,c" for fast lookup during painter's order pass
    const vfxByCell = new Map<string, PlacedWorldVfx[]>();
    for (const v of placedVfx) {
      const key = `${v.r},${v.c}`;
      const arr = vfxByCell.get(key) ?? [];
      arr.push(v);
      vfxByCell.set(key, arr);
    }

    const drawVfxLayer = (
      vfx: PlacedWorldVfx,
      dx: number,
      dy: number,
      layer: 'back' | 'front',
    ) => {
      const vFrames = vfxFrameCache.get(vfx.presetId);
      if (!vFrames || vFrames.length === 0) return;
      const vFrame = vFrames[tick % vFrames.length];
      const srcImg = layer === 'back' ? vFrame.backImageData : vFrame.frontImageData;

      if (vfxScratch.width !== srcImg.width || vfxScratch.height !== srcImg.height) {
        vfxScratch.width = srcImg.width;
        vfxScratch.height = srcImg.height;
      }
      vsCtx.clearRect(0, 0, vfxScratch.width, vfxScratch.height);
      vsCtx.putImageData(srcImg, 0, 0);

      const drawW = Math.round(srcImg.width * vfx.scale);
      const drawH = Math.round(srcImg.height * vfx.scale);
      const anchorCellX = dx + Math.round(cellW * 0.5);
      const anchorCellY = dy + Math.round(cellH * 0.42);
      const vx = Math.round(anchorCellX - drawW * 0.5);
      const vy = Math.round(anchorCellY - drawH * 0.58);

      if (channel === 'albedo' || channel === 'light2d') {
        albCtx.drawImage(vfxScratch, vx, vy, drawW, drawH);
      }

      if (emCtx && layer === 'front') {
        vsCtx.clearRect(0, 0, vfxScratch.width, vfxScratch.height);
        vsCtx.putImageData(vFrame.emissionImageData, 0, 0);
        emCtx.drawImage(vfxScratch, vx, vy, drawW, drawH);
      }
    };

    // Index placed Units by "r,c" for painter's order rendering
    const unitByCell = new Map<string, PlacedWorldUnit>();
    for (const u of placedUnits) {
      unitByCell.set(`${u.r},${u.c}`, u);
    }

    const unitScratch = document.createElement('canvas');
    const usCtx = unitScratch.getContext('2d')!;
    usCtx.imageSmoothingEnabled = false;

    const azRad = (sunState.azimuthDeg * Math.PI) / 180;
    const shadowShiftX = Math.round(Math.sin(azRad) * halfStepX * 0.42 * sunState.stretchFactor);
    const shadowShiftY = Math.round(Math.cos(azRad) * halfStepY * 0.42 * sunState.stretchFactor);

    // Back-to-front isometric painter's order (Tiles -> Back VFX -> Wall Occluders -> Real Boss_68/Tank_37 Units -> Front VFX!)
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        const dx = originX + (c - r) * halfStepX;
        const dy = originY + (c + r) * halfStepY;
        const tileId = grid[r]?.[c];
        const frames = tileId ? frameCache.get(tileId) : undefined;
        const cellVfxList = vfxByCell.get(`${r},${c}`);
        const isWall = Boolean(occluderGrid[r]?.[c]);
        const cellUnit = unitByCell.get(`${r},${c}`);

        if (!frames || frames.length === 0) {
          albCtx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
          albCtx.lineWidth = 1;
          const cx = dx + cellW / 2;
          const cy = dy + Math.round(cellH * 0.36);
          albCtx.beginPath();
          albCtx.moveTo(cx, cy - halfStepY);
          albCtx.lineTo(cx + halfStepX, cy);
          albCtx.lineTo(cx, cy + halfStepY);
          albCtx.lineTo(cx - halfStepX, cy);
          albCtx.closePath();
          albCtx.stroke();
        } else {
          // 1. Optional dynamic 2:1 ground cast shadow offset under the tile driven by 24h Sun Clock!
          if (sunCycleEnabled && castShadowsEnabled && (channel === 'albedo' || channel === 'light2d')) {
            const cx = dx + cellW / 2 + shadowShiftX;
            const cy = dy + Math.round(cellH * 0.44) + shadowShiftY;
            albCtx.fillStyle = `rgba(8, 14, 30, ${(0.24 * sunState.shadowOpacityMul).toFixed(2)})`;
            albCtx.beginPath();
            albCtx.moveTo(cx, cy - Math.round(halfStepY * 0.72));
            albCtx.lineTo(cx + Math.round(halfStepX * 0.72), cy);
            albCtx.lineTo(cx, cy + Math.round(halfStepY * 0.72));
            albCtx.lineTo(cx - Math.round(halfStepX * 0.72), cy);
            albCtx.closePath();
            albCtx.fill();
          }

          // 2. 3D Particle VFX BACK Layer (occluded behind this cell's sprite/tile!)
          if (cellVfxList) {
            cellVfxList.forEach((v) => drawVfxLayer(v, dx, dy, 'back'));
          }

          // 3. Draw Animated Tile Frame
          const frame = frames[tick % frames.length];
          if (scratch.width !== frame.imageData.width || scratch.height !== frame.imageData.height) {
            scratch.width = frame.imageData.width;
            scratch.height = frame.imageData.height;
          }

          if (channel === 'albedo' || channel === 'light2d') {
            sCtx.clearRect(0, 0, scratch.width, scratch.height);
            sCtx.putImageData(frame.imageData, 0, 0);
            albCtx.drawImage(scratch, dx, dy);
          }
          if (normCtx) {
            sCtx.clearRect(0, 0, scratch.width, scratch.height);
            sCtx.putImageData(frame.normalImageData, 0, 0);
            normCtx.drawImage(scratch, dx, dy);
          }
          if (specCtx) {
            sCtx.clearRect(0, 0, scratch.width, scratch.height);
            sCtx.putImageData(frame.specularImageData, 0, 0);
            specCtx.drawImage(scratch, dx, dy);
          }
          if (emCtx) {
            sCtx.clearRect(0, 0, scratch.width, scratch.height);
            sCtx.putImageData(frame.emissionImageData, 0, 0);
            emCtx.drawImage(scratch, dx, dy);
          }
        }

        // 4. Painted Shadow-Casting Isometric Wall Occluder Block!
        if (isWall && (channel === 'albedo' || channel === 'light2d')) {
          drawIsometricOccluderWallBlock(
            albCtx,
            r,
            c,
            originX,
            originY,
            cellW,
            cellH,
            halfStepX,
            halfStepY,
          );
        }

        // 5. Real Boss_68 Mech / Tank_37 Unit Standing Crisply on This Cell!
        if (cellUnit && (channel === 'albedo' || channel === 'light2d')) {
          const spriteImg = unitSprites[cellUnit.unitId]?.[cellUnit.dir];
          if (spriteImg) {
            if (unitScratch.width !== spriteImg.width || unitScratch.height !== spriteImg.height) {
              unitScratch.width = spriteImg.width;
              unitScratch.height = spriteImg.height;
            }
            usCtx.clearRect(0, 0, unitScratch.width, unitScratch.height);
            usCtx.putImageData(spriteImg, 0, 0);

            const maxTargetH = Math.round(cellW * 0.88);
            const scale = maxTargetH / Math.max(1, spriteImg.height);
            const drawW = Math.round(spriteImg.width * scale);
            const drawH = Math.round(spriteImg.height * scale);
            const ux = Math.round(dx + cellW * 0.5 - drawW * 0.5);
            const uy = Math.round(dy + cellH * 0.42 - drawH * 0.72);

            // Subtle tactical contact shadow under unit feet/treads
            albCtx.fillStyle = 'rgba(4, 8, 18, 0.52)';
            albCtx.beginPath();
            albCtx.ellipse(
              dx + cellW * 0.5,
              dy + Math.round(cellH * 0.39),
              Math.round(halfStepX * 0.42),
              Math.round(halfStepY * 0.42),
              0,
              0,
              Math.PI * 2,
            );
            albCtx.fill();

            albCtx.drawImage(unitScratch, ux, uy, drawW, drawH);
          }
        }

        // 6. 3D Particle VFX FRONT Layer (wraps seamlessly in front of tiles/units!)
        if (cellVfxList) {
          if (!frames || frames.length === 0) {
            cellVfxList.forEach((v) => drawVfxLayer(v, dx, dy, 'back'));
          }
          cellVfxList.forEach((v) => drawVfxLayer(v, dx, dy, 'front'));
        }
      }
    }

    if (channel === 'albedo') {
      if (sunCycleEnabled) {
        // Apply 24-hour Day/Night atmospheric color grading while keeping glowing emissives & VFX bright!
        const albImg = albCtx.getImageData(0, 0, mosaicW, mosaicH);
        const emImg = emCtx ? emCtx.getImageData(0, 0, mosaicW, mosaicH) : null;
        const tR = (sunState.ambientRgb[0] / 255) * sunState.ambientBrightness;
        const tG = (sunState.ambientRgb[1] / 255) * sunState.ambientBrightness;
        const tB = (sunState.ambientRgb[2] / 255) * sunState.ambientBrightness;

        for (let i = 0; i < albImg.data.length; i += 4) {
          if (albImg.data[i + 3] < 20) continue;
          const isEmissive = emImg && emImg.data[i + 3] >= 64;
          if (isEmissive) {
            albImg.data[i] = Math.min(255, Math.max(albImg.data[i], emImg.data[i]));
            albImg.data[i + 1] = Math.min(255, Math.max(albImg.data[i + 1], emImg.data[i + 1]));
            albImg.data[i + 2] = Math.min(255, Math.max(albImg.data[i + 2], emImg.data[i + 2]));
          } else {
            albImg.data[i] = Math.round(albImg.data[i] * (0.28 + tR * 0.72));
            albImg.data[i + 1] = Math.round(albImg.data[i + 1] * (0.28 + tG * 0.72));
            albImg.data[i + 2] = Math.round(albImg.data[i + 2] * (0.28 + tB * 0.72));
          }
        }
        ctx.putImageData(albImg, 0, 0);
      } else {
        ctx.drawImage(albedoCanvas, 0, 0);
      }

      // Real-Time 2D Raycast Multi-Bounce Dynamic Lights & Tactical Line-of-Sight Fog-of-War!
      if (lights.length > 0 || fogOfWarEnabled) {
        const segments = buildOccluderSegments(
          occluderGrid,
          mosaicW,
          mosaicH,
          originX,
          originY,
          cellW,
          cellH,
          halfStepX,
          halfStepY,
        );

        let fogOrigin: { x: number; y: number } | null = null;
        if (fogOfWarEnabled) {
          const losUnit = selectedPlayUnit ?? placedUnits[0] ?? null;
          if (fogFollowsCursor && cursorLightPos) {
            fogOrigin = cursorLightPos;
          } else if (losUnit) {
            fogOrigin = {
              x: originX + (losUnit.c - losUnit.r) * halfStepX + cellW * 0.5,
              y: originY + (losUnit.c + losUnit.r) * halfStepY + Math.round(cellH * 0.36),
            };
          } else {
            fogOrigin = { x: mosaicW * 0.5, y: mosaicH * 0.52 };
          }
        }

        renderRaycastLightsAndFogOverlay(
          ctx,
          mosaicW,
          mosaicH,
          segments,
          lights,
          originX,
          originY,
          cellW,
          cellH,
          halfStepX,
          halfStepY,
          tick,
          fogOfWarEnabled,
          fogOrigin,
          Math.max(150, halfStepX * 4.4),
          multiBounceEnabled,
        );
      }
    } else if (channel === 'normal' && normalCanvas) {
      ctx.drawImage(normalCanvas, 0, 0);
    } else if (channel === 'specular' && specularCanvas) {
      ctx.fillStyle = '#05070C';
      ctx.fillRect(0, 0, mosaicW, mosaicH);
      ctx.drawImage(specularCanvas, 0, 0);
    } else if (channel === 'emission' && emissionCanvas) {
      ctx.fillStyle = '#05070C';
      ctx.fillRect(0, 0, mosaicW, mosaicH);
      ctx.drawImage(emissionCanvas, 0, 0);
    } else if (channel === 'light2d' && normCtx && specCtx && emCtx) {
      const orbitAngle = (tick / 16) * Math.PI * 2;
      const lx =
        autoOrbitLight || !cursorLightPos
          ? mosaicW * 0.5 + Math.cos(orbitAngle) * (mosaicW * 0.24)
          : cursorLightPos.x;
      const ly =
        autoOrbitLight || !cursorLightPos
          ? mosaicH * 0.48 + Math.sin(orbitAngle) * (mosaicH * 0.2)
          : cursorLightPos.y;

      const avgShininess =
        tiles.reduce((acc, t) => acc + (t.normalMap.specularShininess ?? 0.45), 0) /
        Math.max(1, tiles.length);

      const lit = renderPointLightPreview(
        albCtx.getImageData(0, 0, mosaicW, mosaicH),
        normCtx.getImageData(0, 0, mosaicW, mosaicH),
        emCtx.getImageData(0, 0, mosaicW, mosaicH),
        lx,
        ly,
        {
          ambient: ambientPct / 100,
          lightZ,
          intensity: lightIntensity / 100,
          radiusScale: 0.72,
          lightColor: lightColorRgb,
          shininess: avgShininess,
        },
        specCtx.getImageData(0, 0, mosaicW, mosaicH),
      );
      ctx.fillStyle = '#04060A';
      ctx.fillRect(0, 0, mosaicW, mosaicH);
      ctx.putImageData(lit, 0, 0);

      ctx.strokeStyle = `rgb(${lightColorRgb[0]},${lightColorRgb[1]},${lightColorRgb[2]})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Tactical Playtest Overlays: Reachable Movement Range, A* Path Preview & LOS Firing Arc!
    if (toolMode === 'playtest' && selectedPlayUnit) {
      const cellCenter = (r: number, c: number) => ({
        x: originX + (c - r) * halfStepX + cellW / 2,
        y: originY + (c + r) * halfStepY + Math.round(cellH * 0.36),
      });

      const strokeDiamond = (
        cx: number,
        cy: number,
        fill: string | null,
        stroke: string,
        scale = 0.88,
      ) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - halfStepY * scale);
        ctx.lineTo(cx + halfStepX * scale, cy);
        ctx.lineTo(cx, cy + halfStepY * scale);
        ctx.lineTo(cx - halfStepX * scale, cy);
        ctx.closePath();
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      };

      // 1. Reachable range diamonds in Move mode
      if (playtestAction === 'move') {
        reachableCells.forEach((rk) => {
          const [rr, cc] = rk.split(',').map(Number);
          const pt = cellCenter(rr, cc);
          strokeDiamond(pt.x, pt.y, 'rgba(56, 189, 248, 0.14)', 'rgba(56, 189, 248, 0.42)', 0.85);
        });
      }

      // 2. Selected unit active selection ring
      const selPt = cellCenter(selectedPlayUnit.r, selectedPlayUnit.c);
      strokeDiamond(selPt.x, selPt.y, 'rgba(52, 211, 153, 0.22)', 'rgba(52, 211, 153, 0.95)', 0.92);

      // 3. Hover A* shortest path trail
      if (playtestAction === 'move' && hoverAStarPath && hoverAStarPath.length > 1) {
        ctx.strokeStyle = '#38F0FF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        hoverAStarPath.forEach((step, idx) => {
          const pt = cellCenter(step.r, step.c);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        hoverAStarPath.slice(1).forEach((step, idx) => {
          const pt = cellCenter(step.r, step.c);
          const isGoal = idx === hoverAStarPath.length - 2;
          strokeDiamond(
            pt.x,
            pt.y,
            isGoal ? 'rgba(56, 240, 255, 0.35)' : 'rgba(56, 240, 255, 0.16)',
            '#38F0FF',
            isGoal ? 0.86 : 0.45,
          );
        });
      }

      // 4. Hover Tactical Firing Line / Overwatch LOS Arc!
      if (playtestAction === 'fire_los' && hoverFiringLine && hoverCell) {
        const startPt = cellCenter(selectedPlayUnit.r, selectedPlayUnit.c);
        const endCell = hoverFiringLine.blockedCell ?? hoverCell;
        const endPt = cellCenter(endCell.r, endCell.c);
        const lineColor = hoverFiringLine.clearShot ? '#34D399' : '#FB7185';

        ctx.save();
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(startPt.x, startPt.y - 6);
        ctx.lineTo(endPt.x, endPt.y - 6);
        ctx.stroke();
        ctx.restore();

        strokeDiamond(
          endPt.x,
          endPt.y,
          hoverFiringLine.clearShot ? 'rgba(52, 211, 153, 0.25)' : 'rgba(251, 113, 133, 0.35)',
          lineColor,
          0.86,
        );
      }
    }

    // Highlight hovered isometric diamond cell
    if (hoverCell) {
      const dx = originX + (hoverCell.c - hoverCell.r) * halfStepX;
      const dy = originY + (hoverCell.c + hoverCell.r) * halfStepY;
      const cx = dx + cellW / 2;
      const cy = dy + Math.round(cellH * 0.36);
      ctx.strokeStyle =
        toolMode === 'erase'
          ? 'rgba(251, 113, 133, 0.92)'
          : toolMode === 'playtest'
            ? 'rgba(56, 240, 255, 0.95)'
            : toolMode === 'drop_vfx'
              ? 'rgba(217, 70, 239, 0.95)'
              : toolMode === 'wall_occluder'
                ? 'rgba(148, 163, 184, 0.95)'
                : toolMode === 'place_light'
                  ? 'rgba(250, 204, 21, 0.95)'
                  : toolMode === 'place_unit'
                    ? 'rgba(52, 211, 153, 0.95)'
                    : 'rgba(56, 189, 248, 0.95)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy - halfStepY);
      ctx.lineTo(cx + halfStepX, cy);
      ctx.lineTo(cx, cy + halfStepY);
      ctx.lineTo(cx - halfStepX, cy);
      ctx.closePath();
      ctx.stroke();
    }
  }, [
    grid,
    occluderGrid,
    lights,
    placedUnits,
    unitSprites,
    fogOfWarEnabled,
    fogFollowsCursor,
    multiBounceEnabled,
    gridSize,
    frameCache,
    vfxFrameCache,
    placedVfx,
    tick,
    mosaicW,
    mosaicH,
    originX,
    originY,
    halfStepX,
    halfStepY,
    cellW,
    cellH,
    channel,
    sunCycleEnabled,
    sunHour,
    sunState,
    castShadowsEnabled,
    ambientPct,
    lightZ,
    lightIntensity,
    lightColorRgb,
    autoOrbitLight,
    cursorLightPos,
    hoverCell,
    toolMode,
    tiles,
    selectedPlayUnit,
    playtestAction,
    reachableCells,
    hoverAStarPath,
    hoverFiringLine,
  ]);

  // Convert pointer position on canvas into isometric grid (r, c)
  const hitTestIsoCell = (
    clientX: number,
    clientY: number,
  ): { r: number; c: number; px: number; py: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * mosaicW;
    const py = ((clientY - rect.top) / rect.height) * mosaicH;

    const relX = px - (originX + cellW / 2);
    const relY = py - (originY + Math.round(cellH * 0.36));

    const cFloat = (relX / halfStepX + relY / halfStepY) * 0.5;
    const rFloat = (relY / halfStepY - relX / halfStepX) * 0.5;
    const c = Math.round(cFloat);
    const r = Math.round(rFloat);

    if (r >= 0 && r < gridSize && c >= 0 && c < gridSize) {
      return { r, c, px, py };
    }
    return null;
  };

  const applyCellAction = (r: number, c: number, rightClick = false, isDrag = false) => {
    if (toolMode === 'playtest' && !rightClick) {
      if (isDrag) return;
      // Clicking another deployed unit selects it immediately
      const clickedUnit = placedUnits.find((u) => u.r === r && u.c === c);
      if (clickedUnit) {
        setSelectedPlayUnitId(clickedUnit.id);
        setWalkingPath([]);
        return;
      }
      if (!selectedPlayUnit) return;
      if (playtestAction === 'move') {
        const path = findTacticalPathAStar(
          { r: selectedPlayUnit.r, c: selectedPlayUnit.c },
          { r, c },
          gridSize,
          occluderGrid,
          placedUnits.map((u) => ({ r: u.r, c: u.c })),
          true,
        );
        if (path && path.length > 1) {
          setWalkingPath(path.slice(1));
        }
      } else {
        // Rotate unit to face the clicked target cell along exact 8-way heading
        const dr = Math.sign(r - selectedPlayUnit.r);
        const dc = Math.sign(c - selectedPlayUnit.c);
        if (dr !== 0 || dc !== 0) {
          const nextDir = gridStepToCompassDir(dr, dc);
          setPlacedUnits((prev) =>
            prev.map((u) => (u.id === selectedPlayUnit.id ? { ...u, dir: nextDir } : u)),
          );
        }
      }
      return;
    }

    if (rightClick || toolMode === 'erase') {
      // Smart layered erase: Unit -> Light -> Wall Occluder -> VFX -> Ground Tile
      if (placedUnits.some((u) => u.r === r && u.c === c)) {
        setPlacedUnits((prev) => prev.filter((u) => !(u.r === r && u.c === c)));
        return;
      }
      if (lights.some((l) => l.r === r && l.c === c)) {
        setLights((prev) => prev.filter((l) => !(l.r === r && l.c === c)));
        return;
      }
      if (occluderGrid[r]?.[c]) {
        setOccluderGrid((prev) =>
          prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? false : v)) : row)),
        );
        return;
      }
      if (placedVfx.some((v) => v.r === r && v.c === c)) {
        setPlacedVfx((prev) => prev.filter((v) => !(v.r === r && v.c === c)));
        return;
      }
      setGrid((prev) =>
        prev.map((row, ri) =>
          ri === r ? row.map((val, ci) => (ci === c ? null : val)) : row,
        ),
      );
      return;
    }

    if (toolMode === 'wall_occluder') {
      setOccluderGrid((prev) =>
        prev.map((row, ri) =>
          ri === r ? row.map((val, ci) => (ci === c ? (isDrag ? true : !val) : val)) : row,
        ),
      );
      return;
    }

    if (toolMode === 'place_light') {
      if (isDrag) return;
      const preset = LIGHT_PRESETS[newLightPresetIdx] ?? LIGHT_PRESETS[0];
      setLights((prev) => [
        ...prev.filter((l) => !(l.r === r && l.c === c)),
        {
          id: `lt_${Date.now()}_${r}_${c}`,
          label: preset.name,
          r,
          c,
          hex: preset.hex,
          rgb: preset.rgb,
          radiusPx: newLightRadius,
          intensity: newLightIntensity / 100,
          flicker: newLightFlicker,
        },
      ]);
      return;
    }

    if (toolMode === 'place_unit') {
      if (isDrag) return;
      setPlacedUnits((prev) => [
        ...prev.filter((u) => !(u.r === r && u.c === c)),
        {
          id: `unit_${Date.now()}_${r}_${c}`,
          unitId: brushUnitId,
          dir: brushUnitDir,
          r,
          c,
        },
      ]);
      return;
    }

    if (toolMode === 'drop_vfx') {
      if (isDrag) return;
      const preset = PARTICLE_SYSTEM_PRESETS.find((p) => p.id === selectedVfxPresetId);
      if (!preset) return;
      setPlacedVfx((prev) => [
        ...prev.filter((v) => !(v.r === r && v.c === c)),
        {
          id: `vfx_${Date.now()}_${r}_${c}`,
          presetId: preset.id,
          label: preset.label,
          r,
          c,
          scale: vfxScale,
        },
      ]);
      return;
    }

    // Paint Tile mode
    setGrid((prev) =>
      prev.map((row, ri) =>
        ri === r ? row.map((val, ci) => (ci === c ? brushTileId : val)) : row,
      ),
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const hit = hitTestIsoCell(e.clientX, e.clientY);
    if (!hit) return;
    isPaintingRef.current = true;
    applyCellAction(hit.r, hit.c, e.button === 2, false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      setCursorLightPos({
        x: ((e.clientX - rect.left) / rect.width) * mosaicW,
        y: ((e.clientY - rect.top) / rect.height) * mosaicH,
      });
    }
    const hit = hitTestIsoCell(e.clientX, e.clientY);
    setHoverCell(hit ? { r: hit.r, c: hit.c } : null);
    if (isPaintingRef.current && hit) {
      applyCellAction(hit.r, hit.c, e.buttons === 2, true);
    }
  };

  const filteredVfxPresets = useMemo(
    () =>
      vfxCategory === 'all'
        ? PARTICLE_SYSTEM_PRESETS
        : PARTICLE_SYSTEM_PRESETS.filter((p) => p.category === vfxCategory),
    [vfxCategory],
  );

  const occluderCount = useMemo(
    () => occluderGrid.reduce((acc, row) => acc + row.filter(Boolean).length, 0),
    [occluderGrid],
  );

  const handleExportWorldTscn = () => {
    const tscn = buildGodotWorldWithOccludersTscn(
      'IsoTideWorldScene',
      grid,
      occluderGrid,
      tiles,
      placedVfx,
      lights,
      placedUnits,
      sunHour,
      halfStepX,
      halfStepY,
    );
    triggerTextDownload(tscn, 'isotide_world_raycast_director.tscn');
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* Left World Director Sidebar */}
      <aside className="w-[310px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-3.5 border-b border-[#1E2738] space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">World Director &amp; Raycast Lighting</h2>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
              Paint tiles, Wall Occluders, multi-bounce PointLight2D emitters, Boss_68/Tank_37 units &amp; live Fog-of-War.
            </p>
          </div>

          {/* Live Tactical Playtest Primary Mode Button */}
          <button
            type="button"
            onClick={() => setToolMode('playtest')}
            className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
              toolMode === 'playtest'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                : 'border-[#27354E] bg-[#0B0F17] text-cyan-300 hover:border-cyan-400/60'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            Live Tactical Playtest (A* &amp; LOS)
          </button>

          {/* 6-Mode Director Tool Switcher */}
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => setToolMode('paint_tile')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                toolMode === 'paint_tile'
                  ? 'border-sky-500 bg-sky-500/20 text-sky-100'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3 h-3" />
              Tiles
            </button>
            <button
              type="button"
              onClick={() => setToolMode('wall_occluder')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                toolMode === 'wall_occluder'
                  ? 'border-slate-300 bg-slate-500/25 text-white'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <BrickWall className="w-3 h-3" />
              Walls
            </button>
            <button
              type="button"
              onClick={() => setToolMode('place_light')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                toolMode === 'place_light'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Lightbulb className="w-3 h-3" />
              Lights
            </button>
            <button
              type="button"
              onClick={() => setToolMode('place_unit')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                toolMode === 'place_unit'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Shield className="w-3 h-3" />
              Units
            </button>
            <button
              type="button"
              onClick={() => setToolMode('drop_vfx')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                toolMode === 'drop_vfx'
                  ? 'border-fuchsia-500 bg-fuchsia-500/20 text-fuchsia-100'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wand2 className="w-3 h-3" />
              3D VFX
            </button>
            <button
              type="button"
              onClick={() => setToolMode('erase')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                toolMode === 'erase'
                  ? 'border-rose-500 bg-rose-500/20 text-rose-100'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eraser className="w-3 h-3" />
              Erase
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setGrid(buildAutoSceneGrid(tiles, gridSize))}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md border border-sky-500/50 bg-sky-500/15 text-xs font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto-Fill
            </button>
            <button
              type="button"
              onClick={() => {
                setGrid(
                  Array.from({ length: gridSize }, () =>
                    Array.from({ length: gridSize }, () => null),
                  ),
                );
                setOccluderGrid(
                  Array.from({ length: gridSize }, () =>
                    Array.from({ length: gridSize }, () => false),
                  ),
                );
                setPlacedVfx([]);
                setLights([]);
                setPlacedUnits([]);
              }}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md border border-[#27354E] bg-[#0D121C] text-xs font-medium text-slate-300 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400">Map Size</span>
            <div className="flex items-center gap-1">
              {([4, 6, 8] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setGridSize(sz)}
                  className={`px-2 py-0.5 text-xs font-mono rounded border cursor-pointer ${
                    gridSize === sz
                      ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dynamic Sidebar Body: Playtest & Procedural Arena / Walls / Lights / Units / 3D VFX / Tiles */}
        {toolMode === 'playtest' ? (
          <div className="p-3.5 flex-1 space-y-3.5 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-cyan-200">Tactical Playtest</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {placedUnits.length} units
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Click any unit to select it, then click a tile to move step-by-step around bunker cover with live 8-way facing and Fog-of-War LOS.
              </p>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPlaytestAction('move')}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded border font-medium cursor-pointer ${
                    playtestAction === 'move'
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                  }`}
                >
                  <Navigation className="w-3 h-3" />
                  A* Move
                </button>
                <button
                  type="button"
                  onClick={() => setPlaytestAction('fire_los')}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded border font-medium cursor-pointer ${
                    playtestAction === 'fire_los'
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  Firing LOS
                </button>
              </div>
            </div>

            {playtestAction === 'move' && (
              <label className="block space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Move Range Overlay</span>
                  <span className="font-mono tabular-nums text-slate-200">{moveRangeTiles} tiles</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={7}
                  value={moveRangeTiles}
                  onChange={(e) => setMoveRangeTiles(Number(e.target.value))}
                  className="w-full"
                />
              </label>
            )}

            {playtestAction === 'fire_los' && hoverFiringLine && (
              <div className="p-2.5 rounded border border-[#1E2738] bg-[#0B0F17] space-y-1 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Line of Sight</span>
                  <span className={hoverFiringLine.clearShot ? 'text-emerald-300' : 'text-rose-300'}>
                    {hoverFiringLine.clearShot ? 'CLEAR SHOT' : 'BLOCKED BY COVER'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Range</span>
                  <span className="text-slate-200">{hoverFiringLine.distanceTiles} tiles</span>
                </div>
              </div>
            )}

            <div className="space-y-1.5 border-t border-[#1E2738] pt-3">
              <span className="font-semibold text-slate-200 block">Select Active Squad Unit</span>
              <div className="space-y-1">
                {placedUnits.map((u) => {
                  const def = BUILTIN_UNIT_PACKS.find((p) => p.id === u.unitId);
                  const active = selectedPlayUnit?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlayUnitId(u.id);
                        setWalkingPath([]);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border text-left cursor-pointer ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                          : 'border-[#1E2738] bg-[#0B0F17] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="font-medium truncate">
                        {def?.shortName ?? u.unitId}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        ({u.c},{u.r}) · {u.dir}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#1E2738] pt-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Procedural Arena Generator</span>
                <button
                  type="button"
                  onClick={() => handleGenerateArena(arenaLayout, (arenaSeed * 5 + 11) % 999)}
                  className="flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" />
                  Reroll
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ARENA_LAYOUTS.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => handleGenerateArena(al.id)}
                    className={`px-2 py-1.5 rounded border text-[11px] font-medium text-left cursor-pointer ${
                      arenaLayout === al.id
                        ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {al.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : toolMode === 'wall_occluder' ? (
          <div className="p-3.5 flex-1 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-100">Shadow Wall Occluders</span>
              <span className="font-mono text-[11px] text-slate-400">{occluderCount} blocks</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Click or drag on any isometric cell to raise armored shadow-casting bunker walls. Every wall blocks Raycast PointLight2D beams and Tactical Fog-of-War, and exports as Godot 4 <span className="font-mono text-sky-300">LightOccluder2D</span>.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setOccluderGrid(buildTacticalOccluderGrid(gridSize))}
                className="py-1.5 px-2 rounded border border-sky-500/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 cursor-pointer"
              >
                Tactical Cover
              </button>
              <button
                type="button"
                onClick={() =>
                  setOccluderGrid(
                    Array.from({ length: gridSize }, () =>
                      Array.from({ length: gridSize }, () => false),
                    ),
                  )
                }
                className="py-1.5 px-2 rounded border border-[#27354E] bg-[#0D121C] text-slate-300 hover:text-rose-300 cursor-pointer"
              >
                Clear Walls
              </button>
            </div>
          </div>
        ) : toolMode === 'place_light' ? (
          <div className="p-3.5 flex-1 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-amber-200">Raycast PointLight2D</span>
              <span className="font-mono text-[11px] text-slate-400">{lights.length} active</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Click any cell to drop a shadow-casting colored light with real visibility polygons &amp; multi-bounce GI bleed.
            </p>

            <div className="space-y-1.5">
              <span className="text-slate-400 text-[11px]">Light Color Preset</span>
              <div className="grid grid-cols-1 gap-1">
                {LIGHT_PRESETS.map((lp, idx) => (
                  <button
                    key={lp.name}
                    type="button"
                    onClick={() => setNewLightPresetIdx(idx)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-left cursor-pointer ${
                      newLightPresetIdx === idx
                        ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                      style={{ backgroundColor: lp.hex }}
                    />
                    <span className="font-medium">{lp.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Radius</span>
                <span className="font-mono text-slate-200">{newLightRadius}px</span>
              </div>
              <input
                type="range"
                min={70}
                max={240}
                value={newLightRadius}
                onChange={(e) => setNewLightRadius(Number(e.target.value))}
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Intensity</span>
                <span className="font-mono text-slate-200">{newLightIntensity}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={200}
                value={newLightIntensity}
                onChange={(e) => setNewLightIntensity(Number(e.target.value))}
                className="w-full"
              />
            </label>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newLightFlicker}
                onChange={(e) => setNewLightFlicker(e.target.checked)}
              />
              <span>Reactor / Flame Flicker</span>
            </label>

            {lights.length > 0 && (
              <div className="pt-2 border-t border-[#1E2738] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">Active Lights</span>
                  <button
                    type="button"
                    onClick={() => setLights([])}
                    className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Clear Lights
                  </button>
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {lights.map((lt) => (
                    <div
                      key={lt.id}
                      className="flex items-center justify-between px-2 py-1 rounded border border-[#1E2738] bg-[#0B0F17] text-[11px]"
                    >
                      <span className="flex items-center gap-1.5 truncate text-slate-200">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: lt.hex }}
                        />
                        {lt.label}{' '}
                        <span className="font-mono text-slate-400">
                          ({lt.c},{lt.r})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setLights((prev) => prev.filter((x) => x.id !== lt.id))}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : toolMode === 'place_unit' ? (
          <div className="p-3.5 flex-1 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-200">Deploy Real Units</span>
              <span className="font-mono text-[11px] text-slate-400">
                {placedUnits.length} deployed
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Place your real <span className="text-cyan-300">Boss_68 Mech</span> or{' '}
              <span className="text-fuchsia-300">Tank_37 Plasma</span> units on any tile. The first deployed unit casts Tactical Fog-of-War Line-of-Sight!
            </p>

            <div className="space-y-1.5">
              {BUILTIN_UNIT_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => setBrushUnitId(pack.id)}
                  className={`w-full p-2 rounded-md border text-left cursor-pointer ${
                    brushUnitId === pack.id
                      ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                  }`}
                >
                  <div className="font-semibold text-xs">{pack.shortName}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{pack.name}</div>
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <span className="text-slate-400 text-[11px]">Facing Direction (8-Way)</span>
              <div className="grid grid-cols-4 gap-1">
                {COMPASS_DIRS_8.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setBrushUnitDir(d)}
                    className={`py-1 rounded border font-mono text-[11px] cursor-pointer ${
                      brushUnitDir === d
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {placedUnits.length > 0 && (
              <div className="pt-2 border-t border-[#1E2738] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">Deployed Units</span>
                  <button
                    type="button"
                    onClick={() => setPlacedUnits([])}
                    className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Clear Units
                  </button>
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {placedUnits.map((u, idx) => {
                    const packDef = BUILTIN_UNIT_PACKS.find((p) => p.id === u.unitId);
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between px-2 py-1 rounded border border-[#1E2738] bg-[#0B0F17] text-[11px]"
                      >
                        <span className="truncate text-slate-200">
                          {packDef?.shortName ?? u.unitId} [{u.dir}]{' '}
                          <span className="font-mono text-slate-400">
                            ({u.c},{u.r}){idx === 0 ? ' · LOS' : ''}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPlacedUnits((prev) => prev.filter((item) => item.id !== u.id))
                          }
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : toolMode === 'drop_vfx' ? (
          <div className="p-3.5 flex-1 flex flex-col space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-fuchsia-200">Drop 3D VFX Prefab</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {placedVfx.length} active
                </span>
              </div>

              <label className="block space-y-1 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>VFX Scale on Map</span>
                  <span className="font-mono text-slate-200">{Math.round(vfxScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={135}
                  value={Math.round(vfxScale * 100)}
                  onChange={(e) => setVfxScale(Number(e.target.value) / 100)}
                  className="w-full"
                />
              </label>

              {/* Category Filter */}
              <div className="flex flex-wrap gap-1 pt-0.5">
                {VFX_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setVfxCategory(cat.id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium border cursor-pointer ${
                      vfxCategory === cat.id
                        ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-100'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable 28-Preset 3D VFX Picker */}
            <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
              {filteredVfxPresets.map((preset) => {
                const active = selectedVfxPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedVfxPresetId(preset.id)}
                    className={`w-full p-2 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-fuchsia-500 bg-fuchsia-500/15'
                        : 'border-[#1E2738] bg-[#0D121C] hover:border-[#324361]'
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-100 truncate">
                      {preset.label}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {preset.tagline}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Placed VFX List */}
            {placedVfx.length > 0 && (
              <div className="pt-2 border-t border-[#1E2738] space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Placed on Scene</span>
                  <button
                    type="button"
                    onClick={() => setPlacedVfx([])}
                    className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Clear VFX
                  </button>
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {placedVfx.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between px-2 py-1 rounded border border-[#1E2738] bg-[#0B0F17] text-[11px]"
                    >
                      <span className="truncate text-slate-200">
                        {v.label}{' '}
                        <span className="font-mono text-slate-400">
                          ({v.c},{v.r})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPlacedVfx((prev) => prev.filter((item) => item.id !== v.id))
                        }
                        className="text-slate-400 hover:text-rose-400 ml-2 cursor-pointer"
                        title="Remove VFX"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3.5 flex-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Tile Brush Palette</span>
              <span className="text-[11px] text-slate-400 font-mono">{tiles.length} tiles</span>
            </div>

            <div className="space-y-1.5">
              {tiles.map((t) => {
                const active = toolMode === 'paint_tile' && brushTileId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setToolMode('paint_tile');
                      setBrushTileId(t.id);
                      onSelectTile(t.id);
                    }}
                    className={`w-full flex items-center gap-2.5 p-2 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-500/12'
                        : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2E3C56]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded bg-checkerboard border border-[#243046] flex items-center justify-center shrink-0">
                      <MiniPaletteThumb imageData={t.sourceImageData} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-100 truncate">{t.label}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        ({t.col},{t.row}) · {t.frameCount}f · {t.fps} FPS
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* Main World Director Viewport */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top Control Ribbon */}
        <div className="min-h-11 px-4 py-2 border-b border-[#1E2738] bg-[#0F1420] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
              {(
                [
                  { id: 'albedo', label: 'World' },
                  { id: 'light2d', label: 'PointLight2D' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'specular', label: 'Specular' },
                  { id: 'emission', label: 'Glow' },
                ] as Array<{ id: SandboxViewChannel; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChannel(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    channel === tab.id
                      ? tab.id === 'light2d'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-[#1D2638] text-sky-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-500 text-slate-950 font-medium text-xs hover:bg-sky-400 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-400 ml-1">
              <span>FPS</span>
              <input
                type="range"
                min={2}
                max={20}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="w-16"
              />
              <span className="font-mono tabular-nums text-slate-200 w-5">{fps}</span>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>Seam</span>
              <input
                type="range"
                min={55}
                max={100}
                value={isoSpanPct}
                onChange={(e) => setIsoSpanPct(Number(e.target.value))}
                className="w-16"
              />
              <span className="font-mono tabular-nums text-slate-200 w-8">{isoSpanPct}%</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportWorldTscn}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Godot .tscn</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, z - 1))}
                className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono tabular-nums text-slate-200 w-8 text-center">
                {zoom}×
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(5, z + 1))}
                className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 24-Hour Day/Night Sun Director Bar */}
        <div className="px-4 py-1.5 border-b border-[#1E2738] bg-[#111621] flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-amber-300 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={sunCycleEnabled}
              onChange={(e) => setSunCycleEnabled(e.target.checked)}
            />
            <Clock className="w-3.5 h-3.5" />
            <span>24h Sun Clock</span>
          </label>

          <input
            type="range"
            min={0}
            max={23.5}
            step={0.5}
            disabled={!sunCycleEnabled}
            value={sunHour}
            onChange={(e) => setSunHour(Number(e.target.value))}
            className="w-28"
          />

          <span className="font-mono text-[11px] text-amber-100 min-w-[130px]">
            {formatSunClock(sunHour)} · {sunState.label}
          </span>

          <div className="flex items-center gap-1">
            {[
              { l: 'Dawn', h: 6.5 },
              { l: 'Noon', h: 12.5 },
              { l: 'Golden', h: 17.0 },
              { l: 'Night', h: 22.0 },
            ].map((tp) => (
              <button
                key={tp.l}
                type="button"
                onClick={() => {
                  setSunCycleEnabled(true);
                  setSunHour(tp.h);
                }}
                className="px-2 py-0.5 rounded border border-[#232F44] bg-[#0B0F17] text-[11px] text-slate-300 hover:text-amber-200 cursor-pointer"
              >
                {tp.l}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCycleSun}
              disabled={!sunCycleEnabled}
              onChange={(e) => setAutoCycleSun(e.target.checked)}
            />
            <span>Auto-Cycle</span>
          </label>

          <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={castShadowsEnabled}
              disabled={!sunCycleEnabled}
              onChange={(e) => setCastShadowsEnabled(e.target.checked)}
            />
            <span>Sun Shadows</span>
          </label>

          <div className="flex items-center gap-3 ml-auto pl-3 border-l border-[#1E2738]">
            <label className="flex items-center gap-1.5 text-cyan-300 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={fogOfWarEnabled}
                onChange={(e) => setFogOfWarEnabled(e.target.checked)}
              />
              <Eye className="w-3.5 h-3.5" />
              <span>Fog-of-War LOS</span>
            </label>

            {fogOfWarEnabled && (
              <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fogFollowsCursor}
                  onChange={(e) => setFogFollowsCursor(e.target.checked)}
                />
                <span>Cursor LOS</span>
              </label>
            )}

            <label className="flex items-center gap-1 text-fuchsia-300 cursor-pointer">
              <input
                type="checkbox"
                checked={multiBounceEnabled}
                onChange={(e) => setMultiBounceEnabled(e.target.checked)}
              />
              <span>Multi-Bounce GI</span>
            </label>
          </div>
        </div>

        {/* Live World Weather & Season Switcher Bar */}
        <div className="px-4 py-1.5 border-b border-[#1E2738] bg-[#0D121C] flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-cyan-300 font-medium mr-1">
            <CloudRain className="w-3.5 h-3.5" />
            <span>World Weather</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {WEATHER_WORLD_PRESETS.map((preset) => {
              const firstWx = tiles[0]?.weather;
              const isMatch =
                firstWx &&
                firstWx.enabled === preset.config.enabled &&
                firstWx.weatherType === preset.config.weatherType &&
                firstWx.season === preset.config.season &&
                firstWx.timeOfDay === preset.config.timeOfDay;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyWeatherToAll({ ...preset.config })}
                  className={`px-2 py-0.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                    isMatch
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Light Settings Bar when PointLight2D is active */}
        {channel === 'light2d' && (
          <div className="px-4 py-2 border-b border-[#1E2738] bg-[#111621] flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5 text-amber-300 font-medium">
              <Flame className="w-3.5 h-3.5" />
              <span>Godot PointLight2D Sim</span>
            </div>

            <div className="flex items-center gap-1.5">
              {LIGHT_PRESETS.map((lp) => (
                <button
                  key={lp.name}
                  type="button"
                  onClick={() => setLightColorRgb(lp.rgb)}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                    lightColorRgb[0] === lp.rgb[0] &&
                    lightColorRgb[1] === lp.rgb[1] &&
                    lightColorRgb[2] === lp.rgb[2]
                      ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/25"
                    style={{ backgroundColor: lp.hex }}
                  />
                  {lp.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-400">Ambient</span>
              <input
                type="range"
                min={0}
                max={85}
                value={ambientPct}
                onChange={(e) => setAmbientPct(Number(e.target.value))}
                className="w-16"
              />
              <span className="font-mono tabular-nums text-slate-200 w-7">{ambientPct}%</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Height Z</span>
              <input
                type="range"
                min={6}
                max={80}
                value={lightZ}
                onChange={(e) => setLightZ(Number(e.target.value))}
                className="w-16"
              />
              <span className="font-mono tabular-nums text-slate-200 w-6">{lightZ}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Power</span>
              <input
                type="range"
                min={40}
                max={220}
                value={lightIntensity}
                onChange={(e) => setLightIntensity(Number(e.target.value))}
                className="w-16"
              />
              <span className="font-mono tabular-nums text-slate-200 w-9">{lightIntensity}%</span>
            </div>

            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer ml-auto">
              <input
                type="checkbox"
                checked={autoOrbitLight}
                onChange={(e) => setAutoOrbitLight(e.target.checked)}
              />
              <span>Auto-Orbit Light</span>
            </label>
          </div>
        )}

        {/* Interactive Isometric Map Canvas */}
        <div className="flex-1 overflow-auto flex items-center justify-center p-6">
          <div
            className={`inline-block rounded-lg border border-[#243046] shadow-2xl ${
              channel === 'light2d' || channel === 'emission' || channel === 'specular' || (sunCycleEnabled && sunState.isNight)
                ? 'bg-[#04060A]'
                : 'bg-checkerboard'
            }`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => {
                isPaintingRef.current = false;
              }}
              onPointerLeave={() => {
                isPaintingRef.current = false;
                setHoverCell(null);
              }}
              onContextMenu={(e) => e.preventDefault()}
              className="pixelated block cursor-crosshair"
              style={{
                width: `${mosaicW * zoom}px`,
                height: `${mosaicH * zoom}px`,
              }}
            />
          </div>
        </div>

        {/* Clean Bottom Status Line */}
        <div className="h-8 px-4 border-t border-[#1E2738] bg-[#0F1420] flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
          <span>
            {toolMode === 'playtest'
              ? playtestAction === 'move'
                ? 'Click any unit to select · Click reachable tile to walk A* path with live Fog-of-War'
                : 'Hover any tile to trace Sniper/Tank Firing LOS · Click to turn active unit'
              : toolMode === 'wall_occluder'
                ? 'Click/drag to raise shadow-casting Wall Occluders · Right-click to remove'
                : toolMode === 'place_light'
                  ? 'Click any cell to place a raycast PointLight2D · Right-click to remove'
                  : toolMode === 'place_unit'
                    ? 'Click any cell to deploy units · Active unit casts Fog-of-War LOS'
                    : toolMode === 'drop_vfx'
                      ? 'Click any cell to drop 3D VFX · Right-click to erase'
                      : 'Click/drag to paint tiles · Right-click to erase'}
          </span>
          <span>
            {hoverCell
              ? `Iso Cell (${hoverCell.c}, ${hoverCell.r})`
              : `${occluderCount} Walls · ${lights.length} Lights · ${placedUnits.length} Units · ${placedVfx.length} VFX`}
          </span>
        </div>
      </div>
    </div>
  );
};
