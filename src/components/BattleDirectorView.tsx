import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Pause,
  Play,
  RotateCcw,
  Swords,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BuiltinUnitId, CompassDir8 } from '../types/studio';
import { BUILTIN_UNIT_PACKS, loadBuiltinUnitPack } from '../engine/unitLibrary';
import {
  BATTLE_ABILITIES,
  buildGodotCombatSequenceScript,
  renderBattleSequence,
  stagePointToIsoCell,
  type BattleDirectorConfig,
} from '../engine/battleDirectorEngine';
import { triggerTextDownload } from '../engine/godotExporter';

type BattleChannel = 'full' | 'vfx_only';
type StageClickTarget = 'attacker' | 'defender';

const ABILITY_SWATCHES = ['#FF334B', '#F43FE6', '#38F0FF', '#38BDF8', '#FB923C', '#A3E635'];

function triggerCanvasPngDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export const BattleDirectorView: React.FC = () => {
  const [unitSprites, setUnitSprites] = useState<
    Partial<Record<BuiltinUnitId, Partial<Record<CompassDir8, ImageData>>>>
  >({});
  const [loading, setLoading] = useState<boolean>(true);

  const [config, setConfig] = useState<BattleDirectorConfig>({
    attackerId: 'recon_sniper',
    defenderId: 'boss_68',
    attackerCell: { r: 4, c: 1 },
    defenderCell: { r: 1, c: 4 },
    ability: 'railgun_snipe',
    accentHex: '#FF334B',
    hitStopEnabled: true,
    screenShakeEnabled: true,
    damageNumbersEnabled: true,
    fps: 12,
    frameCount: 24,
    seed: 19,
  });

  const [clickTarget, setClickTarget] = useState<StageClickTarget>('attacker');
  const [channel, setChannel] = useState<BattleChannel>('full');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [frameIdx, setFrameIdx] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(3);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      BUILTIN_UNIT_PACKS.map(async (pack) => {
        const loaded = await loadBuiltinUnitPack(pack);
        return { id: pack.id, frames: loaded.frames };
      }),
    ).then((items) => {
      if (cancelled) return;
      const map: Partial<Record<BuiltinUnitId, Partial<Record<CompassDir8, ImageData>>>> = {};
      for (const item of items) {
        map[item.id] = item.frames;
      }
      setUnitSprites(map);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const sequence = useMemo(() => {
    if (loading) return null;
    return renderBattleSequence(config, unitSprites);
  }, [config, unitSprites, loading]);

  useEffect(() => {
    if (!isPlaying || !sequence) return;
    const ms = Math.max(35, Math.round(1000 / Math.max(1, config.fps)));
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % sequence.frames.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, config.fps, sequence]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sequence) return;
    const f = sequence.frames[Math.min(frameIdx, sequence.frames.length - 1)];
    if (!f) return;

    canvas.width = sequence.width;
    canvas.height = sequence.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.putImageData(channel === 'vfx_only' ? f.vfxOnlyImageData : f.imageData, 0, 0);
  }, [sequence, frameIdx, channel]);

  const handleStageClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !sequence) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sequence.width;
    const py = ((e.clientY - rect.top) / rect.height) * sequence.height;
    const cell = stagePointToIsoCell(px, py);
    if (!cell) return;

    if (clickTarget === 'attacker') {
      if (cell.r === config.defenderCell.r && cell.c === config.defenderCell.c) return;
      setConfig((prev) => ({ ...prev, attackerCell: cell }));
    } else {
      if (cell.r === config.attackerCell.r && cell.c === config.attackerCell.c) return;
      setConfig((prev) => ({ ...prev, defenderCell: cell }));
    }
    setFrameIdx(0);
    setIsPlaying(true);
  };

  const handleExportStrip = (kind: 'full' | 'vfx_only') => {
    if (!sequence) return;
    const w = sequence.width;
    const h = sequence.height;
    const strip = document.createElement('canvas');
    strip.width = w * sequence.frames.length;
    strip.height = h;
    const ctx = strip.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    sequence.frames.forEach((f, idx) => {
      ctx.putImageData(kind === 'vfx_only' ? f.vfxOnlyImageData : f.imageData, idx * w, 0);
    });
    triggerCanvasPngDownload(
      strip,
      `${config.attackerId}_${config.ability}_${kind === 'vfx_only' ? 'vfx' : 'combat'}_strip.png`,
    );
  };

  const handleExportGodotScript = () => {
    if (!sequence) return;
    const gd = buildGodotCombatSequenceScript(config, sequence);
    triggerTextDownload(gd, `${config.attackerId}_${config.ability}_sequence.gd`);
  };

  const activeFrame = sequence?.frames[Math.min(frameIdx, (sequence?.frames.length ?? 1) - 1)];

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* Left Combat Choreography Sidebar */}
      <aside className="w-[310px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Battle Director</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Click any isometric tile to reposition units. Both combatants auto-aim along 8-direction compass vectors with synchronized VFX and hit-stop.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-slate-400">Grid Click Placement</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setClickTarget('attacker')}
                className={`py-1.5 px-2.5 rounded border text-xs font-medium cursor-pointer ${
                  clickTarget === 'attacker'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                    : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                }`}
              >
                Move Attacker
              </button>
              <button
                type="button"
                onClick={() => setClickTarget('defender')}
                className={`py-1.5 px-2.5 rounded border text-xs font-medium cursor-pointer ${
                  clickTarget === 'defender'
                    ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                    : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                }`}
              >
                Move Defender
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="text-sky-300 font-medium">Attacker Unit</span>
              <select
                value={config.attackerId}
                onChange={(e) =>
                  setConfig((p) => ({ ...p, attackerId: e.target.value as BuiltinUnitId }))
                }
                className="w-full rounded border border-[#232F44] bg-[#0B0F17] px-2 py-1.5 text-slate-100 text-xs"
              >
                {BUILTIN_UNIT_PACKS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.shortName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-rose-300 font-medium">Defender Unit</span>
              <select
                value={config.defenderId}
                onChange={(e) =>
                  setConfig((p) => ({ ...p, defenderId: e.target.value as BuiltinUnitId }))
                }
                className="w-full rounded border border-[#232F44] bg-[#0B0F17] px-2 py-1.5 text-slate-100 text-xs"
              >
                {BUILTIN_UNIT_PACKS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.shortName}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Ability Presets */}
        <div className="p-4 border-b border-[#1E2738] space-y-2">
          <span className="text-xs font-semibold text-slate-200">Ability Sequence</span>
          <div className="space-y-1.5">
            {BATTLE_ABILITIES.map((ab) => {
              const active = config.ability === ab.id;
              return (
                <button
                  key={ab.id}
                  type="button"
                  onClick={() => {
                    setConfig((p) => ({
                      ...p,
                      ability: ab.id,
                      accentHex: ab.defaultAccentHex,
                    }));
                    setFrameIdx(0);
                    setIsPlaying(true);
                  }}
                  className={`w-full p-2.5 rounded border text-left cursor-pointer transition-colors ${
                    active
                      ? 'border-sky-400 bg-sky-500/15 text-slate-100'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{ab.name}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {ab.defaultDamage > 0 ? `-${ab.defaultDamage}` : 'BLOCK'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {ab.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Combat Juice Controls */}
        <div className="p-4 space-y-3 text-xs">
          <span className="font-semibold text-slate-200">Impact &amp; Juice Settings</span>

          <div className="space-y-1.5">
            <span className="text-slate-400">Beam / Plasma Accent</span>
            <div className="flex items-center gap-1.5">
              {ABILITY_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, accentHex: hex }))}
                  aria-label={`Set ability color ${hex}`}
                  className={`w-6 h-6 rounded border cursor-pointer ${
                    config.accentHex === hex ? 'border-white scale-110' : 'border-slate-700'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Sequence FPS</span>
              <span className="font-mono tabular-nums text-slate-200">{config.fps} FPS</span>
            </div>
            <input
              type="range"
              min={6}
              max={20}
              value={config.fps}
              onChange={(e) => setConfig((p) => ({ ...p, fps: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <div className="space-y-1.5 pt-1">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.hitStopEnabled}
                onChange={(e) => setConfig((p) => ({ ...p, hitStopEnabled: e.target.checked }))}
              />
              <span>Hit-Stop Freeze Frames</span>
            </label>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.screenShakeEnabled}
                onChange={(e) =>
                  setConfig((p) => ({ ...p, screenShakeEnabled: e.target.checked }))
                }
              />
              <span>Micro Screen-Shake Curve</span>
            </label>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.damageNumbersEnabled}
                onChange={(e) =>
                  setConfig((p) => ({ ...p, damageNumbersEnabled: e.target.checked }))
                }
              />
              <span>Floating Pixel Damage Crits</span>
            </label>
          </div>
        </div>
      </aside>

      {/* Center Interactive Combat Stage & Event Timeline */}
      <section className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="h-12 shrink-0 px-4 border-b border-[#1E2738] bg-[#0F1420] flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#1E2738]">
            <button
              type="button"
              onClick={() => setChannel('full')}
              className={`px-3 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                channel === 'full'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Combat Stage
            </button>
            <button
              type="button"
              onClick={() => setChannel('vfx_only')}
              className={`px-3 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                channel === 'vfx_only'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Isolated VFX Layer
            </button>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-slate-400 font-mono tabular-nums">
            <span>
              Auto-Aim {sequence?.attackerDir ?? '—'} → {sequence?.defenderDir ?? '—'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-200">{activeFrame?.phaseLabel ?? 'Ready'}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFrameIdx(0);
                setIsPlaying(true);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-rose-500/60 bg-rose-500/15 text-xs font-medium text-rose-200 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5" />
              Fire Sequence
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs font-medium text-slate-200 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, z - 1))}
              aria-label="Zoom out"
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-300 w-7 text-center">
              {zoom}×
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, z + 1))}
              aria-label="Zoom in"
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col items-center justify-center overflow-auto bg-[radial-gradient(#1E2738_1px,transparent_1px)] [background-size:16px_16px] p-6 gap-3">
          {loading || !sequence ? (
            <div className="text-sm text-slate-400">Loading 8-direction combat sprites...</div>
          ) : (
            <>
              <canvas
                ref={canvasRef}
                onClick={handleStageClick}
                title="Click any isometric tile to reposition the active combatant"
                className="pixelated rounded border border-[#1E2738] bg-[#090D16] shadow-2xl cursor-crosshair"
                style={{
                  width: sequence.width * zoom,
                  height: sequence.height * zoom,
                  imageRendering: 'pixelated',
                }}
              />
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  Click any isometric tile to reposition{' '}
                  <strong className="text-slate-200">
                    {clickTarget === 'attacker' ? 'Attacker' : 'Defender'}
                  </strong>
                  — both units automatically turn to track each other.
                </span>
              </div>
            </>
          )}
        </div>

        {/* Synchronized Combat Event Timeline Scrubber */}
        <div className="h-20 shrink-0 px-4 border-t border-[#1E2738] bg-[#0F1420] flex flex-col justify-center gap-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Combat Event Track</span>
            <div className="flex items-center gap-3">
              <span className="text-sky-300">Telegraph</span>
              <span className="text-amber-300">Muzzle</span>
              <span className="text-fuchsia-300">Hit-Stop</span>
              <span className="text-rose-300">Impact</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFrameIdx(0);
                setIsPlaying(false);
              }}
              aria-label="Reset timeline"
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <div className="flex-1 flex items-center gap-1 overflow-x-auto">
              {(sequence?.frames ?? []).map((fr) => {
                const active = fr.frameIndex === frameIdx;
                const markerClass =
                  fr.eventMarker === 'MUZZLE'
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                    : fr.eventMarker === 'HIT_STOP'
                      ? 'border-fuchsia-400/70 bg-fuchsia-500/25 text-fuchsia-200'
                      : fr.eventMarker === 'IMPACT'
                        ? 'border-rose-400/70 bg-rose-500/25 text-rose-200'
                        : fr.eventMarker === 'TELEGRAPH'
                          ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                          : 'border-[#1E2738] bg-[#0B0F17] text-slate-400';

                return (
                  <button
                    key={fr.frameIndex}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIdx(fr.frameIndex);
                    }}
                    title={`Frame ${fr.frameIndex + 1}: ${fr.phaseLabel}`}
                    className={`flex-1 min-w-[24px] h-8 rounded border text-[11px] font-mono tabular-nums cursor-pointer ${
                      active
                        ? 'border-white bg-sky-500 text-slate-950 font-bold'
                        : markerClass
                    }`}
                  >
                    {fr.frameIndex + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Right Frame Timing & Godot 4 Combat Script Export */}
      <aside className="w-[260px] shrink-0 border-l border-[#1E2738] bg-[#111621] p-4 flex flex-col gap-4 overflow-y-auto">
        <div className="space-y-2 text-xs">
          <h3 className="font-semibold text-slate-200">Timing &amp; Impulse Readout</h3>
          <div className="space-y-1.5 text-slate-400 font-mono tabular-nums">
            <div className="flex justify-between">
              <span>Muzzle Frame</span>
              <span className="text-amber-300">
                #{sequence ? sequence.abilityDef.muzzleFrame + 1 : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Impact Frame</span>
              <span className="text-rose-300">
                #{sequence ? sequence.abilityDef.hitFrame + 1 : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Hit-Stop Freeze</span>
              <span className="text-fuchsia-300">
                {config.hitStopEnabled ? `${sequence?.abilityDef.hitStopDuration ?? 0}f` : 'Off'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Shake Offset</span>
              <span className="text-slate-200">
                {activeFrame ? `${activeFrame.shakeX}px, ${activeFrame.shakeY}px` : '0px, 0px'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Attacker Cell</span>
              <span className="text-sky-300">
                ({config.attackerCell.r}, {config.attackerCell.c}) · {sequence?.attackerDir}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Defender Cell</span>
              <span className="text-rose-300">
                ({config.defenderCell.r}, {config.defenderCell.c}) · {sequence?.defenderDir}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-[#1E2738] pt-4 space-y-2 mt-auto">
          <h3 className="text-xs font-semibold text-slate-200">Export Combat Assets</h3>
          <button
            type="button"
            onClick={() => handleExportStrip('full')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Combat Sequence Strip PNG
          </button>
          <button
            type="button"
            onClick={() => handleExportStrip('vfx_only')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-[#27354E] bg-[#0B0F17] text-slate-200 text-xs font-medium hover:border-sky-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Isolated VFX Strip PNG
          </button>
          <button
            type="button"
            onClick={handleExportGodotScript}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-emerald-500/50 bg-emerald-500/15 text-emerald-200 text-xs font-medium hover:bg-emerald-500/25 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Godot 4 CombatSequence.gd
          </button>
        </div>
      </aside>
    </div>
  );
};
