import React from 'react';
import {
  Copy,
  Fan,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  CanvasTool,
  FrameCountOption,
  PlanePreset,
  RotorGizmo,
  SymmetryOption,
  TileAnimationConfig,
  TreadGizmo,
} from '../types/studio';
import { getPlanePresetParams } from '../engine/mechanicalAnimator';

interface MechanicalInspectorSectionProps {
  tile: TileAnimationConfig;
  selectedRotorId: string | null;
  selectedTreadId: string | null;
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
  onChangeFrameCount: (fc: FrameCountOption) => void;
  onActivateTool: (tool: CanvasTool) => void;
}

const FRAME_COUNTS: FrameCountOption[] = [4, 6, 8, 12, 16];
const SYMMETRY_OPTIONS: Array<{ val: SymmetryOption; label: string; deg: string }> = [
  { val: 1, label: '1×', deg: '360°' },
  { val: 2, label: '2×', deg: '180°' },
  { val: 3, label: '3×', deg: '120°' },
  { val: 4, label: '4×', deg: '90°' },
  { val: 6, label: '6×', deg: '60°' },
  { val: 8, label: '8×', deg: '45°' },
];

const PLANE_PRESETS: Array<{ id: PlanePreset; label: string }> = [
  { id: 'top_face', label: 'Top Face' },
  { id: 'left_wall', label: 'Left Wall' },
  { id: 'right_wall', label: 'Right Wall' },
  { id: 'custom', label: 'Custom' },
];

export const MechanicalInspectorSection: React.FC<MechanicalInspectorSectionProps> = ({
  tile,
  selectedRotorId,
  selectedTreadId,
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
  onChangeFrameCount,
  onActivateTool,
}) => {
  const activeRotor = tile.rotors.find((r) => r.id === selectedRotorId) ?? null;
  const activeTread = tile.treads.find((t) => t.id === selectedTreadId) ?? null;

  const handleApplyPlanePreset = (rotor: RotorGizmo, preset: PlanePreset) => {
    if (preset === 'custom') {
      onUpdateRotor(rotor.id, { planePreset: 'custom' });
      return;
    }
    const params = getPlanePresetParams(preset);
    onUpdateRotor(rotor.id, { planePreset: preset, ...params });
  };

  return (
    <div className="divide-y divide-[#1E2738]">
      {/* Multi-Gizmo List (Rotors + Closed-Loop Treads) */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-100">Active Gizmos</h3>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {tile.rotors.length}R · {tile.treads.length}T
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onAddRotor}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-sky-500/50 bg-sky-500/10 text-xs font-medium text-sky-200 hover:bg-sky-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Rotor
          </button>
          <button
            type="button"
            onClick={onAddTread}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-amber-500/50 bg-amber-500/10 text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Tread
          </button>
        </div>

        {tile.rotors.length === 0 && tile.treads.length === 0 ? (
          <div className="p-3 rounded-md bg-[#0B0F17] border border-[#1E2738] text-xs text-slate-400 text-center">
            Add an Isometric Rotor (fan/tire) or Closed-Loop Tread to animate this prop.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[188px] overflow-y-auto pr-0.5">
            {tile.rotors.map((rotor) => {
              const isSelected = rotor.id === selectedRotorId && !selectedTreadId;
              return (
                <div
                  key={rotor.id}
                  onClick={() => {
                    onSelectRotor(rotor.id);
                    onActivateTool('rotor_edit');
                  }}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2E3C56]'
                  } ${rotor.enabled ? '' : 'opacity-55'}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={rotor.enabled}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onUpdateRotor(rotor.id, { enabled: e.target.checked })
                      }
                      className="cursor-pointer shrink-0"
                    />
                    <Fan className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {rotor.name}
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-400 truncate">
                        {rotor.planePreset.replace('_', ' ')} · r{rotor.outerRadius} ·{' '}
                        {rotor.direction === 1 ? 'CW' : 'CCW'} · 1/{rotor.symmetryCycles}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Duplicate rotor"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateRotor(rotor.id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-[#192233] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete rotor"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRotor(rotor.id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-rose-300 hover:bg-[#192233] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}

            {tile.treads.map((tread) => {
              const isSelected = tread.id === selectedTreadId;
              return (
                <div
                  key={tread.id}
                  onClick={() => {
                    onSelectTread(tread.id);
                    onActivateTool('tread_edit');
                  }}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-[#1E2738] bg-[#0D121C] hover:border-[#2E3C56]'
                  } ${tread.enabled ? '' : 'opacity-55'}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={tread.enabled}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onUpdateTread(tread.id, { enabled: e.target.checked })
                      }
                      className="cursor-pointer shrink-0"
                    />
                    <Repeat className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {tread.name}
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-400 truncate">
                        {tread.points.length} pts · w{tread.trackWidth}px ·{' '}
                        {tread.fullLoopMode ? 'Full' : `${tread.stepPixelsPerLoop}px`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Duplicate tread"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateTread(tread.id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-amber-300 hover:bg-[#192233] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete tread"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTread(tread.id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-rose-300 hover:bg-[#192233] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Rotor Inspector */}
      {activeRotor && !selectedTreadId && (
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">Rotor Settings</h3>
            <span className="text-[11px] font-mono tabular-nums text-sky-300">
              ({activeRotor.cx}, {activeRotor.cy})
            </span>
          </div>

          <input
            type="text"
            value={activeRotor.name}
            onChange={(e) => onUpdateRotor(activeRotor.id, { name: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-medium text-slate-100 focus:outline-none focus:border-sky-500"
            placeholder="Rotor label"
          />

          {/* Isometric Plane Presets */}
          <div className="space-y-1.5">
            <div className="text-xs text-slate-400">Isometric Plane Preset</div>
            <div className="grid grid-cols-2 gap-1">
              {PLANE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleApplyPlanePreset(activeRotor, p.id)}
                  className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeRotor.planePreset === p.id
                      ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-[#344461]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Center X/Y numeric inputs */}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">Center X (px)</span>
              <input
                type="number"
                min={0}
                max={tile.width - 1}
                value={activeRotor.cx}
                onChange={(e) =>
                  onUpdateRotor(activeRotor.id, {
                    cx: Math.max(0, Math.min(tile.width - 1, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-2 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">Center Y (px)</span>
              <input
                type="number"
                min={0}
                max={tile.height - 1}
                value={activeRotor.cy}
                onChange={(e) =>
                  onUpdateRotor(activeRotor.id, {
                    cy: Math.max(0, Math.min(tile.height - 1, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-2 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>

          {/* Outer Blade Radius & Inner Static Hub Radius */}
          <div className="space-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Outer Blade Radius</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {activeRotor.outerRadius} px
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={Math.min(60, Math.max(24, Math.floor(Math.max(tile.width, tile.height) * 0.5)))}
                value={activeRotor.outerRadius}
                onChange={(e) => {
                  const nextOuter = Number(e.target.value);
                  onUpdateRotor(activeRotor.id, {
                    outerRadius: nextOuter,
                    innerHubRadius: Math.min(activeRotor.innerHubRadius, nextOuter - 1),
                  });
                }}
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Static Inner Hub Radius</span>
                <span className="font-mono tabular-nums text-amber-300">
                  {activeRotor.innerHubRadius} px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, activeRotor.outerRadius - 1)}
                value={activeRotor.innerHubRadius}
                onChange={(e) =>
                  onUpdateRotor(activeRotor.id, {
                    innerHubRadius: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </div>
          </div>

          {/* Spin Direction */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onUpdateRotor(activeRotor.id, { direction: 1 })}
              className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                activeRotor.direction === 1
                  ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
              }`}
            >
              Clockwise (CW)
            </button>
            <button
              type="button"
              onClick={() => onUpdateRotor(activeRotor.id, { direction: -1 })}
              className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                activeRotor.direction === -1
                  ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
              }`}
            >
              Counter-CW
            </button>
          </div>

          {/* Symmetry Cycles (1x full 360° or 1/N blade symmetry) */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Blade Symmetry Cycle</span>
              <span className="font-mono tabular-nums text-sky-300">
                1/{activeRotor.symmetryCycles} ({Math.round(360 / activeRotor.symmetryCycles)}°)
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {SYMMETRY_OPTIONS.map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() =>
                    onUpdateRotor(activeRotor.id, { symmetryCycles: opt.val })
                  }
                  className={`py-1 px-1.5 rounded border text-center transition-colors cursor-pointer ${
                    activeRotor.symmetryCycles === opt.val
                      ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                      : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-[#344461]'
                  }`}
                >
                  <div className="text-xs font-mono font-semibold">{opt.label}</div>
                  <div className="text-[10px] font-mono text-slate-400">{opt.deg}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Optional High-Speed Specular Blur Streaks */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">High-Speed Specular Streaks</span>
              <span className="font-mono tabular-nums text-slate-200">
                {activeRotor.specularStreaks}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={activeRotor.specularStreaks}
              onChange={(e) =>
                onUpdateRotor(activeRotor.id, {
                  specularStreaks: Number(e.target.value),
                })
              }
              className="w-full"
            />
          </div>

          {/* Free Tilt / Aspect / Shear Sliders */}
          <div className="pt-2 border-t border-[#1E2738] space-y-2">
            <div className="text-xs font-medium text-slate-300">
              Free Plane Tilt, Aspect & Shear
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Aspect X / Y</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {activeRotor.aspectX.toFixed(2)} × {activeRotor.aspectY.toFixed(2)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={0.3}
                  max={1.4}
                  step={0.02}
                  value={activeRotor.aspectX}
                  onChange={(e) =>
                    onUpdateRotor(activeRotor.id, {
                      planePreset: 'custom',
                      aspectX: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
                <input
                  type="range"
                  min={0.3}
                  max={1.4}
                  step={0.02}
                  value={activeRotor.aspectY}
                  onChange={(e) =>
                    onUpdateRotor(activeRotor.id, {
                      planePreset: 'custom',
                      aspectY: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Shear X / Y</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {activeRotor.shearX.toFixed(2)} / {activeRotor.shearY.toFixed(2)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={-0.8}
                  max={0.8}
                  step={0.02}
                  value={activeRotor.shearX}
                  onChange={(e) =>
                    onUpdateRotor(activeRotor.id, {
                      planePreset: 'custom',
                      shearX: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
                <input
                  type="range"
                  min={-0.8}
                  max={0.8}
                  step={0.02}
                  value={activeRotor.shearY}
                  onChange={(e) =>
                    onUpdateRotor(activeRotor.id, {
                      planePreset: 'custom',
                      shearY: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Tilt Rotation</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {activeRotor.tiltDeg}°
                </span>
              </div>
              <input
                type="range"
                min={-90}
                max={90}
                step={1}
                value={activeRotor.tiltDeg}
                onChange={(e) =>
                  onUpdateRotor(activeRotor.id, {
                    planePreset: 'custom',
                    tiltDeg: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </div>
          </div>
        </div>
      )}

      {/* Selected Closed-Loop Tread Track Inspector */}
      {activeTread && (
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">Closed-Loop Tread</h3>
            <button
              type="button"
              onClick={() => onResetTreadLoop(activeTread.id)}
              className="flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Loop
            </button>
          </div>

          <input
            type="text"
            value={activeTread.name}
            onChange={(e) => onUpdateTread(activeTread.id, { name: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-medium text-slate-100 focus:outline-none focus:border-amber-500"
            placeholder="Tread / belt label"
          />

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Drag numbered vertices to trace tank treads or isometric conveyor belts. Click canvas to add points, right-click a vertex to remove.
          </p>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Track Band Width</span>
              <span className="font-mono tabular-nums text-amber-300">
                {activeTread.trackWidth} px
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={20}
              step={1}
              value={activeTread.trackWidth}
              onChange={(e) =>
                onUpdateTread(activeTread.id, { trackWidth: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onUpdateTread(activeTread.id, { direction: 1 })}
              className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                activeTread.direction === 1
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
              }`}
            >
              Forward
            </button>
            <button
              type="button"
              onClick={() => onUpdateTread(activeTread.id, { direction: -1 })}
              className={`py-1.5 text-xs font-medium rounded border cursor-pointer ${
                activeTread.direction === -1
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400'
              }`}
            >
              Reverse
            </button>
          </div>

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-300">Shift full closed perimeter per loop</span>
            <input
              type="checkbox"
              checked={activeTread.fullLoopMode}
              onChange={(e) =>
                onUpdateTread(activeTread.id, { fullLoopMode: e.target.checked })
              }
            />
          </label>

          {!activeTread.fullLoopMode && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Integer Shift / Loop (Lug Pitch)</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {activeTread.stepPixelsPerLoop} px
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={32}
                step={1}
                value={activeTread.stepPixelsPerLoop}
                onChange={(e) =>
                  onUpdateTread(activeTread.id, {
                    stepPixelsPerLoop: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </div>
          )}

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-300">Periodic tread lug highlights</span>
            <input
              type="checkbox"
              checked={activeTread.treadRibHighlight}
              onChange={(e) =>
                onUpdateTread(activeTread.id, { treadRibHighlight: e.target.checked })
              }
            />
          </label>

          <button
            type="button"
            onClick={() => onActivateTool('tread_edit')}
            className="w-full py-1.5 px-2.5 rounded-md bg-amber-500/15 border border-amber-500/50 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
          >
            Edit Tread Vertices on Canvas
          </button>
        </div>
      )}

      {/* Shared Seamless Loop Frame Count */}
      <div className="p-4 space-y-2">
        <div className="flex justify-between text-xs">
          <span className="text-slate-400">Seamless Loop Frames (0 → 2π)</span>
          <span className="font-mono tabular-nums text-sky-300">{tile.frameCount}f</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {FRAME_COUNTS.map((fc) => (
            <button
              key={fc}
              type="button"
              onClick={() => onChangeFrameCount(fc)}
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
    </div>
  );
};
