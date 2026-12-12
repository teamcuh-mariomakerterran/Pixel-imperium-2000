import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  FileCode2,
  Flame,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Sun,
  Waves,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CastShadowConfig,
  CombatFxConfig,
  DestructionConfig,
  ForgeTabMode,
  RenderedForgeFrame,
  TileAnimationConfig,
  WaterReflectionConfig,
} from '../types/studio';
import {
  buildDemoCombatMechSprite,
  buildDemoNeonShopSprite,
  buildForgeStripCanvas,
  buildGodotDynamicShadowShader,
  buildGodotSpriteFramesTres,
  buildGodotWaterReflectionShader,
  COMBAT_FX_META,
  computeSunStateFromHour,
  DEFAULT_CAST_SHADOW_CONFIG,
  DEFAULT_COMBAT_FX_CONFIG,
  DEFAULT_DESTRUCTION_CONFIG,
  DEFAULT_WATER_REFLECTION_CONFIG,
  DESTRUCTION_STYLE_META,
  REFLECTION_THEMES,
  renderCombatFxFrames,
  renderDestructionSequence,
  renderSunCycleShadowFrames,
  renderWaterReflectionFrames,
} from '../engine/spriteForgeEngine';
import { BUILTIN_BIOME_SHEETS, loadBiomeSheet } from '../engine/biomeLibrary';
import { triggerCanvasPngDownload, triggerTextDownload } from '../engine/godotExporter';

interface SpriteForgeViewProps {
  tiles: TileAnimationConfig[];
  selectedTileId: string;
}

type ForgePreviewChannel = 'composite' | 'aux' | 'emission';

interface SourceSpriteOption {
  id: string;
  label: string;
  group: 'demo' | 'biome' | 'sheet';
  imageData: ImageData;
}

function formatHourClock(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const MiniThumbCanvas: React.FC<{ imageData: ImageData; size?: number }> = ({
  imageData,
  size = 36,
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

export const SpriteForgeView: React.FC<SpriteForgeViewProps> = ({
  tiles,
  selectedTileId,
}) => {
  const [mode, setMode] = useState<ForgeTabMode>('destruction');
  const [destructionCfg, setDestructionCfg] = useState<DestructionConfig>(
    DEFAULT_DESTRUCTION_CONFIG,
  );
  const [combatCfg, setCombatCfg] = useState<CombatFxConfig>(DEFAULT_COMBAT_FX_CONFIG);
  const [shadowCfg, setShadowCfg] = useState<CastShadowConfig>(DEFAULT_CAST_SHADOW_CONFIG);
  const [reflectionCfg, setReflectionCfg] = useState<WaterReflectionConfig>(
    DEFAULT_WATER_REFLECTION_CONFIG,
  );

  // Built-in demo sprites + loaded real biome tiles + current sheet tiles
  const demoMech = useMemo(() => buildDemoCombatMechSprite(96), []);
  const demoNeonShop = useMemo(() => buildDemoNeonShopSprite(96), []);
  const [biomeSprites, setBiomeSprites] = useState<SourceSpriteOption[]>([]);
  const [sourceId, setSourceId] = useState<string>('demo:neon_shop');
  const [userPickedSource, setUserPickedSource] = useState<boolean>(false);

  const [channel, setChannel] = useState<ForgePreviewChannel>('composite');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(3);
  const [assetName, setAssetName] = useState<string>('cyber_shop_blast');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load representative tiles from the user's real built-in biome sheets once
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      BUILTIN_BIOME_SHEETS.map(async (def): Promise<SourceSpriteOption | null> => {
        try {
          const loaded = await loadBiomeSheet(def);
          const cell = loaded.cells[def.defaultTileIndex] ?? loaded.cells[0];
          if (!cell) return null;
          return {
            id: `biome:${def.id}`,
            label: def.shortName,
            group: 'biome',
            imageData: cell,
          };
        } catch {
          return null;
        }
      }),
    ).then((items) => {
      if (cancelled) return;
      setBiomeSprites(items.filter((x): x is SourceSpriteOption => x !== null));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const allSources = useMemo<SourceSpriteOption[]>(() => {
    const list: SourceSpriteOption[] = [
      { id: 'demo:mech', label: 'Combat Mech (96px)', group: 'demo', imageData: demoMech },
      { id: 'demo:neon_shop', label: 'Neon Shop (96px)', group: 'demo', imageData: demoNeonShop },
      ...biomeSprites,
      ...tiles.slice(0, 12).map((t) => ({
        id: `tile:${t.id}`,
        label: t.label,
        group: 'sheet' as const,
        imageData: t.sourceImageData,
      })),
    ];
    return list;
  }, [demoMech, demoNeonShop, biomeSprites, tiles]);

  const activeSource = useMemo(() => {
    return (
      allSources.find((s) => s.id === sourceId) ??
      allSources.find((s) => s.id === `tile:${selectedTileId}`) ??
      allSources[0]
    );
  }, [allSources, sourceId, selectedTileId]);

  // Smart defaults when switching Forge sub-mode (unless user already manually picked a sprite)
  const handleSelectMode = (nextMode: ForgeTabMode) => {
    setMode(nextMode);
    setChannel('composite');
    setCurrentFrame(0);
    if (!userPickedSource) {
      if (nextMode === 'combat') {
        setSourceId('demo:mech');
      } else if (nextMode === 'reflection') {
        setSourceId('demo:neon_shop');
      } else if (nextMode === 'shadow') {
        setSourceId(
          biomeSprites.some((b) => b.id === 'biome:dense_forest')
            ? 'biome:dense_forest'
            : 'demo:mech',
        );
      } else {
        setSourceId('demo:neon_shop');
      }
    }
    const defaultSlug: Record<ForgeTabMode, string> = {
      destruction: 'building_destruction',
      combat: `mech_${combatCfg.state}`,
      shadow: 'prop_cast_shadow',
      reflection: 'water_reflection',
    };
    setAssetName(defaultSlug[nextMode]);
  };

  // Compute rendered frames for the active sub-mode!
  const forgeOutput = useMemo<{
    frames: RenderedForgeFrame[];
    rubbleTile: RenderedForgeFrame | null;
    fps: number;
    loop: boolean;
  }>(() => {
    const src = activeSource.imageData;
    if (mode === 'destruction') {
      const res = renderDestructionSequence(src, destructionCfg);
      return {
        frames: res.frames,
        rubbleTile: res.rubbleTile,
        fps: destructionCfg.fps,
        loop: false,
      };
    }
    if (mode === 'combat') {
      return {
        frames: renderCombatFxFrames(src, combatCfg),
        rubbleTile: null,
        fps: combatCfg.fps,
        loop: true,
      };
    }
    if (mode === 'shadow') {
      return {
        frames: renderSunCycleShadowFrames(src, shadowCfg),
        rubbleTile: null,
        fps: shadowCfg.fps,
        loop: true,
      };
    }
    return {
      frames: renderWaterReflectionFrames(src, reflectionCfg),
      rubbleTile: null,
      fps: reflectionCfg.fps,
      loop: true,
    };
  }, [activeSource.imageData, mode, destructionCfg, combatCfg, shadowCfg, reflectionCfg]);

  // Keep currentFrame in bounds
  useEffect(() => {
    if (currentFrame >= forgeOutput.frames.length) {
      setCurrentFrame(0);
    }
  }, [forgeOutput.frames.length, currentFrame]);

  // Exact FPS playback loop
  useEffect(() => {
    if (!isPlaying || forgeOutput.frames.length <= 1) return;
    const ms = Math.max(35, Math.round(1000 / Math.max(1, forgeOutput.fps)));
    const timer = window.setInterval(() => {
      setCurrentFrame((f) => (f + 1) % forgeOutput.frames.length);
    }, ms);
    return () => window.clearInterval(timer);
  }, [isPlaying, forgeOutput.fps, forgeOutput.frames.length]);

  // Select active ImageData to display in viewport
  const displayedImageData = useMemo(() => {
    if (mode === 'destruction' && channel === 'aux' && forgeOutput.rubbleTile) {
      return forgeOutput.rubbleTile.imageData;
    }
    const frame =
      forgeOutput.frames[Math.min(currentFrame, Math.max(0, forgeOutput.frames.length - 1))];
    if (!frame) return activeSource.imageData;
    if (channel === 'emission') return frame.emissionImageData;
    if (channel === 'aux') return frame.auxImageData ?? frame.imageData;
    return frame.imageData;
  }, [mode, channel, forgeOutput, currentFrame, activeSource.imageData]);

  // Paint crisp nearest-neighbor frame onto main preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    canvas.width = displayedImageData.width;
    canvas.height = displayedImageData.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.putImageData(displayedImageData, 0, 0);
  }, [displayedImageData]);

  // Generate Godot 4 Export Artifact (.tres SpriteFrames OR .gdshader!)
  const slug = assetName.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'isotide_fx';
  const frameW = forgeOutput.frames[0]?.imageData.width ?? 96;
  const frameH = forgeOutput.frames[0]?.imageData.height ?? 96;

  const godotCodeInfo = useMemo(() => {
    if (mode === 'destruction' || mode === 'combat') {
      const stripName = `${slug}_strip.png`;
      return {
        filename: `${slug}_frames.tres`,
        title: 'Godot 4 SpriteFrames (.tres)',
        code: buildGodotSpriteFramesTres(
          mode === 'destruction' ? destructionCfg.style : combatCfg.state,
          stripName,
          frameW,
          frameH,
          forgeOutput.frames.length,
          forgeOutput.fps,
          forgeOutput.loop,
        ),
      };
    }
    if (mode === 'shadow') {
      return {
        filename: `${slug}_iso_shadow.gdshader`,
        title: 'Godot 4 Dynamic Cast-Shadow Shader',
        code: buildGodotDynamicShadowShader(),
      };
    }
    return {
      filename: `${slug}_water_reflection.gdshader`,
      title: 'Godot 4 Live Water Reflection Shader',
      code: buildGodotWaterReflectionShader(),
    };
  }, [
    mode,
    slug,
    destructionCfg.style,
    combatCfg.state,
    frameW,
    frameH,
    forgeOutput.frames.length,
    forgeOutput.fps,
    forgeOutput.loop,
  ]);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(godotCodeInfo.code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadStrip = (ch: 'imageData' | 'emissionImageData' | 'auxImageData', suffix: string) => {
    const strip = buildForgeStripCanvas(forgeOutput.frames, ch);
    triggerCanvasPngDownload(strip, `${slug}_${suffix}.png`);
  };

  const handleDownloadRubble = () => {
    if (!forgeOutput.rubbleTile) return;
    const c = document.createElement('canvas');
    c.width = forgeOutput.rubbleTile.imageData.width;
    c.height = forgeOutput.rubbleTile.imageData.height;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(forgeOutput.rubbleTile.imageData, 0, 0);
    triggerCanvasPngDownload(c, `${slug}_rubble_aftermath.png`);
  };

  const handleExportFullBundle = () => {
    handleDownloadStrip('imageData', 'strip');
    handleDownloadStrip('emissionImageData', 'emission');
    if (mode === 'destruction' && forgeOutput.rubbleTile) {
      handleDownloadRubble();
    } else if (mode === 'shadow') {
      handleDownloadStrip('auxImageData', 'shadow_only');
    } else if (mode === 'reflection') {
      handleDownloadStrip('auxImageData', 'reflection_only');
    }
    triggerTextDownload(godotCodeInfo.code, godotCodeInfo.filename);
  };

  const sunState = computeSunStateFromHour(shadowCfg.sunHour);

  const auxChannelLabel =
    mode === 'destruction'
      ? 'Rubble Aftermath'
      : mode === 'shadow'
        ? 'Shadow Only'
        : mode === 'reflection'
          ? 'Reflection Only'
          : null;

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* LEFT INSPECTOR SIDEBAR */}
      <aside className="w-[340px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        {/* 4-Mode FX Forge Switcher */}
        <div className="p-3.5 border-b border-[#1E2738] space-y-2.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Pixel FX Forge</h2>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
              Generate explosions, unit combat states, 24h cast shadows &amp; rippling water mirrors.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'destruction', label: 'Destruction', icon: Flame, accent: 'border-orange-500/70 bg-orange-500/15 text-orange-200' },
                { id: 'combat', label: 'Combat FX', icon: Shield, accent: 'border-sky-500/70 bg-sky-500/15 text-sky-200' },
                { id: 'shadow', label: 'Cast Shadows', icon: Sun, accent: 'border-amber-500/70 bg-amber-500/15 text-amber-200' },
                { id: 'reflection', label: 'Water Mirror', icon: Waves, accent: 'border-fuchsia-500/70 bg-fuchsia-500/15 text-fuchsia-200' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMode(item.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? item.accent
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Source Sprite / Tile Selector */}
        <div className="p-3.5 border-b border-[#1E2738] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Target Sprite / Tile</span>
            <span className="text-[11px] font-mono text-slate-400">
              {activeSource.imageData.width}×{activeSource.imageData.height}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
            {allSources.map((src) => {
              const active = activeSource.id === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    setSourceId(src.id);
                    setUserPickedSource(true);
                  }}
                  className={`flex items-center gap-2 p-1.5 rounded border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500 bg-sky-500/15 text-sky-100'
                      : 'border-[#1E2738] bg-[#0D121C] text-slate-300 hover:border-[#324361]'
                  }`}
                >
                  <div className="w-8 h-8 rounded bg-checkerboard border border-[#243046] flex items-center justify-center shrink-0 overflow-hidden">
                    <MiniThumbCanvas imageData={src.imageData} size={30} />
                  </div>
                  <span className="text-[11px] font-medium truncate">{src.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* MODE-SPECIFIC CONTROLS */}
        <div className="p-3.5 flex-1 space-y-4">
          {/* 1. DESTRUCTION CONTROLS */}
          {mode === 'destruction' && (
            <>
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-200">Destruction Style</span>
                <div className="space-y-1.5">
                  {DESTRUCTION_STYLE_META.map((st) => {
                    const active = destructionCfg.style === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          setDestructionCfg((prev) => ({
                            ...prev,
                            style: st.id,
                            accentHex: st.accent,
                          }))
                        }
                        className={`w-full p-2 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-orange-500/80 bg-orange-500/15'
                            : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2F3E59]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-100">{st.label}</span>
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/25"
                            style={{ backgroundColor: st.accent }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{st.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Blast Power</span>
                    <span className="font-mono text-slate-200">{destructionCfg.blastPower}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={destructionCfg.blastPower}
                    onChange={(e) =>
                      setDestructionCfg((p) => ({ ...p, blastPower: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Color-Sampled Debris Gibs</span>
                    <span className="font-mono text-slate-200">{destructionCfg.debrisCount}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={destructionCfg.debrisCount}
                    onChange={(e) =>
                      setDestructionCfg((p) => ({ ...p, debrisCount: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Scorched Crater Depth</span>
                    <span className="font-mono text-slate-200">{destructionCfg.craterDepth}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={destructionCfg.craterDepth}
                    onChange={(e) =>
                      setDestructionCfg((p) => ({ ...p, craterDepth: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={destructionCfg.fireAftermath}
                      onChange={(e) =>
                        setDestructionCfg((p) => ({ ...p, fireAftermath: e.target.checked }))
                      }
                    />
                    <span>Smoldering Crater Embers</span>
                  </label>
                  <input
                    type="color"
                    value={destructionCfg.accentHex}
                    onChange={(e) =>
                      setDestructionCfg((p) => ({ ...p, accentHex: e.target.value }))
                    }
                    className="w-7 h-6 rounded border border-[#2A3954] bg-transparent cursor-pointer"
                    title="Blast / Ember Accent Color"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-slate-400">Frames</span>
                  <div className="flex items-center gap-1">
                    {([8, 12, 16] as const).map((fc) => (
                      <button
                        key={fc}
                        type="button"
                        onClick={() => setDestructionCfg((p) => ({ ...p, frameCount: fc }))}
                        className={`px-2 py-0.5 font-mono rounded border cursor-pointer ${
                          destructionCfg.frameCount === fc
                            ? 'border-orange-500 bg-orange-500 text-slate-950 font-semibold'
                            : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                        }`}
                      >
                        {fc}f
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDestructionCfg((p) => ({ ...p, seed: (p.seed * 17 + 13) % 997 }))
                    }
                    className="flex items-center gap-1 px-2 py-0.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                    title="Randomize debris physics seed"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Seed
                  </button>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Playback Speed</span>
                    <span className="font-mono text-slate-200">{destructionCfg.fps} FPS</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={20}
                    value={destructionCfg.fps}
                    onChange={(e) =>
                      setDestructionCfg((p) => ({ ...p, fps: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>
              </div>
            </>
          )}

          {/* 2. COMBAT FX CONTROLS */}
          {mode === 'combat' && (
            <>
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-200">Combat State Generator</span>
                <div className="space-y-1.5">
                  {COMBAT_FX_META.map((st) => {
                    const active = combatCfg.state === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setCombatCfg((p) => ({ ...p, state: st.id }));
                          setAssetName(`unit_${st.id}`);
                        }}
                        className={`w-full p-2 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-sky-500 bg-sky-500/15'
                            : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2F3E59]'
                        }`}
                      >
                        <div className="text-xs font-medium text-slate-100">{st.label}</div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{st.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                {combatCfg.state === 'muzzle_recoil' && (
                  <div className="space-y-1">
                    <span className="text-slate-300">2:1 Isometric Aim Direction</span>
                    <div className="grid grid-cols-4 gap-1">
                      {(['NW', 'NE', 'SW', 'SE'] as const).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => setCombatCfg((p) => ({ ...p, aimDir: dir }))}
                          className={`py-1 font-mono rounded border cursor-pointer ${
                            combatCfg.aimDir === dir
                              ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                              : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                          }`}
                        >
                          {dir}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Effect Intensity</span>
                    <span className="font-mono text-slate-200">{combatCfg.intensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={combatCfg.intensity}
                    onChange={(e) =>
                      setCombatCfg((p) => ({ ...p, intensity: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>

                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Energy / Shield / Arc Color</span>
                  <input
                    type="color"
                    value={combatCfg.accentHex}
                    onChange={(e) => setCombatCfg((p) => ({ ...p, accentHex: e.target.value }))}
                    className="w-8 h-6 rounded border border-[#2A3954] bg-transparent cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Frames</span>
                  <div className="flex items-center gap-1">
                    {([8, 12, 16] as const).map((fc) => (
                      <button
                        key={fc}
                        type="button"
                        onClick={() => setCombatCfg((p) => ({ ...p, frameCount: fc }))}
                        className={`px-2 py-0.5 font-mono rounded border cursor-pointer ${
                          combatCfg.frameCount === fc
                            ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                            : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                        }`}
                      >
                        {fc}f
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Playback Speed</span>
                    <span className="font-mono text-slate-200">{combatCfg.fps} FPS</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={20}
                    value={combatCfg.fps}
                    onChange={(e) => setCombatCfg((p) => ({ ...p, fps: Number(e.target.value) }))}
                    className="w-full"
                  />
                </label>
              </div>
            </>
          )}

          {/* 3. CAST SHADOWS & 24H SUN CLOCK CONTROLS */}
          {mode === 'shadow' && (
            <div className="space-y-3 text-xs">
              <div className="p-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-amber-200 font-semibold">
                    <Clock className="w-3.5 h-3.5" />
                    <span>24-Hour Sun Clock</span>
                  </div>
                  <span className="font-mono text-amber-100">
                    {formatHourClock(shadowCfg.sunHour)} · {sunState.label}
                  </span>
                </div>

                <input
                  type="range"
                  min={5}
                  max={23.5}
                  step={0.5}
                  disabled={shadowCfg.animateSunCycle}
                  value={shadowCfg.sunHour}
                  onChange={(e) =>
                    setShadowCfg((p) => ({
                      ...p,
                      sunHour: Number(e.target.value),
                      useCustomAngle: false,
                    }))
                  }
                  className="w-full"
                />

                <div className="grid grid-cols-4 gap-1">
                  {[
                    { label: 'Dawn', h: 6.5 },
                    { label: 'Noon', h: 12.5 },
                    { label: 'Golden', h: 17.0 },
                    { label: 'Night', h: 22.0 },
                  ].map((tp) => (
                    <button
                      key={tp.label}
                      type="button"
                      onClick={() =>
                        setShadowCfg((p) => ({
                          ...p,
                          sunHour: tp.h,
                          useCustomAngle: false,
                          animateSunCycle: false,
                        }))
                      }
                      className="py-1 rounded border border-[#2B374E] bg-[#0B0F17] text-[11px] text-slate-300 hover:text-amber-200 hover:border-amber-500/60 cursor-pointer"
                    >
                      {tp.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shadowCfg.animateSunCycle}
                  onChange={(e) =>
                    setShadowCfg((p) => ({ ...p, animateSunCycle: e.target.checked }))
                  }
                />
                <span>Animate Full Dawn → Night Cycle Strip</span>
              </label>

              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shadowCfg.useCustomAngle}
                  disabled={shadowCfg.animateSunCycle}
                  onChange={(e) =>
                    setShadowCfg((p) => ({ ...p, useCustomAngle: e.target.checked }))
                  }
                />
                <span>Use Manual Sun Azimuth Angle</span>
              </label>

              {shadowCfg.useCustomAngle && !shadowCfg.animateSunCycle && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Sun Azimuth</span>
                    <span className="font-mono text-slate-200">{shadowCfg.azimuthDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={shadowCfg.azimuthDeg}
                    onChange={(e) =>
                      setShadowCfg((p) => ({ ...p, azimuthDeg: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Shadow Stretch</span>
                  <span className="font-mono text-slate-200">{shadowCfg.stretch}%</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={200}
                  value={shadowCfg.stretch}
                  onChange={(e) =>
                    setShadowCfg((p) => ({ ...p, stretch: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Shadow Opacity</span>
                  <span className="font-mono text-slate-200">{shadowCfg.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={92}
                  value={shadowCfg.opacity}
                  onChange={(e) =>
                    setShadowCfg((p) => ({ ...p, opacity: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </label>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shadowCfg.softDither}
                    onChange={(e) =>
                      setShadowCfg((p) => ({ ...p, softDither: e.target.checked }))
                    }
                  />
                  <span>Bayer 4×4 Pixel-Dither Edges</span>
                </label>
                <input
                  type="color"
                  value={shadowCfg.shadowTintHex}
                  onChange={(e) =>
                    setShadowCfg((p) => ({ ...p, shadowTintHex: e.target.value }))
                  }
                  className="w-7 h-6 rounded border border-[#2A3954] bg-transparent cursor-pointer"
                  title="Shadow Tint Color"
                />
              </div>
            </div>
          )}

          {/* 4. WATER REFLECTIONS & NEON SHIMMER CONTROLS */}
          {mode === 'reflection' && (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <span className="font-semibold text-slate-200">Water Mirror Surface</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {REFLECTION_THEMES.map((th) => {
                    const active = reflectionCfg.theme === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() =>
                          setReflectionCfg((p) => ({
                            ...p,
                            theme: th.id,
                            waterTintHex: th.tintHex,
                          }))
                        }
                        className={`flex items-center gap-2 p-2 rounded-md border text-left cursor-pointer ${
                          active
                            ? 'border-fuchsia-500/80 bg-fuchsia-500/15 text-fuchsia-100'
                            : 'border-[#1E2738] bg-[#0D121C] text-slate-300 hover:border-[#2F3E59]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: th.tintHex }}
                        />
                        <span className="text-[11px] font-medium truncate">{th.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Waterline Offset</span>
                  <span className="font-mono text-slate-200">{reflectionCfg.waterlineOffset}px</span>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={20}
                  value={reflectionCfg.waterlineOffset}
                  onChange={(e) =>
                    setReflectionCfg((p) => ({ ...p, waterlineOffset: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </label>

              <div className="flex items-center justify-between">
                <span className="text-slate-300">Ripple Amplitude</span>
                <div className="flex items-center gap-1">
                  {([1, 2, 3] as const).map((amp) => (
                    <button
                      key={amp}
                      type="button"
                      onClick={() => setReflectionCfg((p) => ({ ...p, waveAmplitude: amp }))}
                      className={`px-2 py-0.5 font-mono rounded border cursor-pointer ${
                        reflectionCfg.waveAmplitude === amp
                          ? 'border-fuchsia-500 bg-fuchsia-500 text-slate-950 font-semibold'
                          : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                      }`}
                    >
                      {amp}px
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Wave Frequency</span>
                  <span className="font-mono text-slate-200">{reflectionCfg.waveFrequency}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={reflectionCfg.waveFrequency}
                  onChange={(e) =>
                    setReflectionCfg((p) => ({ ...p, waveFrequency: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Depth Tint &amp; Fade</span>
                  <span className="font-mono text-slate-200">{reflectionCfg.depthFade}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={reflectionCfg.depthFade}
                  onChange={(e) =>
                    setReflectionCfg((p) => ({ ...p, depthFade: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </label>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reflectionCfg.neonShimmer}
                    onChange={(e) =>
                      setReflectionCfg((p) => ({ ...p, neonShimmer: e.target.checked }))
                    }
                  />
                  <span>Glowing Neon &amp; Window Light Ribbons</span>
                </label>

                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reflectionCfg.shorelineDarken}
                      onChange={(e) =>
                        setReflectionCfg((p) => ({ ...p, shorelineDarken: e.target.checked }))
                      }
                    />
                    <span>Shoreline Contact Darkening</span>
                  </label>
                  <input
                    type="color"
                    value={reflectionCfg.waterTintHex}
                    onChange={(e) =>
                      setReflectionCfg((p) => ({ ...p, waterTintHex: e.target.value }))
                    }
                    className="w-7 h-6 rounded border border-[#2A3954] bg-transparent cursor-pointer"
                    title="Water Surface Tint"
                  />
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Playback Speed</span>
                  <span className="font-mono text-slate-200">{reflectionCfg.fps} FPS</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={20}
                  value={reflectionCfg.fps}
                  onChange={(e) =>
                    setReflectionCfg((p) => ({ ...p, fps: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </label>
            </div>
          )}
        </div>
      </aside>

      {/* CENTER LIVE PIXEL PREVIEW STAGE */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top Stage Bar */}
        <div className="h-12 px-4 border-b border-[#1E2738] bg-[#0F1420] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
              <button
                type="button"
                onClick={() => setChannel('composite')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  channel === 'composite'
                    ? 'bg-[#1D2638] text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Composite
              </button>
              {auxChannelLabel && (
                <button
                  type="button"
                  onClick={() => setChannel('aux')}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                    channel === 'aux'
                      ? 'bg-[#1D2638] text-amber-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {auxChannelLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setChannel('emission')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  channel === 'emission'
                    ? 'bg-[#1D2638] text-fuchsia-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Glow Map
              </button>
            </div>

            {forgeOutput.frames.length > 1 && (
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-500 text-slate-950 font-medium text-xs hover:bg-sky-400 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}
          </div>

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
              onClick={() => setZoom((z) => Math.min(6, z + 1))}
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Crisp Pixel Canvas Viewport */}
        <div className="flex-1 overflow-auto flex items-center justify-center p-6">
          <div
            className={`inline-block rounded-lg border border-[#243046] shadow-2xl ${
              channel === 'emission' ? 'bg-[#04060A]' : 'bg-checkerboard'
            }`}
          >
            <canvas
              ref={previewCanvasRef}
              className="pixelated block"
              style={{
                width: `${displayedImageData.width * zoom}px`,
                height: `${displayedImageData.height * zoom}px`,
              }}
            />
          </div>
        </div>

        {/* Bottom Frame Scrubber Filmstrip */}
        <div className="border-t border-[#1E2738] bg-[#0F1420] px-4 py-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
            <span>
              Frame {Math.min(currentFrame + 1, forgeOutput.frames.length)} /{' '}
              {forgeOutput.frames.length} · {displayedImageData.width}×{displayedImageData.height}px
              {mode === 'destruction' && ' · Includes Permanent Rubble Tile'}
            </span>
            <span>{forgeOutput.fps} FPS</span>
          </div>

          {forgeOutput.frames.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {forgeOutput.frames.map((fr, idx) => {
                const active = idx === currentFrame && channel !== 'aux';
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentFrame(idx);
                      if (mode === 'destruction' && channel === 'aux') {
                        setChannel('composite');
                      }
                    }}
                    className={`shrink-0 p-1 rounded border cursor-pointer transition-colors ${
                      active
                        ? 'border-sky-400 bg-sky-500/20'
                        : 'border-[#232F44] bg-[#0B0F17] hover:border-slate-500'
                    }`}
                  >
                    <MiniThumbCanvas imageData={fr.imageData} size={34} />
                    <div className="text-[10px] font-mono text-center text-slate-400 mt-0.5">
                      F{idx + 1}
                    </div>
                  </button>
                );
              })}

              {mode === 'destruction' && forgeOutput.rubbleTile && (
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setChannel('aux');
                  }}
                  className={`shrink-0 p-1 rounded border cursor-pointer transition-colors ${
                    channel === 'aux'
                      ? 'border-amber-400 bg-amber-500/20'
                      : 'border-amber-500/40 bg-[#0B0F17] hover:border-amber-400'
                  }`}
                >
                  <MiniThumbCanvas imageData={forgeOutput.rubbleTile.imageData} size={34} />
                  <div className="text-[10px] font-mono text-center text-amber-300 mt-0.5">
                    Rubble
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT GODOT 4 EXPORT PANEL */}
      <aside className="w-[320px] shrink-0 border-l border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <FileCode2 className="w-4 h-4 text-sky-400" />
            <span>Godot 4 Export</span>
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

          <button
            type="button"
            onClick={handleExportFullBundle}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Full Godot 4 Bundle</span>
          </button>

          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              onClick={() => handleDownloadStrip('imageData', 'strip')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs text-slate-200 hover:border-sky-500/60 cursor-pointer"
            >
              <span>Download Composite Strip PNG</span>
              <span className="text-[10px] font-mono text-slate-400">
                {frameW * forgeOutput.frames.length}×{frameH}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadStrip('emissionImageData', 'emission')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs text-slate-200 hover:border-fuchsia-500/60 cursor-pointer"
            >
              <span>Download Glow / Emission Strip</span>
              <span className="text-[10px] font-mono text-slate-400">PNG</span>
            </button>

            {mode === 'destruction' && forgeOutput.rubbleTile && (
              <button
                type="button"
                onClick={handleDownloadRubble}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-amber-500/50 bg-amber-500/10 text-xs text-amber-200 hover:bg-amber-500/20 cursor-pointer"
              >
                <span>Download Crater Rubble Tile</span>
                <span className="text-[10px] font-mono">1-tile PNG</span>
              </button>
            )}

            {mode === 'shadow' && (
              <button
                type="button"
                onClick={() => handleDownloadStrip('auxImageData', 'shadow_only')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-amber-500/50 bg-amber-500/10 text-xs text-amber-200 hover:bg-amber-500/20 cursor-pointer"
              >
                <span>Download Standalone Shadow PNG</span>
                <span className="text-[10px] font-mono">Alpha</span>
              </button>
            )}

            {mode === 'reflection' && (
              <button
                type="button"
                onClick={() => handleDownloadStrip('auxImageData', 'reflection_only')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded border border-fuchsia-500/50 bg-fuchsia-500/10 text-xs text-fuchsia-200 hover:bg-fuchsia-500/20 cursor-pointer"
              >
                <span>Download Reflection-Only Strip</span>
                <span className="text-[10px] font-mono">Alpha</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Godot .tres / .gdshader Code Preview */}
        <div className="p-4 flex-1 flex flex-col min-h-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200 truncate">
              {godotCodeInfo.title}
            </span>
            <div className="flex items-center gap-1 shrink-0">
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
                onClick={() => triggerTextDownload(godotCodeInfo.code, godotCodeInfo.filename)}
                className="p-1 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-sky-300 cursor-pointer"
                title={`Download ${godotCodeInfo.filename}`}
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <pre className="flex-1 min-h-[200px] overflow-auto rounded-md border border-[#1E2738] bg-[#080B12] p-2.5 text-[10px] leading-relaxed font-mono text-sky-200/90 whitespace-pre">
            {godotCodeInfo.code}
          </pre>
        </div>
      </aside>
    </div>
  );
};
