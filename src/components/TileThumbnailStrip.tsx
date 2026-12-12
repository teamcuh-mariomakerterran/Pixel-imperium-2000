import React, { useEffect, useRef } from 'react';
import type { TileAnimationConfig } from '../types/studio';

interface TileThumbnailStripProps {
  tiles: TileAnimationConfig[];
  selectedTileId: string;
  onSelectTile: (tileId: string) => void;
  onToggleTileEnabled: (tileId: string) => void;
  onApplySettingsToAll: () => void;
}

const MiniTileCanvas: React.FC<{ imageData: ImageData }> = ({ imageData }) => {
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
    <canvas
      ref={ref}
      className="pixelated max-w-full max-h-full object-contain"
      style={{ width: '44px', height: '44px', objectFit: 'contain' }}
    />
  );
};

const MODE_SHORT: Record<TileAnimationConfig['motionMode'], string> = {
  diamond_ripple: 'Ripple',
  directional_flow: 'Axis',
  spline_flow: 'Spline',
  radial_swirl: 'Swirl',
};

export const TileThumbnailStrip: React.FC<TileThumbnailStripProps> = ({
  tiles,
  selectedTileId,
  onSelectTile,
  onToggleTileEnabled,
  onApplySettingsToAll,
}) => {
  const enabledCount = tiles.filter((t) => t.enabled).length;

  return (
    <div className="h-[108px] shrink-0 border-t border-[#1E2738] bg-[#0F1420] flex flex-col">
      <div className="h-7 px-4 flex items-center justify-between border-b border-[#192131]">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-medium text-slate-200">Sliced Tiles</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {enabledCount}/{tiles.length} queued for batch atlas
          </span>
        </div>
        {tiles.length > 1 && (
          <button
            type="button"
            onClick={onApplySettingsToAll}
            className="text-[11px] font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            Sync Motion & FPS to All Tiles
          </button>
        )}
      </div>

      <div className="flex-1 flex items-center gap-2 px-4 overflow-x-auto">
        {tiles.map((tile) => {
          const isSelected = tile.id === selectedTileId;
          return (
            <div
              key={tile.id}
              onClick={() => onSelectTile(tile.id)}
              className={`group relative shrink-0 flex items-center gap-2.5 px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer ${
                isSelected
                  ? 'border-sky-500 bg-[#172234]'
                  : 'border-[#1E2738] bg-[#111621] hover:border-[#2E3C56]'
              } ${tile.enabled ? '' : 'opacity-50'}`}
            >
              <div className="w-11 h-11 rounded bg-checkerboard border border-[#243046] flex items-center justify-center overflow-hidden shrink-0">
                <MiniTileCanvas imageData={tile.sourceImageData} />
              </div>

              <div className="min-w-[88px] max-w-[120px]">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-slate-100 truncate">
                    {tile.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={tile.enabled}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleTileEnabled(tile.id)}
                    title="Include in Godot batch atlas"
                    className="cursor-pointer shrink-0"
                  />
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 whitespace-nowrap">
                  ({tile.col},{tile.row}) ·{' '}
                  {(() => {
                    const tags: string[] = [];
                    if (tile.waterLayerEnabled) tags.push(MODE_SHORT[tile.motionMode]);
                    if (tile.mechanicalLayerEnabled) {
                      tags.push(
                        `${tile.rotors.filter((r) => r.enabled).length}R${
                          tile.treads.filter((t) => t.enabled).length > 0
                            ? `/${tile.treads.filter((t) => t.enabled).length}T`
                            : ''
                        }`,
                      );
                    }
                    if (tile.wind.enabled || tile.smokeEmitters.some((s) => s.enabled)) {
                      tags.push('FX');
                    }
                    if (tile.emissive.enabled) tags.push('Glow');
                    return tags.length > 0 ? tags.join('+') : 'Static';
                  })()}{' '}
                  · {tile.frameCount}f
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
