import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CloudRain,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileJson,
  Film,
  Layers,
  Sparkles,
} from 'lucide-react';
import type { SheetSource, SliceConfig, TileAnimationConfig } from '../types/studio';
import {
  buildBatchAtlasCanvas,
  buildGodotImportScriptSnippet,
  buildGodotMetadataJson,
  buildGodotSpriteFramesTres,
  buildGodotTileSetTres,
  buildGodotWeatherLightingShader,
  buildTileHorizontalStripCanvas,
  triggerCanvasPngDownload,
  triggerJsonDownload,
  triggerTextDownload,
  type ExportMapChannel,
} from '../engine/godotExporter';

interface GodotExportViewProps {
  source: SheetSource;
  sliceConfig: SliceConfig;
  tiles: TileAnimationConfig[];
  selectedTile: TileAnimationConfig;
}

type CodeTab = 'spriteframes_tres' | 'tileset_tres' | 'gdshader' | 'json' | 'gdscript';

export const GodotExportView: React.FC<GodotExportViewProps> = ({
  source,
  sliceConfig,
  tiles,
  selectedTile,
}) => {
  const stripPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const atlasPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const [channel, setChannel] = useState<ExportMapChannel>('albedo');
  const [includeNormalInTres, setIncludeNormalInTres] = useState<boolean>(true);
  const [codeTab, setCodeTab] = useState<CodeTab>('tileset_tres');
  const [copied, setCopied] = useState(false);

  const baseName = useMemo(
    () => source.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'isotide_sheet',
    [source.name],
  );

  const safeTileLabel = useMemo(
    () =>
      selectedTile.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || `r${selectedTile.row}_c${selectedTile.col}`,
    [selectedTile.label, selectedTile.row, selectedTile.col],
  );

  const stripBaseFilename = `${baseName}_${safeTileLabel}_strip_${selectedTile.frameCount}f.png`;
  const atlasBaseFilename = `${baseName}_godot4_atlas.png`;

  const stripCanvas = useMemo(
    () => buildTileHorizontalStripCanvas(selectedTile, channel),
    [selectedTile, channel],
  );

  const batchResult = useMemo(
    () => buildBatchAtlasCanvas(tiles, channel),
    [tiles, channel],
  );

  const metadata = useMemo(
    () => buildGodotMetadataJson(source, sliceConfig, tiles),
    [source, sliceConfig, tiles],
  );

  const metadataString = useMemo(() => JSON.stringify(metadata, null, 2), [metadata]);
  const gdscriptSnippet = useMemo(() => buildGodotImportScriptSnippet(baseName), [baseName]);

  const spriteFramesTres = useMemo(
    () => buildGodotSpriteFramesTres(selectedTile, stripBaseFilename, includeNormalInTres),
    [selectedTile, stripBaseFilename, includeNormalInTres],
  );

  const tileSetTres = useMemo(
    () =>
      buildGodotTileSetTres(
        atlasBaseFilename,
        tiles,
        batchResult.cellWidth,
        batchResult.cellHeight,
        includeNormalInTres,
      ),
    [atlasBaseFilename, tiles, batchResult.cellWidth, batchResult.cellHeight, includeNormalInTres],
  );

  const weatherShader = useMemo(
    () => buildGodotWeatherLightingShader(selectedTile),
    [selectedTile],
  );

  useEffect(() => {
    const dest = stripPreviewRef.current;
    if (!dest) return;
    dest.width = stripCanvas.width;
    dest.height = stripCanvas.height;
    const ctx = dest.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, dest.width, dest.height);
    ctx.drawImage(stripCanvas, 0, 0);
  }, [stripCanvas]);

  useEffect(() => {
    const dest = atlasPreviewRef.current;
    if (!dest) return;
    dest.width = batchResult.canvas.width;
    dest.height = batchResult.canvas.height;
    const ctx = dest.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, dest.width, dest.height);
    ctx.drawImage(batchResult.canvas, 0, 0);
  }, [batchResult]);

  const activeCodeText =
    codeTab === 'tileset_tres'
      ? tileSetTres
      : codeTab === 'spriteframes_tres'
        ? spriteFramesTres
        : codeTab === 'gdshader'
          ? weatherShader
          : codeTab === 'json'
            ? metadataString
            : gdscriptSnippet;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeCodeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe; ignore gracefully
    }
  };

  const handleDownloadActiveResource = () => {
    if (codeTab === 'tileset_tres') {
      triggerTextDownload(tileSetTres, `${baseName}_tileset.tres`);
    } else if (codeTab === 'spriteframes_tres') {
      triggerTextDownload(spriteFramesTres, `${baseName}_${safeTileLabel}_frames.tres`);
    } else if (codeTab === 'gdshader') {
      triggerTextDownload(weatherShader, `${baseName}_world_fx.gdshader`);
    } else if (codeTab === 'json') {
      triggerJsonDownload(metadata, `${baseName}_godot4.json`);
    } else {
      triggerTextDownload(gdscriptSnippet, `${baseName}_import.gd`);
    }
  };

  const handleDownloadStripChannel = (ch: ExportMapChannel) => {
    const c = ch === channel ? stripCanvas : buildTileHorizontalStripCanvas(selectedTile, ch);
    const suffix = ch === 'albedo' ? '' : `_${ch}`;
    triggerCanvasPngDownload(
      c,
      `${baseName}_${safeTileLabel}_strip_${selectedTile.frameCount}f${suffix}.png`,
    );
  };

  const handleDownloadAtlasChannel = (ch: ExportMapChannel) => {
    const c = ch === channel ? batchResult.canvas : buildBatchAtlasCanvas(tiles, ch).canvas;
    const suffix = ch === 'albedo' ? '' : `_${ch}`;
    triggerCanvasPngDownload(c, `${baseName}_godot4_atlas${suffix}.png`);
  };

  const handleDownloadCompleteGodotBundle = () => {
    handleDownloadAtlasChannel('albedo');
    setTimeout(() => handleDownloadAtlasChannel('normal'), 160);
    setTimeout(() => handleDownloadAtlasChannel('specular'), 320);
    setTimeout(() => handleDownloadAtlasChannel('emission'), 480);
    setTimeout(() => triggerTextDownload(tileSetTres, `${baseName}_tileset.tres`), 640);
    setTimeout(() => triggerTextDownload(weatherShader, `${baseName}_world_fx.gdshader`), 800);
    setTimeout(() => triggerJsonDownload(metadata, `${baseName}_godot4.json`), 960);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0F17]">
      <div className="max-w-[1380px] mx-auto px-6 py-6 space-y-6">
        {/* Export Header Summary */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#1E2738]">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold text-slate-100">
              Godot 4 Baked Sprite Sheet & Resource Exporter
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>Lossless nearest-neighbor PNG</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {batchResult.includedTiles.length} tile
                {batchResult.includedTiles.length === 1 ? '' : 's'} queued
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Atlas {batchResult.canvas.width} × {batchResult.canvas.height} px
              </span>
              <span aria-hidden="true">·</span>
              <span>Albedo + Normal + Specular + Emission + .tres ready</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Map Channel Preview Switcher */}
            <div className="flex items-center p-0.5 rounded-md bg-[#111621] border border-[#1E2738]">
              {(['albedo', 'normal', 'specular', 'emission'] as ExportMapChannel[]).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap capitalize ${
                    channel === ch
                      ? 'bg-[#1D2638] text-sky-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ch === 'albedo'
                    ? 'Albedo'
                    : ch === 'normal'
                      ? 'Normal'
                      : ch === 'specular'
                        ? 'Specular'
                        : 'Emission'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownloadCompleteGodotBundle}
              className="flex items-center gap-2 px-4 py-2 rounded-md bg-sky-500 text-slate-950 font-semibold text-xs hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export Full Godot 4 Bundle
            </button>
          </div>
        </div>

        {/* Two-column export layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Visual PNG Baked Previews */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Per-Tile Horizontal Strip Export */}
            <section className="rounded-lg border border-[#1E2738] bg-[#111621] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#1E2738] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-sky-400" />
                    <h2 className="text-sm font-semibold text-slate-100">
                      Per-Tile Horizontal Strip ({channel})
                    </h2>
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    {selectedTile.label} ({selectedTile.col},{selectedTile.row}) ·{' '}
                    {stripCanvas.width} × {stripCanvas.height} px · {selectedTile.frameCount} columns ·{' '}
                    {selectedTile.fps} FPS
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownloadStripChannel('albedo')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-sky-500/60 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    Albedo
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadStripChannel('normal')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-indigo-400/50 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    _normal
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadStripChannel('specular')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    _specular
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadStripChannel('emission')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    _emission
                  </button>
                </div>
              </div>

              <div className="p-4 overflow-x-auto bg-[#0D121C]">
                <div
                  className={`inline-block border border-[#26334B] ${
                    channel === 'emission' || channel === 'specular' ? 'bg-black' : 'bg-checkerboard'
                  }`}
                >
                  <canvas
                    ref={stripPreviewRef}
                    className="pixelated block"
                    style={{
                      width: `${Math.min(stripCanvas.width * 2, 1024)}px`,
                      height: 'auto',
                    }}
                  />
                </div>
              </div>
            </section>

            {/* 2. Batch Packed Atlas Export */}
            <section className="rounded-lg border border-[#1E2738] bg-[#111621] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#1E2738] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-sky-400" />
                    <h2 className="text-sm font-semibold text-slate-100">
                      Batch Packed Atlas ({channel})
                    </h2>
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    {batchResult.canvas.width} × {batchResult.canvas.height} px ·{' '}
                    {batchResult.includedTiles.length} rows × up to {batchResult.maxFrames} frames
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownloadAtlasChannel('albedo')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-sky-500/60 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    Atlas PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadAtlasChannel('normal')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-indigo-400/50 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    _normal
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadAtlasChannel('specular')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    _specular
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadAtlasChannel('emission')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    _emission
                  </button>
                </div>
              </div>

              <div className="p-4 overflow-auto max-h-[420px] bg-[#0D121C]">
                <div
                  className={`inline-block border border-[#26334B] ${
                    channel === 'emission' || channel === 'specular' ? 'bg-black' : 'bg-checkerboard'
                  }`}
                >
                  <canvas
                    ref={atlasPreviewRef}
                    className="pixelated block"
                    style={{
                      width: `${Math.min(batchResult.canvas.width * 1.5, 960)}px`,
                      height: 'auto',
                    }}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right 5 cols: Native Godot 4 .tres Resources, JSON Sidecar & EditorScript */}
          <div className="lg:col-span-5 rounded-lg border border-[#1E2738] bg-[#111621] overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-[#1E2738] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#0B0F17] border border-[#1E2738] flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCodeTab('tileset_tres')}
                    className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      codeTab === 'tileset_tres'
                        ? 'bg-[#1D2638] text-sky-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FileCode2 className="w-3 h-3" />
                    TileSet .tres
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeTab('spriteframes_tres')}
                    className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      codeTab === 'spriteframes_tres'
                        ? 'bg-[#1D2638] text-sky-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    SpriteFrames .tres
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeTab('gdshader')}
                    className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      codeTab === 'gdshader'
                        ? 'bg-[#1D2638] text-cyan-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <CloudRain className="w-3 h-3" />
                    Weather .gdshader
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeTab('json')}
                    className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      codeTab === 'json'
                        ? 'bg-[#1D2638] text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FileJson className="w-3 h-3" />
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeTab('gdscript')}
                    className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      codeTab === 'gdscript'
                        ? 'bg-[#1D2638] text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Code2 className="w-3 h-3" />
                    GDScript
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {(codeTab === 'tileset_tres' || codeTab === 'spriteframes_tres') ? (
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeNormalInTres}
                      onChange={(e) => setIncludeNormalInTres(e.target.checked)}
                    />
                    <span>Pair CanvasTexture Normal + Specular Maps</span>
                  </label>
                ) : (
                  <span className="text-xs text-slate-400">
                    {codeTab === 'gdshader'
                      ? 'Runtime Day/Night, Wetness, Snow & Weather Shader'
                      : codeTab === 'json'
                        ? 'Sidecar metadata for Godot 4 import tools'
                        : 'Godot 4 EditorScript auto-configurator'}
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#27354E] bg-[#0D121C] text-xs text-slate-200 hover:border-sky-500/60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadActiveResource}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-sky-500/60 bg-sky-500/15 text-xs font-medium text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {codeTab === 'tileset_tres' || codeTab === 'spriteframes_tres'
                      ? '.tres'
                      : codeTab === 'gdshader'
                        ? '.gdshader'
                        : codeTab === 'json'
                          ? '.json'
                          : '.gd'}
                  </button>
                </div>
              </div>
            </div>

            <pre className="p-4 text-[11px] leading-relaxed font-mono text-slate-300 bg-[#0B0F17] overflow-auto max-h-[590px]">
              {activeCodeText}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
