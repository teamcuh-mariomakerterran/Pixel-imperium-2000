import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  Sun,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BuiltinUnitId, CompassDir8 } from '../types/studio';
import {
  BUILTIN_UNIT_PACKS,
  COMPASS_DIRS_8,
  loadBuiltinUnitPack,
  stripCornerBackground,
  type LoadedUnitPack,
} from '../engine/unitLibrary';
import {
  buildGodotFactionLutCanvas,
  buildGodotFactionSwapShader,
  FACTION_PRESETS,
  renderChromaAndRelight,
  type BounceLightPresetId,
  type ChromaRelightConfig,
  type FactionPaletteDef,
} from '../engine/chromaRelightEngine';
import { triggerTextDownload } from '../engine/godotExporter';

type ChromaChannel = 'composite' | 'zones' | 'emission';

const BOUNCE_PRESETS: Array<{ id: BounceLightPresetId; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'lava_underglow', label: 'Lava Underglow' },
  { id: 'muzzle_flash', label: 'Muzzle Bounce' },
  { id: 'cyber_neon', label: 'Cyber Neon' },
  { id: 'arctic_sky', label: 'Arctic Sky' },
];

function triggerCanvasPngDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

const FactionPreviewCard: React.FC<{
  faction: FactionPaletteDef;
  source: ImageData;
  baseConfig: ChromaRelightConfig;
  active: boolean;
  onSelect: () => void;
}> = ({ faction, source, baseConfig, active, onSelect }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const rendered = useMemo(() => {
    return renderChromaAndRelight(source, {
      ...baseConfig,
      factionId: faction.id,
      useCustomColors: false,
      recolorStrength: 100,
    });
  }, [source, baseConfig, faction.id]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.width = rendered.imageData.width;
    c.height = rendered.imageData.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.putImageData(rendered.imageData, 0, 0);
  }, [rendered]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`p-2.5 rounded border flex flex-col items-center gap-2 cursor-pointer transition-colors ${
        active
          ? 'border-sky-400 bg-sky-500/15'
          : 'border-[#1E2738] bg-[#0B0F17] hover:border-slate-600'
      }`}
    >
      <canvas
        ref={canvasRef}
        className="pixelated"
        style={{ width: 88, height: 88, objectFit: 'contain', imageRendering: 'pixelated' }}
      />
      <div className="w-full flex items-center justify-between gap-1 text-[11px]">
        <span className="font-medium text-slate-200 truncate">{faction.shortName}</span>
        <span className="flex items-center gap-0.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: faction.armorHex }} />
          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: faction.opticHex }} />
        </span>
      </div>
    </button>
  );
};

export const ChromaRelightView: React.FC = () => {
  const [selectedUnitId, setSelectedUnitId] = useState<BuiltinUnitId>('recon_sniper');
  const [loadedPack, setLoadedPack] = useState<LoadedUnitPack | null>(null);
  const [customSprite, setCustomSprite] = useState<{ name: string; imageData: ImageData } | null>(
    null,
  );
  const [loading, setLoading] = useState<boolean>(true);

  const [dirIdx, setDirIdx] = useState<number>(1); // SE
  const [autoSpin, setAutoSpin] = useState<boolean>(true);
  const [channel, setChannel] = useState<ChromaChannel>('composite');
  const [zoom, setZoom] = useState<number>(4);

  const [config, setConfig] = useState<ChromaRelightConfig>({
    factionId: 'neon_syndicate',
    customArmorHex: '#7E5CE6',
    customChassisHex: '#1F1B33',
    customOpticHex: '#F43FE6',
    useCustomColors: false,
    recolorStrength: 100,
    castShadowEnabled: true,
    sunAzimuthDeg: 35,
    sunElevationDeg: 38,
    shadowOpacity: 58,
    shadowDither: true,
    relightEnabled: true,
    keyLightStrength: 105,
    rimLightStrength: 85,
    bouncePreset: 'lava_underglow',
    bounceStrength: 75,
    ambientDarken: 18,
  });

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const def = BUILTIN_UNIT_PACKS.find((p) => p.id === selectedUnitId) ?? BUILTIN_UNIT_PACKS[0];
    loadBuiltinUnitPack(def).then((pack) => {
      if (cancelled) return;
      setLoadedPack(pack);
      setCustomSprite(null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedUnitId]);

  useEffect(() => {
    if (!autoSpin || customSprite) return;
    const id = window.setInterval(() => {
      setDirIdx((prev) => (prev + 1) % COMPASS_DIRS_8.length);
    }, 620);
    return () => window.clearInterval(id);
  }, [autoSpin, customSprite]);

  const currentDir = COMPASS_DIRS_8[dirIdx];
  const activeSource = useMemo(() => {
    if (customSprite) return customSprite.imageData;
    return loadedPack?.frames[currentDir] ?? null;
  }, [customSprite, loadedPack, currentDir]);

  const rendered = useMemo(() => {
    if (!activeSource) return null;
    return renderChromaAndRelight(activeSource, config);
  }, [activeSource, config]);

  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas || !rendered) return;
    canvas.width = rendered.imageData.width;
    canvas.height = rendered.imageData.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const img =
      channel === 'zones'
        ? rendered.zonePreviewData
        : channel === 'emission'
          ? rendered.emissionData
          : rendered.imageData;
    ctx.putImageData(img, 0, 0);
  }, [rendered, channel]);

  const handleUploadCustom = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0);
        const cleaned = stripCornerBackground(ctx.getImageData(0, 0, c.width, c.height), 24);
        setCustomSprite({ name: file.name.replace(/\.[^.]+$/, ''), imageData: cleaned });
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const assetSlug = customSprite
    ? customSprite.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')
    : `${selectedUnitId}_${config.useCustomColors ? 'custom' : config.factionId}`;

  const handleExport8DirSheet = () => {
    if (customSprite && rendered) {
      const c = document.createElement('canvas');
      c.width = rendered.imageData.width;
      c.height = rendered.imageData.height;
      c.getContext('2d')!.putImageData(rendered.imageData, 0, 0);
      triggerCanvasPngDownload(c, `${assetSlug}_relit.png`);
      return;
    }
    if (!loadedPack) return;
    const frames = COMPASS_DIRS_8.map((d) => renderChromaAndRelight(loadedPack.frames[d], config));
    const fw = frames[0].imageData.width;
    const fh = frames[0].imageData.height;
    const sheet = document.createElement('canvas');
    sheet.width = fw * frames.length;
    sheet.height = fh;
    const ctx = sheet.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    frames.forEach((f, idx) => {
      ctx.putImageData(f.imageData, idx * fw, 0);
    });
    triggerCanvasPngDownload(sheet, `${assetSlug}_8dir_sheet.png`);
  };

  const handleExportLutPng = () => {
    const lut = buildGodotFactionLutCanvas();
    triggerCanvasPngDownload(lut, 'isotide_faction_palette_lut_256x6.png');
  };

  const handleExportGdShader = () => {
    const shader = buildGodotFactionSwapShader(assetSlug);
    triggerTextDownload(shader, 'faction_palette_swap.gdshader');
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0B0F17]">
      {/* Left Faction & 2.5D Relight Controls */}
      <aside className="w-[310px] shrink-0 border-r border-[#1E2738] bg-[#111621] flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-[#1E2738] space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Chroma &amp; Relight Lab</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Segments armor, chassis, and glowing optics for instant 6-faction armies, 2.5D cast ground shadows, and bounce relighting.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Target Unit</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Upload PNG
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp"
                onChange={handleUploadCustom}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {BUILTIN_UNIT_PACKS.map((pack) => {
                const active = !customSprite && selectedUnitId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => {
                      setSelectedUnitId(pack.id);
                      setCustomSprite(null);
                    }}
                    className={`px-2.5 py-1.5 rounded border text-xs font-medium text-left truncate cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-500/20 text-sky-100'
                        : 'border-[#232F44] bg-[#0B0F17] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {pack.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Custom Semantic Material Color Override */}
        <div className="p-4 border-b border-[#1E2738] space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">Semantic Material Zones</span>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.useCustomColors}
                onChange={(e) => setConfig((p) => ({ ...p, useCustomColors: e.target.checked }))}
              />
              <span>Custom</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Armor</span>
              <input
                type="color"
                value={config.customArmorHex}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    useCustomColors: true,
                    customArmorHex: e.target.value,
                  }))
                }
                className="w-full h-7 rounded border border-[#232F44] bg-[#0B0F17] cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Chassis</span>
              <input
                type="color"
                value={config.customChassisHex}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    useCustomColors: true,
                    customChassisHex: e.target.value,
                  }))
                }
                className="w-full h-7 rounded border border-[#232F44] bg-[#0B0F17] cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400 block">Optics</span>
              <input
                type="color"
                value={config.customOpticHex}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    useCustomColors: true,
                    customOpticHex: e.target.value,
                  }))
                }
                className="w-full h-7 rounded border border-[#232F44] bg-[#0B0F17] cursor-pointer"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Faction Blend</span>
              <span className="font-mono tabular-nums text-slate-200">{config.recolorStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={config.recolorStrength}
              onChange={(e) => setConfig((p) => ({ ...p, recolorStrength: Number(e.target.value) }))}
              className="w-full"
            />
          </label>
        </div>

        {/* 2.5D Height-Extruded Ground Shadows */}
        <div className="p-4 border-b border-[#1E2738] space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              2.5D Cast Shadow
            </span>
            <input
              type="checkbox"
              checked={config.castShadowEnabled}
              onChange={(e) => setConfig((p) => ({ ...p, castShadowEnabled: e.target.checked }))}
            />
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Sun Azimuth</span>
              <span className="font-mono tabular-nums text-slate-200">{config.sunAzimuthDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={config.sunAzimuthDeg}
              onChange={(e) => setConfig((p) => ({ ...p, sunAzimuthDeg: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Sun Elevation</span>
              <span className="font-mono tabular-nums text-slate-200">{config.sunElevationDeg}°</span>
            </div>
            <input
              type="range"
              min={15}
              max={75}
              value={config.sunElevationDeg}
              onChange={(e) =>
                setConfig((p) => ({ ...p, sunElevationDeg: Number(e.target.value) }))
              }
              className="w-full"
            />
          </label>

          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={config.shadowDither}
              onChange={(e) => setConfig((p) => ({ ...p, shadowDither: e.target.checked }))}
            />
            <span>2×2 Bayer Soft Dither Tail</span>
          </label>
        </div>

        {/* Dynamic Rim & Multi-Light Bounce Relighting */}
        <div className="p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">2.5D Rim &amp; Bounce Relight</span>
            <input
              type="checkbox"
              checked={config.relightEnabled}
              onChange={(e) => setConfig((p) => ({ ...p, relightEnabled: e.target.checked }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-1">
            {BOUNCE_PRESETS.map((bp) => (
              <button
                key={bp.id}
                type="button"
                onClick={() => setConfig((p) => ({ ...p, bouncePreset: bp.id }))}
                className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                  config.bouncePreset === bp.id
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-[#232F44] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                {bp.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Bounce Intensity</span>
              <span className="font-mono tabular-nums text-slate-200">{config.bounceStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              value={config.bounceStrength}
              onChange={(e) => setConfig((p) => ({ ...p, bounceStrength: Number(e.target.value) }))}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Rim Catchlight</span>
              <span className="font-mono tabular-nums text-slate-200">{config.rimLightStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              value={config.rimLightStrength}
              onChange={(e) =>
                setConfig((p) => ({ ...p, rimLightStrength: Number(e.target.value) }))
              }
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-slate-400">
              <span>Shadow Side Contrast</span>
              <span className="font-mono tabular-nums text-slate-200">{config.ambientDarken}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              value={config.ambientDarken}
              onChange={(e) => setConfig((p) => ({ ...p, ambientDarken: Number(e.target.value) }))}
              className="w-full"
            />
          </label>
        </div>
      </aside>

      {/* Center Live Turntable + 6-Faction Army Matrix */}
      <section className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="h-12 shrink-0 px-4 border-b border-[#1E2738] bg-[#0F1420] flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#1E2738]">
            {(
              [
                ['composite', 'Relit Faction'],
                ['zones', 'Material Zones'],
                ['emission', 'HDR Optics'],
              ] as const
            ).map(([ch, label]) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannel(ch)}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                  channel === ch
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!customSprite && (
            <div className="flex items-center gap-1">
              {COMPASS_DIRS_8.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setAutoSpin(false);
                    setDirIdx(i);
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                    i === dirIdx
                      ? 'bg-sky-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            {!customSprite && (
              <button
                type="button"
                onClick={() => setAutoSpin((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-xs font-medium text-slate-200 cursor-pointer"
              >
                {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {autoSpin ? 'Stop Spin' : 'Turntable'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(2, z - 1))}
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
              onClick={() => setZoom((z) => Math.min(6, z + 1))}
              aria-label="Zoom in"
              className="p-1.5 rounded border border-[#232F44] bg-[#0B0F17] text-slate-300 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 flex flex-col items-center gap-6 bg-[radial-gradient(#1E2738_1px,transparent_1px)] [background-size:16px_16px]">
          {loading || !rendered || !activeSource ? (
            <div className="text-sm text-slate-400 mt-16">Segmenting pixel material zones...</div>
          ) : (
            <>
              <div className="flex items-center justify-center">
                <canvas
                  ref={mainCanvasRef}
                  className="pixelated rounded border border-[#1E2738] bg-[#070A10] shadow-2xl"
                  style={{
                    width: rendered.imageData.width * zoom,
                    height: rendered.imageData.height * zoom,
                    imageRendering: 'pixelated',
                  }}
                />
              </div>

              {/* 6-Faction Army Matrix Preview */}
              <div className="w-full max-w-4xl space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">
                    6-Faction Army Preview ({currentDir} facing)
                  </span>
                  <span>Click any faction to apply across all 8 directions</span>
                </div>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5">
                  {FACTION_PRESETS.map((faction) => (
                    <FactionPreviewCard
                      key={faction.id}
                      faction={faction}
                      source={activeSource}
                      baseConfig={config}
                      active={!config.useCustomColors && config.factionId === faction.id}
                      onSelect={() =>
                        setConfig((p) => ({
                          ...p,
                          factionId: faction.id,
                          useCustomColors: false,
                          customArmorHex: faction.armorHex,
                          customChassisHex: faction.chassisHex,
                          customOpticHex: faction.opticHex,
                        }))
                      }
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Right Semantic Breakdown & Godot 4 LUT Shader Export */}
      <aside className="w-[260px] shrink-0 border-l border-[#1E2738] bg-[#111621] p-4 flex flex-col gap-4 overflow-y-auto">
        <div className="space-y-2 text-xs">
          <h3 className="font-semibold text-slate-200">Detected Material Zones</h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Ink outlines stay 100% locked while armor plates, dark chassis, and emissive optics remap cleanly.
          </p>
          <div className="space-y-1.5 text-slate-400 font-mono tabular-nums pt-1">
            <div className="flex justify-between">
              <span className="text-sky-300">Primary Armor</span>
              <span className="text-slate-200">{rendered?.counts.armor ?? 0} px</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">Dark Chassis</span>
              <span className="text-slate-200">{rendered?.counts.chassis ?? 0} px</span>
            </div>
            <div className="flex justify-between">
              <span className="text-rose-300">Glowing Optics</span>
              <span className="text-slate-200">{rendered?.counts.optic ?? 0} px</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Protected Ink</span>
              <span className="text-slate-200">{rendered?.counts.outline ?? 0} px</span>
            </div>
          </div>
        </div>

        <div className="border-t border-[#1E2738] pt-4 space-y-2 mt-auto">
          <h3 className="text-xs font-semibold text-slate-200">Zero-VRAM Godot 4 Export</h3>
          <button
            type="button"
            onClick={handleExport8DirSheet}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {customSprite ? 'Relit Sprite PNG' : '8-Dir Faction Sheet PNG'}
          </button>
          <button
            type="button"
            onClick={handleExportLutPng}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-[#27354E] bg-[#0B0F17] text-slate-200 text-xs font-medium hover:border-sky-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            6-Faction LUT PNG (256×6)
          </button>
          <button
            type="button"
            onClick={handleExportGdShader}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border border-emerald-500/50 bg-emerald-500/15 text-emerald-200 text-xs font-medium hover:bg-emerald-500/25 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Godot 4 Swap .gdshader
          </button>
        </div>
      </aside>
    </div>
  );
};
