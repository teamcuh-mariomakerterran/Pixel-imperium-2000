import React, { useEffect, useRef, useState } from 'react';
import {
  Brush,
  Cloud,
  Crosshair,
  Eraser,
  Eye,
  Fan,
  Flame,
  Grid,
  Hand,
  Maximize2,
  Pipette,
  Play,
  Pause,
  Repeat,
  Spline,
  Waves,
  Wind,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CanvasTool,
  MaskOverlayColor,
  MaterialId,
  RotorGizmo,
  SmokeEmitterGizmo,
  SplinePoint,
  TileAnimationConfig,
} from '../types/studio';
import { sampleCatmullRomSpline } from '../engine/waterAnimator';
import {
  getRotorMatrix,
  invertMatrix2x2,
  projectRotorPoint,
  sampleClosedCatmullRom,
  sampleRotorRingSvgPoints,
} from '../engine/mechanicalAnimator';
import { MATERIAL_PRESETS } from '../engine/normalMapGenerator';

interface PixelEditorCanvasProps {
  tile: TileAnimationConfig;
  renderedImageData: ImageData;
  activeTool: CanvasTool;
  brushSize: number;
  maskOverlay: MaskOverlayColor;
  activeMaterialId: MaterialId;
  showMaterialOverlay: boolean;
  showPixelGrid: boolean;
  showIsoGuide: boolean;
  isPlaying: boolean;
  selectedRotorId: string | null;
  selectedTreadId: string | null;
  selectedSmokeId: string | null;
  onChangeTool: (tool: CanvasTool) => void;
  onChangeBrushSize: (size: number) => void;
  onChangeMaskOverlay: (overlay: MaskOverlayColor) => void;
  onToggleMaterialOverlay: () => void;
  onTogglePixelGrid: () => void;
  onToggleIsoGuide: () => void;
  onTogglePlay: () => void;
  onPickWaterColor: (x: number, y: number) => void;
  onPaintMask: (
    kind: 'water' | 'foam' | 'wind' | 'emissive',
    value: 0 | 1,
    points: Array<{ x: number; y: number }>,
    radius: number,
  ) => void;
  onPaintMaterial: (
    materialId: MaterialId,
    points: Array<{ x: number; y: number }>,
    size: number,
  ) => void;
  onUpdateSpline: (points: Array<{ x: number; y: number }>) => void;
  onUpdateSwirlCenter: (center: { x: number; y: number }) => void;
  onSelectRotor: (rotorId: string) => void;
  onUpdateRotor: (rotorId: string, patch: Partial<RotorGizmo>) => void;
  onSelectTread: (treadId: string) => void;
  onUpdateTreadPoints: (treadId: string, points: SplinePoint[]) => void;
  onSelectSmoke: (smokeId: string) => void;
  onUpdateSmoke: (smokeId: string, patch: Partial<SmokeEmitterGizmo>) => void;
}

export const PixelEditorCanvas: React.FC<PixelEditorCanvasProps> = ({
  tile,
  renderedImageData,
  activeTool,
  brushSize,
  maskOverlay,
  activeMaterialId,
  showMaterialOverlay,
  showPixelGrid,
  showIsoGuide,
  isPlaying,
  selectedRotorId,
  selectedTreadId,
  selectedSmokeId,
  onChangeTool,
  onChangeBrushSize,
  onChangeMaskOverlay,
  onToggleMaterialOverlay,
  onTogglePixelGrid,
  onToggleIsoGuide,
  onTogglePlay,
  onPickWaterColor,
  onPaintMask,
  onPaintMaterial,
  onUpdateSpline,
  onUpdateSwirlCenter,
  onSelectRotor,
  onUpdateRotor,
  onSelectTread,
  onUpdateTreadPoints,
  onSelectSmoke,
  onUpdateSmoke,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState<number>(6);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoverPx, setHoverPx] = useState<{ x: number; y: number } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  const [showGizmos, setShowGizmos] = useState<boolean>(true);

  const dragStateRef = useRef<{
    type:
      | 'none'
      | 'pan'
      | 'paint'
      | 'spline_pt'
      | 'swirl'
      | 'rotor_center'
      | 'rotor_radius'
      | 'tread_pt'
      | 'smoke_pos';
    lastX: number;
    lastY: number;
    splineIndex: number;
    gizmoId: string;
    paintLastPx: { x: number; y: number } | null;
  }>({
    type: 'none',
    lastX: 0,
    lastY: 0,
    splineIndex: -1,
    gizmoId: '',
    paintLastPx: null,
  });

  // Fit zoom whenever tile dimensions change
  useEffect(() => {
    const maxDim = Math.max(tile.width, tile.height);
    if (maxDim <= 48) setZoom(8);
    else if (maxDim <= 64) setZoom(6);
    else if (maxDim <= 96) setZoom(4);
    else setZoom(3);
    setPan({ x: 0, y: 0 });
  }, [tile.id, tile.width, tile.height]);

  // Spacebar temporary pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Draw base rendered pixel frame (nearest-neighbor exact)
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;
    canvas.width = tile.width;
    canvas.height = tile.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, tile.width, tile.height);
    ctx.putImageData(renderedImageData, 0, 0);
  }, [renderedImageData, tile.width, tile.height]);

  // Draw crisp mask overlay (water + foam + wind + emissive zones)
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    canvas.width = tile.width;
    canvas.height = tile.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, tile.width, tile.height);

    const img = ctx.createImageData(tile.width, tile.height);
    const data = img.data;
    const showWater = maskOverlay !== 'off';
    const waterR = maskOverlay === 'red' ? 239 : 232;
    const waterG = maskOverlay === 'red' ? 54 : 52;
    const waterB = maskOverlay === 'red' ? 68 : 204;

    const showWind =
      tile.motionCategory === 'wind' ||
      activeTool === 'wind_brush' ||
      activeTool === 'wind_eraser';
    const showEmissive =
      tile.motionCategory === 'emissive' ||
      activeTool === 'emissive_brush' ||
      activeTool === 'emissive_eraser';
    const showMat =
      showMaterialOverlay &&
      (tile.motionCategory === 'palette' || activeTool === 'material_brush');

    for (let i = 0; i < tile.waterMask.length; i++) {
      const p = i * 4;
      if (showMat) {
        if (tile.sourceImageData.data[p + 3] >= 128) {
          const matId = tile.materialMask?.[i] ?? 0;
          const preset = MATERIAL_PRESETS[matId] ?? MATERIAL_PRESETS[0];
          data[p] = preset.overlayRgb[0];
          data[p + 1] = preset.overlayRgb[1];
          data[p + 2] = preset.overlayRgb[2];
          data[p + 3] = matId === 0 ? 78 : 134;
        }
        continue;
      }
      if (showEmissive && tile.emissiveMask[i]) {
        data[p] = 251;
        data[p + 1] = 191;
        data[p + 2] = 36;
        data[p + 3] = 136;
        continue;
      }
      if (showWind && tile.windMask[i]) {
        data[p] = 52;
        data[p + 1] = 211;
        data[p + 2] = 153;
        data[p + 3] = 128;
        continue;
      }
      if (tile.foamMask[i]) {
        if (
          showWater ||
          activeTool === 'foam_brush' ||
          activeTool === 'foam_eraser'
        ) {
          data[p] = 56;
          data[p + 1] = 232;
          data[p + 2] = 255;
          data[p + 3] = 148;
          continue;
        }
      }
      if (showWater && tile.waterMask[i]) {
        data[p] = waterR;
        data[p + 1] = waterG;
        data[p + 2] = waterB;
        data[p + 3] = 112;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [
    tile.waterMask,
    tile.foamMask,
    tile.windMask,
    tile.emissiveMask,
    tile.materialMask,
    tile.sourceImageData,
    tile.motionCategory,
    tile.width,
    tile.height,
    maskOverlay,
    showMaterialOverlay,
    activeTool,
  ]);

  const getPixelCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((clientX - rect.left) / rect.width) * tile.width);
    const y = Math.floor(((clientY - rect.top) / rect.height) * tile.height);
    if (x < 0 || x >= tile.width || y < 0 || y >= tile.height) return null;
    return { x, y };
  };

  // Bresenham pixel line interpolation so fast brush strokes never skip pixels
  const bresenhamLine = (
    p0: { x: number; y: number },
    p1: { x: number; y: number },
  ): Array<{ x: number; y: number }> => {
    const pts: Array<{ x: number; y: number }> = [];
    let x0 = p0.x;
    let y0 = p0.y;
    const x1 = p1.x;
    const y1 = p1.y;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      pts.push({ x: x0, y: y0 });
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
      }
    }
    return pts;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);

    // Middle click or Space or Pan tool -> pan
    if (e.button === 1 || spacePressed || activeTool === 'pan') {
      dragStateRef.current = {
        type: 'pan',
        lastX: e.clientX,
        lastY: e.clientY,
        splineIndex: -1,
        gizmoId: '',
        paintLastPx: null,
      };
      return;
    }

    const px = getPixelCoords(e.clientX, e.clientY);
    if (!px) return;

    if (activeTool === 'eyedropper') {
      onPickWaterColor(px.x, px.y);
      return;
    }

    if (activeTool === 'swirl_center') {
      onUpdateSwirlCenter(px);
      dragStateRef.current = {
        type: 'swirl',
        lastX: e.clientX,
        lastY: e.clientY,
        splineIndex: -1,
        gizmoId: '',
        paintLastPx: null,
      };
      return;
    }

    if (activeTool === 'rotor_edit') {
      const hitRadius = Math.max(2.6, 11 / zoom);

      // 1. Check outer radius drag handle on selected rotor first
      const selRotor = tile.rotors.find((r) => r.id === selectedRotorId);
      if (selRotor && selRotor.enabled) {
        const outerHandle = projectRotorPoint(selRotor, selRotor.outerRadius, 0);
        if (Math.hypot(outerHandle.x - px.x, outerHandle.y - px.y) <= hitRadius) {
          dragStateRef.current = {
            type: 'rotor_radius',
            lastX: e.clientX,
            lastY: e.clientY,
            splineIndex: -1,
            gizmoId: selRotor.id,
            paintLastPx: null,
          };
          return;
        }
      }

      // 2. Check center handle or interior hit on any rotor (select + drag center)
      for (const r of tile.rotors) {
        if (!r.enabled) continue;
        if (Math.hypot(r.cx - px.x, r.cy - px.y) <= hitRadius) {
          onSelectRotor(r.id);
          dragStateRef.current = {
            type: 'rotor_center',
            lastX: e.clientX,
            lastY: e.clientY,
            splineIndex: -1,
            gizmoId: r.id,
            paintLastPx: null,
          };
          return;
        }
      }

      for (const r of tile.rotors) {
        if (!r.enabled) continue;
        const inv = invertMatrix2x2(getRotorMatrix(r));
        if (!inv) continue;
        const dx = px.x - r.cx;
        const dy = px.y - r.cy;
        const u = inv.m00 * dx + inv.m01 * dy;
        const v = inv.m10 * dx + inv.m11 * dy;
        if (Math.hypot(u, v) <= r.outerRadius + 1.5) {
          onSelectRotor(r.id);
          dragStateRef.current = {
            type: 'rotor_center',
            lastX: e.clientX,
            lastY: e.clientY,
            splineIndex: -1,
            gizmoId: r.id,
            paintLastPx: null,
          };
          return;
        }
      }

      // 3. Otherwise reposition currently selected rotor to clicked pixel
      if (selRotor) {
        onUpdateRotor(selRotor.id, { cx: px.x, cy: px.y });
        dragStateRef.current = {
          type: 'rotor_center',
          lastX: e.clientX,
          lastY: e.clientY,
          splineIndex: -1,
          gizmoId: selRotor.id,
          paintLastPx: null,
        };
      }
      return;
    }

    if (activeTool === 'tread_edit') {
      const hitRadius = Math.max(2.6, 11 / zoom);
      // Check if clicking any point on any enabled tread
      for (const tr of tile.treads) {
        if (!tr.enabled) continue;
        const hitIdx = tr.points.findIndex(
          (pt) => Math.hypot(pt.x - px.x, pt.y - px.y) <= hitRadius,
        );
        if (hitIdx >= 0) {
          onSelectTread(tr.id);
          if (e.button === 2) {
            if (tr.points.length > 3) {
              onUpdateTreadPoints(
                tr.id,
                tr.points.filter((_, i) => i !== hitIdx),
              );
            }
            return;
          }
          dragStateRef.current = {
            type: 'tread_pt',
            lastX: e.clientX,
            lastY: e.clientY,
            splineIndex: hitIdx,
            gizmoId: tr.id,
            paintLastPx: null,
          };
          return;
        }
      }

      // Append a new control point to the selected tread loop
      const selTread =
        tile.treads.find((t) => t.id === selectedTreadId) ?? tile.treads[0];
      if (selTread && e.button !== 2) {
        onSelectTread(selTread.id);
        const nextPts = [...selTread.points, { x: px.x, y: px.y }];
        onUpdateTreadPoints(selTread.id, nextPts);
        dragStateRef.current = {
          type: 'tread_pt',
          lastX: e.clientX,
          lastY: e.clientY,
          splineIndex: nextPts.length - 1,
          gizmoId: selTread.id,
          paintLastPx: null,
        };
      }
      return;
    }

    if (activeTool === 'spline_edit') {
      const hitRadius = Math.max(2.5, 10 / zoom);
      const hitIdx = tile.splinePoints.findIndex(
        (pt) => Math.hypot(pt.x - px.x, pt.y - px.y) <= hitRadius,
      );

      if (e.button === 2) {
        if (hitIdx >= 0 && tile.splinePoints.length > 2) {
          const next = tile.splinePoints.filter((_, i) => i !== hitIdx);
          onUpdateSpline(next);
        }
        return;
      }

      if (hitIdx >= 0) {
        dragStateRef.current = {
          type: 'spline_pt',
          lastX: e.clientX,
          lastY: e.clientY,
          splineIndex: hitIdx,
          gizmoId: '',
          paintLastPx: null,
        };
      } else {
        const next = [...tile.splinePoints, { x: px.x, y: px.y }];
        onUpdateSpline(next);
        dragStateRef.current = {
          type: 'spline_pt',
          lastX: e.clientX,
          lastY: e.clientY,
          splineIndex: next.length - 1,
          gizmoId: '',
          paintLastPx: null,
        };
      }
      return;
    }

    if (activeTool === 'smoke_emitter') {
      const hitRadius = Math.max(2.6, 11 / zoom);
      for (const em of tile.smokeEmitters) {
        if (Math.hypot(em.x - px.x, em.y - px.y) <= hitRadius) {
          onSelectSmoke(em.id);
          dragStateRef.current = {
            type: 'smoke_pos',
            lastX: e.clientX,
            lastY: e.clientY,
            splineIndex: -1,
            gizmoId: em.id,
            paintLastPx: null,
          };
          return;
        }
      }
      const selSmoke =
        tile.smokeEmitters.find((s) => s.id === selectedSmokeId) ??
        tile.smokeEmitters[0];
      if (selSmoke) {
        onUpdateSmoke(selSmoke.id, { x: px.x, y: px.y });
        dragStateRef.current = {
          type: 'smoke_pos',
          lastX: e.clientX,
          lastY: e.clientY,
          splineIndex: -1,
          gizmoId: selSmoke.id,
          paintLastPx: null,
        };
      }
      return;
    }

    if (activeTool === 'material_brush') {
      onPaintMaterial(activeMaterialId, [px], brushSize);
      dragStateRef.current = {
        type: 'paint',
        lastX: e.clientX,
        lastY: e.clientY,
        splineIndex: -1,
        gizmoId: '',
        paintLastPx: px,
      };
      return;
    }

    if (
      activeTool === 'mask_brush' ||
      activeTool === 'mask_eraser' ||
      activeTool === 'foam_brush' ||
      activeTool === 'foam_eraser' ||
      activeTool === 'wind_brush' ||
      activeTool === 'wind_eraser' ||
      activeTool === 'emissive_brush' ||
      activeTool === 'emissive_eraser'
    ) {
      const kind: 'water' | 'foam' | 'wind' | 'emissive' = activeTool.startsWith('foam')
        ? 'foam'
        : activeTool.startsWith('wind')
          ? 'wind'
          : activeTool.startsWith('emissive')
            ? 'emissive'
            : 'water';
      const val: 0 | 1 = activeTool.endsWith('brush') ? 1 : 0;
      onPaintMask(kind, val, [px], brushSize);
      dragStateRef.current = {
        type: 'paint',
        lastX: e.clientX,
        lastY: e.clientY,
        splineIndex: -1,
        gizmoId: '',
        paintLastPx: px,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const px = getPixelCoords(e.clientX, e.clientY);
    setHoverPx(px);

    const ds = dragStateRef.current;
    if (ds.type === 'none') return;

    if (ds.type === 'pan') {
      const dx = e.clientX - ds.lastX;
      const dy = e.clientY - ds.lastY;
      ds.lastX = e.clientX;
      ds.lastY = e.clientY;
      setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
      return;
    }

    if (!px) return;

    if (ds.type === 'swirl') {
      onUpdateSwirlCenter(px);
      return;
    }

    if (ds.type === 'rotor_center' && ds.gizmoId) {
      onUpdateRotor(ds.gizmoId, { cx: px.x, cy: px.y });
      return;
    }

    if (ds.type === 'rotor_radius' && ds.gizmoId) {
      const rotor = tile.rotors.find((r) => r.id === ds.gizmoId);
      if (rotor) {
        const inv = invertMatrix2x2(getRotorMatrix(rotor));
        if (inv) {
          const dx = px.x - rotor.cx;
          const dy = px.y - rotor.cy;
          const u = inv.m00 * dx + inv.m01 * dy;
          const v = inv.m10 * dx + inv.m11 * dy;
          const nextOuter = Math.max(3, Math.min(60, Math.round(Math.hypot(u, v))));
          onUpdateRotor(rotor.id, {
            outerRadius: nextOuter,
            innerHubRadius: Math.min(rotor.innerHubRadius, nextOuter - 1),
          });
        }
      }
      return;
    }

    if (ds.type === 'tread_pt' && ds.gizmoId && ds.splineIndex >= 0) {
      const tr = tile.treads.find((t) => t.id === ds.gizmoId);
      if (tr) {
        const next = tr.points.map((pt, i) =>
          i === ds.splineIndex ? { x: px.x, y: px.y } : pt,
        );
        onUpdateTreadPoints(tr.id, next);
      }
      return;
    }

    if (ds.type === 'spline_pt' && ds.splineIndex >= 0) {
      const next = tile.splinePoints.map((pt, i) =>
        i === ds.splineIndex ? { x: px.x, y: px.y } : pt,
      );
      onUpdateSpline(next);
      return;
    }

    if (ds.type === 'smoke_pos' && ds.gizmoId) {
      onUpdateSmoke(ds.gizmoId, { x: px.x, y: px.y });
      return;
    }

    if (ds.type === 'paint') {
      const pts = ds.paintLastPx ? bresenhamLine(ds.paintLastPx, px) : [px];
      ds.paintLastPx = px;
      if (activeTool === 'material_brush') {
        onPaintMaterial(activeMaterialId, pts, brushSize);
        return;
      }
      const kind: 'water' | 'foam' | 'wind' | 'emissive' = activeTool.startsWith('foam')
        ? 'foam'
        : activeTool.startsWith('wind')
          ? 'wind'
          : activeTool.startsWith('emissive')
            ? 'emissive'
            : 'water';
      const val: 0 | 1 = activeTool.endsWith('brush') ? 1 : 0;
      onPaintMask(kind, val, pts, brushSize);
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current.type = 'none';
    dragStateRef.current.paintLastPx = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 1 : -1;
    setZoom((z) => Math.max(1, Math.min(16, z + step)));
  };

  const displayW = tile.width * zoom;
  const displayH = tile.height * zoom;
  const splineSamples =
    tile.motionMode === 'spline_flow' || activeTool === 'spline_edit'
      ? sampleCatmullRomSpline(tile.splinePoints, 16)
      : [];

  const hoverStatus = (() => {
    if (!hoverPx) return null;
    const idx = hoverPx.y * tile.width + hoverPx.x;
    const alpha = tile.sourceImageData.data[idx * 4 + 3];
    if (alpha < 128) return 'Alpha';
    if (tile.motionCategory === 'mechanical') {
      for (const r of tile.rotors) {
        if (!r.enabled) continue;
        const inv = invertMatrix2x2(getRotorMatrix(r));
        if (!inv) continue;
        const dx = hoverPx.x - r.cx;
        const dy = hoverPx.y - r.cy;
        const d = Math.hypot(inv.m00 * dx + inv.m01 * dy, inv.m10 * dx + inv.m11 * dy);
        if (d <= r.outerRadius) {
          return d < r.innerHubRadius ? `${r.name} (Static Hub)` : `${r.name} (Spinning)`;
        }
      }
      return 'Static Chassis';
    }
    if (tile.motionCategory === 'palette' || activeTool === 'material_brush') {
      const matId = tile.materialMask?.[idx] ?? 0;
      const matInfo = MATERIAL_PRESETS[matId] ?? MATERIAL_PRESETS[0];
      return `Mat: ${matInfo.name}`;
    }
    const isFoam = tile.foamMask[idx] === 1;
    const isWater = tile.waterMask[idx] === 1;
    if (isFoam && isWater) return 'Water + Foam';
    if (isFoam) return 'Foam / Drop';
    if (isWater) return 'Water Masked';
    return 'Locked Land';
  })();

  const waterToolItems: Array<{
    id: CanvasTool;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'eyedropper', label: 'HSV Dropper', icon: <Pipette className="w-3.5 h-3.5" /> },
    { id: 'mask_brush', label: 'Mask Brush', icon: <Brush className="w-3.5 h-3.5" /> },
    { id: 'mask_eraser', label: 'Mask Eraser', icon: <Eraser className="w-3.5 h-3.5" /> },
    { id: 'foam_brush', label: 'Foam Brush', icon: <Waves className="w-3.5 h-3.5" /> },
    { id: 'foam_eraser', label: 'Foam Eraser', icon: <Eraser className="w-3.5 h-3.5" /> },
    { id: 'spline_edit', label: 'River Spline', icon: <Spline className="w-3.5 h-3.5" /> },
    { id: 'swirl_center', label: 'Swirl Center', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'pan', label: 'Pan', icon: <Hand className="w-3.5 h-3.5" /> },
  ];

  const mechanicalToolItems: Array<{
    id: CanvasTool;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'rotor_edit', label: 'Rotor Gizmo', icon: <Fan className="w-3.5 h-3.5" /> },
    { id: 'tread_edit', label: 'Closed Tread', icon: <Repeat className="w-3.5 h-3.5" /> },
    { id: 'pan', label: 'Pan', icon: <Hand className="w-3.5 h-3.5" /> },
  ];

  const windToolItems: Array<{
    id: CanvasTool;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'wind_brush', label: 'Wind Brush', icon: <Wind className="w-3.5 h-3.5" /> },
    { id: 'wind_eraser', label: 'Wind Eraser', icon: <Eraser className="w-3.5 h-3.5" /> },
    { id: 'smoke_emitter', label: 'Smoke Pos', icon: <Cloud className="w-3.5 h-3.5" /> },
    { id: 'pan', label: 'Pan', icon: <Hand className="w-3.5 h-3.5" /> },
  ];

  const emissiveToolItems: Array<{
    id: CanvasTool;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'emissive_brush', label: 'Glow Brush', icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'emissive_eraser', label: 'Glow Eraser', icon: <Eraser className="w-3.5 h-3.5" /> },
    { id: 'pan', label: 'Pan', icon: <Hand className="w-3.5 h-3.5" /> },
  ];

  const materialToolItems: Array<{
    id: CanvasTool;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'material_brush', label: 'Material Brush', icon: <Brush className="w-3.5 h-3.5" /> },
    { id: 'pan', label: 'Pan', icon: <Hand className="w-3.5 h-3.5" /> },
  ];

  const toolItems =
    tile.motionCategory === 'mechanical'
      ? mechanicalToolItems
      : tile.motionCategory === 'wind'
        ? windToolItems
        : tile.motionCategory === 'emissive'
          ? emissiveToolItems
          : tile.motionCategory === 'palette'
            ? materialToolItems
            : waterToolItems;

  const isBrushTool =
    activeTool === 'mask_brush' ||
    activeTool === 'mask_eraser' ||
    activeTool === 'foam_brush' ||
    activeTool === 'foam_eraser' ||
    activeTool === 'wind_brush' ||
    activeTool === 'wind_eraser' ||
    activeTool === 'emissive_brush' ||
    activeTool === 'emissive_eraser' ||
    activeTool === 'material_brush';

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#0B0F17] overflow-hidden">
      {/* Tool & Overlay Ribbon */}
      <div className="min-h-11 px-3 py-1.5 border-b border-[#1E2738] bg-[#0F1420] flex flex-wrap items-center justify-between gap-2">
        {/* Drawing & Vector Tools */}
        <div className="flex items-center gap-1 flex-wrap">
          {toolItems.map((t) => {
            const active = activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTool(t.id)}
                title={t.label}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:bg-[#192233] hover:text-slate-100'
                }`}
              >
                {t.icon}
                <span className="hidden xl:inline">{t.label}</span>
              </button>
            );
          })}

          {isBrushTool && (
            <div className="flex items-center gap-2 ml-2 pl-2 border-l border-[#232F44]">
              <span className="text-[11px] text-slate-400">Size</span>
              <input
                type="range"
                min={1}
                max={8}
                value={brushSize}
                onChange={(e) => onChangeBrushSize(Number(e.target.value))}
                className="w-16"
              />
              <span className="text-xs font-mono tabular-nums text-slate-200 w-6">
                {brushSize}px
              </span>
            </div>
          )}
        </div>

        {/* Overlay & Viewport Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {tile.motionCategory === 'palette' ? (
            <button
              type="button"
              onClick={onToggleMaterialOverlay}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                showMaterialOverlay
                  ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-200'
                  : 'border-[#1E2738] text-slate-400 hover:text-slate-200'
              }`}
            >
              {showMaterialOverlay ? 'Material Overlay On' : 'Material Overlay Off'}
            </button>
          ) : tile.motionCategory === 'water' ? (
            <div className="flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738]">
              {(['off', 'magenta', 'red'] as MaskOverlayColor[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeMaskOverlay(mode)}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    maskOverlay === mode
                      ? mode === 'magenta'
                        ? 'bg-fuchsia-500/30 text-fuchsia-200'
                        : mode === 'red'
                          ? 'bg-rose-500/30 text-rose-200'
                          : 'bg-[#1D2638] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode === 'off' ? 'Mask Off' : mode === 'magenta' ? 'Magenta' : 'Red'}
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowGizmos((v) => !v)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                showGizmos
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                  : 'border-[#1E2738] text-slate-400 hover:text-slate-200'
              }`}
            >
              {showGizmos ? 'Gizmos On' : 'Gizmos Hidden'}
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePixelGrid}
            title="Toggle pixel grid"
            className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
              showPixelGrid
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                : 'border-[#1E2738] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleIsoGuide}
            title="Toggle 2:1 isometric diamond guide"
            className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
              showIsoGuide
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                : 'border-[#1E2738] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause live animation' : 'Play live animation'}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isPlaying
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                : 'border-[#1E2738] text-slate-300 hover:text-slate-100'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Live' : 'Paused'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Pixel Viewport */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setHoverPx(null);
          handlePointerUp();
        }}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex-1 overflow-hidden flex items-center justify-center select-none ${
          spacePressed || activeTool === 'pan'
            ? 'cursor-grab active:cursor-grabbing'
            : activeTool === 'eyedropper'
              ? 'cursor-crosshair'
              : 'cursor-crosshair'
        }`}
      >
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
            width: displayW,
            height: displayH,
          }}
          className="relative bg-checkerboard border border-[#2B3952] shadow-xl shrink-0"
        >
          {/* Base nearest-neighbor sprite frame */}
          <canvas
            ref={baseCanvasRef}
            className="pixelated absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Water & foam pixel mask overlay */}
          <canvas
            ref={overlayCanvasRef}
            className="pixelated absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Optional Pixel Grid (when zoom >= 4) */}
          {showPixelGrid && zoom >= 4 && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundSize: `${zoom}px ${zoom}px`,
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
              }}
            />
          )}

          {/* Vector Overlays: 2:1 Iso Diamond Guide, River Spline Path, Whirlpool Center, Hover Brush */}
          <svg
            viewBox={`0 0 ${tile.width} ${tile.height}`}
            className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
          >
            {/* 2:1 Isometric Diamond Guide */}
            {showIsoGuide && (
              <polygon
                points={`${tile.width / 2},${Math.round(tile.height * 0.12)} ${Math.round(tile.width * 0.94)},${Math.round(tile.height * 0.34)} ${tile.width / 2},${Math.round(tile.height * 0.56)} ${Math.round(tile.width * 0.06)},${Math.round(tile.height * 0.34)}`}
                fill="none"
                stroke="rgba(56, 189, 248, 0.55)"
                strokeWidth={0.45}
                strokeDasharray="1.5 1.5"
              />
            )}

            {/* Curved River Spline Overlay (Water Mode) */}
            {tile.motionCategory === 'water' &&
              (tile.motionMode === 'spline_flow' || activeTool === 'spline_edit') &&
              splineSamples.length >= 2 && (
                <g>
                  <polyline
                    points={splineSamples.map((s) => `${s.x + 0.5},${s.y + 0.5}`).join(' ')}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={0.7}
                  />
                  {(() => {
                    const mid = splineSamples[Math.floor(splineSamples.length * 0.5)];
                    const angle = (Math.atan2(mid.ty, mid.tx) * 180) / Math.PI;
                    return (
                      <polygon
                        points="-1.5,-1.2 1.8,0 -1.5,1.2"
                        fill="#F8FAFC"
                        transform={`translate(${mid.x + 0.5}, ${mid.y + 0.5}) rotate(${angle})`}
                      />
                    );
                  })()}
                  {tile.splinePoints.map((pt, idx) => (
                    <g key={idx}>
                      <circle
                        cx={pt.x + 0.5}
                        cy={pt.y + 0.5}
                        r={1.6}
                        fill="#0B0F17"
                        stroke="#38BDF8"
                        strokeWidth={0.6}
                      />
                      <text
                        x={pt.x + 2.4}
                        y={pt.y - 0.8}
                        fill="#E0F2FE"
                        fontSize={3}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  ))}
                </g>
              )}

            {/* Radial Swirl Draggable Center Handle (Water Mode) */}
            {tile.motionCategory === 'water' &&
              (tile.motionMode === 'radial_swirl' || activeTool === 'swirl_center') && (
                <g>
                  <ellipse
                    cx={tile.swirlCenter.x + 0.5}
                    cy={tile.swirlCenter.y + 0.5}
                    rx={10}
                    ry={5}
                    fill="none"
                    stroke="rgba(56, 189, 248, 0.7)"
                    strokeWidth={0.5}
                    strokeDasharray="1.4 1.2"
                  />
                  <line
                    x1={tile.swirlCenter.x - 2.5}
                    y1={tile.swirlCenter.y + 0.5}
                    x2={tile.swirlCenter.x + 3.5}
                    y2={tile.swirlCenter.y + 0.5}
                    stroke="#F8FAFC"
                    strokeWidth={0.6}
                  />
                  <line
                    x1={tile.swirlCenter.x + 0.5}
                    y1={tile.swirlCenter.y - 2.5}
                    x2={tile.swirlCenter.x + 0.5}
                    y2={tile.swirlCenter.y + 3.5}
                    stroke="#F8FAFC"
                    strokeWidth={0.6}
                  />
                  <circle
                    cx={tile.swirlCenter.x + 0.5}
                    cy={tile.swirlCenter.y + 0.5}
                    r={1.4}
                    fill="#0EA5E9"
                    stroke="#F8FAFC"
                    strokeWidth={0.45}
                  />
                </g>
              )}

            {/* Mechanical Closed-Loop Tread Track Overlays */}
            {tile.motionCategory === 'mechanical' &&
              showGizmos &&
              tile.treads.map((tread) => {
                if (!tread.enabled || tread.points.length < 3) return null;
                const { samples } = sampleClosedCatmullRom(tread.points, 16);
                if (samples.length < 3) return null;
                const isSel = tread.id === selectedTreadId;
                const polyPts = samples.map((s) => `${s.x + 0.5},${s.y + 0.5}`).join(' ');
                const arrowIndices = [
                  Math.floor(samples.length * 0.25),
                  Math.floor(samples.length * 0.75),
                ];

                return (
                  <g key={tread.id}>
                    {/* Translucent track width band */}
                    <polygon
                      points={polyPts}
                      fill="none"
                      stroke={isSel ? 'rgba(245, 158, 11, 0.28)' : 'rgba(245, 158, 11, 0.14)'}
                      strokeWidth={tread.trackWidth}
                      strokeLinejoin="round"
                    />
                    {/* Crisp centerline */}
                    <polygon
                      points={polyPts}
                      fill="none"
                      stroke={isSel ? '#F59E0B' : 'rgba(245, 158, 11, 0.65)'}
                      strokeWidth={isSel ? 0.65 : 0.45}
                      strokeDasharray="1.8 1.2"
                    />
                    {/* Direction arrows */}
                    {arrowIndices.map((ai) => {
                      const sp = samples[ai];
                      const ang =
                        (Math.atan2(sp.ty * tread.direction, sp.tx * tread.direction) * 180) /
                        Math.PI;
                      return (
                        <polygon
                          key={ai}
                          points="-1.2,-1.0 1.6,0 -1.2,1.0"
                          fill="#FEF3C7"
                          transform={`translate(${sp.x + 0.5}, ${sp.y + 0.5}) rotate(${ang})`}
                        />
                      );
                    })}
                    {/* Draggable control points */}
                    {isSel &&
                      tread.points.map((pt, idx) => (
                        <g key={idx}>
                          <circle
                            cx={pt.x + 0.5}
                            cy={pt.y + 0.5}
                            r={1.45}
                            fill="#0B0F17"
                            stroke="#F59E0B"
                            strokeWidth={0.55}
                          />
                          <text
                            x={pt.x + 2.1}
                            y={pt.y - 0.6}
                            fill="#FEF3C7"
                            fontSize={2.8}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {idx + 1}
                          </text>
                        </g>
                      ))}
                  </g>
                );
              })}

            {/* Mechanical Isometric Rotor Gizmo Overlays */}
            {tile.motionCategory === 'mechanical' &&
              showGizmos &&
              tile.rotors.map((rotor) => {
                if (!rotor.enabled) return null;
                const isSel = rotor.id === selectedRotorId;
                const outerPts = sampleRotorRingSvgPoints(rotor, rotor.outerRadius, 48);
                const innerPts =
                  rotor.innerHubRadius > 0
                    ? sampleRotorRingSvgPoints(rotor, rotor.innerHubRadius, 28)
                    : null;
                const axisXPos = projectRotorPoint(rotor, rotor.outerRadius, 0);
                const axisXNeg = projectRotorPoint(rotor, -rotor.outerRadius, 0);
                const axisYPos = projectRotorPoint(rotor, 0, rotor.outerRadius);
                const axisYNeg = projectRotorPoint(rotor, 0, -rotor.outerRadius);

                return (
                  <g key={rotor.id}>
                    {/* Plane orientation crosshairs */}
                    <line
                      x1={axisXNeg.x + 0.5}
                      y1={axisXNeg.y + 0.5}
                      x2={axisXPos.x + 0.5}
                      y2={axisXPos.y + 0.5}
                      stroke={isSel ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.25)'}
                      strokeWidth={0.35}
                    />
                    <line
                      x1={axisYNeg.x + 0.5}
                      y1={axisYNeg.y + 0.5}
                      x2={axisYPos.x + 0.5}
                      y2={axisYPos.y + 0.5}
                      stroke={isSel ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.25)'}
                      strokeWidth={0.35}
                    />
                    {/* Outer blade ellipse */}
                    <polyline
                      points={outerPts}
                      fill="none"
                      stroke={isSel ? '#38BDF8' : 'rgba(56, 189, 248, 0.55)'}
                      strokeWidth={isSel ? 0.7 : 0.45}
                    />
                    {/* Inner static hub ellipse */}
                    {innerPts && (
                      <polyline
                        points={innerPts}
                        fill="none"
                        stroke={isSel ? '#FBBF24' : 'rgba(251, 191, 36, 0.5)'}
                        strokeWidth={0.5}
                        strokeDasharray="1.1 0.9"
                      />
                    )}
                    {/* Center drag handle */}
                    <circle
                      cx={rotor.cx + 0.5}
                      cy={rotor.cy + 0.5}
                      r={isSel ? 1.45 : 1.0}
                      fill={isSel ? '#0EA5E9' : '#1E293B'}
                      stroke="#F8FAFC"
                      strokeWidth={0.45}
                    />
                    {/* Outer radius resize handle (for selected rotor) */}
                    {isSel && (
                      <rect
                        x={axisXPos.x - 0.8}
                        y={axisXPos.y - 0.8}
                        width={2.6}
                        height={2.6}
                        fill="#38BDF8"
                        stroke="#0B0F17"
                        strokeWidth={0.4}
                      />
                    )}
                  </g>
                );
              })}

            {/* Smoke / Steam / Embers Emitter Gizmo Handles */}
            {(tile.motionCategory === 'wind' || activeTool === 'smoke_emitter') &&
              showGizmos &&
              tile.smokeEmitters.map((em) => {
                if (!em.enabled) return null;
                const isSel = em.id === selectedSmokeId;
                return (
                  <g key={em.id}>
                    <line
                      x1={em.x + 0.5}
                      y1={em.y + 0.5}
                      x2={em.x + em.driftX + 0.5}
                      y2={em.y - em.riseHeight + 0.5}
                      stroke={isSel ? '#34D399' : 'rgba(52, 211, 153, 0.55)'}
                      strokeWidth={0.5}
                      strokeDasharray="1.4 1.2"
                    />
                    <circle
                      cx={em.x + 0.5}
                      cy={em.y + 0.5}
                      r={isSel ? 1.7 : 1.2}
                      fill={em.style === 'embers' ? '#F97316' : '#34D399'}
                      stroke="#F8FAFC"
                      strokeWidth={0.45}
                    />
                  </g>
                );
              })}

            {/* Pixel-accurate brush footprint cursor */}
            {hoverPx && isBrushTool && (
              <rect
                x={hoverPx.x - Math.floor((brushSize - 1) / 2)}
                y={hoverPx.y - Math.floor((brushSize - 1) / 2)}
                width={brushSize}
                height={brushSize}
                fill="none"
                stroke={
                  activeTool === 'material_brush'
                    ? MATERIAL_PRESETS[activeMaterialId]?.swatchHex ?? '#38BDF8'
                    : activeTool.startsWith('foam')
                      ? '#38E8FF'
                      : activeTool.startsWith('wind')
                        ? '#34D399'
                        : activeTool.startsWith('emissive')
                          ? '#FBBF24'
                          : '#F472B6'
                }
                strokeWidth={0.35}
              />
            )}

            {hoverPx && !isBrushTool && activeTool !== 'pan' && (
              <rect
                x={hoverPx.x}
                y={hoverPx.y}
                width={1}
                height={1}
                fill="none"
                stroke="#F8FAFC"
                strokeWidth={0.3}
              />
            )}
          </svg>
        </div>

        {/* Bottom-left pixel coordinate & zoom bar */}
        <div className="absolute bottom-3 left-3 flex items-center gap-3 px-3 py-1.5 rounded-md bg-[#111621]/95 border border-[#1E2738] text-xs font-mono tabular-nums text-slate-300">
          <span>
            {tile.width}×{tile.height} px
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>
            {hoverPx ? `X:${hoverPx.x} Y:${hoverPx.y}` : 'Hover canvas'}
          </span>
          {hoverStatus && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-sky-300">{hoverStatus}</span>
            </>
          )}
        </div>

        {/* Bottom-right zoom controls */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#111621]/95 border border-[#1E2738]">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, z - 1))}
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-200 w-9 text-center">
            {zoom}×
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(16, z + 1))}
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPan({ x: 0, y: 0 });
              setZoom(tile.width <= 64 ? 6 : 3);
            }}
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
            title="Reset zoom & pan"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
