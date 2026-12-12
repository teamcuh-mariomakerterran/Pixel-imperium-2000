import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Building2,
  Check,
  Compass,
  Copy,
  Dices,
  Download,
  Eraser,
  FileCode2,
  Hammer,
  Moon,
  Move3d,
  Paintbrush,
  Pause,
  Pipette,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ArchitectConfig,
  RenderedVoxelFrame,
  TileAnimationConfig,
  VoxelInflationProfile,
  VoxelModelPresetId,
  VoxelPlaybackMode,
  VoxelRenderConfig,
  VoxelToolMode,
  VoxelViewChannel,
  VoxelVolume,
} from '../types/studio';
import {
  bakeVoxelAoAndRadiosity,
  buildGodot8DirControllerScript,
  buildGodot8DirSpriteFramesTres,
  buildVoxelAtlasCanvas,
  buildVoxelPresetModel,
  cloneVoxelVolume,
  DEFAULT_VOXEL_RENDER_CONFIG,
  FACE_NORMALS,
  inflateSpriteToVoxelVolume,
  ISO_8_DIRECTIONS,
  render8DirVoxelFrames,
  renderTurntableVoxelFrames,
  renderTurretSweepVoxelFrames,
  renderVoxelAngle,
  setVoxel,
  unpackVoxelIdx,
  VOXEL_MODEL_PRESETS,
} from '../engine/voxelTurntableEngine';
import {
  ARCHITECT_CATEGORIES,
  ARCHITECT_THEMES,
  buildGodotArchitectPrefabTscn,
  DEFAULT_ARCHITECT_CONFIG,
  generateProceduralArchitecture,
} from '../engine/proceduralArchitectEngine';
import { parseHexColor } from '../engine/paletteQuantizer';
import { BUILTIN_BIOME_SHEETS, loadBiomeSheet } from '../engine/biomeLibrary';
import { triggerCanvasPngDownload, triggerTextDownload } from '../engine/godotExporter';

interface VoxelTurntableViewProps {
  tiles: TileAnimationConfig[];
}

interface InflateSourceOption {
  id: string;
  label: string;
  imageData: ImageData;
}

const QUICK_SWATCHES = [
  { label: 'Armor Steel', hex: '#7A8CA8' },
  { label: 'Neon Cyan', hex: '#38E1FF' },
  { label: 'Cyber Magenta', hex: '#F43FB4' },
  { label: 'Reactor Gold', hex: '#FFA02D' },
  { label: 'Tactical Orange', hex: '#EA580C' },
  { label: 'Plasma Green', hex: '#34D399' },
  { label: 'Dark Hull', hex: '#2C3648' },
  { label: 'Bright Core', hex: '#F0F9FF' },
];

const CompassThumbCanvas: React.FC<{ imageData: ImageData; size?: number }> = ({
  imageData,
  size = 54,
}) => {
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
      style={{ width: size, height: size, objectFit: 'contain' }}
    />
  );
};

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export const VoxelTurntableView: React.FC<VoxelTurntableViewProps> = ({ tiles }) => {
  const [labMode, setLabMode] = useState<'sculpt' | 'architect'>('architect');
  const [architectCfg, setArchitectCfg] = useState<ArchitectConfig>(DEFAULT_ARCHITECT_CONFIG);
  const [activePreset, setActivePreset] = useState<VoxelModelPresetId | 'inflated' | 'architect'>(
    'architect',
  );
  const [volume, setVolume] = useState<VoxelVolume>(() =>
    generateProceduralArchitecture(DEFAULT_ARCHITECT_CONFIG),
  );
  const [volumeVersion, setVolumeVersion] = useState<number>(0);
  const [undoStack, setUndoStack] = useState<VoxelVolume[]>([]);

  const [cfg, setCfg] = useState<VoxelRenderConfig>(DEFAULT_VOXEL_RENDER_CONFIG);
  const [channel, setChannel] = useState<VoxelViewChannel>('composite');
  const [playbackMode, setPlaybackMode] = useState<VoxelPlaybackMode>('free_orbit');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(4);

  // Interactive 3D Sculpt & Paint tools
  const [tool, setTool] = useState<VoxelToolMode>('orbit');
  const [brushHex, setBrushHex] = useState<string>('#38E1FF');
  const [mirrorX, setMirrorX] = useState<boolean>(true);

  // 2D -> 3D Sprite Inflator state
  const [biomeOptions, setBiomeOptions] = useState<InflateSourceOption[]>([]);
  const [inflateSourceId, setInflateSourceId] = useState<string>('');
  const [inflateProfile, setInflateProfile] = useState<VoxelInflationProfile>('cylindrical_unit');
  const [inflateThickness, setInflateThickness] = useState<number>(80);

  // Godot Export state
  const [assetName, setAssetName] = useState<string>('scifi_bunker_6837');
  const [codeTab, setCodeTab] = useState<'tres' | 'gd' | 'tscn'>('tscn');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
  }>({ active: false, startX: 0, startY: 0, startYaw: 35, startPitch: 30 });

  // Load biome tiles once for 2D->3D Sprite Inflation
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      BUILTIN_BIOME_SHEETS.map(async (def): Promise<InflateSourceOption | null> => {
        try {
          const loaded = await loadBiomeSheet(def);
          const cell = loaded.cells[def.defaultTileIndex] ?? loaded.cells[0];
          if (!cell) return null;
          return { id: `biome:${def.id}`, label: def.shortName, imageData: cell };
        } catch {
          return null;
        }
      }),
    ).then((items) => {
      if (cancelled) return;
      const valid = items.filter((x): x is InflateSourceOption => x !== null);
      setBiomeOptions(valid);
      if (valid[0] && !inflateSourceId) {
        setInflateSourceId(valid[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const inflateSources = useMemo<InflateSourceOption[]>(() => {
    return [
      ...tiles.slice(0, 12).map((t) => ({
        id: `tile:${t.id}`,
        label: `Sheet: ${t.label}`,
        imageData: t.sourceImageData,
      })),
      ...biomeOptions,
    ];
  }, [tiles, biomeOptions]);

  useEffect(() => {
    if (!inflateSourceId && inflateSources[0]) {
      setInflateSourceId(inflateSources[0].id);
    }
  }, [inflateSources, inflateSourceId]);

  const applyArchitectUpdate = (patch: Partial<ArchitectConfig>) => {
    const nextCfg: ArchitectConfig = { ...architectCfg, ...patch };
    setArchitectCfg(nextCfg);
    setActivePreset('architect');
    setUndoStack([]);
    const nextVol = generateProceduralArchitecture(nextCfg);
    setVolume(nextVol);
    setVolumeVersion((v) => v + 1);
    setCfg((prev) => ({
      ...prev,
      turretYawDeg: 0,
      nightMode: nextCfg.category === 'cyber_tower',
      yawDeg: nextCfg.category === 'cyber_tower' || nextCfg.category === 'scifi_bunker' ? 45 : 35,
    }));
    setAssetName(`${nextCfg.category}_${nextCfg.seed}`);
  };

  const handleLoadPreset = (id: VoxelModelPresetId) => {
    setActivePreset(id);
    setUndoStack([]);
    const nextVol = buildVoxelPresetModel(id);
    setVolume(nextVol);
    setVolumeVersion((v) => v + 1);
    setCfg((prev) => ({
      ...prev,
      turretYawDeg: 0,
      nightMode: id === 'cyber_tower',
      yawDeg: id === 'cyber_tower' ? 45 : 35,
    }));
    setAssetName(
      id === 'siege_mech'
        ? 'valkyrie_siege_mech'
        : id === 'hover_tank'
          ? 'vanguard_hover_tank'
          : 'neo_tokyo_tower',
    );
  };

  const handleInflate2DSprite = () => {
    const src = inflateSources.find((s) => s.id === inflateSourceId) ?? inflateSources[0];
    if (!src) return;
    setActivePreset('inflated');
    setUndoStack([]);
    const nextVol = inflateSpriteToVoxelVolume(src.imageData, inflateProfile, inflateThickness);
    setVolume(nextVol);
    setVolumeVersion((v) => v + 1);
    setCfg((prev) => ({ ...prev, turretYawDeg: 0, yawDeg: 35 }));
    const clean = src.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    setAssetName(`${clean}_3d_voxel`);
  };

  // Playback Ticker (8-Dir Step, 16-Frame Turntable, or Independent Turret Sweep!)
  useEffect(() => {
    if (!isPlaying) return;
    const ms = playbackMode === 'eight_dir' ? 420 : 95;
    const timer = window.setInterval(() => {
      if (playbackMode === 'eight_dir') {
        setCfg((p) => {
          const curIdx = ISO_8_DIRECTIONS.findIndex(
            (d) => Math.abs(((d.yawDeg - p.yawDeg + 540) % 360) - 180) < 23,
          );
          const nextDir = ISO_8_DIRECTIONS[(curIdx + 1) % ISO_8_DIRECTIONS.length];
          return { ...p, yawDeg: nextDir.yawDeg };
        });
      } else if (playbackMode === 'turret_sweep' && volume.hasTurret) {
        setCfg((p) => ({
          ...p,
          turretYawDeg: ((p.turretYawDeg + 180 + 15) % 360) - 180,
        }));
      } else {
        setCfg((p) => ({ ...p, yawDeg: (p.yawDeg + 12) % 360 }));
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackMode, volume.hasTurret]);

  // Real-time Main 3D DDA Raytraced Frame (2-4ms!)
  const mainFrame = useMemo<RenderedVoxelFrame>(() => {
    return renderVoxelAngle(volume, cfg, `${Math.round(cfg.yawDeg)}°`);
  }, [volume, volumeVersion, cfg]);

  // Live 8-Direction Isometric Compass Strip (cached cleanly when shading/volume/turret changes, independent of free yaw orbit!)
  const compassFrames = useMemo<RenderedVoxelFrame[]>(() => {
    return render8DirVoxelFrames(volume, {
      ...cfg,
      canvasSize: 64,
    });
  }, [
    volume,
    volumeVersion,
    cfg.pitchDeg,
    cfg.turretYawDeg,
    cfg.sunYawDeg,
    cfg.sunElevDeg,
    cfg.selfShadows,
    cfg.aoStrength,
    cfg.radiosityStrength,
    cfg.bayerDither,
    cfg.celBands,
    cfg.silhouetteOutline,
    cfg.interiorCreases,
    cfg.rimLight,
    cfg.ambientLevel,
    cfg.nightMode,
  ]);

  // Paint active channel onto crisp pixelated main canvas
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const img =
      channel === 'normal'
        ? mainFrame.normalImageData
        : channel === 'depth'
          ? mainFrame.depthImageData
          : channel === 'emission'
            ? mainFrame.emissionImageData
            : mainFrame.albedoImageData;
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.putImageData(img, 0, 0);
  }, [mainFrame, channel]);

  // Interactive 3D Voxel Click-to-Sculpt using exact raytraced pickVoxelIndex & pickFaceCode!
  const handleSculptAtPointer = (clientX: number, clientY: number) => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = Math.floor(((clientX - rect.left) / rect.width) * cfg.canvasSize);
    const py = Math.floor(((clientY - rect.top) / rect.height) * cfg.canvasSize);
    if (px < 0 || px >= cfg.canvasSize || py < 0 || py >= cfg.canvasSize) return;

    const pIdx = py * cfg.canvasSize + px;
    const hitIdx = mainFrame.pickVoxelIndex[pIdx];
    const hitFace = mainFrame.pickFaceCode[pIdx];
    if (hitIdx < 0) return;

    const { x, y, z } = unpackVoxelIdx(volume, hitIdx);

    if (tool === 'eyedropper') {
      const hex = rgbToHex(
        volume.rgb[hitIdx * 3],
        volume.rgb[hitIdx * 3 + 1],
        volume.rgb[hitIdx * 3 + 2],
      );
      setBrushHex(hex);
      setTool('paint');
      return;
    }

    const rgb = parseHexColor(brushHex) ?? [56, 225, 255];
    const hitPart: 0 | 1 = volume.part[hitIdx] === 1 ? 1 : 0;

    setUndoStack((prev) => [...prev.slice(-14), cloneVoxelVolume(volume)]);
    const nextVol = cloneVoxelVolume(volume);

    const applyAt = (tx: number, ty: number, tz: number) => {
      if (tool === 'carve') {
        setVoxel(nextVol, tx, ty, tz, 0, 0, 0, 0, 0);
      } else if (tool === 'paint') {
        setVoxel(nextVol, tx, ty, tz, rgb[0], rgb[1], rgb[2], 1, hitPart);
      } else if (tool === 'glow') {
        setVoxel(nextVol, tx, ty, tz, rgb[0], rgb[1], rgb[2], 2, hitPart);
      } else if (tool === 'add' && hitFace >= 0 && hitFace < 6) {
        const fn = FACE_NORMALS[hitFace];
        setVoxel(nextVol, tx + fn[0], ty + fn[1], tz + fn[2], rgb[0], rgb[1], rgb[2], 1, hitPart);
      }
    };

    applyAt(x, y, z);
    if (mirrorX) {
      const mx = nextVol.sizeX - 1 - x;
      if (mx !== x) {
        if (tool === 'add' && hitFace >= 0 && hitFace < 6) {
          const fn = FACE_NORMALS[hitFace];
          // Flip X normal when mirroring across X plane
          setVoxel(
            nextVol,
            mx - fn[0],
            y + fn[1],
            z + fn[2],
            rgb[0],
            rgb[1],
            rgb[2],
            1,
            hitPart,
          );
        } else {
          applyAt(mx, y, z);
        }
      }
    }

    // Re-bake true 26-neighbor AO + 3D Emissive Radiosity immediately!
    bakeVoxelAoAndRadiosity(nextVol);
    setVolume(nextVol);
    setVolumeVersion((v) => v + 1);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const shouldOrbit = tool === 'orbit' || e.button === 2 || e.altKey;
    if (shouldOrbit) {
      setIsPlaying(false);
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        startYaw: cfg.yawDeg,
        startPitch: cfg.pitchDeg,
      };
      return;
    }
    handleSculptAtPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextYaw = (((dragRef.current.startYaw - dx * 0.85) % 360) + 360) % 360;
    const nextPitch = Math.max(12, Math.min(60, Math.round(dragRef.current.startPitch + dy * 0.35)));
    setCfg((p) => ({ ...p, yawDeg: nextYaw, pitchDeg: nextPitch }));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setVolume(last);
    setVolumeVersion((v) => v + 1);
  };

  // Godot 4 Export Builders (uses exact full-res cfg.canvasSize!)
  const slug = assetName.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'voxel_unit';
  const is8DirExport = playbackMode !== 'turntable_16' && playbackMode !== 'turret_sweep';

  const buildExportFrames = (): RenderedVoxelFrame[] => {
    if (playbackMode === 'turntable_16') return renderTurntableVoxelFrames(volume, cfg, 16);
    if (playbackMode === 'turret_sweep' && volume.hasTurret) {
      return renderTurretSweepVoxelFrames(volume, cfg, 12);
    }
    return render8DirVoxelFrames(volume, cfg);
  };

  const godotPreviewCode = useMemo(() => {
    if (codeTab === 'tscn') {
      return buildGodotArchitectPrefabTscn(slug, cfg.canvasSize, architectCfg.category);
    }
    if (codeTab === 'gd') {
      return buildGodot8DirControllerScript(slug);
    }
    const dummySized = (is8DirExport ? ISO_8_DIRECTIONS : Array.from({ length: 16 }, (_, i) => ({ label: `${i}` }))).map(
      (d) => ({
        ...compassFrames[0],
        label: d.label,
        albedoImageData: { width: cfg.canvasSize, height: cfg.canvasSize } as ImageData,
      }),
    );
    return buildGodot8DirSpriteFramesTres(slug, dummySized, is8DirExport, 10);
  }, [codeTab, slug, is8DirExport, cfg.canvasSize, compassFrames, architectCfg.category]);

  const handleDownloadChannelAtlas = (
    ch: 'albedoImageData' | 'normalImageData' | 'emissionImageData' | 'depthImageData',
    suffix: string,
  ) => {
    const frames = buildExportFrames();
    const atlas = buildVoxelAtlasCanvas(frames, ch);
    triggerCanvasPngDownload(atlas, `${slug}_${suffix}.png`);
  };

  const handleExportFullGodotPack = () => {
    const frames = buildExportFrames();
    triggerCanvasPngDownload(buildVoxelAtlasCanvas(frames, 'albedoImageData'), `${slug}_albedo.png`);
    triggerCanvasPngDownload(buildVoxelAtlasCanvas(frames, 'normalImageData'), `${slug}_normal.png`);
    triggerCanvasPngDownload(
      buildVoxelAtlasCanvas(frames, 'emissionImageData'),
      `${slug}_emission.png`,
    );
    triggerCanvasPngDownload(buildVoxelAtlasCanvas(frames, 'depthImageData'), `${slug}_depth.png`);
    triggerTextDownload(
      buildGodot8DirSpriteFramesTres(slug, frames, is8DirExport, 10),
      `${slug}_8dir.tres`,
    );
    triggerTextDownload(
      buildGodotArchitectPrefabTscn(slug, cfg.canvasSize, architectCfg.category),
      `${slug}_prefab.tscn`,
    );
    triggerTextDownload(buildGodot8DirControllerScript(slug), `${slug}_Iso8DirUnit.gd`);
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(godotPreviewCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* LEFT WORKSTATION SIDEBAR */}
      <aside className="w-[336px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        {/* Crisp 2-Mode Switcher: Procedural Architect | 3D Sculpt & 8-Dir */}
        <div className="p-3 border-b border-[#1E2738] space-y-2">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
            <button
              type="button"
              onClick={() => {
                setLabMode('architect');
                if (activePreset !== 'architect') {
                  applyArchitectUpdate({});
                }
              }}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium cursor-pointer ${
                labMode === 'architect'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Architect</span>
            </button>
            <button
              type="button"
              onClick={() => setLabMode('sculpt')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium cursor-pointer ${
                labMode === 'sculpt'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>Sculpt &amp; Inflate</span>
            </button>
          </div>
        </div>

        {labMode === 'architect' ? (
          <div className="p-3.5 border-b border-[#1E2738] space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Procedural Iso Architect</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Infinite Boss_68 / Tank_37 bunkers, cities, factories &amp; kitbashed units.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  applyArchitectUpdate({ seed: Math.floor(1000 + Math.random() * 8999) })
                }
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-sky-500/20 border border-sky-400/60 text-sky-100 hover:bg-sky-500/30 font-semibold text-[11px] shrink-0 cursor-pointer"
                title="Generate a brand-new seeded variation"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Roll</span>
              </button>
            </div>

            {/* 5 Procedural Architect Categories */}
            <div className="space-y-1.5">
              {ARCHITECT_CATEGORIES.map((cat) => {
                const active = architectCfg.category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => applyArchitectUpdate({ category: cat.id })}
                    className={`w-full p-2 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-500/15'
                        : 'border-[#1E2738] bg-[#0D121C] hover:border-[#324361]'
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-100">{cat.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{cat.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* 4 Palette Themes (Boss 68 Ivory+Cyan, Tank 37 Ivory+Magenta, Steel+Amber, Plague) */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-300">Faction Palette Theme</span>
              <div className="grid grid-cols-2 gap-1">
                {ARCHITECT_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => applyArchitectUpdate({ theme: th.id })}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-[10px] text-left cursor-pointer ${
                      architectCfg.theme === th.id
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100 font-semibold'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                      style={{ backgroundColor: th.swatchHex }}
                    />
                    <span className="truncate">{th.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Seed + Floors/Class + Battle-Damage Ruin + Neon Density */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400 shrink-0">Seed</span>
              <input
                type="number"
                value={architectCfg.seed}
                onChange={(e) =>
                  applyArchitectUpdate({ seed: Math.max(1, Number(e.target.value) || 1) })
                }
                className="flex-1 px-2 py-1 rounded border border-[#26344D] bg-[#0B0F17] text-slate-100 font-mono text-xs"
              />
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>
                  {architectCfg.category.startsWith('kitbash') ? 'Unit Weight Class' : 'Floors / Tiers'}
                </span>
                <span className="font-mono text-sky-200">{architectCfg.floors}</span>
              </div>
              <input
                type="range"
                min={1}
                max={4}
                value={architectCfg.floors}
                onChange={(e) => applyArchitectUpdate({ floors: Number(e.target.value) })}
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Battle-Damage / Ruin</span>
                <span className="font-mono text-rose-300">{architectCfg.damageLevel}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={architectCfg.damageLevel}
                onChange={(e) => applyArchitectUpdate({ damageLevel: Number(e.target.value) })}
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Neon / Window Density</span>
                <span className="font-mono text-fuchsia-200">{architectCfg.neonDensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={architectCfg.neonDensity}
                onChange={(e) => applyArchitectUpdate({ neonDensity: Number(e.target.value) })}
                className="w-full"
              />
            </label>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={architectCfg.addRoofProps}
                onChange={(e) => applyArchitectUpdate({ addRoofProps: e.target.checked })}
              />
              <span>Add Roof Radars / Antennas / Stacks</span>
            </label>
          </div>
        ) : (
          <>
            {/* Built-In Voxel Blueprints */}
            <div className="p-3.5 border-b border-[#1E2738] space-y-2.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">3D Voxel Blueprints</h2>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Raytraced 3D pixel-art engine with real self-shadows, 3D neon radiosity bounce &amp; articulated turrets.
                </p>
              </div>

              <div className="space-y-1.5">
                {VOXEL_MODEL_PRESETS.map((preset) => {
                  const active = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleLoadPreset(preset.id)}
                      className={`w-full p-2 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-500 bg-sky-500/15'
                          : 'border-[#1E2738] bg-[#0D121C] hover:border-[#324361]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-100">{preset.label}</span>
                        <Box className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{preset.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2D Sprite -> 3D Voxel Volume Reconstructor */}
            <div className="p-3.5 border-b border-[#1E2738] space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-fuchsia-200">
                <Wand2 className="w-3.5 h-3.5" />
                <span>2D Sprite → 3D Voxel Inflator</span>
              </div>

              <select
                value={inflateSourceId}
                onChange={(e) => setInflateSourceId(e.target.value)}
                className="w-full px-2 py-1.5 rounded border border-[#26344D] bg-[#0B0F17] text-slate-200 text-xs"
              >
                {inflateSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'cylindrical_unit', label: 'Unit' },
                    { id: 'isometric_block', label: 'Block' },
                    { id: 'relief_prop', label: 'Relief' },
                  ] as const
                ).map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setInflateProfile(pr.id)}
                    className={`py-1 rounded border text-[11px] cursor-pointer ${
                      inflateProfile === pr.id
                        ? 'border-fuchsia-500 bg-fuchsia-500/20 text-fuchsia-100 font-medium'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 shrink-0">Depth</span>
                <input
                  type="range"
                  min={40}
                  max={120}
                  value={inflateThickness}
                  onChange={(e) => setInflateThickness(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="font-mono text-[11px] text-slate-200 w-8 text-right">
                  {inflateThickness}%
                </span>
              </div>

              <button
                type="button"
                onClick={handleInflate2DSprite}
                className="w-full py-1.5 px-2.5 rounded-md border border-fuchsia-500/60 bg-fuchsia-500/15 text-fuchsia-100 hover:bg-fuchsia-500/25 font-medium text-xs cursor-pointer"
              >
                Inflate 2D Sprite into 3D Voxels
              </button>
            </div>
          </>
        )}

        {/* Interactive 3D Voxel Sculpt & Paint Toolkit */}
        <div className="p-3.5 border-b border-[#1E2738] space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">3D Voxel Sculpt &amp; Glow Paint</span>
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="flex items-center gap-1 px-2 py-0.5 rounded border border-[#232F44] bg-[#0B0F17] text-[11px] text-slate-300 disabled:opacity-40 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Undo
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'orbit', label: 'Orbit', icon: Move3d },
                { id: 'add', label: 'Add', icon: Plus },
                { id: 'carve', label: 'Carve', icon: Eraser },
                { id: 'paint', label: 'Paint', icon: Paintbrush },
                { id: 'glow', label: 'Glow', icon: Sparkles },
                { id: 'eyedropper', label: 'Pick', icon: Pipette },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                    active
                      ? item.id === 'glow'
                        ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-100'
                        : 'border-sky-500 bg-sky-500/20 text-sky-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 flex-wrap">
              {QUICK_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  onClick={() => setBrushHex(sw.hex)}
                  className={`w-5 h-5 rounded border cursor-pointer ${
                    brushHex.toLowerCase() === sw.hex.toLowerCase()
                      ? 'border-white scale-110'
                      : 'border-white/20'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
              <input
                type="color"
                value={brushHex}
                onChange={(e) => setBrushHex(e.target.value)}
                className="w-6 h-5 rounded border border-[#2A3954] bg-transparent cursor-pointer"
                title="Custom Voxel Color"
              />
            </div>
            <label className="flex items-center gap-1 text-[11px] text-slate-300 shrink-0 cursor-pointer">
              <input
                type="checkbox"
                checked={mirrorX}
                onChange={(e) => setMirrorX(e.target.checked)}
              />
              <span>X-Sym</span>
            </label>
          </div>
        </div>

        {/* 3D Articulated Turret + Raytraced Lighting & Pixel-Art Shader Controls */}
        <div className="p-3.5 flex-1 space-y-3 text-xs">
          {volume.hasTurret && (
            <div className="p-2.5 rounded-md border border-sky-500/40 bg-sky-500/10 space-y-1.5">
              <div className="flex items-center justify-between text-sky-200 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Hammer className="w-3.5 h-3.5" />
                  <span>Independent Turret Yaw</span>
                </span>
                <span className="font-mono">{Math.round(cfg.turretYawDeg)}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                value={cfg.turretYawDeg}
                onChange={(e) => setCfg((p) => ({ ...p, turretYawDeg: Number(e.target.value) }))}
                className="w-full"
              />
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">Raytraced Lighting &amp; Radiosity</span>
            <button
              type="button"
              onClick={() => setCfg((p) => ({ ...p, nightMode: !p.nightMode }))}
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                cfg.nightMode
                  ? 'border-indigo-400 bg-indigo-500/25 text-indigo-100'
                  : 'border-amber-500/50 bg-amber-500/15 text-amber-200'
              }`}
            >
              {cfg.nightMode ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
              <span>{cfg.nightMode ? 'Night GI' : 'Daylight'}</span>
            </button>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>3D Emissive Radiosity Bounce</span>
              <span className="font-mono text-fuchsia-200">{cfg.radiosityStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={160}
              value={cfg.radiosityStrength}
              onChange={(e) => setCfg((p) => ({ ...p, radiosityStrength: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>Sun Azimuth</span>
              <span className="font-mono text-slate-200">{cfg.sunYawDeg}°</span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={cfg.sunYawDeg}
              onChange={(e) => setCfg((p) => ({ ...p, sunYawDeg: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>26-Neighbor Voxel AO</span>
              <span className="font-mono text-slate-200">{cfg.aoStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={cfg.aoStrength}
              onChange={(e) => setCfg((p) => ({ ...p, aoStrength: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>Camera Pitch (30° = 2:1 Iso)</span>
              <span className="font-mono text-slate-200">{cfg.pitchDeg}°</span>
            </div>
            <input
              type="range"
              min={15}
              max={55}
              value={cfg.pitchDeg}
              onChange={(e) => setCfg((p) => ({ ...p, pitchDeg: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.selfShadows}
                onChange={(e) => setCfg((p) => ({ ...p, selfShadows: e.target.checked }))}
              />
              <span>Self-Shadows</span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.bayerDither}
                onChange={(e) => setCfg((p) => ({ ...p, bayerDither: e.target.checked }))}
              />
              <span>Bayer Dither</span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.silhouetteOutline}
                onChange={(e) => setCfg((p) => ({ ...p, silhouetteOutline: e.target.checked }))}
              />
              <span>1px Outline</span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.interiorCreases}
                onChange={(e) => setCfg((p) => ({ ...p, interiorCreases: e.target.checked }))}
              />
              <span>3D Creases</span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-400">Sprite Resolution</span>
            <div className="flex items-center gap-1">
              {([64, 96, 128] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setCfg((p) => ({ ...p, canvasSize: sz }))}
                  className={`px-2 py-0.5 font-mono rounded border cursor-pointer ${
                    cfg.canvasSize === sz
                      ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                  }`}
                >
                  {sz}px
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* CENTER LIVE 3D RAYTRACED PIXEL STAGE */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top Stage Bar */}
        <div className="min-h-12 px-4 py-2 border-b border-[#1E2738] bg-[#0F1420] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
              {(
                [
                  { id: 'composite', label: 'Composite' },
                  { id: 'normal', label: '3D Normals' },
                  { id: 'depth', label: 'Depth Z' },
                  { id: 'emission', label: 'Glow Map' },
                ] as Array<{ id: VoxelViewChannel; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChannel(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                    channel === tab.id
                      ? 'bg-[#1D2638] text-sky-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
              {(
                [
                  { id: 'free_orbit', label: 'Free Orbit' },
                  { id: 'eight_dir', label: '8-Dir Step' },
                  { id: 'turntable_16', label: '16f Spin' },
                  ...(volume.hasTurret ? [{ id: 'turret_sweep' as const, label: 'Turret Sweep' }] : []),
                ] as Array<{ id: VoxelPlaybackMode; label: string }>
              ).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => {
                    setPlaybackMode(pm.id);
                    setIsPlaying(pm.id !== 'free_orbit');
                  }}
                  className={`px-2 py-1 text-xs font-medium rounded cursor-pointer ${
                    playbackMode === pm.id
                      ? 'bg-sky-500/25 text-sky-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-500 text-slate-950 font-medium text-xs hover:bg-sky-400 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Spin'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(2, z - 1))}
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
              onClick={() => setZoom((z) => Math.min(6, z + 1))}
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Crisp Interactive 3D Canvas */}
        <div className="flex-1 overflow-auto flex flex-col items-center justify-center p-4 gap-2">
          <div
            className={`inline-block rounded-lg border border-[#243046] shadow-2xl ${
              channel === 'emission' || channel === 'depth' || cfg.nightMode
                ? 'bg-[#04060A]'
                : 'bg-checkerboard'
            }`}
          >
            <canvas
              ref={mainCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragRef.current.active = false;
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`pixelated block select-none ${
                tool === 'orbit' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
              }`}
              style={{
                width: `${cfg.canvasSize * zoom}px`,
                height: `${cfg.canvasSize * zoom}px`,
              }}
            />
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {tool === 'orbit'
              ? 'Drag to orbit 360° & tilt pitch · Click any 8-Dir card below to snap'
              : `Active 3D Tool: ${tool.toUpperCase()} · Left-click any voxel face · Right-drag to orbit`}
            {' · '}Yaw {Math.round(cfg.yawDeg)}° / Pitch {cfg.pitchDeg}°
          </div>
        </div>

        {/* Live 8-Direction Isometric Compass Strip */}
        <div className="border-t border-[#1E2738] bg-[#0F1420] px-4 py-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              <span>Live 8-Direction Isometric Atlas</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {cfg.canvasSize * 8}×{cfg.canvasSize}px · Exact True-3D Geometric Normals
            </span>
          </div>

          <div className="grid grid-cols-8 gap-1.5">
            {compassFrames.map((fr) => {
              const isSelected = Math.abs(((fr.yawDeg - cfg.yawDeg + 540) % 360) - 180) < 22;
              return (
                <button
                  key={fr.label}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setCfg((p) => ({ ...p, yawDeg: fr.yawDeg, pitchDeg: 30 }));
                  }}
                  className={`flex flex-col items-center p-1 rounded border cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/20'
                      : 'border-[#232F44] bg-[#0B0F17] hover:border-slate-500'
                  }`}
                >
                  <CompassThumbCanvas imageData={fr.albedoImageData} size={50} />
                  <span className="text-[10px] font-mono font-semibold text-slate-200 mt-0.5">
                    {fr.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT GODOT 4 8-DIRECTIONAL EXPORT PANEL */}
      <aside className="w-[320px] shrink-0 border-l border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <FileCode2 className="w-4 h-4 text-sky-400" />
            <span>Godot 4 8-Dir PBR Pack</span>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Unit / Prop Base Filename</span>
            <input
              type="text"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded border border-[#26344D] bg-[#0B0F17] text-slate-100 font-mono text-xs focus:outline-none focus:border-sky-500"
            />
          </label>

          <button
            type="button"
            onClick={handleExportFullGodotPack}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Full 8-Dir Godot 4 Pack</span>
          </button>

          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              onClick={() => handleDownloadChannelAtlas('albedoImageData', 'albedo')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs text-slate-200 hover:border-sky-500/60 cursor-pointer"
            >
              <span>Albedo Sprite Atlas</span>
              <span className="text-[10px] font-mono text-slate-400">PNG</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadChannelAtlas('normalImageData', 'normal')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs text-slate-200 hover:border-indigo-400/60 cursor-pointer"
            >
              <span>True 3D Normal Map Atlas</span>
              <span className="text-[10px] font-mono text-indigo-300">PBR</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadChannelAtlas('emissionImageData', 'emission')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs text-slate-200 hover:border-fuchsia-400/60 cursor-pointer"
            >
              <span>HDR Emission / Radiosity Atlas</span>
              <span className="text-[10px] font-mono text-fuchsia-300">GLOW</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadChannelAtlas('depthImageData', 'depth')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs text-slate-200 hover:border-amber-400/60 cursor-pointer"
            >
              <span>3D Z-Depth / Height Atlas</span>
              <span className="text-[10px] font-mono text-amber-300">DEPTH</span>
            </button>
          </div>
        </div>

        {/* Live Godot .tscn Prefab / .tres / Iso8DirUnit.gd Code Preview */}
        <div className="p-4 flex-1 flex flex-col min-h-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center p-0.5 rounded bg-[#0B0F17] border border-[#232F44]">
              <button
                type="button"
                onClick={() => setCodeTab('tscn')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                  codeTab === 'tscn' ? 'bg-[#1D2638] text-amber-200' : 'text-slate-400'
                }`}
              >
                Prefab .tscn
              </button>
              <button
                type="button"
                onClick={() => setCodeTab('tres')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                  codeTab === 'tres' ? 'bg-[#1D2638] text-sky-200' : 'text-slate-400'
                }`}
              >
                .tres
              </button>
              <button
                type="button"
                onClick={() => setCodeTab('gd')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                  codeTab === 'gd' ? 'bg-[#1D2638] text-emerald-200' : 'text-slate-400'
                }`}
              >
                8Dir.gd
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex items-center gap-1 px-2 py-1 rounded border border-[#232F44] bg-[#0B0F17] text-[11px] text-slate-300 hover:text-white cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    godotPreviewCode,
                    codeTab === 'tscn'
                      ? `${slug}_prefab.tscn`
                      : codeTab === 'gd'
                        ? `${slug}_Iso8DirUnit.gd`
                        : `${slug}_8dir.tres`,
                  )
                }
                className="p-1 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-sky-300 cursor-pointer"
                title="Download Godot file"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <pre className="flex-1 min-h-[200px] overflow-auto rounded-md border border-[#1E2738] bg-[#080B12] p-2.5 text-[10px] leading-relaxed font-mono text-sky-200/90 whitespace-pre">
            {godotPreviewCode}
          </pre>
        </div>
      </aside>
    </div>
  );
};
