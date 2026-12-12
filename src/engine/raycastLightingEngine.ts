import type {
  PlacedWorldUnit,
  PlacedWorldVfx,
  TileAnimationConfig,
  WorldPointLight,
} from '../types/studio';
import { computeSunStateFromHour } from './spriteForgeEngine';

export interface Segment2D {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Returns the 4 diamond vertices of an isometric grid cell (r, c) in mosaic canvas pixel coordinates.
 */
export function getIsoCellDiamond(
  r: number,
  c: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number,
  halfStepX: number,
  halfStepY: number,
  inset = 0.86,
): [Point2D, Point2D, Point2D, Point2D] {
  const dx = originX + (c - r) * halfStepX;
  const dy = originY + (c + r) * halfStepY;
  const cx = dx + cellW * 0.5;
  const cy = dy + Math.round(cellH * 0.36);
  const rx = halfStepX * inset;
  const ry = halfStepY * inset;
  return [
    { x: cx, y: cy - ry }, // Top
    { x: cx + rx, y: cy }, // Right
    { x: cx, y: cy + ry }, // Bottom
    { x: cx - rx, y: cy }, // Left
  ];
}

/**
 * Builds all 2D occluder line segments from painted wall cells + outer canvas boundary box.
 */
export function buildOccluderSegments(
  occluderGrid: boolean[][],
  width: number,
  height: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number,
  halfStepX: number,
  halfStepY: number,
): Segment2D[] {
  const segs: Segment2D[] = [
    { ax: 0, ay: 0, bx: width, by: 0 },
    { ax: width, ay: 0, bx: width, by: height },
    { ax: width, ay: height, bx: 0, by: height },
    { ax: 0, ay: height, bx: 0, by: 0 },
  ];

  for (let r = 0; r < occluderGrid.length; r++) {
    const row = occluderGrid[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      if (!row[c]) continue;
      const pts = getIsoCellDiamond(
        r,
        c,
        originX,
        originY,
        cellW,
        cellH,
        halfStepX,
        halfStepY,
        0.78,
      );
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        segs.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
      }
    }
  }
  return segs;
}

/**
 * Exact 2D ray-segment intersection returning parametric hit distance t along ray, or Infinity.
 */
function rayIntersectSegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  s: Segment2D,
): number {
  const sx = s.bx - s.ax;
  const sy = s.by - s.ay;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-8) return Infinity;
  const qpx = s.ax - ox;
  const qpy = s.ay - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;
  if (t >= 0 && u >= -1e-5 && u <= 1 + 1e-5) {
    return t;
  }
  return Infinity;
}

/**
 * Computes the exact 2D Visibility Polygon from origin (ox, oy) against all wall segments.
 * Used for both hard-edged Raycast Shadow Casting AND Tactical Line-of-Sight Fog-of-War!
 */
export function computeVisibilityPolygon(
  ox: number,
  oy: number,
  segments: Segment2D[],
  maxRadius = 400,
): Point2D[] {
  const angles: number[] = [];

  // Collect angles toward all segment endpoints (+/- epsilon for silhouette grazing!)
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const a1 = Math.atan2(s.ay - oy, s.ax - ox);
    const a2 = Math.atan2(s.by - oy, s.bx - ox);
    angles.push(a1 - 0.0005, a1, a1 + 0.0005);
    angles.push(a2 - 0.0005, a2, a2 + 0.0005);
  }
  // Add 16 uniform compass rays so circular light cones stay smooth even with zero walls
  for (let k = 0; k < 16; k++) {
    angles.push((k / 16) * Math.PI * 2 - Math.PI);
  }

  angles.sort((a, b) => a - b);

  const hits: Point2D[] = [];
  for (let i = 0; i < angles.length; i++) {
    const ang = angles[i];
    if (i > 0 && Math.abs(ang - angles[i - 1]) < 1e-5) continue;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);

    let minT = maxRadius;
    for (let j = 0; j < segments.length; j++) {
      const t = rayIntersectSegment(ox, oy, dx, dy, segments[j]);
      if (t < minT) minT = t;
    }

    hits.push({
      x: ox + dx * minT,
      y: oy + dy * minT,
    });
  }

  return hits;
}

/**
 * Renders crisp isometric 3D-looking armored Wall / Pillar blocks on occluder cells so
 * users immediately see physical structures blocking rays and casting tactical shadows!
 */
export function drawIsometricOccluderWallBlock(
  ctx: CanvasRenderingContext2D,
  r: number,
  c: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number,
  halfStepX: number,
  halfStepY: number,
): void {
  const pts = getIsoCellDiamond(r, c, originX, originY, cellW, cellH, halfStepX, halfStepY, 0.82);
  const wallH = Math.max(12, Math.round(halfStepY * 1.35));

  // Left vertical face (cool slate steel)
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(pts[3].x, pts[3].y - wallH);
  ctx.lineTo(pts[2].x, pts[2].y - wallH);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.closePath();
  ctx.fill();

  // Right vertical face (darker shadow steel)
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(pts[2].x, pts[2].y - wallH);
  ctx.lineTo(pts[1].x, pts[1].y - wallH);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.closePath();
  ctx.fill();

  // Top beveled armor roof diamond (ivory-steel sci-fi bunker style!)
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y - wallH);
  ctx.lineTo(pts[1].x, pts[1].y - wallH);
  ctx.lineTo(pts[2].x, pts[2].y - wallH);
  ctx.lineTo(pts[3].x, pts[3].y - wallH);
  ctx.closePath();
  ctx.fill();

  // Crisp 1px dark pixel-art structural outline
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * Composites real-time 2D Raycast Dynamic Point Lights (with multi-bounce color bleed!)
 * AND Tactical Line-of-Sight Fog-of-War directly onto the World Director canvas!
 */
export function renderRaycastLightsAndFogOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  segments: Segment2D[],
  lights: WorldPointLight[],
  originX: number,
  originY: number,
  cellW: number,
  cellH: number,
  halfStepX: number,
  halfStepY: number,
  tick: number,
  fogOfWarEnabled: boolean,
  fogOrigin: Point2D | null,
  fogRadiusPx: number,
  multiBounceEnabled: boolean,
): void {
  // 1. Multi-Light Raycast Additive Glow & Shadow-Clipped Illumination Pass
  if (lights.length > 0) {
    const lightCanvas = document.createElement('canvas');
    lightCanvas.width = width;
    lightCanvas.height = height;
    const lCtx = lightCanvas.getContext('2d')!;
    lCtx.imageSmoothingEnabled = false;

    for (const light of lights) {
      const dx = originX + (light.c - light.r) * halfStepX;
      const dy = originY + (light.c + light.r) * halfStepY;
      const lx = dx + cellW * 0.5;
      const ly = dy + Math.round(cellH * 0.36);

      const flickerMul = light.flicker
        ? 0.86 + 0.18 * Math.sin(tick * 0.9 + light.r * 2.1 + light.c)
        : 1.0;
      const rad = light.radiusPx * flickerMul;
      const poly = computeVisibilityPolygon(lx, ly, segments, rad);
      if (poly.length < 3) continue;

      lCtx.save();
      lCtx.globalCompositeOperation = 'lighter';
      lCtx.beginPath();
      lCtx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) {
        lCtx.lineTo(poly[i].x, poly[i].y);
      }
      lCtx.closePath();
      lCtx.clip();

      const grad = lCtx.createRadialGradient(lx, ly, 2, lx, ly, rad);
      const a0 = Math.min(0.85, 0.52 * light.intensity * flickerMul);
      const a1 = Math.min(0.45, 0.24 * light.intensity * flickerMul);
      grad.addColorStop(0, `rgba(${light.rgb[0]},${light.rgb[1]},${light.rgb[2]},${a0.toFixed(2)})`);
      grad.addColorStop(0.55, `rgba(${light.rgb[0]},${light.rgb[1]},${light.rgb[2]},${a1.toFixed(2)})`);
      grad.addColorStop(1, `rgba(${light.rgb[0]},${light.rgb[1]},${light.rgb[2]},0)`);
      lCtx.fillStyle = grad;
      lCtx.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
      lCtx.restore();

      // Multi-Bounce GI: bright wall contact points scatter soft secondary bounce light!
      if (multiBounceEnabled) {
        lCtx.save();
        lCtx.globalCompositeOperation = 'lighter';
        const step = Math.max(1, Math.floor(poly.length / 10));
        for (let i = 0; i < poly.length; i += step) {
          const p = poly[i];
          const dist = Math.hypot(p.x - lx, p.y - ly);
          if (dist < rad * 0.82 && dist > 6) {
            const bRad = 18;
            const bAlpha = (1 - dist / rad) * 0.16 * light.intensity;
            const bGrad = lCtx.createRadialGradient(p.x, p.y, 1, p.x, p.y, bRad);
            bGrad.addColorStop(
              0,
              `rgba(${light.rgb[0]},${light.rgb[1]},${light.rgb[2]},${bAlpha.toFixed(2)})`,
            );
            bGrad.addColorStop(1, `rgba(${light.rgb[0]},${light.rgb[1]},${light.rgb[2]},0)`);
            lCtx.fillStyle = bGrad;
            lCtx.fillRect(p.x - bRad, p.y - bRad, bRad * 2, bRad * 2);
          }
        }
        lCtx.restore();
      }
    }

    // Composite raycast light buffer over world using crisp screen/lighter pass
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(lightCanvas, 0, 0);
    ctx.restore();

    // Crisp light emitter beacons
    for (const light of lights) {
      const dx = originX + (light.c - light.r) * halfStepX;
      const dy = originY + (light.c + light.r) * halfStepY;
      const lx = Math.round(dx + cellW * 0.5);
      const ly = Math.round(dy + Math.round(cellH * 0.36));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(lx - 1, ly - 1, 3, 3);
      ctx.strokeStyle = light.hex;
      ctx.lineWidth = 1;
      ctx.strokeRect(lx - 2.5, ly - 2.5, 5, 5);
    }
  }

  // 2. Tactical Line-of-Sight Raycast Fog-of-War Shroud!
  if (fogOfWarEnabled && fogOrigin) {
    const fogPoly = computeVisibilityPolygon(fogOrigin.x, fogOrigin.y, segments, fogRadiusPx);
    if (fogPoly.length >= 3) {
      const fogCanvas = document.createElement('canvas');
      fogCanvas.width = width;
      fogCanvas.height = height;
      const fCtx = fogCanvas.getContext('2d')!;
      fCtx.fillStyle = 'rgba(4, 7, 16, 0.80)';
      fCtx.fillRect(0, 0, width, height);

      // Punch out exact raycast visible polygon with clean tactical vision radius!
      fCtx.globalCompositeOperation = 'destination-out';
      fCtx.beginPath();
      fCtx.moveTo(fogPoly[0].x, fogPoly[0].y);
      for (let i = 1; i < fogPoly.length; i++) {
        fCtx.lineTo(fogPoly[i].x, fogPoly[i].y);
      }
      fCtx.closePath();

      const visGrad = fCtx.createRadialGradient(
        fogOrigin.x,
        fogOrigin.y,
        fogRadiusPx * 0.25,
        fogOrigin.x,
        fogOrigin.y,
        fogRadiusPx,
      );
      visGrad.addColorStop(0, 'rgba(255,255,255,1)');
      visGrad.addColorStop(0.82, 'rgba(255,255,255,0.95)');
      visGrad.addColorStop(1, 'rgba(255,255,255,0)');
      fCtx.fillStyle = visGrad;
      fCtx.fill();

      ctx.drawImage(fogCanvas, 0, 0);
    }
  }
}

/**
 * Generates a full Godot 4 World Scene (.tscn) including:
 * - CanvasModulate (24h Sun Clock)
 * - Every painted Wall Occluder as a real LightOccluder2D + OccluderPolygon2D!
 * - Every placed WorldPointLight as a real PointLight2D (shadow_enabled = true)!
 * - Every placed 3D Particle VFX & Boss_68/Tank_37 Unit!
 */
export function buildGodotWorldWithOccludersTscn(
  sceneName: string,
  grid: (string | null)[][],
  occluderGrid: boolean[][],
  tiles: TileAnimationConfig[],
  placedVfx: PlacedWorldVfx[],
  lights: WorldPointLight[],
  units: PlacedWorldUnit[],
  sunHour: number,
  halfStepX: number,
  halfStepY: number,
): string {
  const slug = sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'isotide_world';
  const sun = computeSunStateFromHour(sunHour);
  const modR = ((sun.ambientRgb[0] / 255) * sun.ambientBrightness).toFixed(3);
  const modG = ((sun.ambientRgb[1] / 255) * sun.ambientBrightness).toFixed(3);
  const modB = ((sun.ambientRgb[2] / 255) * sun.ambientBrightness).toFixed(3);

  const uniqueVfxPresets = Array.from(new Set(placedVfx.map((v) => v.presetId)));
  const extLines: string[] = [];
  const extIdMap = new Map<string, string>();
  uniqueVfxPresets.forEach((pid, idx) => {
    const eid = `${idx + 1}_${pid}`;
    extIdMap.set(pid, eid);
    extLines.push(`[ext_resource type="PackedScene" path="res://vfx/${pid}_vfx.tscn" id="${eid}"]`);
  });

  // Build OccluderPolygon2D sub_resources for every painted wall occluder
  const rx = Math.round(halfStepX * 0.8);
  const ry = Math.round(halfStepY * 0.8);
  const subLines: string[] = [
    `[sub_resource type="OccluderPolygon2D" id="OccluderPolygon2D_iso"]\npolygon = PackedVector2Array(0, ${-ry}, ${rx}, 0, 0, ${ry}, ${-rx}, 0)`,
  ];

  const occluderNodeLines: string[] = [];
  let occCount = 0;
  for (let r = 0; r < occluderGrid.length; r++) {
    for (let c = 0; c < (occluderGrid[r]?.length ?? 0); c++) {
      if (!occluderGrid[r][c]) continue;
      occCount++;
      const px = (c - r) * halfStepX;
      const py = (c + r) * halfStepY;
      occluderNodeLines.push(
        `[node name="WallOccluder_${occCount}" type="LightOccluder2D" parent="YSortWorld/Occluders"]\nposition = Vector2(${px}, ${py})\noccluder = SubResource("OccluderPolygon2D_iso")`,
      );
    }
  }

  const lightNodeLines: string[] = lights.map((lt, idx) => {
    const px = (lt.c - lt.r) * halfStepX;
    const py = (lt.c + lt.r) * halfStepY;
    const cr = (lt.rgb[0] / 255).toFixed(3);
    const cg = (lt.rgb[1] / 255).toFixed(3);
    const cb = (lt.rgb[2] / 255).toFixed(3);
    return `[node name="PointLight_${idx + 1}" type="PointLight2D" parent="YSortWorld/DynamicLights"]
position = Vector2(${px}, ${py})
color = Color(${cr}, ${cg}, ${cb}, 1)
energy = ${lt.intensity.toFixed(2)}
shadow_enabled = true
shadow_filter = 1`;
  });

  const vfxNodeLines: string[] = placedVfx.map((v, idx) => {
    const px = (v.c - v.r) * halfStepX;
    const py = (v.c + v.r) * halfStepY;
    const eid = extIdMap.get(v.presetId) ?? '1_vfx';
    return `[node name="VFX_${idx + 1}_${v.presetId}" parent="YSortWorld" instance=ExtResource("${eid}")]
position = Vector2(${px}, ${py})
scale = Vector2(${v.scale.toFixed(2)}, ${v.scale.toFixed(2)})`;
  });

  const unitNodeLines: string[] = units.map((u, idx) => {
    const px = (u.c - u.r) * halfStepX;
    const py = (u.c + u.r) * halfStepY;
    return `[node name="Unit_${idx + 1}_${u.unitId}" type="AnimatedSprite2D" parent="YSortWorld/Units"]
position = Vector2(${px}, ${py})
; Assign ${u.unitId} SpriteFrames (.tres) facing ${u.dir}`;
  });

  return `[gd_scene load_steps=${uniqueVfxPresets.length + 2} format=3]

; Generated by IsoTide Studio — Isometric World Director + Raycast Lighting
; Map: ${grid.length}x${grid.length} | Tiles: ${tiles.length} | Wall Occluders: ${occCount} | Lights: ${lights.length} | Units: ${units.length}

${extLines.join('\n')}

${subLines.join('\n\n')}

[node name="${slug}" type="Node2D"]

[node name="DayNightModulate" type="CanvasModulate" parent="."]
color = Color(${modR}, ${modG}, ${modB}, 1)

[node name="YSortWorld" type="Node2D" parent="."]
y_sort_enabled = true

[node name="IsoTileLayer" type="TileMapLayer" parent="YSortWorld"]
y_sort_enabled = true

[node name="Occluders" type="Node2D" parent="YSortWorld"]

${occluderNodeLines.join('\n\n')}

[node name="DynamicLights" type="Node2D" parent="YSortWorld"]

${lightNodeLines.join('\n\n')}

[node name="Units" type="Node2D" parent="YSortWorld"]

${unitNodeLines.join('\n\n')}

${vfxNodeLines.join('\n\n')}
`;
}
