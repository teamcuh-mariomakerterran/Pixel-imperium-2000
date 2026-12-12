import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Flame,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BuiltinUnitId, CompassDir8 } from '../types/studio';
import {
  BUILTIN_UNIT_PACKS,
  COMPASS_DIRS_8,
  loadBuiltinUnitPack,
  stripCornerBackground,
  type LoadedUnitPack,
} from '../engine/unitLibrary';
import {
  buildGodotShatterTres,
  simulateShatterForge,
  type ShatterDamageMode,
  type ShatterForgeConfig,
} from '../engine/shatterForgeEngine';
import { triggerTextDownload } from '../engine/godotExporter';

type ShatterViewChannel = 'composite' | 'emission' | 'wreckage';

const DAMAGE_MODES: Array<{ id: ShatterDamageMode; label: string; desc: string; accent: string }> = [
  {
    id: 'railgun_pierce',
    label: 'Railgun Pierce',
    desc: 'Directional hyper-velocity penetration blowing shards along the exit vector.',
    accent: '#FF334B',
  },
  {
    id: 'plasma_meltdown',
    label: 'Plasma Meltdown',
    desc: 'Reactor overheats internal seams before popping glowing armor plates outward.',
    accent: '#F43FE6',
  },
  {
    id: 'catastrophic_detonation',
    label: 'Catastrophic Blast',
    desc: '360-degree core detonation launching high-arc spinning armor gibs and shockwaves.',
    accent: '#FB923C',
  },
  {
    id: 'structural_collapse',
    label: 'Structural Collapse',
    desc: 'Heavy hull plates shear downward and settle into a charred wreckage pile.',
    accent: '#38BDF8',
  },
];

const ACCENT_SWATCHES = ['#FF334B', '#F43FE6', '#38F0FF', '#FB923C', '#A3E635', '#FDE047'];

function triggerCanvasPngDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export const ShatterForgeView: React.FC = () => {
  const [selectedUnitId, setSelectedUnitId] = useState<BuiltinUnitId>('boss_68');
  const [selectedDir, setSelectedDir] = useState<CompassDir8>('SE');
  const [loadedPack, setLoadedPack] = useState<LoadedUnitPack | null>(null);
  const [customSprite, setCustomSprite] = useState<{ name: string; imageData: ImageData } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [config, setConfig] = useState<ShatterForgeConfig>({
    mode: 'catastrophic_detonation',
    impactDir: 'SE',
    frameCount: 16,
    fps: 12,
    shardCount: 18,
    blastForce: 100,
    gravity: 100,
    bounciness: 42,
    charEdges: true,
    smokePlume: true,
    shockwaveRing: true,
    scorchCrater: true,
    lingeringEmbers: true,
    accentHex: '#FB923C',
    seed: 42,
  });

  const [channel, setChannel] = useState<ShatterViewChannel>('composite');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [frameIdx, setFrameIdx] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(3);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wreckageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const def = BUILTIN_UNIT_PACKS.find((p) => p.id === selectedUnitId) ?? BUILTIN_UNIT_PACKS[0];
    loadBuiltinUnitPack(def).then((pack) => {
      if (cancelled) return;
      setLoadedPack(pack);
      setCustomSprite(null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedUnitId]);

  const activeSourceImage = useMemo(() => {
    if (customSprite) return customSprite.imageData;
    return loadedPack?.frames[selectedDir] ?? null;
  }, [customSprite, loadedPack, selectedDir]);

  const simResult = useMemo(() => {
    if (!activeSourceImage) return null;
    return simulateShatterForge(activeSourceImage, config);
  }, [activeSourceImage, config]);

  useEffect(() => {
    setFrameIdx((prev) => (prev >= config.frameCount ? 0 : prev));
  }, [config.frameCount]);

  useEffect(() => {
    if (!isPlaying || !simResult || channel === 'wreckage') return;
    const ms = Math.max(35, Math.round(1000 / Math.max(1, config.fps)));
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % simResult.frames.length);
    }, ms);
    return () => window.clearInterval(timer);
  }, [isPlaying, config.fps, simResult, channel]);

  // Draw active frame on main canvas
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas || !simResult) return;
    const f = simResult.frames[Math.min(frameIdx, simResult.frames.length - 1)];
    if (!f) return;

    canvas.width = simResult.canvasWidth;
    canvas.height = simResult.canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const img =
      channel === 'emission'
        ? f.emissionImageData
        : channel === 'wreckage'
          ? simResult.wreckageImageData
          : f.imageData;
    ctx.putImageData(img, 0, 0);
  }, [simResult, frameIdx, channel]);

  // Draw permanent wreckage thumbnail
  useEffect(() => {
    const canvas = wreckageCanvasRef.current;
    if (!canvas || !simResult) return;
    canvas.width = simResult.canvasWidth;
    canvas.height = simResult.canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.putImageData(simResult.wreckageImageData, 0, 0);
  }, [simResult]);

  const handleUploadCustom = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
        const cleaned = stripCornerBackground(ctx.getImageData(0, 0, c.width, c.height), 24);
        setCustomSprite({ name: file.name.replace(/\.[^.]+$/, ''), imageData: cleaned });
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const assetSlug = customSprite
    ? customSprite.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')
    : `${selectedUnitId}_${selectedDir.toLowerCase()}_${config.mode}`;

  const handleExportStrip = (kind: 'albedo' | 'emission') => {
    if (!simResult) return;
    const w = simResult.canvasWidth;
    const h = simResult.canvasHeight;
    const strip = document.createElement('canvas');
    strip.width = w * simResult.frames.length;
    strip.height = h;
    const ctx = strip.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    simResult.frames.forEach((f, idx) => {
      ctx.putImageData(kind === 'emission' ? f.emissionImageData : f.imageData, idx * w, 0);
    });
    triggerCanvasPngDownload(
      strip,
      `${assetSlug}_${kind === 'emission' ? 'emission' : 'destruction'}_strip.png`,
    );
  };

  const handleExportWreckage = () => {
    if (!simResult) return;
    const c = document.createElement('canvas');
    c.width = simResult.canvasWidth;
    c.height = simResult.canvasHeight;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(simResult.wreckageImageData, 0, 0);
    triggerCanvasPngDownload(c, `${assetSlug}_wreckage_ruin.png`);
  };

  const handleExportGodotTres = () => {
    if (!simResult) return;
    const tres = buildGodotShatterTres(
      assetSlug,
      simResult.frames.length,
      config.fps,
      simResult.canvasWidth,
      simResult.canvasHeight,
    );
    triggerTextDownload(tres, `${assetSlug}_destruction.tres`);
  };

  const activeFrame = simResult?.frames[Math.min(frameIdx, (simResult?.frames.length ?? 1) - 1)];

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* Left Physics & Damage Controls */}
      <aside className="w-[310px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Shatter Forge</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Fractures any sprite silhouette into Voronoi armor plates with 2.5D rigid-body bounce physics and permanent wreckage output.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Target Unit</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Upload PNG
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp"
                onChange={handleUploadCustom}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {BUILTIN_UNIT_PACKS.map((pack) => {
                const active = !customSprite && selectedUnitId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => {
                      setSelectedUnitId(pack.id);
                      setCustomSprite(null);
                    }}
                    className={`px-2.5 py-1.5 rounded border text-xs font-medium text-left truncate cursor-pointer transition-colors ${
                      active
                        ? 'border-sky-500 bg-sky-500/20 text-sky-100'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {pack.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          {!customSprite && (
            <div className="space-y-1.5">
              <span className="text-xs text-slate-400">Unit Facing Direction</span>
              <div className="grid grid-cols-4 gap-1">
                {COMPASS_DIRS_8.map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setSelectedDir(dir)}
                    className={`py-1 rounded border text-xs font-mono cursor-pointer ${
                      selectedDir === dir
                        ? 'border-sky-400 bg-sky-500/25 text-sky-100 font-semibold'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Damage Mode */}
        <div className="p-4 border-b border-[#1E2738] space-y-2.5">
          <span className="text-xs font-semibold text-slate-200">Destruction Mode</span>
          <div className="space-y-1.5">
            {DAMAGE_MODES.map((dm) => {
              const active = config.mode === dm.id;
              return (
                <button
                  key={dm.id}
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({
                      ...prev,
                      mode: dm.id,
                      accentHex: dm.accent,
                    }));
                    setFrameIdx(0);
                    setIsPlaying(true);
                  }}
                  className={`w-full p-2.5 rounded border text-left cursor-pointer transition-colors ${
                    active
                      ? 'border-amber-400/80 bg-amber-500/15 text-slate-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-semibold">{dm.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{dm.desc}</div>
                </button>
              );
            })}
          </div>

          {config.mode === 'railgun_pierce' && (
            <div className="space-y-1.5 pt-1">
              <span className="text-xs text-slate-400">Impact Vector Direction</span>
              <div className="grid grid-cols-4 gap-1">
                {COMPASS_DIRS_8.map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, impactDir: dir }))}
                    className={`py-1 rounded border text-xs font-mono cursor-pointer ${
                      config.impactDir === dir
                        ? 'border-rose-400 bg-rose-500/20 text-rose-100 font-semibold'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 2.5D Physics Parameters */}
        <div className="p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">2.5D Rigid-Body Physics</span>
            <button
              type="button"
              onClick={() => {
                setConfig((prev) => ({ ...prev, seed: (prev.seed * 7 + 13) % 9999 }));
                setFrameIdx(0);
              }}
              className="flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Reroll Seed
            </button>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Voronoi Armor Plates</span>
              <span className="font-mono tabular-nums text-slate-200">{config.shardCount}</span>
            </div>
            <input
              type="range"
              min={8}
              max={32}
              value={config.shardCount}
              onChange={(e) => setConfig((p) => ({ ...p, shardCount: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Blast Force</span>
              <span className="font-mono tabular-nums text-slate-200">{config.blastForce}%</span>
            </div>
            <input
              type="range"
              min={35}
              max={150}
              value={config.blastForce}
              onChange={(e) => setConfig((p) => ({ ...p, blastForce: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Gravity</span>
              <span className="font-mono tabular-nums text-slate-200">{config.gravity}%</span>
            </div>
            <input
              type="range"
              min={45}
              max={160}
              value={config.gravity}
              onChange={(e) => setConfig((p) => ({ ...p, gravity: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Ground Bounce</span>
              <span className="font-mono tabular-nums text-slate-200">{config.bounciness}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={75}
              value={config.bounciness}
              onChange={(e) => setConfig((p) => ({ ...p, bounciness: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-400">Frame Count</span>
            <div className="flex gap-1">
              {([12, 16, 24] as const).map((fc) => (
                <button
                  key={fc}
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, frameCount: fc }))}
                  className={`px-2 py-0.5 rounded border font-mono tabular-nums cursor-pointer ${
                    config.frameCount === fc
                      ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                  }`}
                >
                  {fc}f
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <span className="text-slate-400">Flash &amp; Ember Tint</span>
            <div className="flex items-center gap-1.5">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, accentHex: hex }))}
                  aria-label={`Set tint ${hex}`}
                  className={`w-6 h-6 rounded border cursor-pointer ${
                    config.accentHex === hex ? 'border-white scale-110' : 'border-slate-700'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#1E2738]">
            {(
              [
                ['charEdges', 'Charred Seams'],
                ['smokePlume', 'Smoke Plume'],
                ['shockwaveRing', 'Shockwave'],
                ['scorchCrater', 'Scorch Crater'],
                ['lingeringEmbers', 'Hot Embers'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config[key]}
                  onChange={(e) => setConfig((p) => ({ ...p, [key]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      </aside>

      {/* Center Interactive Viewport & Timeline */}
      <section className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="h-12 shrink-0 px-4 border-b border-[#1E2738] bg-[#0F1420] flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#1E2738]">
            {(
              [
                ['composite', 'Composite'],
                ['emission', 'HDR Emission'],
                ['wreckage', 'Permanent Ruin'],
              ] as const
            ).map(([ch, label]) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannel(ch)}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                  channel === ch
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
            <span>
              Frame {String(frameIdx + 1).padStart(2, '0')} / {config.frameCount}
            </span>
            <span aria-hidden="true">·</span>
            <span>{simResult?.shards.length ?? 0} shards</span>
            <span aria-hidden="true">·</span>
            <span>{activeFrame?.airborneShards ?? 0} airborne</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFrameIdx(0);
                setIsPlaying(true);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-amber-500/60 bg-amber-500/15 text-xs font-medium text-amber-200 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
            >
              <Flame className="w-3.5 h-3.5" />
              Trigger Blast
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs font-medium text-slate-200 hover:border-slate-500 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, z - 1))}
              aria-label="Zoom out"
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-300 w-7 text-center">
              {zoom}×
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(6, z + 1))}
              aria-label="Zoom in"
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Pixel Canvas Stage */}
        <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto bg-[radial-gradient(#1E2738_1px,transparent_1px)] [background-size:16px_16px] p-6">
          {loading || !simResult ? (
            <div className="text-sm text-slate-400">Loading unit silhouette and Voronoi fracture map...</div>
          ) : (
            <canvas
              ref={mainCanvasRef}
              className="pixelated rounded border border-[#1E2738] bg-[#070A10] shadow-2xl"
              style={{
                width: simResult.canvasWidth * zoom,
                height: simResult.canvasHeight * zoom,
                imageRendering: 'pixelated',
              }}
            />
          )}
        </div>

        {/* Interactive Frame Scrubber */}
        <div className="h-16 shrink-0 px-4 border-t border-[#1E2738] bg-[#0F1420] flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setFrameIdx(0);
              setIsPlaying(false);
            }}
            aria-label="Reset to frame 1"
            className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <div className="flex-1 flex items-center gap-1 overflow-x-auto">
            {Array.from({ length: config.frameCount }, (_, i) => {
              const active = i === frameIdx;
              const isImpact = i === 1 || i === 2;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIdx(i);
                  }}
                  className={`flex-1 min-w-[26px] h-8 rounded border text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                    active
                      ? 'border-sky-400 bg-sky-500 text-slate-950 font-bold'
                      : isImpact
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:border-amber-400'
                        : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Wreckage Inspector & Godot 4 Export */}
      <aside className="w-[260px] shrink-0 border-l border-[#1E2738] bg-[#111621] p-4 flex flex-col gap-4 overflow-y-auto">
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-200">Permanent Battlefield Wreckage</h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Final settled debris frame ready to drop as a persistent terrain ruin after a unit is destroyed.
          </p>
          <div className="rounded border border-[#1E2738] bg-[#070A10] p-3 flex items-center justify-center">
            <canvas
              ref={wreckageCanvasRef}
              className="pixelated max-w-full"
              style={{ width: 180, height: 150, objectFit: 'contain', imageRendering: 'pixelated' }}
            />
          </div>
        </div>

        <div className="border-t border-[#1E2738] pt-4 space-y-2 text-xs">
          <h3 className="font-semibold text-slate-200">Simulation Telemetry</h3>
          <div className="space-y-1.5 text-slate-400 font-mono tabular-nums">
            <div className="flex justify-between">
              <span>Canvas Size</span>
              <span className="text-slate-200">
                {simResult ? `${simResult.canvasWidth}×${simResult.canvasHeight}` : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Armor Shards</span>
              <span className="text-slate-200">{simResult?.shards.length ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span>Active Sparks</span>
              <span className="text-slate-200">{activeFrame?.activeSparks ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span>Playback Rate</span>
              <span className="text-slate-200">{config.fps} FPS</span>
            </div>
          </div>
        </div>

        <div className="border-t border-[#1E2738] pt-4 space-y-2 mt-auto">
          <h3 className="text-xs font-semibold text-slate-200">One-Click Export</h3>
          <button
            type="button"
            onClick={() => handleExportStrip('albedo')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Destruction Strip PNG
          </button>
          <button
            type="button"
            onClick={() => handleExportStrip('emission')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-[#27354E] bg-[#0B0F17] text-slate-200 text-xs font-medium hover:border-sky-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            HDR Emission Strip PNG
          </button>
          <button
            type="button"
            onClick={handleExportWreckage}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-[#27354E] bg-[#0B0F17] text-slate-200 text-xs font-medium hover:border-amber-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Permanent Wreckage PNG
          </button>
          <button
            type="button"
            onClick={handleExportGodotTres}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-emerald-500/50 bg-emerald-500/15 text-emerald-200 text-xs font-medium hover:bg-emerald-500/25 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Godot 4 SpriteFrames .tres
          </button>
        </div>
      </aside>
    </div>
  );
};
