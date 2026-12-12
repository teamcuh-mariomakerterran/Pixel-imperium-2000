import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Grid3X3,
  Image as ImageIcon,
  Pipette,
  Sparkles,
  Upload,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SheetSource, SliceConfig, TileAnimationConfig } from '../types/studio';
import { applyBackgroundRemoval } from '../engine/colorMath';
import { DEMO_PRESETS, type DemoPreset } from '../engine/demoAssets';

interface SheetSlicerViewProps {
  source: SheetSource;
  sliceConfig: SliceConfig;
  tiles: TileAnimationConfig[];
  selectedTileId: string;
  activePresetId: string | null;
  onSelectPreset: (preset: DemoPreset) => void;
  onUploadFile: (file: File) => void;
  onChangeSliceConfig: (next: SliceConfig) => void;
  onSelectTile: (tileId: string, openEditor?: boolean) => void;
}

export const SheetSlicerView: React.FC<SheetSlicerViewProps> = ({
  source,
  sliceConfig,
  tiles,
  selectedTileId,
  activePresetId,
  onSelectPreset,
  onUploadFile,
  onChangeSliceConfig,
  onSelectTile,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [zoom, setZoom] = useState<number>(3);
  const [pickBgActive, setPickBgActive] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const cleanedImageData = useMemo(
    () =>
      applyBackgroundRemoval(
        source.rawImageData,
        sliceConfig.bgRemoveEnabled,
        sliceConfig.bgRemovalMode,
        sliceConfig.bgColor,
        sliceConfig.bgTolerance,
      ),
    [
      source.rawImageData,
      sliceConfig.bgRemoveEnabled,
      sliceConfig.bgRemovalMode,
      sliceConfig.bgColor,
      sliceConfig.bgTolerance,
    ],
  );

  // Auto-fit zoom when switching source dimensions
  useEffect(() => {
    const maxDim = Math.max(source.width, source.height);
    if (maxDim <= 128) setZoom(4);
    else if (maxDim <= 256) setZoom(2.5);
    else if (maxDim <= 512) setZoom(1.5);
    else setZoom(1);
  }, [source.width, source.height]);

  // Draw cleaned sheet + grid slice overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, source.width, source.height);
    ctx.putImageData(cleanedImageData, 0, 0);
  }, [cleanedImageData, source.width, source.height]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * source.width);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * source.height);
    if (px < 0 || px >= source.width || py < 0 || py >= source.height) return;

    if (pickBgActive) {
      const idx = (py * source.width + px) * 4;
      const r = source.rawImageData.data[idx];
      const g = source.rawImageData.data[idx + 1];
      const b = source.rawImageData.data[idx + 2];
      onChangeSliceConfig({
        ...sliceConfig,
        bgRemoveEnabled: true,
        bgColor: { r, g, b },
      });
      setPickBgActive(false);
      return;
    }

    if (sliceConfig.mode === 'single') {
      if (tiles[0]) onSelectTile(tiles[0].id);
      return;
    }

    const strideX = sliceConfig.cellWidth + sliceConfig.padding;
    const strideY = sliceConfig.cellHeight + sliceConfig.padding;
    const relX = px - sliceConfig.offsetX;
    const relY = py - sliceConfig.offsetY;
    if (relX < 0 || relY < 0 || strideX <= 0 || strideY <= 0) return;

    const col = Math.floor(relX / strideX);
    const row = Math.floor(relY / strideY);
    const match = tiles.find((t) => t.row === row && t.col === col);
    if (match) {
      onSelectTile(match.id);
    }
  };

  const handleAutoFit = () => {
    const cols = Math.max(1, sliceConfig.cols);
    const rows = Math.max(1, sliceConfig.rows);
    const cw = Math.max(
      4,
      Math.floor((source.width - sliceConfig.offsetX - sliceConfig.padding * (cols - 1)) / cols),
    );
    const ch = Math.max(
      4,
      Math.floor((source.height - sliceConfig.offsetY - sliceConfig.padding * (rows - 1)) / rows),
    );
    onChangeSliceConfig({ ...sliceConfig, cellWidth: cw, cellHeight: ch });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onUploadFile(file);
    }
  };

  const selectedTile = tiles.find((t) => t.id === selectedTileId);
  const hexBg = `#${[sliceConfig.bgColor.r, sliceConfig.bgColor.g, sliceConfig.bgColor.b]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* Left Slicer Inspector Sidebar */}
      <aside className="w-[310px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Source Asset</h2>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {source.width} × {source.height} px
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/webp,image/gif,image/jpeg"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadFile(file);
              e.currentTarget.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDrop}
            className={`w-full flex flex-col items-center justify-center gap-1.5 py-4 px-3 rounded-lg border border-dashed transition-colors text-center cursor-pointer ${
              isDraggingFile
                ? 'border-sky-400 bg-sky-500/10 text-sky-200'
                : 'border-[#2D3B54] bg-[#0D121C] hover:border-sky-500/60 hover:bg-[#131A28] text-slate-300'
            }`}
          >
            <Upload className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-medium text-slate-100">
              Upload PNG Sheet or Sprite
            </span>
            <span className="text-[11px] text-slate-400 truncate max-w-full">
              {source.name}
            </span>
          </button>

          <div className="space-y-1.5 pt-1">
            <div className="text-xs font-medium text-slate-400">Built-in Isometric Samples</div>
            <div className="grid grid-cols-1 gap-1.5">
              {DEMO_PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className={`w-full text-left px-3 py-2 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-500/70 bg-sky-500/10 text-slate-100'
                        : 'border-[#1E2738] bg-[#0D121C] text-slate-300 hover:border-[#2F3D57]'
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-100 truncate">
                      {preset.name}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {preset.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Slicing Mode & Grid Configuration */}
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Grid Slicer</h2>
            {sliceConfig.mode === 'sheet' && (
              <button
                type="button"
                onClick={handleAutoFit}
                className="text-xs text-sky-400 hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                Auto-Fit Cells
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F17] rounded-lg border border-[#1E2738]">
            <button
              type="button"
              onClick={() => onChangeSliceConfig({ ...sliceConfig, mode: 'sheet' })}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sliceConfig.mode === 'sheet'
                  ? 'bg-[#1D2638] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              Sprite Sheet
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSliceConfig({
                  ...sliceConfig,
                  mode: 'single',
                  rows: 1,
                  cols: 1,
                  cellWidth: source.width,
                  cellHeight: source.height,
                })
              }
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sliceConfig.mode === 'single'
                  ? 'bg-[#1D2638] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Single Sprite
            </button>
          </div>

          {sliceConfig.mode === 'sheet' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Columns</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={sliceConfig.cols}
                  onChange={(e) => {
                    const cols = Math.max(1, Math.min(32, Number(e.target.value) || 1));
                    onChangeSliceConfig({ ...sliceConfig, cols });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Rows</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={sliceConfig.rows}
                  onChange={(e) => {
                    const rows = Math.max(1, Math.min(32, Number(e.target.value) || 1));
                    onChangeSliceConfig({ ...sliceConfig, rows });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Cell Width (px)</span>
                <input
                  type="number"
                  min={8}
                  max={512}
                  value={sliceConfig.cellWidth}
                  onChange={(e) =>
                    onChangeSliceConfig({
                      ...sliceConfig,
                      cellWidth: Math.max(8, Math.min(512, Number(e.target.value) || 16)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Cell Height (px)</span>
                <input
                  type="number"
                  min={8}
                  max={512}
                  value={sliceConfig.cellHeight}
                  onChange={(e) =>
                    onChangeSliceConfig({
                      ...sliceConfig,
                      cellHeight: Math.max(8, Math.min(512, Number(e.target.value) || 16)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Padding (px)</span>
                <input
                  type="number"
                  min={0}
                  max={64}
                  value={sliceConfig.padding}
                  onChange={(e) =>
                    onChangeSliceConfig({
                      ...sliceConfig,
                      padding: Math.max(0, Math.min(64, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Offset X / Y</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={256}
                    value={sliceConfig.offsetX}
                    onChange={(e) =>
                      onChangeSliceConfig({
                        ...sliceConfig,
                        offsetX: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                  <input
                    type="number"
                    min={0}
                    max={256}
                    value={sliceConfig.offsetY}
                    onChange={(e) =>
                      onChangeSliceConfig({
                        ...sliceConfig,
                        offsetY: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-md bg-[#0B0F17] border border-[#232F44] text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </label>
            </div>
          ) : (
            <p className="text-xs text-slate-400 leading-relaxed">
              Full irregular sprite loaded as a single{' '}
              <span className="font-mono tabular-nums text-slate-200">
                {source.width}×{source.height}
              </span>{' '}
              tile without grid slicing.
            </p>
          )}
        </div>

        {/* Background Color Removal (Magic Wand / Color Key) */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Background Removal</h2>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sliceConfig.bgRemoveEnabled}
                onChange={(e) =>
                  onChangeSliceConfig({
                    ...sliceConfig,
                    bgRemoveEnabled: e.target.checked,
                  })
                }
                className="rounded border-[#2D3B54] bg-[#0B0F17]"
              />
              <span>Key to Alpha</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F17] rounded-lg border border-[#1E2738]">
            <button
              type="button"
              onClick={() =>
                onChangeSliceConfig({ ...sliceConfig, bgRemovalMode: 'magic_wand' })
              }
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sliceConfig.bgRemovalMode === 'magic_wand'
                  ? 'bg-[#1D2638] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              Magic Wand
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSliceConfig({ ...sliceConfig, bgRemovalMode: 'color_key' })
              }
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sliceConfig.bgRemovalMode === 'color_key'
                  ? 'bg-[#1D2638] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Color Key
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded border border-slate-500 shrink-0"
                style={{ backgroundColor: hexBg }}
              />
              <span className="text-xs font-mono tabular-nums text-slate-300">{hexBg}</span>
            </div>
            <button
              type="button"
              onClick={() => setPickBgActive((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                pickBgActive
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-[#0D121C] text-slate-200 border-[#28354D] hover:border-sky-500/60'
              }`}
            >
              <Pipette className="w-3.5 h-3.5" />
              {pickBgActive ? 'Click Sheet...' : 'Pick Color'}
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Tolerance</span>
              <span className="font-mono tabular-nums text-slate-200">
                {sliceConfig.bgTolerance}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              value={sliceConfig.bgTolerance}
              onChange={(e) =>
                onChangeSliceConfig({
                  ...sliceConfig,
                  bgTolerance: Number(e.target.value),
                })
              }
              className="w-full"
            />
          </div>
        </div>
      </aside>

      {/* Main Sheet Preview Canvas Area */}
      <section className="flex-1 min-w-0 flex flex-col bg-[#0B0F17]">
        {/* Sheet Toolbar */}
        <div className="h-11 shrink-0 px-4 border-b border-[#1E2738] bg-[#0F1420] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs text-slate-400 min-w-0">
            <span className="font-medium text-slate-200 truncate">{source.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {tiles.length} {tiles.length === 1 ? 'tile' : 'sliced cells'}
            </span>
            {selectedTile && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-sky-300 truncate">
                  Selected: {selectedTile.label} ({selectedTile.col}, {selectedTile.row})
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              className="p-1.5 rounded-md text-slate-300 hover:bg-[#1A2233] transition-colors cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-300 w-10 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(8, Number((z + 0.5).toFixed(1))))}
              className="p-1.5 rounded-md text-slate-300 hover:bg-[#1A2233] transition-colors cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            {selectedTile && (
              <button
                type="button"
                onClick={() => onSelectTile(selectedTile.id, true)}
                className="ml-2 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                Mask & Animate Tile
              </button>
            )}
          </div>
        </div>

        {/* Visual Slicer Canvas */}
        <div className="flex-1 overflow-auto flex items-center justify-center p-8">
          <div
            className="relative bg-checkerboard border border-[#2A3750] shadow-lg"
            style={{
              width: Math.round(source.width * zoom),
              height: Math.round(source.height * zoom),
            }}
          >
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              className={`pixelated block w-full h-full ${
                pickBgActive ? 'cursor-crosshair' : 'cursor-pointer'
              }`}
            />

            {/* Crisp Grid Overlay */}
            {sliceConfig.mode === 'sheet' &&
              tiles.map((tile) => {
                const left =
                  (sliceConfig.offsetX +
                    tile.col * (sliceConfig.cellWidth + sliceConfig.padding)) *
                  zoom;
                const top =
                  (sliceConfig.offsetY +
                    tile.row * (sliceConfig.cellHeight + sliceConfig.padding)) *
                  zoom;
                const w = sliceConfig.cellWidth * zoom;
                const h = sliceConfig.cellHeight * zoom;
                const isSelected = tile.id === selectedTileId;

                return (
                  <div
                    key={tile.id}
                    onClick={() => !pickBgActive && onSelectTile(tile.id)}
                    onDoubleClick={() => !pickBgActive && onSelectTile(tile.id, true)}
                    style={{ left, top, width: w, height: h }}
                    className={`absolute pointer-events-auto transition-colors ${
                      isSelected
                        ? 'border-2 border-sky-400 bg-sky-400/10 z-10'
                        : 'border border-sky-200/35 hover:border-sky-300/80'
                    } ${pickBgActive ? 'pointer-events-none' : ''}`}
                  >
                    <span className="absolute top-0.5 left-1 text-[10px] font-mono tabular-nums text-slate-100 drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)] select-none">
                      {tile.col},{tile.row}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      </section>
    </div>
  );
};
