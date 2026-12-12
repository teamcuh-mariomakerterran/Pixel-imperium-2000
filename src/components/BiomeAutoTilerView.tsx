import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  FileCode2,
  Grid2x2,
  Layers,
  Map as MapIcon,
  Paintbrush,
  RefreshCw,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BiomeTransitionStyle } from '../types/studio';
import {
  BUILTIN_BIOME_SHEETS,
  loadBiomeSheet,
  QUICK_BIOME_PAIRINGS,
  type BiomeSheetDefinition,
  type LoadedBiomeSheet,
  type QuickBiomePairing,
} from '../engine/biomeLibrary';
import {
  generateIsometricAutoTileSet,
  getCornerBitmaskForCell,
  type GeneratedAutoTileSet,
} from '../engine/biomeAutoTiler';
import {
  buildGodotAutoTileTerrainTres,
  triggerCanvasPngDownload,
  triggerTextDownload,
} from '../engine/godotExporter';

export interface SendAutoTilePayload {
  biomeA: BiomeSheetDefinition;
  biomeB: BiomeSheetDefinition;
  tileAIndex: number;
  tileBIndex: number;
  style: BiomeTransitionStyle;
  generated: GeneratedAutoTileSet;
}

interface BiomeAutoTilerViewProps {
  onSendToAnimator: (payload: SendAutoTilePayload) => void;
}

const GRID_N = 6; // 6x6 isometric tiles -> 7x7 corner vertices

const TRANSITION_STYLES: Array<{
  id: BiomeTransitionStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'canopy_feather',
    label: 'Canopy Feather',
    desc: 'Tall trees & foliage overhang with 1px contact shadow',
  },
  {
    id: 'shoreline_foam',
    label: 'Shoreline & Foam',
    desc: 'Darkened earth lip + crisp dithered water froth',
  },
  {
    id: 'organic_dither',
    label: 'Organic Dither',
    desc: 'Pixel-art Bayer dithered ground blend (grass, sand, plague)',
  },
  {
    id: 'cliff_waterfall',
    label: 'Cliff & Waterfall',
    desc: 'Rocky rim overhang + plunge-pool waterfall mist',
  },
  {
    id: 'cracked_curb',
    label: 'Cracked Curb',
    desc: 'Broken asphalt / concrete edge with cast drop shadow',
  },
];

function computeAutoAlignOffsetY(def: BiomeSheetDefinition, targetSize: 64 | 128): number {
  const refCenterY = targetSize * (56 / 128);
  const scale = targetSize / Math.max(1, def.cellHeight);
  const nativeCenterY = ((def.diamondTopY + def.diamondBottomY) * 0.5) * scale;
  return Math.max(-32, Math.min(32, Math.round(refCenterY - nativeCenterY)));
}

function buildMapPreset(preset: 'island' | 'coast' | 'river' | 'all_a' | 'all_b'): boolean[][] {
  const size = GRID_N + 1;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (preset === 'all_a') {
        grid[r][c] = true;
      } else if (preset === 'all_b') {
        grid[r][c] = false;
      } else if (preset === 'island') {
        const dr = r - 3;
        const dc = c - 3;
        grid[r][c] = dr * dr + dc * dc <= 4.2;
      } else if (preset === 'coast') {
        grid[r][c] = r + c <= 5 || (r === 2 && c === 4);
      } else if (preset === 'river') {
        const diag = Math.abs(r - c);
        grid[r][c] = diag >= 2;
      }
    }
  }
  return grid;
}

function imageDataToOffscreenCanvas(img: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(img, 0, 0);
  }
  return canvas;
}

/** Small crisp thumbnail canvas for selecting individual tile variants inside a biome sheet */
function MiniTileThumb({
  imageData,
  selected,
  label,
  onClick,
}: {
  imageData: ImageData;
  selected: boolean;
  label: string;
  onClick: () => void;
}) {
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
      title={label}
      className={`group relative w-11 h-11 shrink-0 rounded border flex items-center justify-center bg-[#0B0F17] transition-colors cursor-pointer ${
        selected
          ? 'border-sky-400 ring-1 ring-sky-400/50 bg-[#132033]'
          : 'border-[#1E2738] hover:border-slate-500'
      }`}
    >
      <canvas
        ref={ref}
        className="w-9 h-9 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    </button>
  );
}

/** Single tile preview card inside the 4×4 generated Wang sheet */
function WangTileCell({
  imageData,
  cornerMask,
  label,
  selected,
  onClick,
}: {
  imageData: ImageData;
  cornerMask: number;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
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

  const bits = cornerMask.toString(2).padStart(4, '0');

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center p-1.5 rounded border transition-colors cursor-pointer bg-[#0B0F17] ${
        selected
          ? 'border-sky-400 bg-[#111D2E]'
          : 'border-[#1E2738] hover:border-slate-600'
      }`}
    >
      <div className="w-full aspect-square flex items-center justify-center">
        <canvas
          ref={ref}
          className="w-full h-full object-contain"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
      <div className="w-full mt-1 flex items-center justify-between gap-1 text-[10px] leading-none">
        <span className="text-slate-300 truncate">{label}</span>
        <span className="font-mono text-slate-500 shrink-0">{bits}</span>
      </div>
    </button>
  );
}

export function BiomeAutoTilerView({ onSendToAnimator }: BiomeAutoTilerViewProps) {
  const [customBiomes, setCustomBiomes] = useState<BiomeSheetDefinition[]>([]);
  const [loadedSheets, setLoadedSheets] = useState<Record<string, LoadedBiomeSheet>>({});
  const [loadingError, setLoadingError] = useState<string | null>(null);

  const allBiomes = useMemo(
    () => [...BUILTIN_BIOME_SHEETS, ...customBiomes],
    [customBiomes],
  );

  // Active pairing & generator controls (default: Forest -> Grasslands)
  const [activePairingId, setActivePairingId] = useState<string>('forest_grass');
  const [biomeAId, setBiomeAId] = useState<string>('dense_forest');
  const [tileAIdx, setTileAIdx] = useState<number>(2);
  const [biomeBId, setBiomeBId] = useState<string>('grasslands');
  const [tileBIdx, setTileBIdx] = useState<number>(0);

  const [style, setStyle] = useState<BiomeTransitionStyle>('canopy_feather');
  const [targetSize, setTargetSize] = useState<64 | 128>(128);
  const [seamWidth, setSeamWidth] = useState<number>(18);
  const [noiseRoughness, setNoiseRoughness] = useState<number>(68);
  const [seed, setSeed] = useState<number>(17);
  const [offsetAY, setOffsetAY] = useState<number>(0);
  const [offsetBY, setOffsetBY] = useState<number>(0);

  // Workspace view & interactive map state
  const [viewMode, setViewMode] = useState<'split' | 'map' | 'sheet'>('split');
  const [mapZoom, setMapZoom] = useState<number>(1);
  const [showVertices, setShowVertices] = useState<boolean>(true);
  const [vertices, setVertices] = useState<boolean[][]>(() => buildMapPreset('island'));
  const [hoverVertex, setHoverVertex] = useState<{ vr: number; vc: number } | null>(null);
  const [selectedMask, setSelectedMask] = useState<number>(3);
  const [paintMode, setPaintMode] = useState<'A' | 'B'>('A');
  const [exportToast, setExportToast] = useState<string | null>(null);

  const isPaintingRef = useRef<false | 'A' | 'B'>(false);
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inspectCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputARef = useRef<HTMLInputElement | null>(null);
  const uploadInputBRef = useRef<HTMLInputElement | null>(null);

  const biomeA = useMemo(
    () => allBiomes.find((b) => b.id === biomeAId) ?? BUILTIN_BIOME_SHEETS[0],
    [allBiomes, biomeAId],
  );
  const biomeB = useMemo(
    () => allBiomes.find((b) => b.id === biomeBId) ?? BUILTIN_BIOME_SHEETS[1],
    [allBiomes, biomeBId],
  );

  // Preload all built-in biome sheets once so switching pairings is instantaneous
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      BUILTIN_BIOME_SHEETS.map((def) =>
        loadBiomeSheet(def).then((loaded) => [def.id, loaded] as const),
      ),
    )
      .then((entries) => {
        if (cancelled) return;
        setLoadedSheets((prev) => {
          const next = { ...prev };
          for (const [id, sheet] of entries) {
            next[id] = sheet;
          }
          return next;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadingError(err instanceof Error ? err.message : 'Failed to load biome sheets');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sheetA = loadedSheets[biomeA.id];
  const sheetB = loadedSheets[biomeB.id];

  const tileAData = sheetA?.cells[Math.min(tileAIdx, Math.max(0, (sheetA?.cells.length ?? 1) - 1))];
  const tileBData = sheetB?.cells[Math.min(tileBIdx, Math.max(0, (sheetB?.cells.length ?? 1) - 1))];

  const diamondCenterY = useMemo(() => Math.round(targetSize * (56 / 128)), [targetSize]);

  // Generate all 16 seamless transition tiles whenever inputs change
  const generated = useMemo<GeneratedAutoTileSet | null>(() => {
    if (!tileAData || !tileBData) return null;
    return generateIsometricAutoTileSet(tileAData, tileBData, {
      style,
      targetSize,
      seamWidth,
      noiseRoughness,
      seed,
      offsetAY,
      offsetBY,
      biomeAHasOverhang: biomeA.isFoliage || biomeA.isElevated,
      biomeBIsWater: biomeB.isWater,
      diamondCenterY,
    });
  }, [
    tileAData,
    tileBData,
    style,
    targetSize,
    seamWidth,
    noiseRoughness,
    seed,
    offsetAY,
    offsetBY,
    biomeA.isFoliage,
    biomeA.isElevated,
    biomeB.isWater,
    diamondCenterY,
  ]);

  // Cache 16 offscreen HTMLCanvasElements for fast real-time isometric map painting
  const tileCanvases = useMemo(() => {
    if (!generated) return [];
    return generated.tiles.map((t) => imageDataToOffscreenCanvas(t.imageData));
  }, [generated]);

  // Show toast helper
  const flashToast = useCallback((msg: string) => {
    setExportToast(msg);
    window.setTimeout(() => {
      setExportToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  // Apply one of the quick biome pairings
  const handleSelectPairing = useCallback(
    (pairing: QuickBiomePairing) => {
      const defA = BUILTIN_BIOME_SHEETS.find((b) => b.id === pairing.biomeAId);
      const defB = BUILTIN_BIOME_SHEETS.find((b) => b.id === pairing.biomeBId);
      setActivePairingId(pairing.id);
      setBiomeAId(pairing.biomeAId);
      setTileAIdx(pairing.tileAIdx);
      setBiomeBId(pairing.biomeBId);
      setTileBIdx(pairing.tileBIdx);
      setStyle(pairing.style);
      setSeamWidth(pairing.seamWidth);
      setNoiseRoughness(pairing.noiseRoughness);
      if (defA) setOffsetAY(computeAutoAlignOffsetY(defA, targetSize));
      if (defB) setOffsetBY(computeAutoAlignOffsetY(defB, targetSize));
    },
    [targetSize],
  );

  // Swap Biome A and Biome B
  const handleSwapBiomes = useCallback(() => {
    setActivePairingId('');
    setBiomeAId(biomeBId);
    setBiomeBId(biomeAId);
    setTileAIdx(tileBIdx);
    setTileBIdx(tileAIdx);
    setOffsetAY(offsetBY);
    setOffsetBY(offsetAY);
  }, [biomeAId, biomeBId, tileAIdx, tileBIdx, offsetAY, offsetBY]);

  const handleSelectBiomeA = useCallback(
    (id: string) => {
      setActivePairingId('');
      setBiomeAId(id);
      const def = allBiomes.find((b) => b.id === id);
      if (def) {
        setTileAIdx(def.defaultTileIndex);
        setOffsetAY(computeAutoAlignOffsetY(def, targetSize));
        if (def.isFoliage) setStyle('canopy_feather');
        else if (def.isElevated) setStyle('cliff_waterfall');
        else if (def.isUrban) setStyle('cracked_curb');
      }
    },
    [allBiomes, targetSize],
  );

  const handleSelectBiomeB = useCallback(
    (id: string) => {
      setActivePairingId('');
      setBiomeBId(id);
      const def = allBiomes.find((b) => b.id === id);
      if (def) {
        setTileBIdx(def.defaultTileIndex);
        setOffsetBY(computeAutoAlignOffsetY(def, targetSize));
        if (def.isWater && !biomeA.isElevated) {
          setStyle('shoreline_foam');
        }
      }
    },
    [allBiomes, biomeA.isElevated, targetSize],
  );

  const handleChangeTargetSize = useCallback(
    (nextSize: 64 | 128) => {
      setTargetSize(nextSize);
      setOffsetAY(computeAutoAlignOffsetY(biomeA, nextSize));
      setOffsetBY(computeAutoAlignOffsetY(biomeB, nextSize));
    },
    [biomeA, biomeB],
  );

  // Upload a custom PNG tile or sprite sheet for Biome A or Biome B
  const handleUploadCustomBiome = useCallback(
    (slot: 'A' | 'B', file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth;
          const h = img.naturalHeight;
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);

          // Auto-detect square grid or single tile (supports 1px padding sheets like 515x257 too)
          let cellW = w;
          let cellH = h;
          let cols = 1;
          let rows = 1;
          let padding = 0;

          if (w === 515 && (h === 257 || h === 386 || h === 515)) {
            cellW = 128;
            cellH = 128;
            padding = 1;
            cols = 4;
            rows = Math.round((h + 1) / 129);
          } else if (w === 259 && h === 259) {
            cellW = 64;
            cellH = 64;
            padding = 1;
            cols = 4;
            rows = 4;
          } else if (w >= 128 && h >= 128 && w % 128 === 0 && h % 128 === 0) {
            cellW = 128;
            cellH = 128;
            cols = w / 128;
            rows = h / 128;
          } else if (w >= 64 && h >= 64 && w % 64 === 0 && h % 64 === 0) {
            cellW = 64;
            cellH = 64;
            cols = w / 64;
            rows = h / 64;
          }

          const cells: ImageData[] = [];
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const sx = c * (cellW + padding);
              const sy = r * (cellH + padding);
              if (sx + cellW > w || sy + cellH > h) continue;
              const cell = ctx.getImageData(sx, sy, cellW, cellH);
              // Keep non-empty cells only
              let hasOpaque = false;
              for (let i = 3; i < cell.data.length; i += 4) {
                if (cell.data[i] >= 128) {
                  hasOpaque = true;
                  break;
                }
              }
              if (hasOpaque || cells.length === 0) {
                cells.push(cell);
              }
            }
          }

          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 24);
          const customId = `custom_${Date.now()}`;
          const newDef: BiomeSheetDefinition = {
            id: customId,
            name: cleanName || 'Custom Biome',
            shortName: (cleanName || 'Custom').slice(0, 12),
            url: '',
            cols,
            rows,
            cellWidth: cellW,
            cellHeight: cellH,
            padding,
            tileCount: cells.length,
            defaultTileIndex: 0,
            diamondTopY: Math.round(cellH * (24 / 128)),
            diamondBottomY: Math.round(cellH * (88 / 128)),
            isWater: /water|ocean|river|lake|sea/i.test(file.name),
            isFoliage: /forest|tree|jungle|woods/i.test(file.name),
            isElevated: /cliff|mountain|waterfall|rock/i.test(file.name),
            isUrban: /asphalt|road|concrete|city|brick/i.test(file.name),
            isToxic: /plague|toxic|acid|swamp/i.test(file.name),
            defaultMaterial: /water|ocean|river|lake|sea/i.test(file.name) ? 1 : 0,
            tileLabels: cells.map((_, i) => `Tile ${i + 1}`),
          };

          setCustomBiomes((prev) => [...prev, newDef]);
          setLoadedSheets((prev) => ({ ...prev, [customId]: { def: newDef, cells } }));
          setActivePairingId('');
          if (slot === 'A') {
            setBiomeAId(customId);
            setTileAIdx(0);
            setOffsetAY(computeAutoAlignOffsetY(newDef, targetSize));
          } else {
            setBiomeBId(customId);
            setTileBIdx(0);
            setOffsetBY(computeAutoAlignOffsetY(newDef, targetSize));
          }
          flashToast(`Loaded ${cells.length} custom tile${cells.length > 1 ? 's' : ''} into Biome ${slot}`);
        };
        if (typeof reader.result === 'string') {
          img.src = reader.result;
        }
      };
      reader.readAsDataURL(file);
    },
    [targetSize, flashToast],
  );

  // Isometric Map Canvas layout dimensions (logical pixel coordinates before CSS zoom)
  const mapMetrics = useMemo(() => {
    const stepX = targetSize / 2;
    const stepY = targetSize / 4;
    const topPad = Math.round(targetSize * 0.25);
    const width = GRID_N * targetSize + targetSize;
    const height = GRID_N * (targetSize / 2) + targetSize + topPad;
    const originX = width / 2;
    const diamondTopY = diamondCenterY - targetSize / 4;
    return { stepX, stepY, topPad, width, height, originX, diamondTopY };
  }, [targetSize, diamondCenterY]);

  // Draw the live 6×6 isometric auto-tile map
  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas || tileCanvases.length !== 16) return;

    canvas.width = mapMetrics.width;
    canvas.height = mapMetrics.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle radial ground backdrop
    ctx.fillStyle = '#090D14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Painter's order: increasing (r + c) back-to-front
    for (let sum = 0; sum <= (GRID_N - 1) * 2; sum++) {
      for (let r = 0; r < GRID_N; r++) {
        const c = sum - r;
        if (c < 0 || c >= GRID_N) continue;
        const mask = getCornerBitmaskForCell(vertices, r, c);
        const px = Math.round(mapMetrics.originX + (c - r) * mapMetrics.stepX - targetSize / 2);
        const py = Math.round(mapMetrics.topPad + (c + r) * mapMetrics.stepY);
        ctx.drawImage(tileCanvases[mask], px, py);
      }
    }

    // Optional terrain vertex dots & hover reticle
    if (showVertices || hoverVertex) {
      for (let vr = 0; vr <= GRID_N; vr++) {
        for (let vc = 0; vc <= GRID_N; vc++) {
          const isHover = hoverVertex?.vr === vr && hoverVertex?.vc === vc;
          if (!showVertices && !isHover) continue;
          const vx = Math.round(mapMetrics.originX + (vc - vr) * mapMetrics.stepX);
          const vy = Math.round(
            mapMetrics.topPad + (vc + vr) * mapMetrics.stepY + mapMetrics.diamondTopY,
          );
          const isA = vertices[vr][vc];

          if (isHover) {
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(vx, vy, Math.max(7, targetSize * 0.08), 0, Math.PI * 2);
            ctx.stroke();
          }

          const rPx = isHover ? 4.5 : 3;
          ctx.fillStyle = isA ? '#34D399' : '#38BDF8';
          ctx.strokeStyle = '#090D14';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(vx, vy, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
  }, [tileCanvases, vertices, mapMetrics, targetSize, showVertices, hoverVertex]);

  // Draw enlarged selected Wang tile in Inspector preview
  useEffect(() => {
    const c = inspectCanvasRef.current;
    if (!c || !generated) return;
    const tile = generated.tiles[selectedMask];
    if (!tile) return;
    c.width = tile.imageData.width;
    c.height = tile.imageData.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.putImageData(tile.imageData, 0, 0);
  }, [generated, selectedMask]);

  // Map pointer -> nearest isometric corner vertex
  const getVertexFromPointer = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>): { vr: number; vc: number } | null => {
      const canvas = mapCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const lx = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const ly = ((e.clientY - rect.top) / rect.height) * canvas.height;

      let best: { vr: number; vc: number } | null = null;
      let bestDist = Infinity;
      const maxDist = targetSize * 0.45;

      for (let vr = 0; vr <= GRID_N; vr++) {
        for (let vc = 0; vc <= GRID_N; vc++) {
          const vx = mapMetrics.originX + (vc - vr) * mapMetrics.stepX;
          const vy = mapMetrics.topPad + (vc + vr) * mapMetrics.stepY + mapMetrics.diamondTopY;
          const d = Math.hypot(lx - vx, ly - vy);
          if (d < bestDist && d <= maxDist) {
            bestDist = d;
            best = { vr, vc };
          }
        }
      }
      return best;
    },
    [mapMetrics, targetSize],
  );

  const applyVertexPaint = useCallback((vr: number, vc: number, targetBiome: 'A' | 'B') => {
    const nextVal = targetBiome === 'A';
    setVertices((prev) => {
      if (prev[vr]?.[vc] === nextVal) return prev;
      const clone = prev.map((row) => [...row]);
      clone[vr][vc] = nextVal;
      return clone;
    });
  }, []);

  const handleMapMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const v = getVertexFromPointer(e);
    const mode: 'A' | 'B' = e.button === 2 ? 'B' : paintMode;
    isPaintingRef.current = mode;
    if (v) {
      applyVertexPaint(v.vr, v.vc, mode);
    }
  };

  const handleMapMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const v = getVertexFromPointer(e);
    setHoverVertex(v);
    if (isPaintingRef.current && v) {
      applyVertexPaint(v.vr, v.vc, isPaintingRef.current);
    }
  };

  const handleMapMouseUp = () => {
    isPaintingRef.current = false;
  };

  // Export handlers
  const baseFilename = useMemo(() => {
    const aSlug = biomeA.shortName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const bSlug = biomeB.shortName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    return `${aSlug}_to_${bSlug}_16tile`;
  }, [biomeA.shortName, biomeB.shortName]);

  const handleDownloadSheetPng = () => {
    if (!generated) return;
    const canvas = imageDataToOffscreenCanvas(generated.sheetImageData);
    triggerCanvasPngDownload(canvas, `${baseFilename}.png`);
    flashToast(`Downloaded ${baseFilename}.png (${generated.width}×${generated.height})`);
  };

  const handleDownloadGodotTres = () => {
    if (!generated) return;
    const tres = buildGodotAutoTileTerrainTres(
      `${baseFilename}.png`,
      biomeA.shortName,
      biomeB.shortName,
      generated.cellSize,
    );
    triggerTextDownload(tres, `${baseFilename}.tres`);
    flashToast(`Downloaded Godot 4 Match-Corners TileSet (${baseFilename}.tres)`);
  };

  const handleSendToAnimator = () => {
    if (!generated) return;
    onSendToAnimator({
      biomeA,
      biomeB,
      tileAIndex: tileAIdx,
      tileBIndex: tileBIdx,
      style,
      generated,
    });
  };

  const selectedTileObj = generated?.tiles[selectedMask];

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* Left Biome & Transition Inspector */}
      <aside className="w-[340px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        {/* Quick Pairings */}
        <div className="p-4 border-b border-[#1E2738]">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Biome Pairings
            </span>
            <span className="text-[10px] font-mono text-sky-400">7 Biomes Loaded</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_BIOME_PAIRINGS.map((p) => {
              const active = activePairingId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPairing(p)}
                  className={`px-2.5 py-1.5 rounded text-left text-[11px] font-medium border transition-colors cursor-pointer truncate ${
                    active
                      ? 'border-sky-500/80 bg-sky-500/15 text-sky-200'
                      : 'border-[#1E2738] bg-[#0B0F17] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Biome A & B Pickers */}
        <div className="p-4 border-b border-[#1E2738] space-y-4">
          {/* Biome A */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Biome A (Primary / Upper)
              </label>
              <button
                type="button"
                onClick={() => uploadInputARef.current?.click()}
                className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-sky-300 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Custom PNG
              </button>
              <input
                ref={uploadInputARef}
                type="file"
                accept="image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadCustomBiome('A', f);
                  e.target.value = '';
                }}
              />
            </div>
            <select
              value={biomeA.id}
              onChange={(e) => handleSelectBiomeA(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-[#0B0F17] border border-[#1E2738] text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            >
              {allBiomes.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.tileCount} tiles)
                </option>
              ))}
            </select>

            {sheetA && sheetA.cells.length > 0 && (
              <div className="mt-2">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                  <span>Variant: {biomeA.tileLabels[tileAIdx] ?? `Tile ${tileAIdx + 1}`}</span>
                  <span className="font-mono text-slate-500">
                    #{tileAIdx + 1}/{sheetA.cells.length}
                  </span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {sheetA.cells.map((cell, idx) => (
                    <MiniTileThumb
                      key={idx}
                      imageData={cell}
                      selected={idx === tileAIdx}
                      label={biomeA.tileLabels[idx] ?? `Tile ${idx + 1}`}
                      onClick={() => {
                        setActivePairingId('');
                        setTileAIdx(idx);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Swap A <-> B Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={handleSwapBiomes}
              className="flex items-center gap-1.5 px-3 py-1 rounded border border-[#1E2738] bg-[#0B0F17] hover:border-sky-500/60 text-[11px] text-slate-300 hover:text-sky-300 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Swap Primary A ↔ Base B
            </button>
          </div>

          {/* Biome B */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                Biome B (Base / Surrounding)
              </label>
              <button
                type="button"
                onClick={() => uploadInputBRef.current?.click()}
                className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-sky-300 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Custom PNG
              </button>
              <input
                ref={uploadInputBRef}
                type="file"
                accept="image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadCustomBiome('B', f);
                  e.target.value = '';
                }}
              />
            </div>
            <select
              value={biomeB.id}
              onChange={(e) => handleSelectBiomeB(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-[#0B0F17] border border-[#1E2738] text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            >
              {allBiomes.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.tileCount} tiles)
                </option>
              ))}
            </select>

            {sheetB && sheetB.cells.length > 0 && (
              <div className="mt-2">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                  <span>Variant: {biomeB.tileLabels[tileBIdx] ?? `Tile ${tileBIdx + 1}`}</span>
                  <span className="font-mono text-slate-500">
                    #{tileBIdx + 1}/{sheetB.cells.length}
                  </span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {sheetB.cells.map((cell, idx) => (
                    <MiniTileThumb
                      key={idx}
                      imageData={cell}
                      selected={idx === tileBIdx}
                      label={biomeB.tileLabels[idx] ?? `Tile ${idx + 1}`}
                      onClick={() => {
                        setActivePairingId('');
                        setTileBIdx(idx);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Transition Style */}
        <div className="p-4 border-b border-[#1E2738]">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Seam & Transition Style
          </span>
          <div className="space-y-1.5">
            {TRANSITION_STYLES.map((st) => {
              const active = style === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStyle(st.id)}
                  className={`w-full px-2.5 py-2 rounded text-left border transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500/80 bg-sky-500/15'
                      : 'border-[#1E2738] bg-[#0B0F17] hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-medium text-slate-100">{st.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{st.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tuning Sliders */}
        <div className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Output Cell Size
            </span>
            <div className="flex border border-[#1E2738] rounded overflow-hidden">
              {([64, 128] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => handleChangeTargetSize(sz)}
                  className={`px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                    targetSize === sz
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Seam Blend Width</span>
              <span className="font-mono text-sky-400">{seamWidth}%</span>
            </div>
            <input
              type="range"
              min={4}
              max={40}
              value={seamWidth}
              onChange={(e) => setSeamWidth(Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Organic Roughness</span>
              <span className="font-mono text-sky-400">{noiseRoughness}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={noiseRoughness}
              onChange={(e) => setNoiseRoughness(Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Pattern Seed</span>
              <span className="font-mono text-sky-400">#{seed}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={1}
                max={99}
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
                className="flex-1 accent-sky-400"
              />
              <button
                type="button"
                onClick={() => setSeed((s) => ((s * 17 + 13) % 99) + 1)}
                title="Randomize seam pattern"
                className="p-1.5 rounded border border-[#1E2738] bg-[#0B0F17] text-slate-300 hover:text-sky-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Vertical Alignment */}
          <div className="pt-2 border-t border-[#1E2738] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Isometric Rim Alignment
              </span>
              <button
                type="button"
                onClick={() => {
                  setOffsetAY(computeAutoAlignOffsetY(biomeA, targetSize));
                  setOffsetBY(computeAutoAlignOffsetY(biomeB, targetSize));
                }}
                className="text-[10px] text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Auto-Align
              </button>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-0.5">
                <span className="text-emerald-400">Biome A Vertical Shift</span>
                <span className="font-mono text-slate-300">
                  {offsetAY >= 0 ? `+${offsetAY}` : offsetAY}px
                </span>
              </div>
              <input
                type="range"
                min={-32}
                max={32}
                value={offsetAY}
                onChange={(e) => setOffsetAY(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-0.5">
                <span className="text-sky-400">Biome B Vertical Shift</span>
                <span className="font-mono text-slate-300">
                  {offsetBY >= 0 ? `+${offsetBY}` : offsetBY}px
                </span>
              </div>
              <input
                type="range"
                min={-32}
                max={32}
                value={offsetBY}
                onChange={(e) => setOffsetBY(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>
          </div>
        </div>
      </aside>

      {/* Main Auto-Tiler Canvas & 16-Tile Wang Sheet Workspace */}
      <section className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top Action Bar */}
        <div className="h-12 shrink-0 px-4 border-b border-[#1E2738] bg-[#0F1420] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* View Mode Switcher */}
            <div className="flex border border-[#1E2738] rounded overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`px-2.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'split'
                    ? 'bg-[#1E2738] text-slate-100 font-medium'
                    : 'bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Split View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-2.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'map'
                    ? 'bg-[#1E2738] text-slate-100 font-medium'
                    : 'bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                Live Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('sheet')}
                className={`px-2.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'sheet'
                    ? 'bg-[#1E2738] text-slate-100 font-medium'
                    : 'bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                16-Tile Sheet
              </button>
            </div>

            {exportToast && (
              <span className="text-xs text-emerald-300 font-medium px-2">
                {exportToast}
              </span>
            )}
            {loadingError && (
              <span className="text-xs text-rose-400 px-2">{loadingError}</span>
            )}
          </div>

          {/* Export & Animator Handoff */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSheetPng}
              disabled={!generated}
              className="px-3 py-1.5 rounded border border-[#1E2738] bg-[#111621] hover:border-slate-500 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              4×4 PNG
            </button>

            <button
              type="button"
              onClick={handleDownloadGodotTres}
              disabled={!generated}
              className="px-3 py-1.5 rounded border border-[#1E2738] bg-[#111621] hover:border-slate-500 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <FileCode2 className="w-3.5 h-3.5 text-amber-400" />
              Godot Terrain .tres
            </button>

            <button
              type="button"
              onClick={handleSendToAnimator}
              disabled={!generated}
              className="px-3.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-slate-950 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Send 16 Tiles to Animator
            </button>
          </div>
        </div>

        {/* Workspace Split Body */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Live 6×6 Isometric Auto-Tile Painter */}
          {(viewMode === 'split' || viewMode === 'map') && (
            <div className="flex-1 min-w-0 flex flex-col border-r border-[#1E2738] bg-[#090D14]">
              {/* Map Toolbar */}
              <div className="px-4 py-2 border-b border-[#1E2738] bg-[#0E131E] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 mr-1 flex items-center gap-1">
                    <Paintbrush className="w-3.5 h-3.5 text-sky-400" />
                    Paint:
                  </span>
                  <button
                    type="button"
                    onClick={() => setPaintMode('A')}
                    className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                      paintMode === 'A'
                        ? 'border-emerald-500/80 bg-emerald-500/20 text-emerald-200'
                        : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    A: {biomeA.shortName}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaintMode('B')}
                    className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                      paintMode === 'B'
                        ? 'border-sky-500/80 bg-sky-500/20 text-sky-200'
                        : 'border-[#1E2738] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    B: {biomeB.shortName}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {(['island', 'coast', 'river', 'all_b'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setVertices(buildMapPreset(preset))}
                      className="px-2 py-1 rounded border border-[#1E2738] bg-[#0B0F17] hover:border-slate-500 text-[10px] text-slate-300 cursor-pointer capitalize"
                    >
                      {preset === 'all_b' ? 'Clear' : preset}
                    </button>
                  ))}

                  <label className="ml-1 flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showVertices}
                      onChange={(e) => setShowVertices(e.target.checked)}
                      className="accent-sky-400"
                    />
                    Nodes
                  </label>

                  <div className="ml-1 flex items-center border border-[#1E2738] rounded overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setMapZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                      className="p-1 bg-[#0B0F17] text-slate-400 hover:text-slate-100 cursor-pointer"
                      title="Zoom out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 text-[10px] font-mono text-slate-300 bg-[#0B0F17]">
                      {Math.round(mapZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setMapZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                      className="p-1 bg-[#0B0F17] text-slate-400 hover:text-slate-100 cursor-pointer"
                      title="Zoom in"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Interactive Canvas Viewport */}
              <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4">
                {generated ? (
                  <canvas
                    ref={mapCanvasRef}
                    onMouseDown={handleMapMouseDown}
                    onMouseMove={handleMapMouseMove}
                    onMouseUp={handleMapMouseUp}
                    onMouseLeave={() => {
                      handleMapMouseUp();
                      setHoverVertex(null);
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{
                      width: Math.round(mapMetrics.width * (targetSize === 128 ? 0.72 : 1.35) * mapZoom),
                      height: Math.round(mapMetrics.height * (targetSize === 128 ? 0.72 : 1.35) * mapZoom),
                      imageRendering: 'pixelated',
                    }}
                    className="cursor-crosshair select-none shrink-0"
                  />
                ) : (
                  <div className="text-xs text-slate-400">Loading biome sheets...</div>
                )}
              </div>

              {/* Subtle Bottom Hint Bar */}
              <div className="px-4 py-1.5 border-t border-[#1E2738] bg-[#0E131E] flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Left-drag to paint <strong className="text-emerald-300">{biomeA.shortName}</strong> · Right-drag to erase back to <strong className="text-sky-300">{biomeB.shortName}</strong>
                </span>
                <span className="font-mono text-slate-500">
                  4-Corner Wang Auto-Tile ({targetSize}×{targetSize}px)
                </span>
              </div>
            </div>
          )}

          {/* 16-Tile (4×4) Generated Wang Sheet & Peering Bit Inspector */}
          {(viewMode === 'split' || viewMode === 'sheet') && (
            <div
              className={`${
                viewMode === 'split' ? 'w-[410px] shrink-0' : 'flex-1'
              } min-h-0 flex flex-col bg-[#111621] overflow-y-auto`}
            >
              <div className="px-4 py-2.5 border-b border-[#1E2738] flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-slate-100">
                    Generated 16-Tile Transition Set (4×4)
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Godot 4 Isometric Match-Corners · {targetSize * 4}×{targetSize * 4}px atlas
                  </p>
                </div>
                <span className="text-[10px] font-mono text-sky-400">
                  Bitmask 0000–1111
                </span>
              </div>

              {/* 4x4 Grid of all 16 generated Wang tiles */}
              {generated && (
                <div className="p-3 grid grid-cols-4 gap-2">
                  {generated.tiles.map((t) => (
                    <WangTileCell
                      key={t.cornerMask}
                      imageData={t.imageData}
                      cornerMask={t.cornerMask}
                      label={t.label}
                      selected={selectedMask === t.cornerMask}
                      onClick={() => setSelectedMask(t.cornerMask)}
                    />
                  ))}
                </div>
              )}

              {/* Selected Tile Enlarged Inspector + Godot Peering Bits */}
              {selectedTileObj && (
                <div className="mt-auto p-3 border-t border-[#1E2738] bg-[#0D121C] flex items-center gap-3">
                  <div className="w-24 h-24 shrink-0 rounded border border-[#1E2738] bg-[#080B12] flex items-center justify-center">
                    <canvas
                      ref={inspectCanvasRef}
                      className="w-20 h-20 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-100">
                        {selectedTileObj.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        Atlas ({selectedTileObj.col}, {selectedTileObj.row})
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 mb-2">
                      Godot 4 Match-Corners Peering Bits:
                    </p>
                    <div className="grid grid-cols-2 gap-1 text-[10px] font-mono">
                      {[
                        { label: 'top_corner (N)', bit: 1 },
                        { label: 'right_corner (E)', bit: 2 },
                        { label: 'bottom_corner (S)', bit: 4 },
                        { label: 'left_corner (W)', bit: 8 },
                      ].map((c) => {
                        const isA = (selectedTileObj.cornerMask & c.bit) !== 0;
                        return (
                          <div
                            key={c.label}
                            className="px-1.5 py-1 rounded bg-[#0B0F17] border border-[#1E2738] flex items-center justify-between"
                          >
                            <span className="text-slate-400">{c.label.split(' ')[0]}</span>
                            <span className={isA ? 'text-emerald-400' : 'text-sky-400'}>
                              {isA ? `0:${biomeA.shortName.slice(0, 5)}` : `1:${biomeB.shortName.slice(0, 5)}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
