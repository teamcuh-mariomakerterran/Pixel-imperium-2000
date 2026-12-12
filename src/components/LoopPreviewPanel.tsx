import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Maximize2,
  Pause,
  Play,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { RenderedTileFrame, TileAnimationConfig } from '../types/studio';
import { renderPointLightPreview } from '../engine/normalMapGenerator';

interface LoopPreviewPanelProps {
  tile: TileAnimationConfig;
  frames: RenderedTileFrame[];
  currentFrame: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSelectFrame: (frameIndex: number) => void;
  onChangeFps: (fps: number) => void;
}

type PreviewChannel = 'albedo' | 'light2d' | 'normal' | 'specular' | 'emission';

interface LightSettings {
  ambientPct: number;
  lightZ: number;
  intensityPct: number;
  radiusPct: number;
  colorRgb: [number, number, number];
  autoOrbit: boolean;
}

const LIGHT_COLOR_PRESETS: Array<{
  name: string;
  hex: string;
  rgb: [number, number, number];
}> = [
  { name: 'Torch', hex: '#FFD28E', rgb: [255, 210, 142] },
  { name: 'Moon', hex: '#9CCBFF', rgb: [156, 203, 255] },
  { name: 'White', hex: '#FFFFFF', rgb: [255, 255, 255] },
  { name: 'Cyan', hex: '#5CE8FF', rgb: [92, 232, 255] },
  { name: 'Lava', hex: '#FF784E', rgb: [255, 120, 78] },
];

const FilmstripThumb: React.FC<{
  imageData: ImageData;
  frameIdx: number;
  active: boolean;
  darkBg?: boolean;
  onClick: () => void;
}> = ({ imageData, frameIdx, active, darkBg, onClick }) => {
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
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 flex flex-col items-center gap-1 p-1 rounded border transition-colors cursor-pointer ${
        active
          ? 'border-sky-400 bg-sky-500/15'
          : 'border-[#1E2738] bg-[#0B0F17] hover:border-[#2E3C56]'
      }`}
    >
      <div
        className={`w-11 h-11 rounded-sm flex items-center justify-center overflow-hidden ${
          darkBg ? 'bg-[#04060A]' : 'bg-checkerboard'
        }`}
      >
        <canvas
          ref={ref}
          className="pixelated"
          style={{ width: '40px', height: '40px', objectFit: 'contain' }}
        />
      </div>
      <span className="text-[10px] font-mono tabular-nums text-slate-300">
        F{frameIdx}
      </span>
    </button>
  );
};

/**
 * Shared nearest-neighbor renderer for both the docked preview canvas and the Pop-Out Inspection Modal.
 * Supports Single Tile & 3×3 Isometric Tiling across Albedo, Normal, Emission, and interactive PointLight2D!
 */
function renderPreviewSurface(
  targetCanvas: HTMLCanvasElement,
  activeRendered: RenderedTileFrame,
  previewMode: 'iso_tiling' | 'single_live',
  channel: PreviewChannel,
  isoDiamondSpan: number,
  zoomMultiplier: number,
  viewW: number,
  viewH: number,
  lightSettings: LightSettings,
  lightPosNorm: { nx: number; ny: number } | null,
  orbitPhaseRad: number,
  specularShininess: number,
) {
  const baseW = activeRendered.imageData.width;
  const baseH = activeRendered.imageData.height;

  // Build native pixel-resolution composition buffer first so PointLight2D runs at crisp 1:1 sprite pixels!
  let compW = baseW;
  let compH = baseH;
  const placements: Array<{ dx: number; dy: number }> = [];

  if (previewMode === 'single_live') {
    placements.push({ dx: 0, dy: 0 });
  } else {
    const gridN = 3;
    const halfStepX = Math.round((baseW * (isoDiamondSpan / 100)) / 2);
    const halfStepY = Math.round(halfStepX / 2);
    compW = halfStepX * 2 * (gridN - 1) + baseW;
    compH = halfStepY * 2 * (gridN - 1) + baseH;
    const originX = Math.floor(compW / 2 - baseW / 2);
    const originY = 0;

    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        placements.push({
          dx: originX + (c - r) * halfStepX,
          dy: originY + (c + r) * halfStepY,
        });
      }
    }
  }

  const composeLayer = (img: ImageData): HTMLCanvasElement => {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = baseW;
    srcCanvas.height = baseH;
    const sCtx = srcCanvas.getContext('2d')!;
    sCtx.imageSmoothingEnabled = false;
    sCtx.putImageData(img, 0, 0);

    const comp = document.createElement('canvas');
    comp.width = compW;
    comp.height = compH;
    const cCtx = comp.getContext('2d')!;
    cCtx.imageSmoothingEnabled = false;
    for (const pl of placements) {
      cCtx.drawImage(srcCanvas, pl.dx, pl.dy);
    }
    return comp;
  };

  let finalSourceCanvas: HTMLCanvasElement;
  let markerInComp: { x: number; y: number } | null = null;

  if (channel === 'albedo') {
    finalSourceCanvas = composeLayer(activeRendered.imageData);
  } else if (channel === 'normal') {
    finalSourceCanvas = composeLayer(activeRendered.normalImageData);
  } else if (channel === 'specular') {
    finalSourceCanvas = composeLayer(activeRendered.specularImageData);
  } else if (channel === 'emission') {
    finalSourceCanvas = composeLayer(activeRendered.emissionImageData);
  } else {
    // Live Godot 4 PointLight2D simulation over composited Albedo + Normal + Specular + Emission buffers
    const albC = composeLayer(activeRendered.imageData);
    const nrmC = composeLayer(activeRendered.normalImageData);
    const spcC = composeLayer(activeRendered.specularImageData);
    const emC = composeLayer(activeRendered.emissionImageData);

    const lx =
      lightSettings.autoOrbit || !lightPosNorm
        ? compW * 0.5 + Math.cos(orbitPhaseRad) * (compW * 0.34)
        : lightPosNorm.nx * compW;
    const ly =
      lightSettings.autoOrbit || !lightPosNorm
        ? compH * 0.45 + Math.sin(orbitPhaseRad) * (compH * 0.28)
        : lightPosNorm.ny * compH;
    markerInComp = { x: lx, y: ly };

    const litData = renderPointLightPreview(
      albC.getContext('2d')!.getImageData(0, 0, compW, compH),
      nrmC.getContext('2d')!.getImageData(0, 0, compW, compH),
      emC.getContext('2d')!.getImageData(0, 0, compW, compH),
      lx,
      ly,
      {
        ambient: lightSettings.ambientPct / 100,
        lightZ: lightSettings.lightZ,
        intensity: lightSettings.intensityPct / 100,
        radiusScale: lightSettings.radiusPct / 100,
        lightColor: lightSettings.colorRgb,
        shininess: specularShininess,
      },
      spcC.getContext('2d')!.getImageData(0, 0, compW, compH),
    );

    finalSourceCanvas = document.createElement('canvas');
    finalSourceCanvas.width = compW;
    finalSourceCanvas.height = compH;
    const lCtx = finalSourceCanvas.getContext('2d')!;
    lCtx.imageSmoothingEnabled = false;
    lCtx.putImageData(litData, 0, 0);
  }

  targetCanvas.width = viewW;
  targetCanvas.height = viewH;
  const ctx = targetCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, viewW, viewH);

  if (channel === 'light2d' || channel === 'emission' || channel === 'specular') {
    ctx.fillStyle = '#04060A';
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Fit base scale cleanly, then apply user's zoomMultiplier (strictly crisp pixel scaling)
  const fitScale = Math.min((viewW - 14) / compW, (viewH - 14) / compH);
  const effectiveScale = Math.max(0.5, fitScale * zoomMultiplier);
  const drawW = Math.round(compW * effectiveScale);
  const drawH = Math.round(compH * effectiveScale);
  const ox = Math.floor((viewW - drawW) / 2);
  const oy = Math.floor((viewH - drawH) / 2);

  ctx.drawImage(finalSourceCanvas, ox, oy, drawW, drawH);

  // Draw crisp PointLight2D crosshair indicator
  if (markerInComp && channel === 'light2d') {
    const mx = ox + markerInComp.x * effectiveScale;
    const my = oy + markerInComp.y * effectiveScale;
    const [r, g, b] = lightSettings.colorRgb;
    ctx.strokeStyle = `rgba(${r},${g},${b},0.92)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 10, my);
    ctx.lineTo(mx + 10, my);
    ctx.moveTo(mx, my - 10);
    ctx.lineTo(mx, my + 10);
    ctx.stroke();
  }
}

export const LoopPreviewPanel: React.FC<LoopPreviewPanelProps> = ({
  tile,
  frames,
  currentFrame,
  isPlaying,
  onTogglePlay,
  onSelectFrame,
  onChangeFps,
}) => {
  const tilingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const popoutCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [previewMode, setPreviewMode] = useState<'iso_tiling' | 'single_live'>('iso_tiling');
  const [channel, setChannel] = useState<PreviewChannel>('albedo');
  const [isoDiamondSpan, setIsoDiamondSpan] = useState<number>(88);
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [popoutOpen, setPopoutOpen] = useState<boolean>(false);
  const [popoutZoom, setPopoutZoom] = useState<number>(1.5);

  const [lightSettings, setLightSettings] = useState<LightSettings>({
    ambientPct: 20,
    lightZ: 22,
    intensityPct: 135,
    radiusPct: 105,
    colorRgb: [255, 210, 142],
    autoOrbit: false,
  });

  const [lightPosNorm, setLightPosNorm] = useState<{ nx: number; ny: number } | null>({
    nx: 0.35,
    ny: 0.32,
  });
  const [orbitTick, setOrbitTick] = useState<number>(0);

  // Smooth auto-orbit ticker when Auto-Orbit Light is active
  useEffect(() => {
    if (channel !== 'light2d' || !lightSettings.autoOrbit) return;
    const id = window.setInterval(() => {
      setOrbitTick((t) => (t + 1) % 120);
    }, 50);
    return () => window.clearInterval(id);
  }, [channel, lightSettings.autoOrbit]);

  // Close pop-out on Escape key
  useEffect(() => {
    if (!popoutOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoutOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popoutOpen]);

  const safeIdx = Math.min(currentFrame, Math.max(0, frames.length - 1));
  const activeRendered = frames[safeIdx];
  const orbitPhaseRad = (orbitTick / 120) * Math.PI * 2;

  const shininess = tile.normalMap.specularShininess ?? 0.45;

  // Render docked preview canvas
  useEffect(() => {
    const canvas = tilingCanvasRef.current;
    if (!canvas || !activeRendered) return;
    renderPreviewSurface(
      canvas,
      activeRendered,
      previewMode,
      channel,
      isoDiamondSpan,
      previewZoom,
      300,
      208,
      lightSettings,
      lightPosNorm,
      orbitPhaseRad,
      shininess,
    );
  }, [
    activeRendered,
    previewMode,
    channel,
    isoDiamondSpan,
    previewZoom,
    lightSettings,
    lightPosNorm,
    orbitPhaseRad,
    shininess,
  ]);

  // Render Pop-Out Modal inspection canvas
  useEffect(() => {
    if (!popoutOpen) return;
    const canvas = popoutCanvasRef.current;
    if (!canvas || !activeRendered) return;
    renderPreviewSurface(
      canvas,
      activeRendered,
      previewMode,
      channel,
      isoDiamondSpan,
      popoutZoom,
      780,
      540,
      lightSettings,
      lightPosNorm,
      orbitPhaseRad,
      shininess,
    );
  }, [
    popoutOpen,
    activeRendered,
    previewMode,
    channel,
    isoDiamondSpan,
    popoutZoom,
    lightSettings,
    lightPosNorm,
    orbitPhaseRad,
    shininess,
  ]);

  const updateLightFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (channel !== 'light2d') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setLightPosNorm({ nx, ny });
    if (lightSettings.autoOrbit && e.buttons > 0) {
      setLightSettings((prev) => ({ ...prev, autoOrbit: false }));
    }
  };

  const debug = activeRendered?.debug;
  const animatedTotal =
    (debug?.waterPixelCount ?? 0) +
    (debug?.rotorPixelCount ?? 0) +
    (debug?.treadPixelCount ?? 0) +
    (debug?.windPixelCount ?? 0) +
    (debug?.emissivePixelCount ?? 0);
  const animatedPct =
    debug && debug.totalOpaquePixels > 0
      ? Math.min(100, (animatedTotal / debug.totalOpaquePixels) * 100).toFixed(1)
      : '0.0';

  const renderLightControls = (compact: boolean) => (
    <div
      className={`rounded-md border border-amber-500/35 bg-[#0D121C] ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
          <Flame className="w-3.5 h-3.5 text-amber-400" />
          <span>PointLight2D Preview Settings</span>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={lightSettings.autoOrbit}
            onChange={(e) =>
              setLightSettings((prev) => ({ ...prev, autoOrbit: e.target.checked }))
            }
          />
          <span>Auto-Orbit</span>
        </label>
      </div>

      {/* Color Presets */}
      <div className="flex flex-wrap items-center gap-1">
        {LIGHT_COLOR_PRESETS.map((lp) => {
          const active =
            lightSettings.colorRgb[0] === lp.rgb[0] &&
            lightSettings.colorRgb[1] === lp.rgb[1] &&
            lightSettings.colorRgb[2] === lp.rgb[2];
          return (
            <button
              key={lp.name}
              type="button"
              onClick={() =>
                setLightSettings((prev) => ({ ...prev, colorRgb: lp.rgb }))
              }
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                active
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                  : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/25"
                style={{ backgroundColor: lp.hex }}
              />
              {lp.name}
            </button>
          );
        })}
      </div>

      <div className={`grid ${compact ? 'grid-cols-2 gap-2' : 'grid-cols-2 gap-3'}`}>
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400 flex items-center gap-1">
              <Sun className="w-3 h-3" />
              Ambient
            </span>
            <span className="font-mono tabular-nums text-slate-200">
              {lightSettings.ambientPct}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={85}
            value={lightSettings.ambientPct}
            onChange={(e) =>
              setLightSettings((prev) => ({
                ...prev,
                ambientPct: Number(e.target.value),
              }))
            }
            className="w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Height Z</span>
            <span className="font-mono tabular-nums text-slate-200">
              {lightSettings.lightZ}
            </span>
          </div>
          <input
            type="range"
            min={6}
            max={75}
            value={lightSettings.lightZ}
            onChange={(e) =>
              setLightSettings((prev) => ({
                ...prev,
                lightZ: Number(e.target.value),
              }))
            }
            className="w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Intensity</span>
            <span className="font-mono tabular-nums text-slate-200">
              {lightSettings.intensityPct}%
            </span>
          </div>
          <input
            type="range"
            min={40}
            max={240}
            value={lightSettings.intensityPct}
            onChange={(e) =>
              setLightSettings((prev) => ({
                ...prev,
                intensityPct: Number(e.target.value),
              }))
            }
            className="w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Radius</span>
            <span className="font-mono tabular-nums text-slate-200">
              {lightSettings.radiusPct}%
            </span>
          </div>
          <input
            type="range"
            min={40}
            max={200}
            value={lightSettings.radiusPct}
            onChange={(e) =>
              setLightSettings((prev) => ({
                ...prev,
                radiusPct: Number(e.target.value),
              }))
            }
            className="w-full"
          />
        </div>
      </div>

      <p className="text-[10px] text-slate-400">
        Hover or drag over the preview canvas to aim light across normal bevels & test emissive glow at low ambient.
      </p>
    </div>
  );

  return (
    <>
      <aside className="w-[348px] shrink-0 border-l border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        {/* Live Playback & Isometric Tiling Preview */}
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">Loop & Tiling Preview</h3>
            <div className="flex items-center gap-1">
              <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('iso_tiling')}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                    previewMode === 'iso_tiling'
                      ? 'bg-[#1D2638] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  3×3 Iso
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('single_live')}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                    previewMode === 'single_live'
                      ? 'bg-[#1D2638] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Single
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPopoutOpen(true)}
                title="Pop out enlarged tiling & lighting preview"
                className="p-1.5 rounded-md border border-[#27354E] bg-[#0B0F17] text-sky-300 hover:border-sky-500/70 hover:bg-sky-500/10 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Map Channel Switcher: Albedo | Light2D | Normal | Spec | Emit */}
          <div className="grid grid-cols-5 gap-0.5 p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
            {(
              [
                { id: 'albedo', label: 'Albedo' },
                { id: 'light2d', label: 'Light2D' },
                { id: 'normal', label: 'Normal' },
                { id: 'specular', label: 'Spec' },
                { id: 'emission', label: 'Emit' },
              ] as Array<{ id: PreviewChannel; label: string }>
            ).map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannel(ch.id)}
                className={`py-1 text-[10px] font-medium rounded cursor-pointer whitespace-nowrap ${
                  channel === ch.id
                    ? ch.id === 'light2d'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-[#1D2638] text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>

          {/* Zoomable Preview Surface */}
          <div
            className={`relative rounded-md border border-[#243046] flex items-center justify-center overflow-hidden ${
              channel === 'light2d' || channel === 'emission' || channel === 'specular'
                ? 'bg-[#04060A]'
                : 'bg-checkerboard'
            }`}
          >
            <canvas
              ref={tilingCanvasRef}
              onPointerMove={updateLightFromPointer}
              onPointerDown={updateLightFromPointer}
              onWheel={(e) => {
                e.preventDefault();
                setPreviewZoom((z) =>
                  Math.max(0.75, Math.min(4, Number((z + (e.deltaY < 0 ? 0.25 : -0.25)).toFixed(2)))),
                );
              }}
              className={`pixelated block w-full h-[208px] ${
                channel === 'light2d' ? 'cursor-crosshair' : 'cursor-default'
              }`}
            />

            {/* Floating Mini Zoom Controls & Pop-out shortcut */}
            <div className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#0B0F17]/90 border border-[#243046]">
              <button
                type="button"
                onClick={() =>
                  setPreviewZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))
                }
                className="p-0.5 text-slate-300 hover:text-white cursor-pointer"
                title="Zoom out preview"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <span className="text-[10px] font-mono tabular-nums text-slate-200 w-8 text-center">
                {previewZoom.toFixed(1)}×
              </span>
              <button
                type="button"
                onClick={() =>
                  setPreviewZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))
                }
                className="p-0.5 text-slate-300 hover:text-white cursor-pointer"
                title="Zoom in preview"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Interactive Light Settings Panel (visible whenever Light2D channel is selected) */}
          {channel === 'light2d' && renderLightControls(true)}

          {previewMode === 'iso_tiling' && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Isometric 2:1 Seam Spacing</span>
                <span className="font-mono tabular-nums text-slate-300">{isoDiamondSpan}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={isoDiamondSpan}
                onChange={(e) => setIsoDiamondSpan(Number(e.target.value))}
                className="w-full"
              />
            </div>
          )}

          {/* Playback Transport & FPS Slider */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onSelectFrame((safeIdx - 1 + tile.frameCount) % tile.frameCount)
                }
                className="p-1.5 rounded-md border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                title="Previous frame"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-500 text-slate-950 font-medium text-xs hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectFrame((safeIdx + 1) % tile.frameCount)}
                className="p-1.5 rounded-md border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                title="Next frame"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-xs font-mono tabular-nums text-slate-200">
              Frame {safeIdx + 1} / {tile.frameCount}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Playback Speed</span>
              <span className="font-mono tabular-nums text-slate-200">
                {tile.fps} FPS · {(tile.frameCount / tile.fps).toFixed(2)}s loop
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={24}
              value={tile.fps}
              onChange={(e) => onChangeFps(Number(e.target.value))}
              className="w-full"
            />
          </div>
        </div>

        {/* Frame-by-Frame Filmstrip Scrubber */}
        <div className="p-4 border-b border-[#1E2738] space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Frame Filmstrip</h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {channel === 'normal'
                ? 'Normal'
                : channel === 'specular'
                  ? 'Specular'
                  : channel === 'emission'
                    ? 'Emission'
                    : 'Albedo'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {frames.map((fr, idx) => (
              <FilmstripThumb
                key={idx}
                imageData={
                  channel === 'normal'
                    ? fr.normalImageData
                    : channel === 'specular'
                      ? fr.specularImageData
                      : channel === 'emission'
                        ? fr.emissionImageData
                        : fr.imageData
                }
                darkBg={channel === 'emission' || channel === 'specular'}
                frameIdx={idx}
                active={idx === safeIdx}
                onClick={() => onSelectFrame(idx)}
              />
            ))}
          </div>
        </div>

        {/* Live Phase, Pixel Offset & Multi-Layer Debug Inspector */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Live Frame Debug</h3>
            <span className="text-[11px] font-mono text-emerald-400">
              Frame {tile.frameCount} ≡ Frame 0
            </span>
          </div>

          {debug && (
            <div className="border border-[#1E2738] rounded-md bg-[#0B0F17] divide-y divide-[#182030] text-xs font-mono tabular-nums">
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-400 font-sans">Active Layers</span>
                <span className="text-sky-300 text-right truncate">
                  {debug.activeLayers.join(' · ')}
                </span>
              </div>
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-slate-400 font-sans">Periodic Phase</span>
                <span className="text-slate-100">
                  {debug.phaseRad.toFixed(3)} rad · {debug.phaseDeg.toFixed(1)}°
                </span>
              </div>

              {tile.waterLayerEnabled && (
                <div className="px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Water / Foam</span>
                  <span className="text-cyan-300">
                    {debug.waterPixelCount}W · {debug.foamPixelCount}F · dx:{debug.primaryOffsetX}
                  </span>
                </div>
              )}

              {tile.mechanicalLayerEnabled && (
                <div className="px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Rotors / Treads</span>
                  <span className="text-amber-300">
                    {(debug.primaryRotorAngleDeg ?? 0).toFixed(1)}° · {debug.rotorPixelCount ?? 0}R ·{' '}
                    {debug.treadPixelCount ?? 0}T
                  </span>
                </div>
              )}

              {((debug.windPixelCount ?? 0) > 0 || (debug.smokePixelCount ?? 0) > 0) && (
                <div className="px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Wind & Smoke</span>
                  <span className="text-emerald-300">
                    {debug.windPixelCount ?? 0} wind · {debug.smokePixelCount ?? 0} smoke
                  </span>
                </div>
              )}

              {(debug.emissivePixelCount ?? 0) > 0 && (
                <div className="px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Emissive Glow</span>
                  <span className="text-amber-200">
                    {debug.emissivePixelCount} px · {tile.emissive.pattern}
                  </span>
                </div>
              )}

              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-slate-400 font-sans">Animated / Static</span>
                <span className="text-slate-300">
                  {animatedPct}% · {debug.lockedPixelCount.toLocaleString()} locked
                </span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Pop-Out Expanded Tiling & Godot PointLight2D Inspection Window */}
      {popoutOpen && activeRendered && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-5"
          onClick={() => setPopoutOpen(false)}
        >
          <div
            className="w-full max-w-[1160px] max-h-[92vh] rounded-xl border border-[#27354E] bg-[#111621] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Pop-Out Header */}
            <div className="px-5 py-3 border-b border-[#1E2738] bg-[#0F1420] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-slate-100">
                  Pop-Out Tiling & Lighting Inspector
                </h2>
                <span className="text-xs font-mono text-slate-400">
                  {tile.label} · {tile.width}×{tile.height} px · {tile.frameCount}f @ {tile.fps} FPS
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* 3x3 vs Single */}
                <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('iso_tiling')}
                    className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                      previewMode === 'iso_tiling'
                        ? 'bg-[#1D2638] text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    3×3 Iso Tiling
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('single_live')}
                    className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                      previewMode === 'single_live'
                        ? 'bg-[#1D2638] text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Single Tile
                  </button>
                </div>

                {/* Channel Tabs */}
                <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
                  {(
                    [
                      { id: 'albedo', label: 'Albedo' },
                      { id: 'light2d', label: 'PointLight2D' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'specular', label: 'Specular' },
                      { id: 'emission', label: 'Emission' },
                    ] as Array<{ id: PreviewChannel; label: string }>
                  ).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setChannel(ch.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                        channel === ch.id
                          ? ch.id === 'light2d'
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'bg-[#1D2638] text-sky-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPopoutOpen(false)}
                  className="p-1.5 rounded-md border border-[#27354E] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                  title="Close pop-out (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Pop-Out Body: Large Zoomable Canvas + Right Lighting & Playback Controls */}
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              <div
                className={`relative flex-1 min-h-[380px] flex items-center justify-center overflow-hidden p-4 ${
                  channel === 'light2d' || channel === 'emission' || channel === 'specular'
                    ? 'bg-[#04060A]'
                    : 'bg-[#0B0F17]'
                }`}
              >
                <div
                  className={`rounded-lg border border-[#26334B] overflow-hidden shadow-2xl ${
                    channel === 'light2d' || channel === 'emission' || channel === 'specular'
                      ? 'bg-[#04060A]'
                      : 'bg-checkerboard'
                  }`}
                >
                  <canvas
                    ref={popoutCanvasRef}
                    onPointerMove={updateLightFromPointer}
                    onPointerDown={updateLightFromPointer}
                    onWheel={(e) => {
                      e.preventDefault();
                      setPopoutZoom((z) =>
                        Math.max(
                          0.5,
                          Math.min(5, Number((z + (e.deltaY < 0 ? 0.25 : -0.25)).toFixed(2))),
                        ),
                      );
                    }}
                    className={`pixelated block max-w-full max-h-[65vh] ${
                      channel === 'light2d' ? 'cursor-crosshair' : 'cursor-default'
                    }`}
                  />
                </div>

                {/* Zoom Controls Overlay */}
                <div className="absolute bottom-4 right-4 flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#111621]/95 border border-[#26334B]">
                  <button
                    type="button"
                    onClick={() =>
                      setPopoutZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                    }
                    className="p-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono tabular-nums text-slate-200 w-10 text-center">
                    {popoutZoom.toFixed(2)}×
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPopoutZoom((z) => Math.min(5, Number((z + 0.25).toFixed(2))))
                    }
                    className="p-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Right Sidebar inside Pop-Out: Light Rig + Seam + Playback + Filmstrip */}
              <div className="w-full lg:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#1E2738] bg-[#111621] p-4 overflow-y-auto space-y-4">
                {channel !== 'light2d' ? (
                  <div className="rounded-md border border-[#1E2738] bg-[#0D121C] p-3 space-y-2">
                    <div className="text-xs font-semibold text-slate-200">
                      Test Godot 4 Lighting & Glow
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Switch to PointLight2D to drag a live torchlight across your normal maps and check how emissive windows/neon glow in low ambient light.
                    </p>
                    <button
                      type="button"
                      onClick={() => setChannel('light2d')}
                      className="w-full py-1.5 px-3 rounded-md bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 cursor-pointer"
                    >
                      Enable PointLight2D Test
                    </button>
                  </div>
                ) : (
                  renderLightControls(false)
                )}

                {previewMode === 'iso_tiling' && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">2:1 Seam Spacing</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {isoDiamondSpan}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={100}
                      value={isoDiamondSpan}
                      onChange={(e) => setIsoDiamondSpan(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                )}

                <div className="space-y-2.5 pt-2 border-t border-[#1E2738]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectFrame((safeIdx - 1 + tile.frameCount) % tile.frameCount)
                        }
                        className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={onTogglePlay}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-medium text-xs hover:bg-sky-400 cursor-pointer"
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isPlaying ? 'Pause' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectFrame((safeIdx + 1) % tile.frameCount)}
                        className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-200">
                      F{safeIdx + 1}/{tile.frameCount}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Playback FPS</span>
                      <span className="font-mono tabular-nums text-slate-200">{tile.fps} FPS</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={24}
                      value={tile.fps}
                      onChange={(e) => onChangeFps(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                {/* Filmstrip inside Pop-Out */}
                <div className="space-y-2 pt-2 border-t border-[#1E2738]">
                  <div className="text-xs font-semibold text-slate-200">Frame Scrubber</div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {frames.map((fr, idx) => (
                      <FilmstripThumb
                        key={idx}
                        imageData={
                          channel === 'normal'
                            ? fr.normalImageData
                            : channel === 'specular'
                              ? fr.specularImageData
                              : channel === 'emission'
                                ? fr.emissionImageData
                                : fr.imageData
                        }
                        darkBg={channel === 'emission' || channel === 'specular'}
                        frameIdx={idx}
                        active={idx === safeIdx}
                        onClick={() => onSelectFrame(idx)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
