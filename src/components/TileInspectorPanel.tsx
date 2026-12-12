import React from 'react';
import {
  CloudRain,
  Compass,
  Crosshair,
  Droplets,
  Fan,
  Flame,
  Palette,
  RotateCcw,
  Spline,
  Trash2,
  Waves,
  Wind,
} from 'lucide-react';
import type {
  CanvasTool,
  FrameCountOption,
  IsoAxis,
  MaterialId,
  MotionCategory,
  MotionMode,
  RotorGizmo,
  SmokeEmitterGizmo,
  TileAnimationConfig,
  TreadGizmo,
  WeatherConfig,
} from '../types/studio';
import { MechanicalInspectorSection } from './MechanicalInspectorSection';
import { FxAndPaletteInspector } from './FxAndPaletteInspector';

interface TileInspectorPanelProps {
  tile: TileAnimationConfig;
  section: 'mask' | 'animate';
  selectedRotorId: string | null;
  selectedTreadId: string | null;
  selectedSmokeId: string | null;
  activeMaterialId: MaterialId;
  onSelectMaterialId: (matId: MaterialId) => void;
  onAutoDetectMaterials: () => void;
  onFillAllMaterial: (matId: MaterialId) => void;
  onUpdateTile: (patch: Partial<TileAnimationConfig>) => void;
  onChangeMotionCategory: (category: MotionCategory) => void;
  onRecomputeHsvMask: (hsvPatch?: Partial<TileAnimationConfig['hsvMask']>) => void;
  onClearWaterMask: () => void;
  onClearFoamMask: () => void;
  onClearWindMask: () => void;
  onClearEmissiveMask: () => void;
  onResetSpline: () => void;
  onActivateTool: (tool: CanvasTool) => void;
  onSelectRotor: (id: string) => void;
  onSelectTread: (id: string) => void;
  onAddRotor: () => void;
  onDuplicateRotor: (id: string) => void;
  onDeleteRotor: (id: string) => void;
  onUpdateRotor: (id: string, patch: Partial<RotorGizmo>) => void;
  onAddTread: () => void;
  onDuplicateTread: (id: string) => void;
  onDeleteTread: (id: string) => void;
  onUpdateTread: (id: string, patch: Partial<TreadGizmo>) => void;
  onResetTreadLoop: (id: string) => void;
  onSelectSmoke: (id: string) => void;
  onAddSmoke: () => void;
  onDuplicateSmoke: (id: string) => void;
  onDeleteSmoke: (id: string) => void;
  onUpdateSmoke: (id: string, patch: Partial<SmokeEmitterGizmo>) => void;
  onApplyWeatherToAll: (weather: WeatherConfig) => void;
}

const FRAME_COUNTS: FrameCountOption[] = [4, 6, 8, 12, 16];
const ISO_AXES: Array<{ id: IsoAxis; label: string; angle: string }> = [
  { id: 'NE', label: 'NE', angle: '+26.57°' },
  { id: 'NW', label: 'NW', angle: '+153.43°' },
  { id: 'SE', label: 'SE', angle: '-26.57°' },
  { id: 'SW', label: 'SW', angle: '-153.43°' },
];

export const TileInspectorPanel: React.FC<TileInspectorPanelProps> = ({
  tile,
  section,
  selectedRotorId,
  selectedTreadId,
  selectedSmokeId,
  activeMaterialId,
  onSelectMaterialId,
  onAutoDetectMaterials,
  onFillAllMaterial,
  onUpdateTile,
  onChangeMotionCategory,
  onRecomputeHsvMask,
  onClearWaterMask,
  onClearFoamMask,
  onClearWindMask,
  onClearEmissiveMask,
  onResetSpline,
  onActivateTool,
  onSelectRotor,
  onSelectTread,
  onAddRotor,
  onDuplicateRotor,
  onDeleteRotor,
  onUpdateRotor,
  onAddTread,
  onDuplicateTread,
  onDeleteTread,
  onUpdateTread,
  onResetTreadLoop,
  onSelectSmoke,
  onAddSmoke,
  onDuplicateSmoke,
  onDeleteSmoke,
  onUpdateSmoke,
  onApplyWeatherToAll,
}) => {
  const motionModes: Array<{
    id: MotionMode;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'diamond_ripple',
      title: '2:1 Diamond Ripple',
      desc: 'Ocean blocks with locked depth walls',
      icon: <Droplets className="w-3.5 h-3.5" />,
    },
    {
      id: 'directional_flow',
      title: '26.57° Axis Flow',
      desc: 'Straight isometric rivers (NE/NW/SE/SW)',
      icon: <Compass className="w-3.5 h-3.5" />,
    },
    {
      id: 'spline_flow',
      title: 'Curved Spline Flow',
      desc: 'Bends cleanly around 90° river corners',
      icon: <Spline className="w-3.5 h-3.5" />,
    },
    {
      id: 'radial_swirl',
      title: 'Radial Swirl',
      desc: 'Isometric whirlpool around center point',
      icon: <Crosshair className="w-3.5 h-3.5" />,
    },
  ];

  const categoryTabs: Array<{
    id: MotionCategory;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'water', label: 'Water', icon: <Droplets className="w-3 h-3" /> },
    { id: 'mechanical', label: 'Mech', icon: <Fan className="w-3 h-3" /> },
    { id: 'wind', label: 'Wind', icon: <Wind className="w-3 h-3" /> },
    { id: 'emissive', label: 'Glow', icon: <Flame className="w-3 h-3" /> },
    { id: 'weather', label: 'Weather', icon: <CloudRain className="w-3 h-3" /> },
    { id: 'palette', label: 'Mat/Pal', icon: <Palette className="w-3 h-3" /> },
  ];

  return (
    <aside className="w-[318px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
      {/* Tile Identity Header, Multi-Layer Compositing Stack & Inspector Category Switcher */}
      <div className="p-4 border-b border-[#1E2738] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">Selected Tile</span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            Col {tile.col} · Row {tile.row} · {tile.width}×{tile.height}
          </span>
        </div>
        <input
          type="text"
          value={tile.label}
          onChange={(e) => onUpdateTile({ label: e.target.value })}
          className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-medium text-slate-100 focus:outline-none focus:border-sky-500"
          placeholder="Tile name for Godot JSON"
        />

        {/* Multi-Layer Compositing Toggles (stack any combination simultaneously!) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Stacked Animation Layers</span>
            <span className="font-mono text-sky-400">Multi-Layer</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            <label
              className={`flex items-center justify-center gap-0.5 py-1 rounded border text-[10px] cursor-pointer select-none ${
                tile.waterLayerEnabled
                  ? 'border-sky-500/60 bg-sky-500/12 text-sky-200'
                  : 'border-[#1E2738] bg-[#0B0F17] text-slate-500'
              }`}
            >
              <input
                type="checkbox"
                checked={tile.waterLayerEnabled}
                onChange={(e) => onUpdateTile({ waterLayerEnabled: e.target.checked })}
                className="w-2.5 h-2.5"
              />
              <span>Water</span>
            </label>
            <label
              className={`flex items-center justify-center gap-0.5 py-1 rounded border text-[10px] cursor-pointer select-none ${
                tile.mechanicalLayerEnabled
                  ? 'border-amber-500/60 bg-amber-500/12 text-amber-200'
                  : 'border-[#1E2738] bg-[#0B0F17] text-slate-500'
              }`}
            >
              <input
                type="checkbox"
                checked={tile.mechanicalLayerEnabled}
                onChange={(e) =>
                  onUpdateTile({ mechanicalLayerEnabled: e.target.checked })
                }
                className="w-2.5 h-2.5"
              />
              <span>Mech</span>
            </label>
            <label
              className={`flex items-center justify-center gap-0.5 py-1 rounded border text-[10px] cursor-pointer select-none ${
                tile.wind.enabled
                  ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-200'
                  : 'border-[#1E2738] bg-[#0B0F17] text-slate-500'
              }`}
            >
              <input
                type="checkbox"
                checked={tile.wind.enabled}
                onChange={(e) =>
                  onUpdateTile({
                    wind: { ...tile.wind, enabled: e.target.checked },
                  })
                }
                className="w-2.5 h-2.5"
              />
              <span>Wind</span>
            </label>
            <label
              className={`flex items-center justify-center gap-0.5 py-1 rounded border text-[10px] cursor-pointer select-none ${
                tile.emissive.enabled
                  ? 'border-orange-500/60 bg-orange-500/12 text-orange-200'
                  : 'border-[#1E2738] bg-[#0B0F17] text-slate-500'
              }`}
            >
              <input
                type="checkbox"
                checked={tile.emissive.enabled}
                onChange={(e) =>
                  onUpdateTile({
                    emissive: { ...tile.emissive, enabled: e.target.checked },
                  })
                }
                className="w-2.5 h-2.5"
              />
              <span>Glow</span>
            </label>
            <label
              className={`flex items-center justify-center gap-0.5 py-1 rounded border text-[10px] cursor-pointer select-none ${
                tile.weather.enabled
                  ? 'border-cyan-500/60 bg-cyan-500/12 text-cyan-200'
                  : 'border-[#1E2738] bg-[#0B0F17] text-slate-500'
              }`}
            >
              <input
                type="checkbox"
                checked={tile.weather.enabled}
                onChange={(e) =>
                  onUpdateTile({
                    weather: { ...tile.weather, enabled: e.target.checked },
                  })
                }
                className="w-2.5 h-2.5"
              />
              <span>Wx</span>
            </label>
          </div>
        </div>

        {/* 6-Category Inspector Tab Bar */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0F17] border border-[#1E2738]">
          {categoryTabs.map((tab) => {
            const active = tile.motionCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeMotionCategory(tab.id)}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1D2638] text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tile.motionCategory === 'mechanical' ? (
        <MechanicalInspectorSection
          tile={tile}
          selectedRotorId={selectedRotorId}
          selectedTreadId={selectedTreadId}
          onSelectRotor={onSelectRotor}
          onSelectTread={onSelectTread}
          onAddRotor={onAddRotor}
          onDuplicateRotor={onDuplicateRotor}
          onDeleteRotor={onDeleteRotor}
          onUpdateRotor={onUpdateRotor}
          onAddTread={onAddTread}
          onDuplicateTread={onDuplicateTread}
          onDeleteTread={onDeleteTread}
          onUpdateTread={onUpdateTread}
          onResetTreadLoop={onResetTreadLoop}
          onChangeFrameCount={(frameCount) => onUpdateTile({ frameCount })}
          onActivateTool={onActivateTool}
        />
      ) : tile.motionCategory === 'wind' ||
        tile.motionCategory === 'emissive' ||
        tile.motionCategory === 'weather' ||
        tile.motionCategory === 'palette' ? (
        <FxAndPaletteInspector
          tile={tile}
          selectedSmokeId={selectedSmokeId}
          activeMaterialId={activeMaterialId}
          onSelectMaterialId={onSelectMaterialId}
          onAutoDetectMaterials={onAutoDetectMaterials}
          onFillAllMaterial={onFillAllMaterial}
          onUpdateTile={onUpdateTile}
          onActivateTool={onActivateTool}
          onClearWindMask={onClearWindMask}
          onClearEmissiveMask={onClearEmissiveMask}
          onSelectSmoke={onSelectSmoke}
          onAddSmoke={onAddSmoke}
          onDuplicateSmoke={onDuplicateSmoke}
          onDeleteSmoke={onDeleteSmoke}
          onUpdateSmoke={onUpdateSmoke}
          onApplyWeatherToAll={onApplyWeatherToAll}
        />
      ) : (
        <div className="flex flex-col">
      {/* Water-Only Masking Section (Always reachable, expanded in Mask tab or stacked cleanly) */}
      <div
        className={`p-4 border-b border-[#1E2738] space-y-3 ${
          section === 'animate' ? 'order-2' : 'order-1'
        }`}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">Water-Only Masking</h3>
          <button
            type="button"
            onClick={() => onActivateTool('eyedropper')}
            className="text-xs text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
          >
            Use Dropper
          </button>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Auto-mask water hues by HSV so grass, cliffs, rocks, and wooden bridges stay 100% locked.
        </p>

        {/* Sampled Target HSV Swatch */}
        <div className="flex items-center justify-between px-2.5 py-2 rounded-md bg-[#0B0F17] border border-[#1E2738]">
          <div className="flex items-center gap-2">
            <span
              className="w-4 h-4 rounded border border-slate-600 shrink-0"
              style={{
                backgroundColor: `hsl(${Math.round(tile.hsvMask.targetH)}, ${Math.round(tile.hsvMask.targetS)}%, ${Math.round(tile.hsvMask.targetV * 0.55)}%)`,
              }}
            />
            <span className="text-xs font-mono tabular-nums text-slate-200">
              H:{Math.round(tile.hsvMask.targetH)}° S:{Math.round(tile.hsvMask.targetS)}% V:
              {Math.round(tile.hsvMask.targetV)}%
            </span>
          </div>
          <button
            type="button"
            onClick={() => onRecomputeHsvMask()}
            className="text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
          >
            Re-Apply
          </button>
        </div>

        {/* HSV Tolerance Sliders */}
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Hue Tolerance</span>
              <span className="font-mono tabular-nums text-slate-200">
                ±{tile.hsvMask.hTolerance}°
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={120}
              value={tile.hsvMask.hTolerance}
              onChange={(e) => onRecomputeHsvMask({ hTolerance: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Saturation Tolerance</span>
              <span className="font-mono tabular-nums text-slate-200">
                ±{tile.hsvMask.sTolerance}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={tile.hsvMask.sTolerance}
              onChange={(e) => onRecomputeHsvMask({ sTolerance: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Value (Brightness) Tolerance</span>
              <span className="font-mono tabular-nums text-slate-200">
                ±{tile.hsvMask.vTolerance}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={tile.hsvMask.vTolerance}
              onChange={(e) => onRecomputeHsvMask({ vTolerance: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
          <span className="text-xs text-slate-300">Auto-lock dark front depth walls</span>
          <input
            type="checkbox"
            checked={tile.hsvMask.protectDepthWalls}
            onChange={(e) =>
              onRecomputeHsvMask({ protectDepthWalls: e.target.checked })
            }
          />
        </label>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onActivateTool('mask_brush')}
            className="flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md border border-[#27354E] bg-[#0D121C] text-slate-200 hover:border-sky-500/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            Paint Mask
          </button>
          <button
            type="button"
            onClick={() => onActivateTool('mask_eraser')}
            className="flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md border border-[#27354E] bg-[#0D121C] text-slate-200 hover:border-sky-500/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            Lock Edge
          </button>
          <button
            type="button"
            onClick={onClearWaterMask}
            title="Clear water mask"
            className="p-1.5 rounded-md border border-[#27354E] bg-[#0D121C] text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Isometric Motion Mode & Parameters */}
      <div
        className={`p-4 border-b border-[#1E2738] space-y-3.5 ${
          section === 'animate' ? 'order-1' : 'order-2'
        }`}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">Isometric 2:1 Motion</h3>
          <span className="text-[11px] font-mono text-slate-400">Integer Snapped</span>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-1 gap-1.5">
          {motionModes.map((m) => {
            const active = tile.motionMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onUpdateTile({ motionMode: m.id });
                  if (m.id === 'spline_flow') onActivateTool('spline_edit');
                  if (m.id === 'radial_swirl') onActivateTool('swirl_center');
                }}
                className={`w-full text-left px-3 py-2 rounded-md border transition-colors cursor-pointer flex items-start gap-2.5 ${
                  active
                    ? 'border-sky-500/80 bg-sky-500/10 text-slate-100'
                    : 'border-[#1E2738] bg-[#0D121C] text-slate-300 hover:border-[#2E3C56]'
                }`}
              >
                <span className={`mt-0.5 shrink-0 ${active ? 'text-sky-400' : 'text-slate-400'}`}>
                  {m.icon}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100">{m.title}</div>
                  <div className="text-[11px] text-slate-400 truncate">{m.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Mode-Specific Controls */}
        {tile.motionMode === 'diamond_ripple' && (
          <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-[#0B0F17] border border-[#1E2738] cursor-pointer">
            <div>
              <div className="text-xs font-medium text-slate-200">1px Front Waterline Bob</div>
              <div className="text-[11px] text-slate-400">
                Animates front-left & front-right seam
              </div>
            </div>
            <input
              type="checkbox"
              checked={tile.waterlineBob}
              onChange={(e) => onUpdateTile({ waterlineBob: e.target.checked })}
            />
          </label>
        )}

        {tile.motionMode === 'directional_flow' && (
          <div className="space-y-1.5">
            <div className="text-xs text-slate-400">26.57° Isometric Axis</div>
            <div className="grid grid-cols-4 gap-1">
              {ISO_AXES.map((ax) => (
                <button
                  key={ax.id}
                  type="button"
                  onClick={() => onUpdateTile({ isoAxis: ax.id })}
                  className={`py-1.5 px-1 rounded-md border text-center transition-colors cursor-pointer ${
                    tile.isoAxis === ax.id
                      ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-[#344461]'
                  }`}
                >
                  <div className="text-xs font-semibold">{ax.label}</div>
                  <div className="text-[10px] font-mono text-slate-400">{ax.angle}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {tile.motionMode === 'spline_flow' && (
          <div className="p-2.5 rounded-md bg-[#0B0F17] border border-[#1E2738] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                Control Points ({tile.splinePoints.length})
              </span>
              <button
                type="button"
                onClick={onResetSpline}
                className="flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Click canvas to add bend points, drag handles to curve around 90° corners, right-click a handle to delete.
            </p>
            <button
              type="button"
              onClick={() => onActivateTool('spline_edit')}
              className="w-full py-1.5 px-2.5 rounded-md bg-sky-500/15 border border-sky-500/50 text-xs font-medium text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer"
            >
              Edit Spline on Canvas
            </button>
          </div>
        )}

        {tile.motionMode === 'radial_swirl' && (
          <div className="p-2.5 rounded-md bg-[#0B0F17] border border-[#1E2738] space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Vortex Center</span>
              <span className="font-mono tabular-nums text-sky-300">
                X:{tile.swirlCenter.x} · Y:{tile.swirlCenter.y}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onUpdateTile({ swirlDirection: 1 })}
                className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                  tile.swirlDirection === 1
                    ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                    : 'border-[#232F44] text-slate-400'
                }`}
              >
                Clockwise
              </button>
              <button
                type="button"
                onClick={() => onUpdateTile({ swirlDirection: -1 })}
                className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                  tile.swirlDirection === -1
                    ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                    : 'border-[#232F44] text-slate-400'
                }`}
              >
                Counter-CW
              </button>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Spiral Twist</span>
                <span className="font-mono tabular-nums text-slate-200">{tile.swirlTwist}</span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={tile.swirlTwist}
                onChange={(e) => onUpdateTile({ swirlTwist: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <button
              type="button"
              onClick={() => onActivateTool('swirl_center')}
              className="w-full py-1.5 px-2.5 rounded-md bg-sky-500/15 border border-sky-500/50 text-xs font-medium text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer"
            >
              Drag Swirl Center on Canvas
            </button>
          </div>
        )}

        {/* Shared Periodic Loop & Wave Parameters */}
        <div className="space-y-2.5 pt-1">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Seamless Loop Frames (0 → 2π)</span>
              <span className="font-mono tabular-nums text-sky-300">{tile.frameCount}f</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {FRAME_COUNTS.map((fc) => (
                <button
                  key={fc}
                  type="button"
                  onClick={() => onUpdateTile({ frameCount: fc })}
                  className={`py-1.5 text-xs font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                    tile.frameCount === fc
                      ? 'border-sky-500 bg-sky-500 text-slate-950 font-semibold'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-[#344461]'
                  }`}
                >
                  {fc}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Pixel Amplitude</span>
              <span className="font-mono tabular-nums text-slate-200">{tile.amplitude} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={3}
              step={1}
              value={tile.amplitude}
              onChange={(e) => onUpdateTile({ amplitude: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Wave Period</span>
              <span className="font-mono tabular-nums text-slate-200">{tile.wavelength} px</span>
            </div>
            <input
              type="range"
              min={6}
              max={24}
              step={2}
              value={tile.wavelength}
              onChange={(e) => onUpdateTile({ wavelength: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Cycles Per Loop (Integer)</span>
              <span className="font-mono tabular-nums text-slate-200">{tile.flowCycles}×</span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              step={1}
              value={tile.flowCycles}
              onChange={(e) => onUpdateTile({ flowCycles: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Specular Pixel Glints</span>
              <span className="font-mono tabular-nums text-slate-200">
                {tile.sparkleIntensity}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={tile.sparkleIntensity}
              onChange={(e) => onUpdateTile({ sparkleIntensity: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>
      </div>

      {/* Foam, Waterfall & Shoreline Caustics */}
      <div className="p-4 space-y-3 order-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">Foam & Shoreline Layer</h3>
          <Waves className="w-3.5 h-3.5 text-cyan-400" />
        </div>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-xs text-slate-300">Drifting shoreline edge highlights</span>
          <input
            type="checkbox"
            checked={tile.shorelineHighlights}
            onChange={(e) => onUpdateTile({ shorelineHighlights: e.target.checked })}
          />
        </label>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-400">Foam / Waterfall Density</span>
            <span className="font-mono tabular-nums text-slate-200">{tile.foamDensity}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={tile.foamDensity}
            onChange={(e) => onUpdateTile({ foamDensity: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onActivateTool('foam_brush')}
            className="flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md border border-cyan-500/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            Paint Foam Zone
          </button>
          <button
            type="button"
            onClick={() => onActivateTool('foam_eraser')}
            className="py-1.5 px-2.5 text-xs font-medium rounded-md border border-[#27354E] bg-[#0D121C] text-slate-300 hover:border-sky-500/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            Erase
          </button>
          <button
            type="button"
            onClick={onClearFoamMask}
            title="Clear foam zones"
            className="p-1.5 rounded-md border border-[#27354E] bg-[#0D121C] text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
        </div>
      )}
    </aside>
  );
};
