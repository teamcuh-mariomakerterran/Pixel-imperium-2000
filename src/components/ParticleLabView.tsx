import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Flame,
  Layers,
  Pause,
  Play,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ParticleDepthMode,
  ParticleEffectType,
  ParticleLayerConfig,
  ParticlePresetCategory,
  ParticleSystemConfig,
  TileAnimationConfig,
} from '../types/studio';
import {
  buildParticleStripCanvas,
  PARTICLE_COLOR_THEMES,
  PARTICLE_EFFECT_LABELS,
  PARTICLE_SYSTEM_PRESETS,
  renderAllParticleFrames,
} from '../engine/particleEngine';
import {
  buildGodotParticleLightScript,
  buildGodotParticleSceneTscn,
  triggerCanvasPngDownload,
  triggerTextDownload,
} from '../engine/godotExporter';
import {
  generateIsometricNormalAndSpecularMaps,
  renderPointLightPreview,
} from '../engine/normalMapGenerator';
import { BUILTIN_BIOME_SHEETS, loadBiomeSheet } from '../engine/biomeLibrary';
import { DEFAULT_WEATHER_CONFIG } from '../engine/weatherAnimator';
import { getPlanePresetParams } from '../engine/mechanicalAnimator';

interface ParticleLabViewProps {
  tiles: TileAnimationConfig[];
  selectedTileId: string;
}

type PreviewChannel = 'lit_3d' | 'raw_3d' | 'front_only' | 'back_only' | 'particles_only' | 'emission';

interface BackdropProp {
  id: string;
  label: string;
  imageData: ImageData;
  normalImageData: ImageData;
  specularImageData: ImageData;
  shininess: number;
}

function buildSyntheticTileForNormals(
  imageData: ImageData,
  isWater: boolean,
): { normalImageData: ImageData; specularImageData: ImageData; shininess: number } {
  const w = imageData.width;
  const h = imageData.height;
  const total = w * h;
  const waterMask = new Uint8Array(total);
  const materialMask = new Uint8Array(total);
  if (isWater) {
    for (let i = 0; i < total; i++) {
      if (imageData.data[i * 4 + 3] >= 128) {
        waterMask[i] = 1;
        materialMask[i] = 1;
      }
    }
  }
  const dummyTile: TileAnimationConfig = {
    id: 'backdrop_dummy',
    row: 0,
    col: 0,
    label: 'Backdrop',
    enabled: true,
    width: w,
    height: h,
    sourceImageData: imageData,
    waterMask,
    foamMask: new Uint8Array(total),
    windMask: new Uint8Array(total),
    emissiveMask: new Uint8Array(total),
    materialMask,
    hsvMask: {
      targetH: 200,
      targetS: 50,
      targetV: 40,
      hTolerance: 35,
      sTolerance: 45,
      vTolerance: 45,
      protectDepthWalls: true,
    },
    motionCategory: 'water',
    waterLayerEnabled: isWater,
    mechanicalLayerEnabled: false,
    motionMode: 'diamond_ripple',
    frameCount: 8,
    fps: 8,
    amplitude: 1,
    wavelength: 12,
    sparkleIntensity: 40,
    waterlineBob: false,
    isoAxis: 'NE',
    flowCycles: 1,
    splinePoints: [],
    swirlCenter: { x: Math.round(w / 2), y: Math.round(h / 2) },
    swirlDirection: 1,
    swirlTwist: 2,
    foamDensity: 0,
    shorelineHighlights: false,
    rotors: [
      {
        id: 'r0',
        name: 'R',
        enabled: false,
        planePreset: 'top_face',
        cx: Math.round(w / 2),
        cy: Math.round(h / 2),
        innerHubRadius: 2,
        outerRadius: 10,
        direction: 1,
        symmetryCycles: 4,
        specularStreaks: 0,
        ...getPlanePresetParams('top_face'),
      },
    ],
    treads: [],
    wind: { enabled: false, amplitude: 1, direction: 1, gustCycles: 1, verticalWave: false },
    smokeEmitters: [],
    emissive: {
      enabled: false,
      pattern: 'pulse',
      intensity: 80,
      colorHex: '#FFFFFF',
      useSourceColor: true,
      bloomHalo: false,
      cycles: 1,
    },
    paletteLock: { mode: 'off', presetId: 'sweetie16', customHexList: '' },
    normalMap: {
      strength: 1.8,
      isoBevel: true,
      animateWaterNormals: false,
      animateRotorNormals: false,
      specularShininess: isWater ? 0.65 : 0.35,
      specularStrength: 1.15,
      defaultMaterial: isWater ? 1 : 0,
    },
    weather: { ...DEFAULT_WEATHER_CONFIG },
  };
  const maps = generateIsometricNormalAndSpecularMaps(imageData, dummyTile, 0);
  return { ...maps, shininess: dummyTile.normalMap.specularShininess };
}

function scaleImageDataNearest(src: ImageData, targetSize: number): ImageData {
  if (src.width === targetSize && src.height === targetSize) return src;
  const out = new ImageData(targetSize, targetSize);
  const s = src.data;
  const d = out.data;
  for (let y = 0; y < targetSize; y++) {
    const sy = Math.min(src.height - 1, Math.floor((y * src.height) / targetSize));
    for (let x = 0; x < targetSize; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x * src.width) / targetSize));
      const sp = (sy * src.width + sx) * 4;
      const dp = (y * targetSize + x) * 4;
      d[dp] = s[sp];
      d[dp + 1] = s[sp + 1];
      d[dp + 2] = s[sp + 2];
      d[dp + 3] = s[sp + 3];
    }
  }
  return out;
}

export const ParticleLabView: React.FC<ParticleLabViewProps> = ({
  tiles,
  selectedTileId,
}) => {
  const [sys, setSys] = useState<ParticleSystemConfig>(() => ({
    ...PARTICLE_SYSTEM_PRESETS[0].config,
    layers: PARTICLE_SYSTEM_PRESETS[0].config.layers.map((l) => ({ ...l })),
  }));
  const [selectedLayerId, setSelectedLayerId] = useState<string>(
    () => PARTICLE_SYSTEM_PRESETS[0].config.layers[0].id,
  );

  // Playback & Viewport state
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(3);
  const [previewChannel, setPreviewChannel] = useState<PreviewChannel>('lit_3d');
  const [ambientPct, setAmbientPct] = useState<number>(28);
  const [showAnchorCrosshair, setShowAnchorCrosshair] = useState<boolean>(true);
  const [copiedTscn, setCopiedTscn] = useState<boolean>(false);
  const [exportToast, setExportToast] = useState<string | null>(null);

  // Preset category filter & Backdrop test prop selection
  const [presetCategory, setPresetCategory] = useState<ParticlePresetCategory>('all');
  const [backdropKey, setBackdropKey] = useState<string>('biome:dense_forest');
  const [biomeBackdrops, setBiomeBackdrops] = useState<Record<string, ImageData>>({});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingAnchorRef = useRef<boolean>(false);

  // Preload 1 iconic tile from each of the 7 real biome sheets for instant testing!
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      BUILTIN_BIOME_SHEETS.map((def) =>
        loadBiomeSheet(def).then((loaded) => [
          def.id,
          loaded.cells[Math.min(def.defaultTileIndex, loaded.cells.length - 1)],
        ] as const),
      ),
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, ImageData> = {};
        for (const [id, cell] of entries) {
          if (cell) map[id] = cell;
        }
        setBiomeBackdrops(map);
      })
      .catch(() => {
        // Ignore gracefully if asset unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedLayer = useMemo(
    () => sys.layers.find((l) => l.id === selectedLayerId) ?? sys.layers[0] ?? null,
    [sys.layers, selectedLayerId],
  );

  const filteredPresets = useMemo(
    () =>
      presetCategory === 'all'
        ? PARTICLE_SYSTEM_PRESETS
        : PARTICLE_SYSTEM_PRESETS.filter((p) => p.category === presetCategory),
    [presetCategory],
  );

  const usesDissolve = useMemo(
    () => sys.layers.some((l) => l.enabled && l.effectType === 'pixel_dissolve'),
    [sys.layers],
  );

  // Resolve current test backdrop tile + its exact Normal & Specular maps!
  const activeBackdrop = useMemo<BackdropProp | null>(() => {
    if (backdropKey === 'none') return null;

    if (backdropKey.startsWith('tile:')) {
      const tid = backdropKey.slice(5);
      const tile =
        tiles.find((t) => t.id === tid) ??
        tiles.find((t) => t.id === selectedTileId) ??
        tiles[0];
      if (!tile) return null;
      const maps = generateIsometricNormalAndSpecularMaps(tile.sourceImageData, tile, 0);
      return {
        id: backdropKey,
        label: tile.label,
        imageData: tile.sourceImageData,
        normalImageData: maps.normalImageData,
        specularImageData: maps.specularImageData,
        shininess: tile.normalMap.specularShininess ?? 0.45,
      };
    }

    if (backdropKey.startsWith('biome:')) {
      const bid = backdropKey.slice(6);
      const def = BUILTIN_BIOME_SHEETS.find((b) => b.id === bid);
      const rawCell = biomeBackdrops[bid];
      if (!def || !rawCell) return null;
      const scaled = scaleImageDataNearest(rawCell, Math.min(128, sys.canvasSize));
      const maps = buildSyntheticTileForNormals(scaled, def.isWater);
      return {
        id: backdropKey,
        label: def.name,
        imageData: scaled,
        normalImageData: maps.normalImageData,
        specularImageData: maps.specularImageData,
        shininess: maps.shininess,
      };
    }

    return null;
  }, [backdropKey, tiles, selectedTileId, biomeBackdrops, sys.canvasSize]);

  // Pre-render all seamless 3D depth-split frames (passing active sprite when pixel_dissolve is enabled!)
  const dissolveSource = usesDissolve ? (activeBackdrop?.imageData ?? null) : null;
  const renderedFrames = useMemo(
    () => renderAllParticleFrames(sys, dissolveSource),
    [sys, dissolveSource],
  );

  useEffect(() => {
    if (currentFrame >= sys.frameCount) {
      setCurrentFrame(0);
    }
  }, [sys.frameCount, currentFrame]);

  useEffect(() => {
    if (!isPlaying) return;
    const ms = Math.max(30, Math.round(1000 / Math.max(1, sys.fps)));
    const id = window.setInterval(() => {
      setCurrentFrame((f) => (f + 1) % sys.frameCount);
    }, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, sys.fps, sys.frameCount]);

  // Render live 3D Occlusion + Real PointLight2D Normal/Specular Composite Canvas!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frame = renderedFrames[currentFrame % renderedFrames.length];
    if (!frame) return;

    const size = sys.canvasSize;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);

    const scratch = document.createElement('canvas');
    scratch.width = size;
    scratch.height = size;
    const sCtx = scratch.getContext('2d')!;
    sCtx.imageSmoothingEnabled = false;

    const drawImg = (img: ImageData, dx = 0, dy = 0) => {
      if (scratch.width !== img.width || scratch.height !== img.height) {
        scratch.width = img.width;
        scratch.height = img.height;
      }
      sCtx.clearRect(0, 0, scratch.width, scratch.height);
      sCtx.putImageData(img, 0, 0);
      ctx.drawImage(scratch, dx, dy);
    };

    if (previewChannel === 'front_only') {
      drawImg(frame.frontImageData);
    } else if (previewChannel === 'back_only') {
      drawImg(frame.backImageData);
    } else if (previewChannel === 'particles_only') {
      drawImg(frame.combinedImageData);
    } else if (previewChannel === 'emission') {
      ctx.fillStyle = '#04060A';
      ctx.fillRect(0, 0, size, size);
      drawImg(frame.emissionImageData);
    } else {
      // TRUE 3D SPACE-AWARE COMPOSITE:
      // 1) BackLayer (ry < 0) -> drawn FIRST behind object
      drawImg(frame.backImageData);

      // 2) Object / Test Tile -> drawn OVER BackLayer (hidden when pixel_dissolve replaces the sprite!)
      if (activeBackdrop && !usesDissolve) {
        const bx = Math.round((size - activeBackdrop.imageData.width) / 2);
        const by = Math.round((size - activeBackdrop.imageData.height) / 2);

        if (previewChannel === 'lit_3d') {
          const emptyEm = new ImageData(
            activeBackdrop.imageData.width,
            activeBackdrop.imageData.height,
          );
          const lx = frame.light.x - bx;
          const ly = frame.light.y - by;
          const litTile = renderPointLightPreview(
            activeBackdrop.imageData,
            activeBackdrop.normalImageData,
            emptyEm,
            lx,
            ly,
            {
              ambient: frame.light.active ? ambientPct / 100 : 1.0,
              lightZ: frame.light.z,
              intensity: frame.light.active ? frame.light.intensity : 0,
              radiusScale: Math.max(0.35, frame.light.radius / Math.max(32, activeBackdrop.imageData.width)),
              lightColor: frame.light.rgb,
              shininess: activeBackdrop.shininess,
            },
            activeBackdrop.specularImageData,
          );
          drawImg(litTile, bx, by);
        } else {
          drawImg(activeBackdrop.imageData, bx, by);
        }
      }

      // 3) FrontLayer (ry >= 0) -> drawn OVER Object (sweeping cleanly across the front!)
      drawImg(frame.frontImageData);
    }

    // Subtle draggable 3D Anchor Crosshair
    if (showAnchorCrosshair) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sys.anchorX - 5, sys.anchorY);
      ctx.lineTo(sys.anchorX + 5, sys.anchorY);
      ctx.moveTo(sys.anchorX, sys.anchorY - 5);
      ctx.lineTo(sys.anchorX, sys.anchorY + 5);
      ctx.stroke();
    }
  }, [
    renderedFrames,
    currentFrame,
    sys.canvasSize,
    sys.anchorX,
    sys.anchorY,
    activeBackdrop,
    usesDissolve,
    previewChannel,
    ambientPct,
    showAnchorCrosshair,
  ]);

  const updateAnchorFromPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(
        4,
        Math.min(sys.canvasSize - 4, Math.round(((e.clientX - rect.left) / rect.width) * sys.canvasSize)),
      );
      const y = Math.max(
        4,
        Math.min(sys.canvasSize - 4, Math.round(((e.clientY - rect.top) / rect.height) * sys.canvasSize)),
      );
      setSys((prev) => ({ ...prev, anchorX: x, anchorY: y }));
    },
    [sys.canvasSize],
  );

  // Layer CRUD helpers
  const handleSelectPreset = (presetId: string) => {
    const p = PARTICLE_SYSTEM_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setSys({
      ...p.config,
      layers: p.config.layers.map((l) => ({ ...l })),
    });
    setSelectedLayerId(p.config.layers[0]?.id ?? '');
    setCurrentFrame(0);
  };

  const handleUpdateLayer = (layerId: string, patch: Partial<ParticleLayerConfig>) => {
    setSys((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
    }));
  };

  const handleAddLayer = () => {
    const count = sys.layers.length + 1;
    const newLayer: ParticleLayerConfig = {
      id: `layer_${Date.now()}_${count}`,
      name: `VFX Layer ${count}`,
      enabled: true,
      effectType: 'orbital_helix',
      depthMode: '3d_orbit',
      offsetX: 0,
      offsetY: 0,
      radius: Math.round(sys.canvasSize * 0.28),
      height: Math.round(sys.canvasSize * 0.36),
      tiltDeg: 0,
      direction: count % 2 === 0 ? -1 : 1,
      speedCycles: 1,
      density: 72,
      pixelSize: 1,
      colorCore: '#F0F9FF',
      colorMid: '#38BDF8',
      colorOuter: '#6366F1',
      emissive: true,
      emitsLight: false,
      lightIntensity: 130,
      lightRadius: 84,
      lightZ: 24,
      lightFlicker: false,
    };
    setSys((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(newLayer.id);
  };

  const handleDuplicateLayer = (layerId: string) => {
    const orig = sys.layers.find((l) => l.id === layerId);
    if (!orig) return;
    const copy: ParticleLayerConfig = {
      ...orig,
      id: `layer_${Date.now()}_dup`,
      name: `${orig.name} Copy`,
      direction: orig.direction === 1 ? -1 : 1,
      emitsLight: false,
    };
    setSys((prev) => ({ ...prev, layers: [...prev.layers, copy] }));
    setSelectedLayerId(copy.id);
  };

  const handleDeleteLayer = (layerId: string) => {
    if (sys.layers.length <= 1) return;
    const next = sys.layers.filter((l) => l.id !== layerId);
    setSys((prev) => ({ ...prev, layers: next }));
    if (selectedLayerId === layerId) {
      setSelectedLayerId(next[0]?.id ?? '');
    }
  };

  // Godot 4 Export Builders
  const baseSlug = useMemo(
    () =>
      sys.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'isotide_vfx',
    [sys.name],
  );

  const sampleFrame = renderedFrames[0];

  const tscnContent = useMemo(
    () =>
      sampleFrame
        ? buildGodotParticleSceneTscn(sys, sampleFrame, baseSlug)
        : '',
    [sys, sampleFrame, baseSlug],
  );

  const lightScriptContent = useMemo(
    () =>
      sampleFrame
        ? buildGodotParticleLightScript(sys, sampleFrame)
        : '',
    [sys, sampleFrame],
  );

  const flashToast = (msg: string) => {
    setExportToast(msg);
    window.setTimeout(() => {
      setExportToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const handleDownloadChannel = (ch: 'front' | 'back' | 'combined' | 'emission') => {
    const strip = buildParticleStripCanvas(sys, renderedFrames, ch);
    triggerCanvasPngDownload(strip, `${baseSlug}_${ch}.png`);
    flashToast(`Downloaded ${baseSlug}_${ch}.png (${strip.width}×${strip.height})`);
  };

  const handleExportFullPrefab = () => {
    handleDownloadChannel('back');
    setTimeout(() => handleDownloadChannel('front'), 160);
    setTimeout(() => handleDownloadChannel('emission'), 320);
    setTimeout(() => triggerTextDownload(tscnContent, `${baseSlug}_vfx.tscn`), 480);
    if (sys.layers.some((l) => l.enabled && l.emitsLight && l.lightFlicker)) {
      setTimeout(() => triggerTextDownload(lightScriptContent, `${baseSlug}_light.gd`), 640);
    }
    flashToast(`Exported complete 3D Godot 4 VFX Prefab (${baseSlug}_vfx.tscn)`);
  };

  const handleCopyTscn = async () => {
    try {
      await navigator.clipboard.writeText(tscnContent);
      setCopiedTscn(true);
      setTimeout(() => setCopiedTscn(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const activeFrameObj = renderedFrames[currentFrame % renderedFrames.length];

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* LEFT PANEL: Legendary VFX Library + Stacked Layers + Fine Controls */}
      <aside className="w-[348px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        {/* Preset Library */}
        <div className="p-4 border-b border-[#1E2738] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                3D Isometric VFX Library
              </span>
            </div>
            <span className="text-[10px] font-mono text-sky-400">
              {PARTICLE_SYSTEM_PRESETS.length} Presets
            </span>
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'arcane', label: 'Arcane' },
                { id: 'nature', label: 'Nature' },
                { id: 'industrial', label: 'Mech' },
                { id: 'ambient', label: 'Life' },
              ] as Array<{ id: ParticlePresetCategory; label: string }>
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setPresetCategory(cat.id)}
                className={`flex-1 py-1 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                  presetCategory === cat.id
                    ? 'border-sky-500/80 bg-sky-500/20 text-sky-100'
                    : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5 max-h-[212px] overflow-y-auto pr-0.5">
            {filteredPresets.map((p) => {
              const active = sys.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p.id)}
                  title={p.tagline}
                  className={`px-2.5 py-2 rounded text-left border transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500/80 bg-sky-500/15 text-sky-100'
                      : 'border-[#1E2738] bg-[#0B0F17] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="text-[11px] font-semibold truncate">{p.label}</div>
                  <div className="text-[9px] text-slate-400 truncate mt-0.5">{p.tagline}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-Layer Stack Manager */}
        <div className="p-4 border-b border-[#1E2738] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Stacked Particle Layers ({sys.layers.length})
              </span>
            </div>
            <button
              type="button"
              onClick={handleAddLayer}
              className="flex items-center gap-1 px-2 py-1 rounded border border-sky-500/60 bg-sky-500/15 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add Layer
            </button>
          </div>

          <div className="space-y-1.5">
            {sys.layers.map((layer) => {
              const isSelected = layer.id === selectedLayer?.id;
              const depthLabel =
                layer.depthMode === '3d_orbit'
                  ? '3D Wrap'
                  : layer.depthMode === 'front'
                    ? 'Front'
                    : 'Behind';
              return (
                <div
                  key={layer.id}
                  onClick={() => setSelectedLayerId(layer.id)}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded border cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-sky-500 bg-sky-500/12'
                      : 'border-[#1E2738] bg-[#0B0F17] hover:border-slate-600'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUpdateLayer(layer.id, { enabled: !layer.enabled });
                    }}
                    className="text-slate-400 hover:text-slate-100 cursor-pointer"
                    title="Toggle layer visibility"
                  >
                    {layer.enabled ? (
                      <Eye className="w-3.5 h-3.5 text-sky-400" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                    )}
                  </button>

                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20"
                    style={{ backgroundColor: layer.colorMid }}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-slate-100 truncate">{layer.name}</div>
                    <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
                      <span
                        className={
                          layer.depthMode === '3d_orbit'
                            ? 'text-emerald-400'
                            : layer.depthMode === 'front'
                              ? 'text-sky-400'
                              : 'text-amber-400'
                        }
                      >
                        {depthLabel}
                      </span>
                      {layer.emitsLight && <span className="text-amber-300">· Light2D</span>}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDuplicateLayer(layer.id);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-200 cursor-pointer"
                    title="Duplicate layer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {sys.layers.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteLayer(layer.id);
                      }}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Delete layer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Layer Detailed Parameters */}
        {selectedLayer && (
          <div className="p-4 space-y-4">
            {/* Effect Type & 3D Depth Mode */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={selectedLayer.name}
                  onChange={(e) => handleUpdateLayer(selectedLayer.id, { name: e.target.value })}
                  className="flex-1 px-2 py-1 rounded bg-[#0B0F17] border border-[#1E2738] text-xs font-semibold text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Effect Generator
                </label>
                <select
                  value={selectedLayer.effectType}
                  onChange={(e) =>
                    handleUpdateLayer(selectedLayer.id, {
                      effectType: e.target.value as ParticleEffectType,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[#0B0F17] border border-[#1E2738] text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                >
                  {PARTICLE_EFFECT_LABELS.map((eff) => (
                    <option key={eff.id} value={eff.id}>
                      {eff.label} — {eff.desc}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3D Spatial Depth Occlusion Control */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
                    3D Object Depth & Occlusion
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: '3d_orbit', label: '3D Wrap' },
                      { id: 'front', label: 'Front Only' },
                      { id: 'behind', label: 'Behind Only' },
                    ] as Array<{ id: ParticleDepthMode; label: string }>
                  ).map((dm) => (
                    <button
                      key={dm.id}
                      type="button"
                      onClick={() => handleUpdateLayer(selectedLayer.id, { depthMode: dm.id })}
                      className={`py-1.5 px-1.5 rounded text-[11px] font-medium border cursor-pointer ${
                        selectedLayer.depthMode === dm.id
                          ? 'border-emerald-400 bg-emerald-500/18 text-emerald-200'
                          : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {dm.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                  {selectedLayer.depthMode === '3d_orbit'
                    ? 'Rear half (ry < 0) goes to BackLayer behind the object; front half (ry ≥ 0) wraps across FrontLayer!'
                    : selectedLayer.depthMode === 'front'
                      ? 'Always renders in FrontLayer (z_index = +1) over the object.'
                      : 'Always renders in BackLayer (z_index = -1) behind the object.'}
                </p>
              </div>
            </div>

            {/* Geometry, Angle & Position */}
            <div className="space-y-2.5 pt-3 border-t border-[#1E2738]">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                3D Geometry, Position & Speed
              </span>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-slate-400">Offset X</span>
                    <span className="font-mono text-slate-200">{selectedLayer.offsetX}px</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={selectedLayer.offsetX}
                    onChange={(e) =>
                      handleUpdateLayer(selectedLayer.id, { offsetX: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-slate-400">Offset Y</span>
                    <span className="font-mono text-slate-200">{selectedLayer.offsetY}px</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={selectedLayer.offsetY}
                    onChange={(e) =>
                      handleUpdateLayer(selectedLayer.id, { offsetY: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-slate-400">Orbit Radius</span>
                    <span className="font-mono text-slate-200">{selectedLayer.radius}px</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={72}
                    value={selectedLayer.radius}
                    onChange={(e) =>
                      handleUpdateLayer(selectedLayer.id, { radius: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-slate-400">Height Z</span>
                    <span className="font-mono text-slate-200">{selectedLayer.height}px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={96}
                    value={selectedLayer.height}
                    onChange={(e) =>
                      handleUpdateLayer(selectedLayer.id, { height: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-slate-400">
                      {selectedLayer.effectType === 'fluid_jet' ||
                      selectedLayer.effectType === 'jet_thruster'
                        ? 'Aim Angle'
                        : 'Tilt / Lean'}
                    </span>
                    <span className="font-mono text-slate-200">{selectedLayer.tiltDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={
                      selectedLayer.effectType === 'fluid_jet' ||
                      selectedLayer.effectType === 'jet_thruster'
                        ? -180
                        : -55
                    }
                    max={
                      selectedLayer.effectType === 'fluid_jet' ||
                      selectedLayer.effectType === 'jet_thruster'
                        ? 180
                        : 55
                    }
                    value={selectedLayer.tiltDeg}
                    onChange={(e) =>
                      handleUpdateLayer(selectedLayer.id, { tiltDeg: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-slate-400">Density</span>
                    <span className="font-mono text-slate-200">{selectedLayer.density}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={selectedLayer.density}
                    onChange={(e) =>
                      handleUpdateLayer(selectedLayer.id, { density: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>

              {(selectedLayer.effectType === 'fluid_jet' ||
                selectedLayer.effectType === 'lava_burst' ||
                selectedLayer.effectType === 'steam_plume' ||
                selectedLayer.effectType === 'jet_thruster' ||
                selectedLayer.effectType === 'jump_jet_dust' ||
                selectedLayer.effectType === 'void_miasma' ||
                selectedLayer.effectType === 'glow_cap_spores' ||
                selectedLayer.effectType === 'blowing_sand') && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] mb-0.5">
                      <span className="text-slate-400">
                        {selectedLayer.effectType === 'glow_cap_spores'
                          ? 'Burst / Puff'
                          : 'Spread / Width'}
                      </span>
                      <span className="font-mono text-slate-200">
                        {selectedLayer.spread ?? 45}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={selectedLayer.spread ?? 45}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { spread: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-400"
                    />
                  </div>

                  {(selectedLayer.effectType === 'fluid_jet' ||
                    selectedLayer.effectType === 'lava_burst') && (
                    <div>
                      <div className="flex justify-between text-[11px] mb-0.5">
                        <span className="text-slate-400">Gravity Pull</span>
                        <span className="font-mono text-slate-200">
                          {selectedLayer.gravity ?? 70}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={selectedLayer.gravity ?? 70}
                        onChange={(e) =>
                          handleUpdateLayer(selectedLayer.id, {
                            gravity: Number(e.target.value),
                          })
                        }
                        className="w-full accent-emerald-400"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-slate-400 mr-1">Px</span>
                  {([1, 2, 3] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleUpdateLayer(selectedLayer.id, { pixelSize: sz })}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                        selectedLayer.pixelSize === sz
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-[#1E2738] bg-[#0B0F17] text-slate-400'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateLayer(selectedLayer.id, {
                        direction: selectedLayer.direction === 1 ? -1 : 1,
                      })
                    }
                    className="px-2 py-0.5 rounded text-[10px] font-mono border border-[#1E2738] bg-[#0B0F17] text-slate-300 hover:border-sky-500 cursor-pointer"
                  >
                    {selectedLayer.direction === 1 ? 'CW ↻' : 'CCW ↺'}
                  </button>
                  {([1, 2, 3] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => handleUpdateLayer(selectedLayer.id, { speedCycles: sp })}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                        selectedLayer.speedCycles === sp
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-[#1E2738] bg-[#0B0F17] text-slate-400'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Color Palette */}
            <div className="space-y-2 pt-3 border-t border-[#1E2738]">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                3-Stop Pixel Color Ramp
              </span>
              <div className="flex flex-wrap gap-1">
                {PARTICLE_COLOR_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() =>
                      handleUpdateLayer(selectedLayer.id, {
                        colorCore: th.core,
                        colorMid: th.mid,
                        colorOuter: th.outer,
                      })
                    }
                    title={th.label}
                    className="flex items-center gap-0.5 p-1 rounded border border-[#1E2738] bg-[#0B0F17] hover:border-sky-400 cursor-pointer"
                  >
                    <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: th.core }} />
                    <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: th.mid }} />
                    <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: th.outer }} />
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                {(
                  [
                    { key: 'colorCore', label: 'Core' },
                    { key: 'colorMid', label: 'Mid' },
                    { key: 'colorOuter', label: 'Outer' },
                  ] as const
                ).map((c) => (
                  <label
                    key={c.key}
                    className="flex items-center gap-1.5 px-2 py-1 rounded border border-[#1E2738] bg-[#0B0F17] text-[10px] text-slate-300 cursor-pointer"
                  >
                    <input
                      type="color"
                      value={selectedLayer[c.key]}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { [c.key]: e.target.value })
                      }
                      className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                    />
                    <span>{c.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Dynamic Godot 4 PointLight2D Emission Properties */}
            <div className="space-y-2.5 pt-3 border-t border-[#1E2738]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-amber-300">
                  <Flame className="w-3.5 h-3.5" />
                  <span className="text-[11px] font-semibold">Godot PointLight2D & Glow</span>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedLayer.emissive}
                    onChange={(e) =>
                      handleUpdateLayer(selectedLayer.id, { emissive: e.target.checked })
                    }
                  />
                  <span>HDR Bloom</span>
                </label>
              </div>

              <label className="flex items-center gap-2 p-2 rounded border border-amber-500/40 bg-amber-500/10 text-xs text-amber-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedLayer.emitsLight}
                  onChange={(e) =>
                    handleUpdateLayer(selectedLayer.id, { emitsLight: e.target.checked })
                  }
                />
                <span>Emit Dynamic Light (illuminates Normal & Specular Maps!)</span>
              </label>

              {selectedLayer.emitsLight && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px]">
                        <span className="text-slate-400">Energy</span>
                        <span className="font-mono text-amber-300">
                          {selectedLayer.lightIntensity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={220}
                        value={selectedLayer.lightIntensity}
                        onChange={(e) =>
                          handleUpdateLayer(selectedLayer.id, {
                            lightIntensity: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px]">
                        <span className="text-slate-400">Radius</span>
                        <span className="font-mono text-amber-300">
                          {selectedLayer.lightRadius}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={160}
                        value={selectedLayer.lightRadius}
                        onChange={(e) =>
                          handleUpdateLayer(selectedLayer.id, {
                            lightRadius: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-400"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-slate-400">Light Height Z</span>
                        <span className="font-mono text-amber-300">{selectedLayer.lightZ}</span>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={64}
                        value={selectedLayer.lightZ}
                        onChange={(e) =>
                          handleUpdateLayer(selectedLayer.id, {
                            lightZ: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer pt-2">
                      <input
                        type="checkbox"
                        checked={selectedLayer.lightFlicker}
                        onChange={(e) =>
                          handleUpdateLayer(selectedLayer.id, {
                            lightFlicker: e.target.checked,
                          })
                        }
                      />
                      <span>Flicker</span>
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </aside>

      {/* CENTER STAGE: Live 3D Occlusion + Normal/Specular Lighting Test Stage */}
      <section className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#090D14]">
        {/* Top Stage Controls */}
        <div className="px-4 py-2 border-b border-[#1E2738] bg-[#0F1420] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Test Object / Tile Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Test On:</span>
              <select
                value={backdropKey}
                onChange={(e) => setBackdropKey(e.target.value)}
                className="px-2 py-1 rounded bg-[#0B0F17] border border-[#232F44] text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              >
                <option value="none">Standalone (No Object)</option>
                <optgroup label="Your Biome Tiles">
                  {BUILTIN_BIOME_SHEETS.map((b) => (
                    <option key={b.id} value={`biome:${b.id}`}>
                      {b.name}
                    </option>
                  ))}
                </optgroup>
                {tiles.length > 0 && (
                  <optgroup label="Current Sheet Tiles">
                    {tiles.slice(0, 16).map((t) => (
                      <option key={t.id} value={`tile:${t.id}`}>
                        {t.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {/* Channel View Switcher */}
            <div className="flex items-center p-0.5 rounded bg-[#0B0F17] border border-[#1E2738]">
              {(
                [
                  { id: 'lit_3d', label: 'Lit 3D' },
                  { id: 'raw_3d', label: 'Raw 3D' },
                  { id: 'front_only', label: 'Front (+1)' },
                  { id: 'back_only', label: 'Back (-1)' },
                  { id: 'particles_only', label: 'VFX Only' },
                  { id: 'emission', label: 'Glow' },
                ] as Array<{ id: PreviewChannel; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewChannel(tab.id)}
                  className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                    previewChannel === tab.id
                      ? tab.id === 'lit_3d'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-[#1D2638] text-sky-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500 text-slate-950 font-semibold text-xs hover:bg-sky-400 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <div className="flex items-center border border-[#232F44] rounded overflow-hidden">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, z - 1))}
                className="p-1 bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-[11px] font-mono text-slate-200 bg-[#0B0F17]">
                {zoom}×
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(6, z + 1))}
                className="p-1 bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Global Timing & Lighting Bar */}
        <div className="px-4 py-1.5 border-b border-[#1E2738] bg-[#0D121C] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Canvas</span>
              {([64, 96, 128, 160] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    setSys((prev) => ({
                      ...prev,
                      canvasSize: sz,
                      anchorX: Math.round(sz / 2),
                      anchorY: Math.round(sz * 0.58),
                    }))
                  }
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] border cursor-pointer ${
                    sys.canvasSize === sz
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-[#1E2738] bg-[#0B0F17] text-slate-400'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Frames</span>
              {([8, 12, 16] as const).map((fc) => (
                <button
                  key={fc}
                  type="button"
                  onClick={() => setSys((prev) => ({ ...prev, frameCount: fc }))}
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] border cursor-pointer ${
                    sys.frameCount === fc
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-[#1E2738] bg-[#0B0F17] text-slate-400'
                  }`}
                >
                  {fc}f
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">FPS</span>
              <input
                type="range"
                min={6}
                max={24}
                value={sys.fps}
                onChange={(e) => setSys((prev) => ({ ...prev, fps: Number(e.target.value) }))}
                className="w-16 accent-sky-400"
              />
              <span className="font-mono text-slate-200 w-5">{sys.fps}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {previewChannel === 'lit_3d' && (
              <div className="flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-slate-400">Ambient</span>
                <input
                  type="range"
                  min={8}
                  max={85}
                  value={ambientPct}
                  onChange={(e) => setAmbientPct(Number(e.target.value))}
                  className="w-16 accent-amber-400"
                />
                <span className="font-mono text-slate-200 w-7">{ambientPct}%</span>
              </div>
            )}

            <label className="flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showAnchorCrosshair}
                onChange={(e) => setShowAnchorCrosshair(e.target.checked)}
              />
              <span>Anchor</span>
            </label>
          </div>
        </div>

        {/* Interactive Pixel-Snapped Viewport */}
        <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-6">
          <div
            className={`inline-block rounded-lg border border-[#243046] shadow-2xl ${
              previewChannel === 'lit_3d' || previewChannel === 'emission'
                ? 'bg-[#05080F]'
                : 'bg-checkerboard'
            }`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                draggingAnchorRef.current = true;
                updateAnchorFromPointer(e);
              }}
              onPointerMove={(e) => {
                if (draggingAnchorRef.current) {
                  updateAnchorFromPointer(e);
                }
              }}
              onPointerUp={() => {
                draggingAnchorRef.current = false;
              }}
              className="pixelated block cursor-move select-none"
              style={{
                width: `${sys.canvasSize * zoom}px`,
                height: `${sys.canvasSize * zoom}px`,
                imageRendering: 'pixelated',
              }}
            />
          </div>
        </div>

        {/* Frame Filmstrip Scrubber + Status */}
        <div className="px-4 py-2 border-t border-[#1E2738] bg-[#0F1420] space-y-1.5">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {renderedFrames.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentFrame(idx);
                }}
                className={`px-2 py-1 rounded font-mono text-[10px] border cursor-pointer shrink-0 ${
                  currentFrame === idx
                    ? 'border-sky-400 bg-sky-500/25 text-sky-100 font-semibold'
                    : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                F{idx + 1}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>Drag canvas to move 3D wrap anchor ({sys.anchorX}, {sys.anchorY})</span>
            <span>
              Back(-1): {activeFrameObj?.backPixelCount ?? 0}px · Front(+1):{' '}
              {activeFrameObj?.frontPixelCount ?? 0}px
            </span>
          </div>
        </div>
      </section>

      {/* RIGHT PANEL: Godot 4 Split-Layer Prefab & Dynamic Light2D Exporter */}
      <aside className="w-[320px] shrink-0 border-l border-[#1E2738] bg-[#111621] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Godot 4 VFX Prefab Export</h2>
              <span className="text-[10px] font-mono text-emerald-400">3D Split Ready</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Exports separate <strong className="text-slate-200">Back (-1)</strong> and{' '}
              <strong className="text-slate-200">Front (+1)</strong> strips + a ready-to-drop{' '}
              <code className="text-sky-300">.tscn</code> scene with{' '}
              <code className="text-amber-300">PointLight2D</code> so nearby Normal & Specular maps light up automatically.
            </p>
          </div>

          <input
            type="text"
            value={sys.name}
            onChange={(e) => setSys((prev) => ({ ...prev, name: e.target.value }))}
            className="w-full px-2.5 py-1.5 rounded bg-[#0B0F17] border border-[#232F44] text-xs font-medium text-slate-100 focus:outline-none focus:border-sky-400"
            placeholder="VFX Prefab Name"
          />

          <button
            type="button"
            onClick={handleExportFullPrefab}
            className="w-full py-2 px-3 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full Godot 4 VFX Bundle
          </button>

          {exportToast && (
            <div className="text-[11px] text-emerald-300 font-medium">{exportToast}</div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleDownloadChannel('front')}
              className="py-1.5 px-2 rounded border border-sky-500/50 bg-sky-500/10 text-[11px] text-sky-200 hover:bg-sky-500/20 cursor-pointer"
            >
              _front.png (+1)
            </button>
            <button
              type="button"
              onClick={() => handleDownloadChannel('back')}
              className="py-1.5 px-2 rounded border border-emerald-500/50 bg-emerald-500/10 text-[11px] text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
            >
              _back.png (-1)
            </button>
            <button
              type="button"
              onClick={() => handleDownloadChannel('combined')}
              className="py-1.5 px-2 rounded border border-[#27354E] bg-[#0B0F17] text-[11px] text-slate-200 hover:border-slate-500 cursor-pointer"
            >
              _combined.png
            </button>
            <button
              type="button"
              onClick={() => handleDownloadChannel('emission')}
              className="py-1.5 px-2 rounded border border-amber-500/50 bg-amber-500/10 text-[11px] text-amber-200 hover:bg-amber-500/20 cursor-pointer"
            >
              _emission.png
            </button>
          </div>
        </div>

        {/* Generated .tscn Scene Preview */}
        <div className="px-4 py-2 border-b border-[#1E2738] bg-[#0D121C] flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
            <FileCode2 className="w-3.5 h-3.5 text-sky-400" />
            <span>{baseSlug}_vfx.tscn</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyTscn}
              className="flex items-center gap-1 px-2 py-1 rounded border border-[#27354E] bg-[#0B0F17] text-[10px] text-slate-200 hover:border-sky-400 cursor-pointer"
            >
              {copiedTscn ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => triggerTextDownload(tscnContent, `${baseSlug}_vfx.tscn`)}
              className="flex items-center gap-1 px-2 py-1 rounded border border-sky-500/60 bg-sky-500/15 text-[10px] text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              .tscn
            </button>
          </div>
        </div>

        <pre className="flex-1 min-h-0 p-3 text-[10px] leading-relaxed font-mono text-slate-300 bg-[#080B12] overflow-auto">
          {tscnContent}
        </pre>
      </aside>
    </div>
  );
};
