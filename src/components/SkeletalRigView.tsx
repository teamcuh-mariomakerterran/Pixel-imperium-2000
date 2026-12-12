import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bone,
  Check,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Pause,
  Play,
  RotateCcw,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BuiltinUnitId,
  CompassDir8,
  RigAnimConfig,
  RigBoneNode,
  RigUnitKind,
} from '../types/studio';
import {
  BUILTIN_UNIT_PACKS,
  COMPASS_DIRS_8,
  loadBuiltinUnitPack,
  type LoadedUnitPack,
  stripCornerBackground,
} from '../engine/unitLibrary';
import {
  buildDefaultRigBones,
  buildGodotRig8DirTres,
  buildRig8DirMasterAtlas,
  buildRigStripCanvas,
  DEFAULT_RIG_ANIM_CONFIG,
  renderSkeletalRigFrames,
  RIG_ANIM_PRESETS,
} from '../engine/skeletalRigEngine';
import { triggerCanvasPngDownload, triggerTextDownload } from '../engine/godotExporter';

type RigViewChannel = 'albedo' | 'normal' | 'emission';

const MiniFrameThumb: React.FC<{ imageData: ImageData; size?: number }> = ({
  imageData,
  size = 38,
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

export const SkeletalRigView: React.FC = () => {
  const [loadedPacks, setLoadedPacks] = useState<Record<string, LoadedUnitPack>>({});
  const [activeUnitId, setActiveUnitId] = useState<BuiltinUnitId | 'custom'>('recon_sniper');
  const [customSprite, setCustomSprite] = useState<{ name: string; imageData: ImageData } | null>(
    null,
  );
  const [unitKind, setUnitKind] = useState<RigUnitKind>('infantry');
  const [activeDir, setActiveDir] = useState<CompassDir8>('SE');

  const [bones, setBones] = useState<RigBoneNode[]>(() => buildDefaultRigBones('infantry', 'SE'));
  const [cfg, setCfg] = useState<RigAnimConfig>({
    ...DEFAULT_RIG_ANIM_CONFIG,
    neonAccentHex: '#FF334B',
  });

  const [channel, setChannel] = useState<RigViewChannel>('albedo');
  const [showBones, setShowBones] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(4);
  const [draggingBoneId, setDraggingBoneId] = useState<string | null>(null);

  const [exportAll8, setExportAll8] = useState<boolean>(true);
  const [assetName, setAssetName] = useState<string>('recon_sniper_walk_stomp');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load both real 8-direction unit packs (Boss_68 & Tank_37) immediately on mount
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      BUILTIN_UNIT_PACKS.map(async (def) => {
        try {
          const pack = await loadBuiltinUnitPack(def);
          return [def.id, pack] as const;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, LoadedUnitPack> = {};
      for (const item of results) {
        if (item) next[item[0]] = item[1];
      }
      setLoadedPacks(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeSourceImage = useMemo<ImageData | null>(() => {
    if (activeUnitId === 'custom' && customSprite) {
      return customSprite.imageData;
    }
    const pack = loadedPacks[activeUnitId];
    return pack?.frames[activeDir] ?? null;
  }, [activeUnitId, customSprite, loadedPacks, activeDir]);

  const handleSelectUnit = (id: BuiltinUnitId) => {
    const def = BUILTIN_UNIT_PACKS.find((u) => u.id === id);
    if (!def) return;
    setActiveUnitId(id);
    setUnitKind(def.kind);
    setBones(buildDefaultRigBones(def.kind, activeDir));
    setCfg((p) => ({
      ...p,
      neonAccentHex: def.neonAccentHex,
      preset: def.kind === 'tank' ? 'weapon_barrage' : 'walk_stomp',
    }));
    setAssetName(`${id}_${def.kind === 'tank' ? 'weapon_barrage' : 'walk_stomp'}`);
    setCurrentFrame(0);
  };

  const handleSelectDir = (dir: CompassDir8) => {
    setActiveDir(dir);
    setBones(buildDefaultRigBones(unitKind, dir));
  };

  const handleUploadCustomUnit = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0);
        const raw = ctx.getImageData(0, 0, c.width, c.height);
        const clean = stripCornerBackground(raw, 24);
        setCustomSprite({ name: file.name, imageData: clean });
        setActiveUnitId('custom');
        setExportAll8(false);
        setBones(buildDefaultRigBones(unitKind, activeDir));
        setAssetName(file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_]+/gi, '_'));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  // Render animated skeletal frames whenever sprite, bones, or animation config changes
  const frames = useMemo(() => {
    if (!activeSourceImage) return [];
    return renderSkeletalRigFrames(activeSourceImage, bones, unitKind, activeDir, cfg);
  }, [activeSourceImage, bones, unitKind, activeDir, cfg]);

  useEffect(() => {
    if (currentFrame >= frames.length) setCurrentFrame(0);
  }, [frames.length, currentFrame]);

  // Exact FPS playback loop
  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    const ms = Math.max(30, Math.round(1000 / Math.max(1, cfg.fps)));
    const id = window.setInterval(() => {
      setCurrentFrame((f) => (f + 1) % frames.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, cfg.fps, frames.length]);

  const activeFrame = frames[Math.min(currentFrame, Math.max(0, frames.length - 1))] ?? null;

  // Draw crisp pixelated frame to main viewport canvas
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !activeFrame) return;
    const img =
      channel === 'normal'
        ? activeFrame.normalImageData
        : channel === 'emission'
          ? activeFrame.emissionImageData
          : activeFrame.imageData;
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.putImageData(img, 0, 0);
  }, [activeFrame, channel]);

  // Dragging bone pins directly over the sprite canvas!
  const handleBoneDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingBoneId || !canvasRef.current || !activeSourceImage) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const pad = 10;
    const sw = activeSourceImage.width;
    const sh = activeSourceImage.height;
    const outW = sw + pad * 2;
    const outH = sh + pad * 2;

    const px = ((e.clientX - rect.left) / rect.width) * outW;
    const py = ((e.clientY - rect.top) / rect.height) * outH;
    const nx = Math.max(0.05, Math.min(0.95, (px - pad) / sw));
    const ny = Math.max(0.05, Math.min(0.95, (py - pad) / sh));

    setBones((prev) =>
      prev.map((b) => (b.id === draggingBoneId ? { ...b, nx, ny } : b)),
    );
  };

  // Godot 4 Export
  const slug = assetName.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'rig_unit';
  const canExportAll8 = activeUnitId !== 'custom' && !!loadedPacks[activeUnitId];
  const doAll8 = exportAll8 && canExportAll8;
  const frameW = activeFrame?.imageData.width ?? 84;
  const frameH = activeFrame?.imageData.height ?? 84;

  const tresCode = useMemo(
    () =>
      buildGodotRig8DirTres(
        slug,
        cfg.preset,
        frameW,
        frameH,
        cfg.frameCount,
        cfg.fps,
        doAll8,
        activeDir,
      ),
    [slug, cfg.preset, frameW, frameH, cfg.frameCount, cfg.fps, doAll8, activeDir],
  );

  const handleExportGodotRigPack = () => {
    if (doAll8 && loadedPacks[activeUnitId]) {
      const master = buildRig8DirMasterAtlas(loadedPacks[activeUnitId].frames, unitKind, cfg);
      triggerCanvasPngDownload(master.albedoCanvas, `${slug}_albedo.png`);
      triggerCanvasPngDownload(master.normalCanvas, `${slug}_normal.png`);
      triggerCanvasPngDownload(master.emissionCanvas, `${slug}_emission.png`);
    } else if (frames.length > 0) {
      triggerCanvasPngDownload(buildRigStripCanvas(frames, 'imageData'), `${slug}_albedo.png`);
      triggerCanvasPngDownload(buildRigStripCanvas(frames, 'normalImageData'), `${slug}_normal.png`);
      triggerCanvasPngDownload(
        buildRigStripCanvas(frames, 'emissionImageData'),
        `${slug}_emission.png`,
      );
    }
    triggerTextDownload(tresCode, `${slug}_frames.tres`);
  };

  const handleCopyTres = () => {
    navigator.clipboard?.writeText(tresCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* LEFT SIDEBAR: REAL UNITS, 8-DIR PICKER, ANIMATION PRESETS */}
      <aside className="w-[336px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-3.5 border-b border-[#1E2738] space-y-2.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">2D Skeletal &amp; Mech Rig Studio</h2>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
              Pixel-snapped hierarchical bone &amp; IK animator pre-loaded with your Recon Sniper, Recon Trooper, Boss 68 Mech &amp; Tank 37 packs.
            </p>
          </div>

          <div className="space-y-1.5">
            {BUILTIN_UNIT_PACKS.map((unit) => {
              const active = activeUnitId === unit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => handleSelectUnit(unit.id)}
                  className={`w-full p-2 rounded-md border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500 bg-sky-500/15'
                      : 'border-[#1E2738] bg-[#0D121C] hover:border-[#324361]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-100">{unit.name}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/30"
                      style={{ backgroundColor: unit.neonAccentHex }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    All 8 compass sprites loaded · Pre-rigged {unit.kind} skeleton
                  </div>
                </button>
              );
            })}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadCustomUnit(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md border border-dashed border-[#334668] bg-[#0B0F17] text-xs text-slate-300 hover:border-sky-400 hover:text-sky-200 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{customSprite ? `Custom: ${customSprite.name}` : 'Upload Any Unit PNG'}</span>
            </button>
          </div>

          {activeUnitId === 'custom' && (
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-400">Rig Template</span>
              <div className="flex gap-1">
                {(['infantry', 'mech', 'tank'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setUnitKind(k);
                      setBones(buildDefaultRigBones(k, activeDir));
                    }}
                    className={`px-2 py-0.5 rounded border text-[11px] uppercase cursor-pointer ${
                      unitKind === k
                        ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 8-Direction Compass Switcher */}
        <div className="p-3.5 border-b border-[#1E2738] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              <span>Active Isometric Facing</span>
            </span>
            <span className="font-mono text-sky-300">{activeDir}</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {COMPASS_DIRS_8.map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => handleSelectDir(dir)}
                className={`py-1 font-mono text-xs rounded border cursor-pointer ${
                  activeDir === dir
                    ? 'border-sky-400 bg-sky-500 text-slate-950 font-semibold'
                    : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-slate-500'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>
        </div>

        {/* 6 Skeletal Animation Presets */}
        <div className="p-3.5 border-b border-[#1E2738] space-y-2">
          <span className="text-xs font-semibold text-slate-200">Procedural IK Animation</span>
          <div className="space-y-1.5">
            {RIG_ANIM_PRESETS.map((pr) => {
              const active = cfg.preset === pr.id;
              return (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    setCfg((p) => ({ ...p, preset: pr.id }));
                    setAssetName(`${activeUnitId}_${pr.id}`);
                  }}
                  className={`w-full p-2 rounded-md border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500 bg-sky-500/15'
                      : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2F3E59]'
                  }`}
                >
                  <div className="text-xs font-medium text-slate-100">{pr.label}</div>
                  <p className="text-[10px] text-slate-400 mt-0.5">{pr.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fine-Tuning Sliders */}
        <div className="p-3.5 flex-1 space-y-2.5 text-xs">
          <label className="block space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>Motion Amplitude</span>
              <span className="font-mono text-slate-200">{cfg.amplitude}%</span>
            </div>
            <input
              type="range"
              min={25}
              max={150}
              value={cfg.amplitude}
              onChange={(e) => setCfg((p) => ({ ...p, amplitude: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>Weapon Recoil Kick</span>
              <span className="font-mono text-slate-200">{cfg.recoilKick}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              value={cfg.recoilKick}
              onChange={(e) => setCfg((p) => ({ ...p, recoilKick: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.muzzleFlash}
                onChange={(e) => setCfg((p) => ({ ...p, muzzleFlash: e.target.checked }))}
              />
              <span>Muzzle Flash</span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.thrusterGlow}
                onChange={(e) => setCfg((p) => ({ ...p, thrusterGlow: e.target.checked }))}
              />
              <span>Thruster Jets</span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.groundDust}
                onChange={(e) => setCfg((p) => ({ ...p, groundDust: e.target.checked }))}
              />
              <span>Stomp Dust</span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.preserveOutlines}
                onChange={(e) => setCfg((p) => ({ ...p, preserveOutlines: e.target.checked }))}
              />
              <span>Seal Joints</span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-400">Frames &amp; Glow</span>
            <div className="flex items-center gap-1.5">
              {([8, 12, 16] as const).map((fc) => (
                <button
                  key={fc}
                  type="button"
                  onClick={() => setCfg((p) => ({ ...p, frameCount: fc }))}
                  className={`px-2 py-0.5 font-mono rounded border cursor-pointer ${
                    cfg.frameCount === fc
                      ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                  }`}
                >
                  {fc}f
                </button>
              ))}
              <input
                type="color"
                value={cfg.neonAccentHex}
                onChange={(e) => setCfg((p) => ({ ...p, neonAccentHex: e.target.value }))}
                className="w-6 h-6 rounded border border-[#2A3954] bg-transparent cursor-pointer"
                title="Plasma / Thruster Accent Color"
              />
            </div>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-300">
              <span>Playback FPS</span>
              <span className="font-mono text-slate-200">{cfg.fps} FPS</span>
            </div>
            <input
              type="range"
              min={4}
              max={20}
              value={cfg.fps}
              onChange={(e) => setCfg((p) => ({ ...p, fps: Number(e.target.value) }))}
              className="w-full"
            />
          </label>
        </div>
      </aside>

      {/* CENTER INTERACTIVE SKELETON & PIXEL STAGE */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="min-h-12 px-4 py-2 border-b border-[#1E2738] bg-[#0F1420] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
              {(
                [
                  { id: 'albedo', label: 'Composite' },
                  { id: 'normal', label: 'Normal Map' },
                  { id: 'emission', label: 'Glow Map' },
                ] as Array<{ id: RigViewChannel; label: string }>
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

            <button
              type="button"
              onClick={() => setShowBones((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                showBones
                  ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              {showBones ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>Rig Bones</span>
            </button>

            <button
              type="button"
              onClick={() => setBones(buildDefaultRigBones(unitKind, activeDir))}
              className="flex items-center gap-1 px-2 py-1.5 rounded-md border border-[#232F44] bg-[#0B0F17] text-xs text-slate-300 hover:text-white cursor-pointer"
              title="Reset bone joint anchors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Rig</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-500 text-slate-950 font-medium text-xs hover:bg-sky-400 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(2, z - 1))}
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-200 w-8 text-center">
              {zoom}×
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(7, z + 1))}
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Interactive Canvas + Draggable Bone Joint Overlay */}
        <div
          className="flex-1 overflow-auto flex flex-col items-center justify-center p-6 gap-2"
          onPointerMove={handleBoneDragMove}
          onPointerUp={() => setDraggingBoneId(null)}
          onPointerLeave={() => setDraggingBoneId(null)}
        >
          {activeFrame ? (
            <div
              className={`relative inline-block rounded-lg border border-[#243046] shadow-2xl ${
                channel === 'emission' ? 'bg-[#04060A]' : 'bg-checkerboard'
              }`}
              style={{
                width: `${activeFrame.imageData.width * zoom}px`,
                height: `${activeFrame.imageData.height * zoom}px`,
              }}
            >
              <canvas
                ref={canvasRef}
                className="pixelated block w-full h-full"
              />

              {/* Interactive SVG Bone Hierarchy & Draggable Joint Pins */}
              {showBones && (
                <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
                  {bones.map((b) => {
                    if (!b.parentId) return null;
                    const pPos = activeFrame.boneScreenPositions[b.parentId];
                    const cPos = activeFrame.boneScreenPositions[b.id];
                    if (!pPos || !cPos) return null;
                    return (
                      <line
                        key={`edge_${b.id}`}
                        x1={`${pPos.x * 100}%`}
                        y1={`${pPos.y * 100}%`}
                        x2={`${cPos.x * 100}%`}
                        y2={`${cPos.y * 100}%`}
                        stroke={b.colorHex}
                        strokeWidth={2}
                        strokeOpacity={0.8}
                      />
                    );
                  })}

                  {bones.map((b) => {
                    const pos = activeFrame.boneScreenPositions[b.id];
                    if (!pos) return null;
                    return (
                      <g
                        key={b.id}
                        className="pointer-events-auto cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDraggingBoneId(b.id);
                        }}
                      >
                        <circle
                          cx={`${pos.x * 100}%`}
                          cy={`${pos.y * 100}%`}
                          r={6}
                          fill={b.colorHex}
                          stroke="#090D16"
                          strokeWidth={2}
                        />
                        <title>{`${b.label} — Drag to adjust joint pivot`}</title>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-400">Loading unit sprite pack...</div>
          )}

          <div className="text-[11px] font-mono text-slate-400 flex items-center gap-2">
            <Bone className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Drag any colored bone pin directly on the sprite to customize limb/turret skinning pivots
            </span>
          </div>
        </div>

        {/* Bottom Frame Filmstrip */}
        <div className="border-t border-[#1E2738] bg-[#0F1420] px-4 py-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
            <span>
              Frame {Math.min(currentFrame + 1, Math.max(1, frames.length))} / {frames.length} ·{' '}
              {frameW}×{frameH}px · Facing {activeDir}
            </span>
            <span>{cfg.fps} FPS</span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {frames.map((fr, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentFrame(idx);
                }}
                className={`shrink-0 p-1 rounded border cursor-pointer ${
                  idx === currentFrame
                    ? 'border-sky-400 bg-sky-500/20'
                    : 'border-[#232F44] bg-[#0B0F17] hover:border-slate-500'
                }`}
              >
                <MiniFrameThumb imageData={fr.imageData} size={36} />
                <div className="text-[10px] font-mono text-center text-slate-400 mt-0.5">
                  F{idx + 1}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT GODOT 4 8-DIRECTION RIG EXPORT PANEL */}
      <aside className="w-[320px] shrink-0 border-l border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <FileCode2 className="w-4 h-4 text-sky-400" />
            <span>Godot 4 Rig Atlas Export</span>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Asset Base Filename</span>
            <input
              type="text"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded border border-[#26344D] bg-[#0B0F17] text-slate-100 font-mono text-xs focus:outline-none focus:border-sky-500"
            />
          </label>

          {canExportAll8 && (
            <label className="flex items-center gap-2 p-2 rounded border border-sky-500/40 bg-sky-500/10 text-xs text-sky-100 cursor-pointer">
              <input
                type="checkbox"
                checked={exportAll8}
                onChange={(e) => setExportAll8(e.target.checked)}
              />
              <span>Batch Animate ALL 8 Directions (8×{cfg.frameCount} Master Sheet)</span>
            </label>
          )}

          <button
            type="button"
            onClick={handleExportGodotRigPack}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{doAll8 ? 'Export All-8-Dir Godot Pack' : 'Export Strip + .tres Pack'}</span>
          </button>

          <div className="text-[11px] text-slate-400 leading-relaxed">
            Outputs <span className="font-mono text-slate-200">_albedo.png</span>, dynamic{' '}
            <span className="font-mono text-indigo-300">_normal.png</span>, HDR{' '}
            <span className="font-mono text-fuchsia-300">_emission.png</span> &amp;{' '}
            <span className="font-mono text-sky-300">_frames.tres</span> ready for{' '}
            <span className="font-mono">AnimatedSprite2D</span>.
          </div>
        </div>

        <div className="p-4 flex-1 flex flex-col min-h-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              Godot 4 SpriteFrames (.tres)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopyTres}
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
                onClick={() => triggerTextDownload(tresCode, `${slug}_frames.tres`)}
                className="p-1 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-sky-300 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <pre className="flex-1 min-h-[200px] overflow-auto rounded-md border border-[#1E2738] bg-[#080B12] p-2.5 text-[10px] leading-relaxed font-mono text-sky-200/90 whitespace-pre">
            {tresCode}
          </pre>
        </div>
      </aside>
    </div>
  );
};
