import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CanvasTool,
  MaskOverlayColor,
  MaterialId,
  MotionCategory,
  RotorGizmo,
  SheetSource,
  SliceConfig,
  SmokeEmitterGizmo,
  SplinePoint,
  TileAnimationConfig,
  TreadGizmo,
  WeatherConfig,
  WorkspaceTab,
} from './types/studio';
import {
  buildTilesFromSlice,
  DEMO_PRESETS,
  type DemoPreset,
} from './engine/demoAssets';
import { computeWaterMaskFromHsv, rgbToHsv } from './engine/colorMath';
import { renderAllTileFrames } from './engine/waterAnimator';
import { getPlanePresetParams } from './engine/mechanicalAnimator';
import { computeAutoMaterialMask } from './engine/normalMapGenerator';
import { DEFAULT_WEATHER_CONFIG } from './engine/weatherAnimator';
import { SheetSlicerView } from './components/SheetSlicerView';
import { TileThumbnailStrip } from './components/TileThumbnailStrip';
import { PixelEditorCanvas } from './components/PixelEditorCanvas';
import { TileInspectorPanel } from './components/TileInspectorPanel';
import { LoopPreviewPanel } from './components/LoopPreviewPanel';
import { SceneSandboxView } from './components/SceneSandboxView';
import { GodotExportView } from './components/GodotExportView';
import {
  BiomeAutoTilerView,
  type SendAutoTilePayload,
} from './components/BiomeAutoTilerView';
import { ParticleLabView } from './components/ParticleLabView';
import { SpriteForgeView } from './components/SpriteForgeView';
import { VoxelTurntableView } from './components/VoxelTurntableView';
import { SkeletalRigView } from './components/SkeletalRigView';
import { ShatterForgeView } from './components/ShatterForgeView';
import { BattleDirectorView } from './components/BattleDirectorView';
import { ChromaRelightView } from './components/ChromaRelightView';

const INITIAL_PRESET = DEMO_PRESETS[0];

export function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('battle');
  const [activePresetId, setActivePresetId] = useState<string | null>(INITIAL_PRESET.id);
  const [source, setSource] = useState<SheetSource>(INITIAL_PRESET.source);
  const [sliceConfig, setSliceConfig] = useState<SliceConfig>(INITIAL_PRESET.sliceConfig);

  const [tiles, setTiles] = useState<TileAnimationConfig[]>(() =>
    buildTilesFromSlice(
      INITIAL_PRESET.source,
      INITIAL_PRESET.sliceConfig,
      INITIAL_PRESET.tileOverrides,
    ),
  );
  const [selectedTileId, setSelectedTileId] = useState<string>(
    () => tiles[0]?.id ?? '',
  );

  // Canvas interaction state
  const [activeTool, setActiveTool] = useState<CanvasTool>('eyedropper');
  const [brushSize, setBrushSize] = useState<number>(3);
  const [maskOverlay, setMaskOverlay] = useState<MaskOverlayColor>('off');
  const [activeMaterialId, setActiveMaterialId] = useState<MaterialId>(2);
  const [showMaterialOverlay, setShowMaterialOverlay] = useState<boolean>(true);
  const [showPixelGrid, setShowPixelGrid] = useState<boolean>(true);
  const [showIsoGuide, setShowIsoGuide] = useState<boolean>(false);

  // Mechanical & smoke gizmo selection state
  const [selectedRotorId, setSelectedRotorId] = useState<string | null>(null);
  const [selectedTreadId, setSelectedTreadId] = useState<string | null>(null);
  const [selectedSmokeId, setSelectedSmokeId] = useState<string | null>(null);

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentFrame, setCurrentFrame] = useState<number>(0);

  const selectedTile = useMemo(
    () => tiles.find((t) => t.id === selectedTileId) ?? tiles[0],
    [tiles, selectedTileId],
  );

  // Keep selected gizmo & tool synchronized when switching tiles or motion categories
  useEffect(() => {
    if (!selectedTile) return;
    if (selectedTile.smokeEmitters[0] && !selectedTile.smokeEmitters.some((s) => s.id === selectedSmokeId)) {
      setSelectedSmokeId(selectedTile.smokeEmitters[0].id);
    } else if (selectedTile.smokeEmitters.length === 0) {
      setSelectedSmokeId(null);
    }

    if (selectedTile.motionCategory === 'mechanical') {
      const hasRotor = selectedTile.rotors.some((r) => r.id === selectedRotorId);
      const hasTread = selectedTile.treads.some((t) => t.id === selectedTreadId);
      if (!hasRotor && !hasTread) {
        if (selectedTile.rotors[0]) {
          setSelectedRotorId(selectedTile.rotors[0].id);
          setSelectedTreadId(null);
        } else if (selectedTile.treads[0]) {
          setSelectedTreadId(selectedTile.treads[0].id);
          setSelectedRotorId(null);
        } else {
          setSelectedRotorId(null);
          setSelectedTreadId(null);
        }
      }
      if (
        activeTool !== 'rotor_edit' &&
        activeTool !== 'tread_edit' &&
        activeTool !== 'pan'
      ) {
        setActiveTool(selectedTile.rotors.length > 0 ? 'rotor_edit' : 'tread_edit');
      }
    } else if (selectedTile.motionCategory === 'wind') {
      if (
        activeTool !== 'wind_brush' &&
        activeTool !== 'wind_eraser' &&
        activeTool !== 'smoke_emitter' &&
        activeTool !== 'pan'
      ) {
        setActiveTool('wind_brush');
      }
    } else if (selectedTile.motionCategory === 'emissive') {
      if (
        activeTool !== 'emissive_brush' &&
        activeTool !== 'emissive_eraser' &&
        activeTool !== 'pan'
      ) {
        setActiveTool('emissive_brush');
      }
    } else if (selectedTile.motionCategory === 'palette') {
      if (activeTool !== 'material_brush' && activeTool !== 'pan') {
        setActiveTool('material_brush');
      }
    } else if (
      activeTool === 'rotor_edit' ||
      activeTool === 'tread_edit' ||
      activeTool === 'wind_brush' ||
      activeTool === 'wind_eraser' ||
      activeTool === 'smoke_emitter' ||
      activeTool === 'emissive_brush' ||
      activeTool === 'emissive_eraser' ||
      activeTool === 'material_brush'
    ) {
      setActiveTool('eyedropper');
    }
  }, [selectedTile?.id, selectedTile?.motionCategory]);

  // Pre-render periodic frames for the active tile only when in Mask or Animate tabs (keeps startup instant)
  const renderedFrames = useMemo(
    () =>
      selectedTile && (activeTab === 'mask' || activeTab === 'animate')
        ? renderAllTileFrames(selectedTile)
        : [],
    [selectedTile, activeTab],
  );

  // Keep currentFrame in bounds if user reduces frameCount (e.g. 16 -> 4)
  useEffect(() => {
    if (selectedTile && currentFrame >= selectedTile.frameCount) {
      setCurrentFrame(0);
    }
  }, [selectedTile?.frameCount, currentFrame]);

  // Exact FPS playback ticker (only active on Mask or Animate tabs)
  useEffect(() => {
    if (!isPlaying || !selectedTile || (activeTab !== 'mask' && activeTab !== 'animate')) {
      return;
    }
    const intervalMs = Math.max(25, Math.round(1000 / Math.max(1, selectedTile.fps)));
    const timer = window.setInterval(() => {
      setCurrentFrame((prev) => (prev + 1) % selectedTile.frameCount);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, selectedTile?.fps, selectedTile?.frameCount, activeTab]);

  // Load built-in pixel-art demo preset
  const handleSelectPreset = useCallback((preset: DemoPreset) => {
    setActivePresetId(preset.id);
    setSource(preset.source);
    setSliceConfig(preset.sliceConfig);
    const nextTiles = buildTilesFromSlice(
      preset.source,
      preset.sliceConfig,
      preset.tileOverrides,
    );
    setTiles(nextTiles);
    setSelectedTileId(nextTiles[0]?.id ?? '');
    setCurrentFrame(0);
  }, []);

  // Load user-uploaded sprite sheet or single irregular sprite
  const handleUploadFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0);
        const rawImageData = ctx.getImageData(0, 0, w, h);

        // Smart guess: if dimensions are divisible into clean tiles >= 2x2, default to sheet; otherwise single sprite
        let mode: SliceConfig['mode'] = 'single';
        let cols = 1;
        let rows = 1;
        let cellWidth = w;
        let cellHeight = h;

        if (w >= 128 && h >= 128 && w % 64 === 0 && h % 64 === 0) {
          mode = 'sheet';
          cols = w / 64;
          rows = h / 64;
          cellWidth = 64;
          cellHeight = 64;
        } else if (w >= 64 && h >= 64 && w % 32 === 0 && h % 32 === 0 && (w / 32 >= 2 || h / 32 >= 2)) {
          mode = 'sheet';
          cols = Math.min(8, w / 32);
          rows = Math.min(8, h / 32);
          cellWidth = Math.floor(w / cols);
          cellHeight = Math.floor(h / rows);
        }

        // Sample top-left pixel for optional background removal convenience
        const tlR = rawImageData.data[0];
        const tlG = rawImageData.data[1];
        const tlB = rawImageData.data[2];
        const tlA = rawImageData.data[3];

        const nextSource: SheetSource = {
          name: file.name,
          width: w,
          height: h,
          rawImageData,
        };
        const nextSlice: SliceConfig = {
          mode,
          rows,
          cols,
          cellWidth,
          cellHeight,
          padding: 0,
          offsetX: 0,
          offsetY: 0,
          bgRemoveEnabled: tlA >= 250,
          bgRemovalMode: 'magic_wand',
          bgColor: { r: tlR, g: tlG, b: tlB },
          bgTolerance: 14,
        };

        setActivePresetId(null);
        setSource(nextSource);
        setSliceConfig(nextSlice);
        const nextTiles = buildTilesFromSlice(nextSource, nextSlice);
        setTiles(nextTiles);
        setSelectedTileId(nextTiles[0]?.id ?? '');
        setCurrentFrame(0);
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  }, []);

  // Handoff 16 generated Biome Auto-Tiler transition tiles directly into the Animator & Godot Exporter
  const handleSendAutoTileToAnimator = useCallback((payload: SendAutoTilePayload) => {
    const { biomeA, biomeB, generated } = payload;
    const cellSize = generated.cellSize;
    const aSlug = biomeA.shortName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const bSlug = biomeB.shortName.toLowerCase().replace(/[^a-z0-9]+/g, '_');

    const nextSource: SheetSource = {
      name: `${aSlug}_to_${bSlug}_16tile.png`,
      width: generated.width,
      height: generated.height,
      rawImageData: generated.sheetImageData,
    };

    const nextSlice: SliceConfig = {
      mode: 'sheet',
      rows: 4,
      cols: 4,
      cellWidth: cellSize,
      cellHeight: cellSize,
      padding: 0,
      offsetX: 0,
      offsetY: 0,
      bgRemoveEnabled: false,
      bgRemovalMode: 'magic_wand',
      bgColor: { r: 0, g: 0, b: 0 },
      bgTolerance: 10,
    };

    const hasWater = biomeA.isWater || biomeB.isWater;
    const hasFoliage = biomeA.isFoliage || biomeB.isFoliage;
    const hasToxic = biomeA.isToxic || biomeB.isToxic;

    const topDefaults = getPlanePresetParams('top_face');
    const cx = (cellSize - 1) * 0.5;
    const rx = cellSize * 0.5;
    const ry = cellSize * 0.25;
    const diamondCy = Math.round(cellSize * (56 / 128));

    const nextTiles: TileAnimationConfig[] = generated.tiles.map((gt, idx) => {
      const totalPx = cellSize * cellSize;
      const waterMask = new Uint8Array(totalPx);
      const foamMask = new Uint8Array(gt.seamFoamMask);
      const windMask = new Uint8Array(totalPx);
      const emissiveMask = new Uint8Array(totalPx);
      const materialMask = new Uint8Array(totalPx);

      const data = gt.imageData.data;

      for (let y = 0; y < cellSize; y++) {
        for (let x = 0; x < cellSize; x++) {
          const i = y * cellSize + x;
          const p = i * 4;
          if (data[p + 3] < 128) continue;

          const isA = gt.biomeAMask[i] === 1;
          const absDx = Math.abs((x - cx) / rx);
          const bottomRimY = diamondCy + ry * (1 - absDx);
          const isDepthWall = y > bottomRimY;

          // Assign material ID per biome (Glossy Water = 1, Matte Land/Rock/Forest = 0)
          materialMask[i] = isA ? biomeA.defaultMaterial : biomeB.defaultMaterial;

          // Water mask on whichever biome is water (protecting isometric depth wall)
          if (hasWater && !isDepthWall) {
            if ((biomeB.isWater && !isA) || (biomeA.isWater && isA)) {
              waterMask[i] = 1;
            }
          }

          // Gentle wind sway on canopy pixels of foliage biome (above the soil/wall base)
          if (hasFoliage && !isDepthWall && y < diamondCy + ry * 0.65) {
            if ((biomeA.isFoliage && isA) || (biomeB.isFoliage && !isA)) {
              windMask[i] = 1;
            }
          }

          // Subtle toxic glow mask on bright acid green pools/spores in Plaguelands
          if (hasToxic && !isDepthWall) {
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            if (g >= 165 && g > r * 1.15 && g > b * 1.35) {
              emissiveMask[i] = 1;
            }
          }
        }
      }

      const primaryCategory: MotionCategory = hasWater
        ? 'water'
        : hasFoliage
          ? 'wind'
          : hasToxic
            ? 'emissive'
            : 'water';

      return {
        id: `autotile_${gt.cornerMask}_${idx}`,
        row: gt.row,
        col: gt.col,
        label: `${gt.label} (${gt.cornerMask.toString(2).padStart(4, '0')})`,
        enabled: true,
        width: cellSize,
        height: cellSize,
        sourceImageData: gt.imageData,
        waterMask,
        foamMask,
        windMask,
        emissiveMask,
        materialMask,
        hsvMask: {
          targetH: 200,
          targetS: 50,
          targetV: 40,
          hTolerance: 38,
          sTolerance: 45,
          vTolerance: 45,
          protectDepthWalls: true,
        },
        motionCategory: primaryCategory,
        waterLayerEnabled: hasWater,
        mechanicalLayerEnabled: false,
        motionMode: 'diamond_ripple',
        frameCount: 8,
        fps: 8,
        amplitude: 1,
        wavelength: cellSize === 128 ? 16 : 12,
        sparkleIntensity: hasWater ? 45 : 0,
        waterlineBob: hasWater,
        isoAxis: 'NE',
        flowCycles: 1,
        splinePoints: [
          { x: Math.round(cellSize * 0.25), y: Math.round(cellSize * 0.5) },
          { x: Math.round(cellSize * 0.5), y: Math.round(cellSize * 0.36) },
          { x: Math.round(cellSize * 0.75), y: Math.round(cellSize * 0.5) },
        ],
        swirlCenter: { x: Math.round(cellSize * 0.5), y: Math.round(cellSize * 0.42) },
        swirlDirection: 1,
        swirlTwist: 3,
        foamDensity: hasWater ? 74 : 0,
        shorelineHighlights: hasWater,
        rotors: [
          {
            id: `rotor_at_${idx}`,
            name: 'Rotor 1',
            enabled: false,
            planePreset: 'top_face',
            cx: Math.round(cellSize * 0.5),
            cy: Math.round(cellSize * 0.4),
            innerHubRadius: 2,
            outerRadius: Math.round(cellSize * 0.14),
            direction: 1,
            symmetryCycles: 4,
            specularStreaks: 25,
            ...topDefaults,
          },
        ],
        treads: [],
        wind: {
          enabled: hasFoliage,
          amplitude: 1,
          direction: 1,
          gustCycles: 1,
          verticalWave: true,
        },
        smokeEmitters: [],
        emissive: {
          enabled: hasToxic,
          pattern: 'pulse',
          intensity: 75,
          colorHex: '#84CC16',
          useSourceColor: true,
          bloomHalo: true,
          cycles: 1,
        },
        paletteLock: {
          mode: 'off',
          presetId: 'sweetie16',
          customHexList: '',
        },
        normalMap: {
          strength: 1.5,
          isoBevel: true,
          animateWaterNormals: hasWater,
          animateRotorNormals: true,
          specularShininess: hasWater ? 0.65 : 0.25,
          specularStrength: 1.0,
          defaultMaterial: 0,
        },
        weather: { ...DEFAULT_WEATHER_CONFIG },
        terrainPeering: {
          terrainSetName: `${biomeA.shortName}_${biomeB.shortName}`,
          biomeAName: biomeA.shortName,
          biomeBName: biomeB.shortName,
          cornerMask: gt.cornerMask,
        },
      };
    });

    setActivePresetId(null);
    setSource(nextSource);
    setSliceConfig(nextSlice);
    setTiles(nextTiles);
    // Select an iconic transition edge tile (mask 3 = Edge NE) so user immediately sees the animated seam!
    setSelectedTileId(nextTiles[3]?.id ?? nextTiles[0]?.id ?? '');
    setCurrentFrame(0);
    setMaskOverlay('off');
    setActiveTab('animate');
  }, []);

  // Re-slice when grid slicer or background removal settings change
  const handleChangeSliceConfig = useCallback(
    (nextConfig: SliceConfig) => {
      setSliceConfig(nextConfig);
      const nextTiles = buildTilesFromSlice(source, nextConfig);
      setTiles(nextTiles);
      setSelectedTileId((prev) =>
        nextTiles.some((t) => t.id === prev) ? prev : (nextTiles[0]?.id ?? ''),
      );
      setCurrentFrame(0);
    },
    [source],
  );

  // Patch the currently selected tile
  const handleUpdateSelectedTile = useCallback(
    (patch: Partial<TileAnimationConfig>) => {
      setTiles((prev) =>
        prev.map((t) => (t.id === selectedTile?.id ? { ...t, ...patch } : t)),
      );
    },
    [selectedTile?.id],
  );

  // Recompute HSV auto-mask on current tile
  const handleRecomputeHsvMask = useCallback(
    (hsvPatch?: Partial<TileAnimationConfig['hsvMask']>) => {
      if (!selectedTile) return;
      const nextHsv = { ...selectedTile.hsvMask, ...hsvPatch };
      const nextMask = computeWaterMaskFromHsv(selectedTile.sourceImageData, nextHsv);
      handleUpdateSelectedTile({ hsvMask: nextHsv, waterMask: nextMask });
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  // Eyedropper click on canvas: sample pixel HSV & recompute water mask immediately
  const handlePickWaterColor = useCallback(
    (x: number, y: number) => {
      if (!selectedTile) return;
      const idx = (y * selectedTile.width + x) * 4;
      const { data } = selectedTile.sourceImageData;
      if (data[idx + 3] < 128) return;
      const hsv = rgbToHsv(data[idx], data[idx + 1], data[idx + 2]);
      const nextHsv = {
        ...selectedTile.hsvMask,
        targetH: hsv.h,
        targetS: hsv.s,
        targetV: hsv.v,
      };
      const nextMask = computeWaterMaskFromHsv(selectedTile.sourceImageData, nextHsv);
      handleUpdateSelectedTile({ hsvMask: nextHsv, waterMask: nextMask });
      if (maskOverlay === 'off') {
        setMaskOverlay('magenta');
      }
    },
    [selectedTile, handleUpdateSelectedTile, maskOverlay],
  );

  // Pixel-accurate brush/eraser paint onto waterMask, foamMask, windMask, or emissiveMask
  const handlePaintMask = useCallback(
    (
      kind: 'water' | 'foam' | 'wind' | 'emissive',
      value: 0 | 1,
      points: Array<{ x: number; y: number }>,
      size: number,
    ) => {
      if (!selectedTile) return;
      const { width, height, sourceImageData } = selectedTile;
      const targetArray =
        kind === 'water'
          ? new Uint8Array(selectedTile.waterMask)
          : kind === 'foam'
            ? new Uint8Array(selectedTile.foamMask)
            : kind === 'wind'
              ? new Uint8Array(selectedTile.windMask)
              : new Uint8Array(selectedTile.emissiveMask);

      const half = Math.floor((size - 1) / 2);

      for (const pt of points) {
        for (let dy = 0; dy < size; dy++) {
          for (let dx = 0; dx < size; dx++) {
            const px = pt.x - half + dx;
            const py = pt.y - half + dy;
            if (px < 0 || px >= width || py < 0 || py >= height) continue;
            const idx = py * width + px;
            if (sourceImageData.data[idx * 4 + 3] < 128) continue;
            targetArray[idx] = value;
          }
        }
      }

      if (kind === 'water') {
        handleUpdateSelectedTile({ waterMask: targetArray });
      } else if (kind === 'foam') {
        handleUpdateSelectedTile({ foamMask: targetArray });
      } else if (kind === 'wind') {
        handleUpdateSelectedTile({ windMask: targetArray });
      } else {
        handleUpdateSelectedTile({ emissiveMask: targetArray });
      }
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  // Per-pixel Surface Material painting (Matte Rock, Glossy Water, Tinted Metal, Soft Character, Glass)
  const handlePaintMaterial = useCallback(
    (materialId: MaterialId, points: Array<{ x: number; y: number }>, size: number) => {
      if (!selectedTile) return;
      const { width, height, sourceImageData } = selectedTile;
      const nextMat = new Uint8Array(selectedTile.materialMask);
      const half = Math.floor((size - 1) / 2);

      for (const pt of points) {
        for (let dy = 0; dy < size; dy++) {
          for (let dx = 0; dx < size; dx++) {
            const px = pt.x - half + dx;
            const py = pt.y - half + dy;
            if (px < 0 || px >= width || py < 0 || py >= height) continue;
            const idx = py * width + px;
            if (sourceImageData.data[idx * 4 + 3] < 128) continue;
            nextMat[idx] = materialId;
          }
        }
      }
      handleUpdateSelectedTile({ materialMask: nextMat });
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  const handleAutoDetectMaterials = useCallback(() => {
    if (!selectedTile) return;
    const nextMat = computeAutoMaterialMask({
      sourceImageData: selectedTile.sourceImageData,
      waterMask: selectedTile.waterMask,
      windMask: selectedTile.windMask,
      waterLayerEnabled: selectedTile.waterLayerEnabled,
      mechanicalLayerEnabled: selectedTile.mechanicalLayerEnabled,
      motionCategory: selectedTile.motionCategory,
      rotors: selectedTile.rotors,
      treads: selectedTile.treads,
      defaultMaterial: selectedTile.normalMap.defaultMaterial ?? 0,
    });
    handleUpdateSelectedTile({ materialMask: nextMat });
  }, [selectedTile, handleUpdateSelectedTile]);

  const handleFillAllMaterial = useCallback(
    (materialId: MaterialId) => {
      if (!selectedTile) return;
      const nextMat = new Uint8Array(selectedTile.width * selectedTile.height);
      nextMat.fill(materialId);
      handleUpdateSelectedTile({
        materialMask: nextMat,
        normalMap: { ...selectedTile.normalMap, defaultMaterial: materialId },
      });
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  const handleToggleTileEnabled = useCallback((tileId: string) => {
    setTiles((prev) =>
      prev.map((t) => (t.id === tileId ? { ...t, enabled: !t.enabled } : t)),
    );
  }, []);

  const handleApplySettingsToAll = useCallback(() => {
    if (!selectedTile) return;
    setTiles((prev) =>
      prev.map((t) => ({
        ...t,
        motionMode: selectedTile.motionMode,
        frameCount: selectedTile.frameCount,
        fps: selectedTile.fps,
        amplitude: selectedTile.amplitude,
        wavelength: selectedTile.wavelength,
        sparkleIntensity: selectedTile.sparkleIntensity,
        waterlineBob: selectedTile.waterlineBob,
        isoAxis: selectedTile.isoAxis,
        flowCycles: selectedTile.flowCycles,
        shorelineHighlights: selectedTile.shorelineHighlights,
        foamDensity: selectedTile.foamDensity,
        paletteLock: { ...selectedTile.paletteLock },
        normalMap: { ...selectedTile.normalMap },
        weather: { ...selectedTile.weather },
      })),
    );
  }, [selectedTile]);

  const handleApplyWeatherToAll = useCallback((weather: WeatherConfig) => {
    setTiles((prev) => prev.map((t) => ({ ...t, weather: { ...weather } })));
  }, []);

  const handleChangeMotionCategory = useCallback(
    (category: MotionCategory) => {
      if (!selectedTile) return;
      const patch: Partial<TileAnimationConfig> = { motionCategory: category };
      // Switching directly to a category conveniently turns its layer on if no conflicting setup
      if (category === 'mechanical' && !selectedTile.mechanicalLayerEnabled) {
        patch.mechanicalLayerEnabled = true;
      }
      handleUpdateSelectedTile(patch);

      if (category === 'mechanical') {
        setMaskOverlay('off');
        if (selectedTile.rotors[0]) {
          setSelectedRotorId(selectedTile.rotors[0].id);
          setSelectedTreadId(null);
          setActiveTool('rotor_edit');
        } else if (selectedTile.treads[0]) {
          setSelectedTreadId(selectedTile.treads[0].id);
          setSelectedRotorId(null);
          setActiveTool('tread_edit');
        } else {
          setActiveTool('rotor_edit');
        }
      } else if (category === 'wind') {
        setMaskOverlay('off');
        setActiveTool('wind_brush');
      } else if (category === 'emissive') {
        setMaskOverlay('off');
        setActiveTool('emissive_brush');
      } else if (category === 'weather') {
        setMaskOverlay('off');
        setActiveTool('pan');
      } else if (category === 'palette') {
        setMaskOverlay('off');
        setActiveTool('material_brush');
        setShowMaterialOverlay(true);
      } else {
        setActiveTool('eyedropper');
      }
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  // --- Mechanical Rotor CRUD ---
  const handleAddRotor = useCallback(() => {
    if (!selectedTile) return;
    const count = selectedTile.rotors.length + 1;
    const topP = getPlanePresetParams('top_face');
    const offset = ((count - 1) % 4) * 5;
    const newRotor: RotorGizmo = {
      id: `rotor_${Date.now()}_${count}`,
      name: `Rotor ${count}`,
      enabled: true,
      planePreset: 'top_face',
      cx: Math.min(selectedTile.width - 4, Math.round(selectedTile.width * 0.5) + offset),
      cy: Math.min(selectedTile.height - 4, Math.round(selectedTile.height * 0.42)),
      innerHubRadius: 2,
      outerRadius: Math.max(6, Math.round(Math.min(selectedTile.width, selectedTile.height) * 0.14)),
      direction: 1,
      symmetryCycles: 4,
      specularStreaks: 25,
      ...topP,
    };
    handleUpdateSelectedTile({ rotors: [...selectedTile.rotors, newRotor] });
    setSelectedRotorId(newRotor.id);
    setSelectedTreadId(null);
    setActiveTool('rotor_edit');
  }, [selectedTile, handleUpdateSelectedTile]);

  const handleDuplicateRotor = useCallback(
    (rotorId: string) => {
      if (!selectedTile) return;
      const orig = selectedTile.rotors.find((r) => r.id === rotorId);
      if (!orig) return;
      const clone: RotorGizmo = {
        ...orig,
        id: `rotor_${Date.now()}_${selectedTile.rotors.length + 1}`,
        name: `${orig.name} Copy`,
        cx: Math.min(selectedTile.width - 3, orig.cx + 12),
        cy: Math.min(selectedTile.height - 3, orig.cy + 4),
      };
      handleUpdateSelectedTile({ rotors: [...selectedTile.rotors, clone] });
      setSelectedRotorId(clone.id);
      setSelectedTreadId(null);
      setActiveTool('rotor_edit');
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  const handleDeleteRotor = useCallback(
    (rotorId: string) => {
      if (!selectedTile) return;
      const next = selectedTile.rotors.filter((r) => r.id !== rotorId);
      handleUpdateSelectedTile({ rotors: next });
      if (selectedRotorId === rotorId) {
        setSelectedRotorId(next[0]?.id ?? null);
      }
    },
    [selectedTile, selectedRotorId, handleUpdateSelectedTile],
  );

  const handleUpdateRotor = useCallback(
    (rotorId: string, patch: Partial<RotorGizmo>) => {
      if (!selectedTile) return;
      handleUpdateSelectedTile({
        rotors: selectedTile.rotors.map((r) =>
          r.id === rotorId ? { ...r, ...patch } : r,
        ),
      });
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  // --- Mechanical Closed-Loop Tread CRUD ---
  const createDefaultTreadPoints = (w: number, h: number): SplinePoint[] => [
    { x: Math.round(w * 0.22), y: Math.round(h * 0.5) },
    { x: Math.round(w * 0.44), y: Math.round(h * 0.6) },
    { x: Math.round(w * 0.66), y: Math.round(h * 0.7) },
    { x: Math.round(w * 0.68), y: Math.round(h * 0.8) },
    { x: Math.round(w * 0.44), y: Math.round(h * 0.72) },
    { x: Math.round(w * 0.2), y: Math.round(h * 0.6) },
  ];

  const handleAddTread = useCallback(() => {
    if (!selectedTile) return;
    const count = selectedTile.treads.length + 1;
    const newTread: TreadGizmo = {
      id: `tread_${Date.now()}_${count}`,
      name: `Tread Loop ${count}`,
      enabled: true,
      points: createDefaultTreadPoints(selectedTile.width, selectedTile.height),
      trackWidth: 6,
      direction: 1,
      stepPixelsPerLoop: 8,
      fullLoopMode: false,
      treadRibHighlight: true,
    };
    handleUpdateSelectedTile({ treads: [...selectedTile.treads, newTread] });
    setSelectedTreadId(newTread.id);
    setSelectedRotorId(null);
    setActiveTool('tread_edit');
  }, [selectedTile, handleUpdateSelectedTile]);

  const handleDuplicateTread = useCallback(
    (treadId: string) => {
      if (!selectedTile) return;
      const orig = selectedTile.treads.find((t) => t.id === treadId);
      if (!orig) return;
      const clone: TreadGizmo = {
        ...orig,
        id: `tread_${Date.now()}_${selectedTile.treads.length + 1}`,
        name: `${orig.name} Copy`,
        points: orig.points.map((p) => ({
          x: Math.min(selectedTile.width - 2, p.x + 6),
          y: Math.max(2, p.y - 4),
        })),
      };
      handleUpdateSelectedTile({ treads: [...selectedTile.treads, clone] });
      setSelectedTreadId(clone.id);
      setSelectedRotorId(null);
      setActiveTool('tread_edit');
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  const handleDeleteTread = useCallback(
    (treadId: string) => {
      if (!selectedTile) return;
      const next = selectedTile.treads.filter((t) => t.id !== treadId);
      handleUpdateSelectedTile({ treads: next });
      if (selectedTreadId === treadId) {
        setSelectedTreadId(next[0]?.id ?? null);
      }
    },
    [selectedTile, selectedTreadId, handleUpdateSelectedTile],
  );

  const handleUpdateTread = useCallback(
    (treadId: string, patch: Partial<TreadGizmo>) => {
      if (!selectedTile) return;
      handleUpdateSelectedTile({
        treads: selectedTile.treads.map((t) =>
          t.id === treadId ? { ...t, ...patch } : t,
        ),
      });
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  const handleResetTreadLoop = useCallback(
    (treadId: string) => {
      if (!selectedTile) return;
      handleUpdateTread(treadId, {
        points: createDefaultTreadPoints(selectedTile.width, selectedTile.height),
      });
    },
    [selectedTile, handleUpdateTread],
  );

  // --- Looping Smoke / Steam / Embers Emitter CRUD ---
  const handleAddSmoke = useCallback(() => {
    if (!selectedTile) return;
    const count = selectedTile.smokeEmitters.length + 1;
    const newSmoke: SmokeEmitterGizmo = {
      id: `smoke_${Date.now()}_${count}`,
      name: `Chimney ${count}`,
      enabled: true,
      x: Math.round(selectedTile.width * 0.5),
      y: Math.round(selectedTile.height * 0.25),
      style: 'smoke',
      riseHeight: 16,
      driftX: 5,
      puffCount: 5,
      puffRadius: 2,
    };
    handleUpdateSelectedTile({
      smokeEmitters: [...selectedTile.smokeEmitters, newSmoke],
    });
    setSelectedSmokeId(newSmoke.id);
    setActiveTool('smoke_emitter');
  }, [selectedTile, handleUpdateSelectedTile]);

  const handleDuplicateSmoke = useCallback(
    (smokeId: string) => {
      if (!selectedTile) return;
      const orig = selectedTile.smokeEmitters.find((s) => s.id === smokeId);
      if (!orig) return;
      const clone: SmokeEmitterGizmo = {
        ...orig,
        id: `smoke_${Date.now()}_${selectedTile.smokeEmitters.length + 1}`,
        name: `${orig.name} Copy`,
        x: Math.min(selectedTile.width - 3, orig.x + 8),
      };
      handleUpdateSelectedTile({
        smokeEmitters: [...selectedTile.smokeEmitters, clone],
      });
      setSelectedSmokeId(clone.id);
      setActiveTool('smoke_emitter');
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  const handleDeleteSmoke = useCallback(
    (smokeId: string) => {
      if (!selectedTile) return;
      const next = selectedTile.smokeEmitters.filter((s) => s.id !== smokeId);
      handleUpdateSelectedTile({ smokeEmitters: next });
      if (selectedSmokeId === smokeId) {
        setSelectedSmokeId(next[0]?.id ?? null);
      }
    },
    [selectedTile, selectedSmokeId, handleUpdateSelectedTile],
  );

  const handleUpdateSmoke = useCallback(
    (smokeId: string, patch: Partial<SmokeEmitterGizmo>) => {
      if (!selectedTile) return;
      handleUpdateSelectedTile({
        smokeEmitters: selectedTile.smokeEmitters.map((s) =>
          s.id === smokeId ? { ...s, ...patch } : s,
        ),
      });
    },
    [selectedTile, handleUpdateSelectedTile],
  );

  const handleTabChange = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    if (tab === 'mask' && selectedTile?.motionCategory === 'water' && maskOverlay === 'off') {
      setMaskOverlay('magenta');
    } else if (tab === 'animate' && maskOverlay !== 'off') {
      setMaskOverlay('off');
    }
  };

  const activeFrameData =
    renderedFrames[Math.min(currentFrame, Math.max(0, renderedFrames.length - 1))]
      ?.imageData ?? selectedTile?.sourceImageData;

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'slice', label: 'Import & Slice' },
    { id: 'autotile', label: 'Biome Auto-Tiler' },
    { id: 'mask', label: 'Mask & Paint' },
    { id: 'animate', label: 'Animate & Loop' },
    { id: 'particles', label: 'Particle Lab' },
    { id: 'forge', label: 'FX Forge' },
    { id: 'rig', label: 'Rig & IK' },
    { id: 'shatter', label: 'Shatter Forge' },
    { id: 'battle', label: 'Battle Director' },
    { id: 'chroma', label: 'Chroma Lab' },
    { id: 'voxel', label: '3D Voxel Lab' },
    { id: 'sandbox', label: 'World Director' },
    { id: 'export', label: 'Godot Export' },
  ];

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0B0F17] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-14 shrink-0 px-6 border-b border-[#1E2738] bg-[#0F1420] flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Title */}
        <span className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          IsoTide Studio
        </span>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav className="flex items-center gap-5 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-sky-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <button
          type="button"
          onClick={() => setActiveTab('export')}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Export to Godot 4
        </button>
      </header>

      {/* Main Workspace Area */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {activeTab === 'slice' && (
          <SheetSlicerView
            source={source}
            sliceConfig={sliceConfig}
            tiles={tiles}
            selectedTileId={selectedTile?.id ?? ''}
            activePresetId={activePresetId}
            onSelectPreset={handleSelectPreset}
            onUploadFile={handleUploadFile}
            onChangeSliceConfig={handleChangeSliceConfig}
            onSelectTile={(id, openEditor) => {
              setSelectedTileId(id);
              if (openEditor) {
                const target = tiles.find((t) => t.id === id);
                if (target?.motionCategory !== 'water') {
                  setActiveTab('animate');
                  setMaskOverlay('off');
                } else {
                  setActiveTab('mask');
                  setMaskOverlay('magenta');
                }
              }
            }}
          />
        )}

        {activeTab === 'autotile' && (
          <BiomeAutoTilerView onSendToAnimator={handleSendAutoTileToAnimator} />
        )}

        {(activeTab === 'mask' || activeTab === 'animate') && selectedTile && activeFrameData && (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <TileInspectorPanel
              tile={selectedTile}
              section={activeTab}
              selectedRotorId={selectedRotorId}
              selectedTreadId={selectedTreadId}
              selectedSmokeId={selectedSmokeId}
              activeMaterialId={activeMaterialId}
              onSelectMaterialId={setActiveMaterialId}
              onAutoDetectMaterials={handleAutoDetectMaterials}
              onFillAllMaterial={handleFillAllMaterial}
              onUpdateTile={handleUpdateSelectedTile}
              onChangeMotionCategory={handleChangeMotionCategory}
              onRecomputeHsvMask={handleRecomputeHsvMask}
              onClearWaterMask={() =>
                handleUpdateSelectedTile({
                  waterMask: new Uint8Array(selectedTile.width * selectedTile.height),
                })
              }
              onClearFoamMask={() =>
                handleUpdateSelectedTile({
                  foamMask: new Uint8Array(selectedTile.width * selectedTile.height),
                })
              }
              onClearWindMask={() =>
                handleUpdateSelectedTile({
                  windMask: new Uint8Array(selectedTile.width * selectedTile.height),
                })
              }
              onClearEmissiveMask={() =>
                handleUpdateSelectedTile({
                  emissiveMask: new Uint8Array(selectedTile.width * selectedTile.height),
                })
              }
              onResetSpline={() =>
                handleUpdateSelectedTile({
                  splinePoints: [
                    { x: Math.round(selectedTile.width * 0.25), y: Math.round(selectedTile.height * 0.5) },
                    { x: Math.round(selectedTile.width * 0.5), y: Math.round(selectedTile.height * 0.36) },
                    { x: Math.round(selectedTile.width * 0.75), y: Math.round(selectedTile.height * 0.5) },
                  ],
                })
              }
              onActivateTool={(tool) => {
                setActiveTool(tool);
                if (tool === 'mask_brush' || tool === 'mask_eraser') {
                  if (maskOverlay === 'off') setMaskOverlay('magenta');
                }
              }}
              onSelectRotor={(id) => {
                setSelectedRotorId(id);
                setSelectedTreadId(null);
              }}
              onSelectTread={(id) => {
                setSelectedTreadId(id);
                setSelectedRotorId(null);
              }}
              onAddRotor={handleAddRotor}
              onDuplicateRotor={handleDuplicateRotor}
              onDeleteRotor={handleDeleteRotor}
              onUpdateRotor={handleUpdateRotor}
              onAddTread={handleAddTread}
              onDuplicateTread={handleDuplicateTread}
              onDeleteTread={handleDeleteTread}
              onUpdateTread={handleUpdateTread}
              onResetTreadLoop={handleResetTreadLoop}
              onSelectSmoke={(id) => setSelectedSmokeId(id)}
              onAddSmoke={handleAddSmoke}
              onDuplicateSmoke={handleDuplicateSmoke}
              onDeleteSmoke={handleDeleteSmoke}
              onUpdateSmoke={handleUpdateSmoke}
              onApplyWeatherToAll={handleApplyWeatherToAll}
            />

            <PixelEditorCanvas
              tile={selectedTile}
              renderedImageData={activeFrameData}
              activeTool={activeTool}
              brushSize={brushSize}
              maskOverlay={maskOverlay}
              activeMaterialId={activeMaterialId}
              showMaterialOverlay={showMaterialOverlay}
              showPixelGrid={showPixelGrid}
              showIsoGuide={showIsoGuide}
              isPlaying={isPlaying}
              selectedRotorId={selectedRotorId}
              selectedTreadId={selectedTreadId}
              selectedSmokeId={selectedSmokeId}
              onChangeTool={(tool) => {
                setActiveTool(tool);
                if (
                  (tool === 'mask_brush' || tool === 'mask_eraser') &&
                  maskOverlay === 'off'
                ) {
                  setMaskOverlay('magenta');
                }
              }}
              onChangeBrushSize={setBrushSize}
              onChangeMaskOverlay={setMaskOverlay}
              onToggleMaterialOverlay={() => setShowMaterialOverlay((v) => !v)}
              onTogglePixelGrid={() => setShowPixelGrid((v) => !v)}
              onToggleIsoGuide={() => setShowIsoGuide((v) => !v)}
              onTogglePlay={() => setIsPlaying((v) => !v)}
              onPickWaterColor={handlePickWaterColor}
              onPaintMask={handlePaintMask}
              onPaintMaterial={handlePaintMaterial}
              onUpdateSpline={(pts) => handleUpdateSelectedTile({ splinePoints: pts })}
              onUpdateSwirlCenter={(center) =>
                handleUpdateSelectedTile({ swirlCenter: center })
              }
              onSelectRotor={(id) => {
                setSelectedRotorId(id);
                setSelectedTreadId(null);
              }}
              onUpdateRotor={handleUpdateRotor}
              onSelectTread={(id) => {
                setSelectedTreadId(id);
                setSelectedRotorId(null);
              }}
              onUpdateTreadPoints={(treadId, points) =>
                handleUpdateTread(treadId, { points })
              }
              onSelectSmoke={(id) => setSelectedSmokeId(id)}
              onUpdateSmoke={handleUpdateSmoke}
            />

            <LoopPreviewPanel
              tile={selectedTile}
              frames={renderedFrames}
              currentFrame={currentFrame}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((v) => !v)}
              onSelectFrame={(idx) => {
                setIsPlaying(false);
                setCurrentFrame(idx);
              }}
              onChangeFps={(fps) => handleUpdateSelectedTile({ fps })}
            />
          </div>
        )}

        {activeTab === 'particles' && (
          <ParticleLabView
            tiles={tiles}
            selectedTileId={selectedTile?.id ?? ''}
          />
        )}

        {activeTab === 'forge' && (
          <SpriteForgeView
            tiles={tiles}
            selectedTileId={selectedTile?.id ?? ''}
          />
        )}

        {activeTab === 'rig' && <SkeletalRigView />}

        {activeTab === 'shatter' && <ShatterForgeView />}

        {activeTab === 'battle' && <BattleDirectorView />}

        {activeTab === 'chroma' && <ChromaRelightView />}

        {activeTab === 'voxel' && <VoxelTurntableView tiles={tiles} />}

        {activeTab === 'sandbox' && (
          <SceneSandboxView
            tiles={tiles}
            selectedTileId={selectedTile?.id ?? ''}
            onSelectTile={(id) => setSelectedTileId(id)}
            onApplyWeatherToAll={handleApplyWeatherToAll}
          />
        )}

        {activeTab === 'export' && selectedTile && (
          <GodotExportView
            source={source}
            sliceConfig={sliceConfig}
            tiles={tiles}
            selectedTile={selectedTile}
          />
        )}

        {/* Persistent Sliced Tile Thumbnail Strip (shown across Slice, Mask, and Animate stages) */}
        {activeTab !== 'export' &&
          activeTab !== 'sandbox' &&
          activeTab !== 'autotile' &&
          activeTab !== 'particles' &&
          activeTab !== 'forge' &&
          activeTab !== 'rig' &&
          activeTab !== 'shatter' &&
          activeTab !== 'battle' &&
          activeTab !== 'chroma' &&
          activeTab !== 'voxel' && (
          <TileThumbnailStrip
            tiles={tiles}
            selectedTileId={selectedTile?.id ?? ''}
            onSelectTile={(id) => {
              setSelectedTileId(id);
              setCurrentFrame(0);
            }}
            onToggleTileEnabled={handleToggleTileEnabled}
            onApplySettingsToAll={handleApplySettingsToAll}
          />
        )}
      </main>
    </div>
  );
}

export default App;
