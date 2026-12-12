import React, { useMemo } from 'react';
import {
  Cloud,
  CloudRain,
  Copy,
  Flame,
  Layers,
  Palette,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Wind,
} from 'lucide-react';
import type {
  CanvasTool,
  EmissivePattern,
  FrameCountOption,
  MaterialId,
  PaletteLockMode,
  SmokeEmitterGizmo,
  SmokeStyle,
  SurfaceSeason,
  TileAnimationConfig,
  TimeOfDayPreset,
  WeatherConfig,
  WeatherType,
} from '../types/studio';
import {
  BUILTIN_PALETTES,
  extractSourcePalette,
  resolveActivePalette,
} from '../engine/paletteQuantizer';
import { MATERIAL_PRESETS } from '../engine/normalMapGenerator';
import { WEATHER_WORLD_PRESETS } from '../engine/weatherAnimator';
import { autoDetectNeonMask } from '../engine/windEmissiveAnimator';

const FRAME_COUNTS: FrameCountOption[] = [4, 6, 8, 12, 16];

interface FxAndPaletteInspectorProps {
  tile: TileAnimationConfig;
  selectedSmokeId: string | null;
  activeMaterialId: MaterialId;
  onSelectMaterialId: (matId: MaterialId) => void;
  onAutoDetectMaterials: () => void;
  onFillAllMaterial: (matId: MaterialId) => void;
  onUpdateTile: (patch: Partial<TileAnimationConfig>) => void;
  onActivateTool: (tool: CanvasTool) => void;
  onClearWindMask: () => void;
  onClearEmissiveMask: () => void;
  onSelectSmoke: (id: string) => void;
  onAddSmoke: () => void;
  onDuplicateSmoke: (id: string) => void;
  onDeleteSmoke: (id: string) => void;
  onUpdateSmoke: (id: string, patch: Partial<SmokeEmitterGizmo>) => void;
  onApplyWeatherToAll: (weather: WeatherConfig) => void;
}

export const FxAndPaletteInspector: React.FC<FxAndPaletteInspectorProps> = ({
  tile,
  selectedSmokeId,
  activeMaterialId,
  onSelectMaterialId,
  onAutoDetectMaterials,
  onFillAllMaterial,
  onUpdateTile,
  onActivateTool,
  onClearWindMask,
  onClearEmissiveMask,
  onSelectSmoke,
  onAddSmoke,
  onDuplicateSmoke,
  onDeleteSmoke,
  onUpdateSmoke,
  onApplyWeatherToAll,
}) => {
  const activeSmoke =
    tile.smokeEmitters.find((s) => s.id === selectedSmokeId) ??
    tile.smokeEmitters[0] ??
    null;

  const sourcePalette = useMemo(
    () => extractSourcePalette(tile.sourceImageData),
    [tile.sourceImageData],
  );

  const resolvedPalette = useMemo(
    () => resolveActivePalette(tile.sourceImageData, tile.paletteLock),
    [tile.sourceImageData, tile.paletteLock],
  );

  if (tile.motionCategory === 'weather') {
    const wx = tile.weather;
    const patchWeather = (patch: Partial<WeatherConfig>) => {
      onUpdateTile({
        weather: { ...wx, ...patch, enabled: patch.enabled ?? true },
      });
    };

    const seasonOptions: Array<{ id: SurfaceSeason; label: string }> = [
      { id: 'default', label: 'Natural' },
      { id: 'wet_puddles', label: 'Wet Puddles' },
      { id: 'snow_cap', label: 'Snow Cap' },
      { id: 'autumn', label: 'Autumn' },
      { id: 'scorched', label: 'Scorched' },
      { id: 'plague_blight', label: 'Plague Blight' },
    ];

    const weatherOptions: Array<{ id: WeatherType; label: string }> = [
      { id: 'none', label: 'None' },
      { id: 'rain', label: 'Rain' },
      { id: 'snow', label: 'Snow' },
      { id: 'acid_rain', label: 'Acid Rain' },
      { id: 'sandstorm', label: 'Sandstorm' },
      { id: 'ash_embers', label: 'Ash & Embers' },
    ];

    const timeOptions: Array<{ id: TimeOfDayPreset; label: string }> = [
      { id: 'daylight', label: 'Daylight' },
      { id: 'golden_hour', label: 'Golden Hour' },
      { id: 'dusk', label: 'Dusk' },
      { id: 'moonlit_night', label: 'Night' },
      { id: 'toxic_storm', label: 'Toxic Storm' },
      { id: 'blood_moon', label: 'Blood Moon' },
    ];

    return (
      <div className="flex flex-col divide-y divide-[#1E2738]">
        {/* Header + One-Click World-State Presets */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <CloudRain className="w-3.5 h-3.5 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">Weather & World-State</h3>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={wx.enabled}
                onChange={(e) =>
                  onUpdateTile({ weather: { ...wx, enabled: e.target.checked } })
                }
              />
              <span>Active</span>
            </label>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Transform tiles into winter snow, rainstorms, autumn, scorched embers, or night states with automatic specular & emission map updates.
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            {WEATHER_WORLD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onUpdateTile({ weather: { ...preset.config } })}
                className="px-2 py-1.5 rounded border border-[#1E2738] bg-[#0B0F17] hover:border-cyan-500/60 hover:text-cyan-200 text-[11px] font-medium text-slate-200 text-left transition-colors cursor-pointer truncate"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onApplyWeatherToAll({ ...wx })}
            className="w-full py-2 px-3 rounded-md bg-sky-500/15 border border-sky-500/60 hover:bg-sky-500/25 text-xs font-semibold text-sky-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            Apply Weather & Season to All Tiles
          </button>
        </div>

        {/* Surface Season Material Transformation */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Surface Season Transform</span>
            <span className="text-[10px] font-mono text-cyan-400">Albedo + Specular</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {seasonOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patchWeather({ season: opt.id })}
                className={`px-2 py-1.5 rounded text-[11px] font-medium border cursor-pointer ${
                  wx.season === opt.id
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {wx.season !== 'default' && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Surface Coverage</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {wx.surfaceCoverage}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={wx.surfaceCoverage}
                onChange={(e) => patchWeather({ surfaceCoverage: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>
          )}
        </div>

        {/* Seamless Looping Weather Particles */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Looping Weather FX</span>
            <span className="text-[10px] font-mono text-emerald-400">Exact Loop</span>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {weatherOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patchWeather({ weatherType: opt.id })}
                className={`px-1.5 py-1.5 rounded text-[11px] font-medium border cursor-pointer truncate ${
                  wx.weatherType === opt.id
                    ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                    : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {wx.weatherType !== 'none' && (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Storm Density</span>
                  <span className="font-mono tabular-nums text-slate-200">{wx.intensity}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={wx.intensity}
                  onChange={(e) => patchWeather({ intensity: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400">Wind Slant</span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { v: -1 as const, label: '↙ SW' },
                    { v: 0 as const, label: '↓ Calm' },
                    { v: 1 as const, label: '↘ SE' },
                  ]).map((s) => (
                    <button
                      key={s.v}
                      type="button"
                      onClick={() => patchWeather({ windSlant: s.v })}
                      className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer ${
                        wx.windSlant === s.v
                          ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                          : 'border-[#1E2738] bg-[#0B0F17] text-slate-400'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {(wx.weatherType === 'rain' || wx.weatherType === 'acid_rain') && (
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wx.puddleRipples}
                    onChange={(e) => patchWeather({ puddleRipples: e.target.checked })}
                  />
                  <span>2:1 Isometric Puddle Splash Ripples</span>
                </label>
              )}
            </div>
          )}
        </div>

        {/* Time-of-Day Color Grading */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-xs font-semibold text-slate-200">Time of Day Grading</span>
            </div>
            <span className="text-[10px] font-mono text-amber-300">Emissive Safe</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {timeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patchWeather({ timeOfDay: opt.id })}
                className={`px-2 py-1.5 rounded text-[11px] font-medium border cursor-pointer ${
                  wx.timeOfDay === opt.id
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {wx.timeOfDay !== 'daylight' && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Grading Strength</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {wx.gradeStrength}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={wx.gradeStrength}
                onChange={(e) => patchWeather({ gradeStrength: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tile.motionCategory === 'wind') {
    return (
      <div className="flex flex-col divide-y divide-[#1E2738]">
        {/* Foliage & Banner Wind Sway */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5 text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-100">Wind Foliage & Banner</h3>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={tile.wind.enabled}
                onChange={(e) =>
                  onUpdateTile({ wind: { ...tile.wind, enabled: e.target.checked } })
                }
              />
              <span>Active</span>
            </label>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Paint tree canopies, grass tufts, or hanging flags. Base roots stay pinned while tips shear strictly by integer pixels.
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!tile.wind.enabled) {
                  onUpdateTile({ wind: { ...tile.wind, enabled: true } });
                }
                onActivateTool('wind_brush');
              }}
              className="flex-1 py-1.5 px-2 text-xs font-medium rounded-md border border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer whitespace-nowrap"
            >
              Paint Wind Zone
            </button>
            <button
              type="button"
              onClick={() => onActivateTool('wind_eraser')}
              className="py-1.5 px-2.5 text-xs font-medium rounded-md border border-[#27354E] bg-[#0D121C] text-slate-300 hover:border-sky-500/60 cursor-pointer"
            >
              Erase
            </button>
            <button
              type="button"
              onClick={onClearWindMask}
              title="Clear wind mask"
              className="p-1.5 rounded-md border border-[#27354E] bg-[#0D121C] text-slate-400 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Sway Amplitude</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {tile.wind.amplitude} px
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={1}
                value={tile.wind.amplitude}
                onChange={(e) =>
                  onUpdateTile({
                    wind: { ...tile.wind, amplitude: Number(e.target.value) },
                  })
                }
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateTile({ wind: { ...tile.wind, direction: -1 } })
                }
                className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                  tile.wind.direction === -1
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                }`}
              >
                Gust West (←)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateTile({ wind: { ...tile.wind, direction: 1 } })
                }
                className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                  tile.wind.direction === 1
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                }`}
              >
                Gust East (→)
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Gust Cycles Per Loop</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {tile.wind.gustCycles}×
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={1}
                value={tile.wind.gustCycles}
                onChange={(e) =>
                  onUpdateTile({
                    wind: { ...tile.wind, gustCycles: Number(e.target.value) },
                  })
                }
                className="w-full"
              />
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-slate-300">Subtle 1px vertical tip bob</span>
              <input
                type="checkbox"
                checked={tile.wind.verticalWave}
                onChange={(e) =>
                  onUpdateTile({
                    wind: { ...tile.wind, verticalWave: e.target.checked },
                  })
                }
              />
            </label>
          </div>
        </div>

        {/* Looping Chimney Smoke / Steam / Embers Emitters */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-sky-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                Smoke & Steam Emitters ({tile.smokeEmitters.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={onAddSmoke}
              className="flex items-center gap-1 px-2 py-1 rounded border border-sky-500/50 bg-sky-500/15 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
          </div>

          {tile.smokeEmitters.length === 0 ? (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Add a looping chimney emitter to generate seamless pixel-art smoke, steam, or glowing embers.
            </p>
          ) : (
            <div className="space-y-1.5">
              {tile.smokeEmitters.map((em) => {
                const isSel = em.id === activeSmoke?.id;
                return (
                  <div
                    key={em.id}
                    onClick={() => {
                      onSelectSmoke(em.id);
                      onActivateTool('smoke_emitter');
                    }}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                      isSel
                        ? 'border-sky-500/80 bg-sky-500/10'
                        : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2E3C56]'
                    } ${em.enabled ? '' : 'opacity-50'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={em.enabled}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onUpdateSmoke(em.id, { enabled: !em.enabled })}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-100 truncate">
                          {em.name}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-400">
                          {em.style} · ({em.x},{em.y}) · {em.puffCount} puffs
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateSmoke(em.id);
                        }}
                        title="Duplicate emitter"
                        className="p-1 text-slate-400 hover:text-sky-300 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSmoke(em.id);
                        }}
                        title="Delete emitter"
                        className="p-1 text-slate-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeSmoke && (
            <div className="pt-2 border-t border-[#1E2738] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={activeSmoke.name}
                  onChange={(e) => onUpdateSmoke(activeSmoke.id, { name: e.target.value })}
                  className="flex-1 px-2 py-1 rounded bg-[#0B0F17] border border-[#232F44] text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => onActivateTool('smoke_emitter')}
                  className="px-2 py-1 rounded border border-sky-500/50 bg-sky-500/15 text-[11px] font-medium text-sky-200 cursor-pointer whitespace-nowrap"
                >
                  Drag Pos
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(['smoke', 'steam', 'embers'] as SmokeStyle[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateSmoke(activeSmoke.id, { style: st })}
                    className={`py-1.5 text-xs font-medium rounded border capitalize cursor-pointer ${
                      activeSmoke.style === st
                        ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Rise Height</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {activeSmoke.riseHeight} px
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={36}
                  value={activeSmoke.riseHeight}
                  onChange={(e) =>
                    onUpdateSmoke(activeSmoke.id, { riseHeight: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Wind Drift X</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {activeSmoke.driftX >= 0 ? `+${activeSmoke.driftX}` : activeSmoke.driftX} px
                  </span>
                </div>
                <input
                  type="range"
                  min={-14}
                  max={14}
                  value={activeSmoke.driftX}
                  onChange={(e) =>
                    onUpdateSmoke(activeSmoke.id, { driftX: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Puffs</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {activeSmoke.puffCount}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={activeSmoke.puffCount}
                    onChange={(e) =>
                      onUpdateSmoke(activeSmoke.id, { puffCount: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Size</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {activeSmoke.puffRadius}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={4}
                    value={activeSmoke.puffRadius}
                    onChange={(e) =>
                      onUpdateSmoke(activeSmoke.id, { puffRadius: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tile.motionCategory === 'emissive') {
    const patterns: Array<{ id: EmissivePattern; label: string; desc: string }> = [
      { id: 'neon_flicker', label: 'Neon Buzz', desc: 'Cyberpunk sign dim & hum' },
      { id: 'tv_static', label: 'TV Static', desc: 'Crisp pixel snow + CRT' },
      { id: 'crt_glow', label: 'CRT Screen', desc: 'Glowing blue/green monitor' },
      { id: 'window_warm', label: 'Lit Windows', desc: 'Night-lit building interior' },
      { id: 'pulse', label: 'Warm Pulse', desc: 'Smooth torch & rune breath' },
      { id: 'flicker', label: 'Torch Flicker', desc: 'Firelight & candle shimmer' },
      { id: 'scanline', label: 'Scanline Bar', desc: 'Scrolling visor highlight' },
      { id: 'lava_flow', label: 'Magma Surge', desc: '2:1 glowing lava waves' },
    ];

    const handleAutoDetectNeon = () => {
      const detected = autoDetectNeonMask(tile.sourceImageData);
      onUpdateTile({
        emissiveMask: detected,
        emissive: {
          ...tile.emissive,
          enabled: true,
          hologramMode: false,
          pattern: 'neon_flicker',
          useSourceColor: true,
          bloomHalo: true,
        },
      });
    };

    return (
      <div className="p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <h3 className="text-sm font-semibold text-slate-100">Glow, Neon, CRT & Hologram</h3>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={tile.emissive.enabled}
              onChange={(e) =>
                onUpdateTile({
                  emissive: { ...tile.emissive, enabled: e.target.checked },
                })
              }
            />
            <span>Active</span>
          </label>
        </div>

        {/* Full-Object Sci-Fi Hologram Projection Toggle */}
        <label className="flex items-center justify-between gap-2 p-2.5 rounded-md border border-sky-500/50 bg-sky-500/12 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-sky-100">Full-Object Hologram Mode</div>
            <div className="text-[10px] text-sky-300/80">
              Turns the entire sprite into a glitching CRT sci-fi hologram!
            </div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(tile.emissive.hologramMode)}
            onChange={(e) =>
              onUpdateTile({
                emissive: {
                  ...tile.emissive,
                  enabled: true,
                  hologramMode: e.target.checked,
                  colorHex: e.target.checked && tile.emissive.colorHex === '#FFFFFF' ? '#38BDF8' : tile.emissive.colorHex,
                  useSourceColor: e.target.checked ? false : tile.emissive.useSourceColor,
                  crtScanlines: e.target.checked ? true : tile.emissive.crtScanlines,
                },
              })
            }
          />
        </label>

        {/* 1-Click Surface FX Quick Presets */}
        <div className="space-y-1.5">
          <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            1-Click Surface FX Presets
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleAutoDetectNeon}
              className="px-2 py-1.5 rounded text-[11px] font-medium border border-fuchsia-500/50 bg-fuchsia-500/12 text-fuchsia-200 hover:bg-fuchsia-500/20 cursor-pointer text-left truncate"
            >
              Auto-Detect Neon
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateTile({
                  emissive: {
                    ...tile.emissive,
                    enabled: true,
                    hologramMode: false,
                    pattern: 'tv_static',
                    useSourceColor: true,
                    crtScanlines: true,
                    intensity: 95,
                  },
                });
                onActivateTool('emissive_brush');
              }}
              className="px-2 py-1.5 rounded text-[11px] font-medium border border-slate-500/50 bg-slate-500/12 text-slate-100 hover:bg-slate-500/20 cursor-pointer text-left truncate"
            >
              Paint TV Static
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateTile({
                  emissive: {
                    ...tile.emissive,
                    enabled: true,
                    hologramMode: false,
                    pattern: 'crt_glow',
                    colorHex: '#22C55E',
                    useSourceColor: false,
                    crtScanlines: true,
                    bloomHalo: true,
                    intensity: 92,
                  },
                });
                onActivateTool('emissive_brush');
              }}
              className="px-2 py-1.5 rounded text-[11px] font-medium border border-emerald-500/50 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20 cursor-pointer text-left truncate"
            >
              Paint CRT Terminal
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateTile({
                  emissive: {
                    ...tile.emissive,
                    enabled: true,
                    hologramMode: false,
                    pattern: 'window_warm',
                    colorHex: '#FBBF24',
                    useSourceColor: false,
                    crtScanlines: false,
                    bloomHalo: true,
                    intensity: 95,
                  },
                });
                onActivateTool('emissive_brush');
              }}
              className="px-2 py-1.5 rounded text-[11px] font-medium border border-amber-500/50 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20 cursor-pointer text-left truncate"
            >
              Paint Night Windows
            </button>
          </div>
        </div>

        {/* Manual Mask Paint Tools */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!tile.emissive.enabled) {
                onUpdateTile({ emissive: { ...tile.emissive, enabled: true } });
              }
              onActivateTool('emissive_brush');
            }}
            className="flex-1 py-1.5 px-2 text-xs font-medium rounded-md border border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
          >
            Paint Glow Mask
          </button>
          <button
            type="button"
            onClick={() => onActivateTool('emissive_eraser')}
            className="py-1.5 px-2.5 text-xs font-medium rounded-md border border-[#27354E] bg-[#0D121C] text-slate-300 hover:border-sky-500/60 cursor-pointer"
          >
            Erase
          </button>
          <button
            type="button"
            onClick={onClearEmissiveMask}
            title="Clear emissive mask"
            className="p-1.5 rounded-md border border-[#27354E] bg-[#0D121C] text-slate-400 hover:text-rose-300 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {!tile.emissive.hologramMode && (
          <div className="grid grid-cols-2 gap-1.5">
            {patterns.map((pt) => {
              const active = tile.emissive.pattern === pt.id;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() =>
                    onUpdateTile({
                      emissive: { ...tile.emissive, enabled: true, pattern: pt.id },
                    })
                  }
                  className={`text-left px-2.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                    active
                      ? 'border-amber-500/80 bg-amber-500/12 text-amber-100'
                      : 'border-[#1E2738] bg-[#0D121C] text-slate-300 hover:border-[#2E3C56]'
                  }`}
                >
                  <div className="text-[11px] font-medium">{pt.label}</div>
                  <div className="text-[9px] text-slate-400 truncate">{pt.desc}</div>
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Glow / Holo Intensity</span>
              <span className="font-mono tabular-nums text-slate-200">
                {tile.emissive.intensity}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={tile.emissive.intensity}
              onChange={(e) =>
                onUpdateTile({
                  emissive: { ...tile.emissive, intensity: Number(e.target.value) },
                })
              }
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Cycles Per Loop</span>
              <span className="font-mono tabular-nums text-slate-200">
                {tile.emissive.cycles}×
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              step={1}
              value={tile.emissive.cycles}
              onChange={(e) =>
                onUpdateTile({
                  emissive: { ...tile.emissive, cycles: Number(e.target.value) },
                })
              }
              className="w-full"
            />
          </div>

          {!tile.emissive.hologramMode && (
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-slate-300">Keep source sprite pixel hue</span>
              <input
                type="checkbox"
                checked={tile.emissive.useSourceColor}
                onChange={(e) =>
                  onUpdateTile({
                    emissive: { ...tile.emissive, useSourceColor: e.target.checked },
                  })
                }
              />
            </label>
          )}

          {(tile.emissive.hologramMode || !tile.emissive.useSourceColor) && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
                <span className="text-xs text-slate-300">
                  {tile.emissive.hologramMode ? 'Hologram Color' : 'Glow / Screen Tint'}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tile.emissive.colorHex}
                    onChange={(e) =>
                      onUpdateTile({
                        emissive: { ...tile.emissive, colorHex: e.target.value },
                      })
                    }
                    className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-300">
                    {tile.emissive.colorHex.toUpperCase()}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {[
                  { hex: '#38BDF8', label: 'Holo Blue' },
                  { hex: '#22C55E', label: 'CRT Green' },
                  { hex: '#EC4899', label: 'Neon Pink' },
                  { hex: '#FBBF24', label: 'Warm Window' },
                  { hex: '#A855F7', label: 'Cyber Purple' },
                ].map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.label}
                    onClick={() =>
                      onUpdateTile({
                        emissive: { ...tile.emissive, colorHex: sw.hex },
                      })
                    }
                    className="flex-1 h-4 rounded border border-white/20 cursor-pointer"
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>
          )}

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-300">CRT horizontal scanlines</span>
            <input
              type="checkbox"
              checked={Boolean(tile.emissive.crtScanlines)}
              onChange={(e) =>
                onUpdateTile({
                  emissive: { ...tile.emissive, crtScanlines: e.target.checked },
                })
              }
            />
          </label>

          {!tile.emissive.hologramMode && (
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-slate-300">1px pixel-snapped bloom halo</span>
              <input
                type="checkbox"
                checked={tile.emissive.bloomHalo}
                onChange={(e) =>
                  onUpdateTile({
                    emissive: { ...tile.emissive, bloomHalo: e.target.checked },
                  })
                }
              />
            </label>
          )}
        </div>

        <div className="space-y-1 pt-2 border-t border-[#1E2738]">
          <div className="flex justify-between text-xs">
            <span className="text-slate-400">Loop Frame Count</span>
            <span className="font-mono tabular-nums text-sky-300">{tile.frameCount}f</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {FRAME_COUNTS.map((fc) => (
              <button
                key={fc}
                type="button"
                onClick={() => onUpdateTile({ frameCount: fc })}
                className={`py-1 text-xs font-mono tabular-nums rounded border cursor-pointer ${
                  tile.frameCount === fc
                    ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                    : 'border-[#232F44] bg-[#0B0F17] text-slate-300'
                }`}
              >
                {fc}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Palette Lock & 2:1 Isometric Normal Map Config
  const paletteModes: Array<{ id: PaletteLockMode; label: string }> = [
    { id: 'off', label: 'Off' },
    { id: 'source_palette', label: `Source (${sourcePalette.length})` },
    { id: 'custom_palette', label: 'Indexed' },
  ];

  return (
    <div className="flex flex-col divide-y divide-[#1E2738]">
      {/* Surface Materials, Normal Style & Godot 4 Specular Map */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Surface Materials & Specular
            </h3>
          </div>
          <span className="text-[10px] font-mono text-sky-300">CanvasTexture</span>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Paint surface materials so rocks stay dull/matte, water flashes crisp glints, metal tints reflections, and characters get soft rounded normals. Switch Preview to{' '}
          <span className="text-amber-300 font-medium">Light2D</span> or{' '}
          <span className="text-cyan-300 font-medium">Spec</span> to inspect.
        </p>

        {/* Material Brush Swatches */}
        <div className="space-y-1.5">
          {MATERIAL_PRESETS.map((mat) => {
            const active = activeMaterialId === mat.id;
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => {
                  onSelectMaterialId(mat.id);
                  onActivateTool('material_brush');
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-500 bg-sky-500/12'
                    : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2E3C56]'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-white/30 shrink-0"
                  style={{ backgroundColor: mat.swatchHex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-100 leading-tight">
                    {mat.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {mat.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onAutoDetectMaterials}
            className="py-1.5 px-2 text-[11px] font-medium rounded-md border border-sky-500/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 cursor-pointer whitespace-nowrap"
          >
            Auto-Detect All
          </button>
          <button
            type="button"
            onClick={() => onFillAllMaterial(activeMaterialId)}
            className="py-1.5 px-2 text-[11px] font-medium rounded-md border border-[#27354E] bg-[#0D121C] text-slate-200 hover:border-sky-500/60 cursor-pointer whitespace-nowrap"
          >
            Fill {MATERIAL_PRESETS[activeMaterialId]?.shortLabel}
          </button>
        </div>

        {/* Specular & Normal Sliders */}
        <div className="space-y-2.5 pt-2 border-t border-[#1E2738]">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Godot Specular Shininess</span>
              <span className="font-mono tabular-nums text-slate-200">
                {(tile.normalMap.specularShininess ?? 0.45).toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1.0}
              step={0.05}
              value={tile.normalMap.specularShininess ?? 0.45}
              onChange={(e) =>
                onUpdateTile({
                  normalMap: {
                    ...tile.normalMap,
                    specularShininess: Number(e.target.value),
                  },
                })
              }
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Specular Map Intensity</span>
              <span className="font-mono tabular-nums text-slate-200">
                {Math.round((tile.normalMap.specularStrength ?? 1.0) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.6}
              step={0.05}
              value={tile.normalMap.specularStrength ?? 1.0}
              onChange={(e) =>
                onUpdateTile({
                  normalMap: {
                    ...tile.normalMap,
                    specularStrength: Number(e.target.value),
                  },
                })
              }
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Normal Bevel & Wave Strength</span>
              <span className="font-mono tabular-nums text-slate-200">
                {tile.normalMap.strength.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={3.0}
              step={0.1}
              value={tile.normalMap.strength}
              onChange={(e) =>
                onUpdateTile({
                  normalMap: { ...tile.normalMap, strength: Number(e.target.value) },
                })
              }
              className="w-full"
            />
          </div>

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-300">2:1 Isometric cube face normals</span>
            <input
              type="checkbox"
              checked={tile.normalMap.isoBevel}
              onChange={(e) =>
                onUpdateTile({
                  normalMap: { ...tile.normalMap, isoBevel: e.target.checked },
                })
              }
            />
          </label>

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-300">Animate water ripple slopes</span>
            <input
              type="checkbox"
              checked={tile.normalMap.animateWaterNormals}
              onChange={(e) =>
                onUpdateTile({
                  normalMap: {
                    ...tile.normalMap,
                    animateWaterNormals: e.target.checked,
                  },
                })
              }
            />
          </label>

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-300">Animate spinning rotor blades</span>
            <input
              type="checkbox"
              checked={tile.normalMap.animateRotorNormals}
              onChange={(e) =>
                onUpdateTile({
                  normalMap: {
                    ...tile.normalMap,
                    animateRotorNormals: e.target.checked,
                  },
                })
              }
            />
          </label>
        </div>
      </div>

      {/* Strict Indexed Palette Quantizer */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-sky-400" />
            <h3 className="text-sm font-semibold text-slate-100">Strict Palette Lock</h3>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {tile.paletteLock.mode === 'off'
              ? 'Full RGB'
              : `${resolvedPalette.length} colors`}
          </span>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Quantizes every animated frame strictly to your sprite&apos;s original colors or a classic indexed pixel-art palette with zero off-palette hue drift.
        </p>

        <div className="grid grid-cols-3 gap-1">
          {paletteModes.map((pm) => (
            <button
              key={pm.id}
              type="button"
              onClick={() =>
                onUpdateTile({
                  paletteLock: { ...tile.paletteLock, mode: pm.id },
                })
              }
              className={`py-1.5 px-1 text-[11px] font-medium rounded border cursor-pointer whitespace-nowrap ${
                tile.paletteLock.mode === pm.id
                  ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              {pm.label}
            </button>
          ))}
        </div>

        {tile.paletteLock.mode === 'custom_palette' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              {BUILTIN_PALETTES.map((pal) => {
                const active =
                  tile.paletteLock.presetId === pal.id &&
                  !tile.paletteLock.customHexList.trim();
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() =>
                      onUpdateTile({
                        paletteLock: {
                          ...tile.paletteLock,
                          presetId: pal.id,
                          customHexList: '',
                        },
                      })
                    }
                    className={`p-2 rounded-md border text-left cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-500/12'
                        : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2E3C56]'
                    }`}
                  >
                    <div className="text-[11px] font-medium text-slate-200 mb-1">
                      {pal.name}
                    </div>
                    <div className="flex flex-wrap gap-0.5">
                      {pal.colors.slice(0, 12).map((hex) => (
                        <span
                          key={hex}
                          className="w-2.5 h-2.5 rounded-[2px]"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400 block">
                Custom Hex Palette (paste Lospec hex codes)
              </label>
              <textarea
                rows={2}
                value={tile.paletteLock.customHexList}
                onChange={(e) =>
                  onUpdateTile({
                    paletteLock: {
                      ...tile.paletteLock,
                      customHexList: e.target.value,
                    },
                  })
                }
                placeholder="#1a1c2c #3b5dc9 #41a6f6 #73eff7..."
                className="w-full px-2 py-1.5 rounded bg-[#0B0F17] border border-[#232F44] text-[11px] font-mono text-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        )}

        {resolvedPalette.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {resolvedPalette.slice(0, 32).map((rgb, i) => (
              <span
                key={i}
                className="w-3.5 h-3.5 rounded-[2px] border border-white/15"
                style={{ backgroundColor: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` }}
                title={`rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
