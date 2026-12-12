import type { BuiltinUnitId, CompassDir8 } from '../types/studio';

export type BattleAbilityId =
  | 'railgun_snipe'
  | 'plasma_salvo'
  | 'siege_missile_barrage'
  | 'aegis_shield_absorb'
  | 'jetpack_ambush';

export interface BattleAbilityDef {
  id: BattleAbilityId;
  name: string;
  shortName: string;
  defaultAccentHex: string;
  defaultDamage: number;
  isCrit: boolean;
  muzzleFrame: number;
  hitFrame: number;
  hitStopDuration: number;
  shakePeak: number;
  description: string;
}

export const BATTLE_ABILITIES: BattleAbilityDef[] = [
  {
    id: 'railgun_snipe',
    name: 'Railgun Hyper-Snipe',
    shortName: 'Railgun Snipe',
    defaultAccentHex: '#FF334B',
    defaultDamage: 240,
    isCrit: true,
    muzzleFrame: 6,
    hitFrame: 8,
    hitStopDuration: 2,
    shakePeak: 5,
    description: 'Laser sightlock telegraph, razor rail-beam penetration, 2-frame hit-stop freeze, and crit knockback.',
  },
  {
    id: 'plasma_salvo',
    name: 'Twin Plasma Salvo',
    shortName: 'Plasma Salvo',
    defaultAccentHex: '#F43FE6',
    defaultDamage: 165,
    isCrit: false,
    muzzleFrame: 4,
    hitFrame: 11,
    hitStopDuration: 1,
    shakePeak: 4,
    description: 'High-energy twin plasma bolts with luminous pixel trails, splash shockwave, and armor flash.',
  },
  {
    id: 'siege_missile_barrage',
    name: 'Siege Missile Barrage',
    shortName: 'Missile Barrage',
    defaultAccentHex: '#38F0FF',
    defaultDamage: 310,
    isCrit: true,
    muzzleFrame: 3,
    hitFrame: 12,
    hitStopDuration: 2,
    shakePeak: 7,
    description: 'Three arcing isometric micro-missiles with smoke ribbons and staggered triple blast impacts.',
  },
  {
    id: 'aegis_shield_absorb',
    name: 'Aegis Hex-Shield Block',
    shortName: 'Hex-Shield',
    defaultAccentHex: '#38BDF8',
    defaultDamage: 0,
    isCrit: false,
    muzzleFrame: 5,
    hitFrame: 10,
    hitStopDuration: 2,
    shakePeak: 3,
    description: 'High-velocity shot deflected by an isometric hex-grid energy dome with expanding impact ripples.',
  },
  {
    id: 'jetpack_ambush',
    name: 'Jetpack Aerial Volley',
    shortName: 'Jetpack Ambush',
    defaultAccentHex: '#FB923C',
    defaultDamage: 185,
    isCrit: true,
    muzzleFrame: 9,
    hitFrame: 13,
    hitStopDuration: 1,
    shakePeak: 4,
    description: 'Attacker lifts off on glowing thruster plumes, fires a downward burst, and slams back down with dust.',
  },
];

export interface BattleDirectorConfig {
  attackerId: BuiltinUnitId;
  defenderId: BuiltinUnitId;
  attackerCell: { r: number; c: number };
  defenderCell: { r: number; c: number };
  ability: BattleAbilityId;
  accentHex: string;
  hitStopEnabled: boolean;
  screenShakeEnabled: boolean;
  damageNumbersEnabled: boolean;
  fps: number;
  frameCount: 24;
  seed: number;
}

export type BattleEventMarker = 'TELEGRAPH' | 'MUZZLE' | 'HIT_STOP' | 'IMPACT' | null;

export interface RenderedBattleFrame {
  frameIndex: number;
  imageData: ImageData;
  vfxOnlyImageData: ImageData;
  eventMarker: BattleEventMarker;
  shakeX: number;
  shakeY: number;
  isHitStop: boolean;
  phaseLabel: string;
}

export interface BattleSequenceResult {
  frames: RenderedBattleFrame[];
  width: number;
  height: number;
  attackerDir: CompassDir8;
  defenderDir: CompassDir8;
  abilityDef: BattleAbilityDef;
}

const STAGE_W = 280;
const STAGE_H = 180;
const GRID_N = 6;
const HALF_X = 20;
const HALF_Y = 10;
const ORIGIN_X = Math.floor(STAGE_W / 2);
const ORIGIN_Y = 58;

export function isoCellToStage(r: number, c: number): { x: number; y: number } {
  return {
    x: ORIGIN_X + (c - r) * HALF_X,
    y: ORIGIN_Y + (c + r) * HALF_Y,
  };
}

export function stagePointToIsoCell(px: number, py: number): { r: number; c: number } | null {
  const rx = px - ORIGIN_X;
  const ry = py - ORIGIN_Y;
  const c = Math.round((rx / HALF_X + ry / HALF_Y) * 0.5);
  const r = Math.round((ry / HALF_Y - rx / HALF_X) * 0.5);
  if (r >= 0 && r < GRID_N && c >= 0 && c < GRID_N) {
    return { r, c };
  }
  return null;
}

/**
 * Computes exact 8-direction isometric screen compass heading from one cell to another.
 */
export function computeIsoFacingDir(
  fromR: number,
  fromC: number,
  toR: number,
  toC: number,
): CompassDir8 {
  const p1 = isoCellToStage(fromR, fromC);
  const p2 = isoCellToStage(toR, toC);
  const dx = p2.x - p1.x;
  const dy = (p2.y - p1.y) * 1.45; // compensate isometric squash for clean 8-sector snapping
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return 'SE';
  const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  // 0=E, 45=SE, 90=S, 135=SW, 180=W, 225=NW, 270=N, 315=NE
  const sector = Math.round(deg / 45) % 8;
  const dirs: CompassDir8[] = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  return dirs[sector];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Crisp 3x5 pixel bitmap font for floating damage crits ("-240 CRIT!", "BLOCKED")
const MINI_FONT: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '-': ['000', '000', '111', '000', '000'],
  '!': ['010', '010', '010', '000', '010'],
  ' ': ['000', '000', '000', '000', '000'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  I: ['111', '010', '010', '010', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  O: ['111', '101', '101', '101', '111'],
  R: ['110', '101', '110', '101', '101'],
  T: ['111', '010', '010', '010', '010'],
};

function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  color: string,
  scale = 1,
): void {
  const upper = text.toUpperCase();
  const totalW = upper.length * 4 * scale;
  const startX = Math.round(cx - totalW / 2);
  const startY = Math.round(cy);

  // 1px dark outline
  ctx.fillStyle = '#060912';
  for (let i = 0; i < upper.length; i++) {
    const glyph = MINI_FONT[upper[i]] ?? MINI_FONT[' '];
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        if (glyph[gy][gx] === '1') {
          const px = startX + (i * 4 + gx) * scale;
          const py = startY + gy * scale;
          ctx.fillRect(px - 1, py, scale + 2, scale);
          ctx.fillRect(px, py - 1, scale, scale + 2);
        }
      }
    }
  }
  ctx.fillStyle = color;
  for (let i = 0; i < upper.length; i++) {
    const glyph = MINI_FONT[upper[i]] ?? MINI_FONT[' '];
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        if (glyph[gy][gx] === '1') {
          ctx.fillRect(startX + (i * 4 + gx) * scale, startY + gy * scale, scale, scale);
        }
      }
    }
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 1,
  dashed = false,
): void {
  const ix0 = Math.round(x0);
  const iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  let x = ix0;
  let y = iy0;
  let step = 0;
  ctx.fillStyle = color;
  const off = Math.floor(thickness / 2);

  while (true) {
    if (!dashed || (step % 4 < 2)) {
      ctx.fillRect(x - off, y - off, thickness, thickness);
    }
    if (x === ix1 && y === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    step++;
    if (step > 600) break;
  }
}

function drawIsoRingCtx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  pixelSize = 1,
): void {
  ctx.fillStyle = color;
  const steps = Math.max(16, Math.round(radius * 5));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * radius);
    const py = Math.round(cy + Math.sin(a) * radius * 0.5);
    ctx.fillRect(px, py, pixelSize, pixelSize);
  }
}

function tintSpriteCanvas(
  src: ImageData,
  flashAmount: number,
  flashRgb: [number, number, number],
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  if (flashAmount <= 0.01) {
    ctx.putImageData(src, 0, 0);
    return c;
  }
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    d[i] = Math.min(255, Math.round(d[i] * (1 - flashAmount) + flashRgb[0] * flashAmount));
    d[i + 1] = Math.min(255, Math.round(d[i + 1] * (1 - flashAmount) + flashRgb[1] * flashAmount));
    d[i + 2] = Math.min(255, Math.round(d[i + 2] * (1 - flashAmount) + flashRgb[2] * flashAmount));
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

/**
 * Renders the full 24-frame synchronized isometric tactical combat choreography sequence
 * using the user's real 8-direction unit sprites!
 */
export function renderBattleSequence(
  config: BattleDirectorConfig,
  unitSprites: Partial<Record<BuiltinUnitId, Partial<Record<CompassDir8, ImageData>>>>,
): BattleSequenceResult {
  const abilityDef =
    BATTLE_ABILITIES.find((a) => a.id === config.ability) ?? BATTLE_ABILITIES[0];
  const attackerDir = computeIsoFacingDir(
    config.attackerCell.r,
    config.attackerCell.c,
    config.defenderCell.r,
    config.defenderCell.c,
  );
  const defenderDir = computeIsoFacingDir(
    config.defenderCell.r,
    config.defenderCell.c,
    config.attackerCell.r,
    config.attackerCell.c,
  );

  const atkBase = isoCellToStage(config.attackerCell.r, config.attackerCell.c);
  const defBase = isoCellToStage(config.defenderCell.r, config.defenderCell.c);
  const vecX = defBase.x - atkBase.x;
  const vecY = defBase.y - atkBase.y;
  const dist = Math.hypot(vecX, vecY) || 1;
  const dirX = vecX / dist;
  const dirY = vecY / dist;

  const [accR, accG, accB] = hexToRgb(config.accentHex);
  const accStr = `rgb(${accR},${accG},${accB})`;
  const accGlowStr = `rgba(${accR},${accG},${accB},0.48)`;

  const atkSprite = unitSprites[config.attackerId]?.[attackerDir];
  const defSprite = unitSprites[config.defenderId]?.[defenderDir];

  const frames: RenderedBattleFrame[] = [];

  for (let f = 0; f < config.frameCount; f++) {
    const mainCanvas = document.createElement('canvas');
    mainCanvas.width = STAGE_W;
    mainCanvas.height = STAGE_H;
    const ctx = mainCanvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const vfxCanvas = document.createElement('canvas');
    vfxCanvas.width = STAGE_W;
    vfxCanvas.height = STAGE_H;
    const vctx = vfxCanvas.getContext('2d')!;
    vctx.imageSmoothingEnabled = false;

    const mf = abilityDef.muzzleFrame;
    const hf = abilityDef.hitFrame;
    const stopLen = config.hitStopEnabled ? abilityDef.hitStopDuration : 0;
    const isHitStop = stopLen > 0 && f >= hf && f < hf + stopLen;

    // Effective physics frame freezes during Hit-Stop for crunchy arcade/tactical impact!
    const effF = f < hf ? f : f < hf + stopLen ? hf : f - stopLen;

    // Compute micro screen-shake curve
    let shakeX = 0;
    let shakeY = 0;
    if (config.screenShakeEnabled) {
      if (f >= hf && f <= hf + 5) {
        const decay = 1 - (f - hf) / 6;
        const amp = abilityDef.shakePeak * decay;
        shakeX = Math.round(Math.sin(f * 3.7 + config.seed) * amp);
        shakeY = Math.round(Math.cos(f * 4.9 + config.seed) * amp * 0.7);
      } else if (f === mf && abilityDef.id === 'railgun_snipe') {
        shakeX = Math.round(-dirX * 2);
        shakeY = Math.round(-dirY * 1);
      }
    }

    // Event marker & phase label
    let eventMarker: BattleEventMarker = null;
    let phaseLabel = 'Standby';
    if (f < mf) {
      phaseLabel = 'Telegraph / Windup';
      if (f === Math.max(1, mf - 3)) eventMarker = 'TELEGRAPH';
    } else if (f === mf) {
      phaseLabel = 'Muzzle Fire';
      eventMarker = 'MUZZLE';
    } else if (isHitStop) {
      phaseLabel = 'Hit-Stop Freeze';
      eventMarker = 'HIT_STOP';
    } else if (f === hf + stopLen) {
      phaseLabel = 'Armor Impact';
      eventMarker = 'IMPACT';
    } else if (f > mf && f < hf) {
      phaseLabel = 'Projectile Flight';
    } else if (f > hf + stopLen && f <= hf + stopLen + 5) {
      phaseLabel = 'Knockback & Flash';
    } else {
      phaseLabel = 'Recovery';
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Tactical Dark Slate Isometric Arena Floor
    ctx.fillStyle = '#090D16';
    ctx.fillRect(-12, -12, STAGE_W + 24, STAGE_H + 24);

    for (let r = 0; r < GRID_N; r++) {
      for (let c = 0; c < GRID_N; c++) {
        const pt = isoCellToStage(r, c);
        const isAtkCell = r === config.attackerCell.r && c === config.attackerCell.c;
        const isDefCell = r === config.defenderCell.r && c === config.defenderCell.c;
        const checker = (r + c) % 2 === 0;

        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - HALF_Y);
        ctx.lineTo(pt.x + HALF_X, pt.y);
        ctx.lineTo(pt.x, pt.y + HALF_Y);
        ctx.lineTo(pt.x - HALF_X, pt.y);
        ctx.closePath();

        ctx.fillStyle = isAtkCell
          ? 'rgba(14, 165, 233, 0.24)'
          : isDefCell
            ? 'rgba(244, 63, 94, 0.24)'
            : checker
              ? '#121928'
              : '#0F1523';
        ctx.fill();

        ctx.strokeStyle = isAtkCell
          ? 'rgba(56, 189, 248, 0.72)'
          : isDefCell
            ? 'rgba(251, 113, 133, 0.72)'
            : 'rgba(51, 65, 85, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 2. Unit Motion Offsets (recoil, jetpack hover lift, defender knockback & flash)
    let atkOffX = 0;
    let atkOffY = 0;
    let atkLiftZ = 0;
    if (effF >= mf && effF <= mf + 3) {
      const kick = (1 - (effF - mf) / 4) * (config.ability === 'railgun_snipe' ? 5 : 3);
      atkOffX = Math.round(-dirX * kick);
      atkOffY = Math.round(-dirY * kick * 0.65);
    }
    if (config.ability === 'jetpack_ambush') {
      if (effF >= 2 && effF <= 16) {
        const jetT = (effF - 2) / 14;
        atkLiftZ = Math.round(Math.sin(jetT * Math.PI) * 28);
      }
    }

    let defOffX = 0;
    let defOffY = 0;
    let defFlash = 0;
    if (f >= hf) {
      const postHit = f - hf;
      if (config.ability !== 'aegis_shield_absorb') {
        if (postHit <= 6) {
          const kb = Math.sin((1 - postHit / 6) * Math.PI * 0.5) * (abilityDef.isCrit ? 7 : 4);
          defOffX = Math.round(dirX * kb);
          defOffY = Math.round(dirY * kb * 0.65);
        }
        if (postHit <= 2) {
          defFlash = postHit === 0 ? 0.92 : postHit === 1 ? 0.65 : 0.3;
        }
      }
    }

    const atkPos = { x: atkBase.x + atkOffX, y: atkBase.y + atkOffY - atkLiftZ };
    const defPos = { x: defBase.x + defOffX, y: defBase.y + defOffY };

    // Muzzle origin & Target center
    const muzzleX = Math.round(atkPos.x + dirX * 14);
    const muzzleY = Math.round(atkPos.y - 16 + dirY * 8);
    const targetX = Math.round(defPos.x);
    const targetY = Math.round(defPos.y - 16);

    // 3. Draw units in isometric painter's order (by r + c depth)
    const atkDepth = config.attackerCell.r + config.attackerCell.c;
    const defDepth = config.defenderCell.r + config.defenderCell.c;

    const drawUnit = (
      sprite: ImageData | undefined,
      basePt: { x: number; y: number },
      posPt: { x: number; y: number },
      liftZ: number,
      flash: number,
      ringColor: string,
    ) => {
      // Tactical ground shadow ellipse
      ctx.fillStyle = 'rgba(4, 7, 14, 0.62)';
      ctx.beginPath();
      const shScale = Math.max(0.55, 1 - liftZ / 48);
      ctx.ellipse(basePt.x, basePt.y + 1, Math.round(13 * shScale), Math.round(6 * shScale), 0, 0, Math.PI * 2);
      ctx.fill();

      drawIsoRingCtx(ctx, basePt.x, basePt.y + 1, 14, ringColor, 1);

      if (sprite) {
        const targetH = 44;
        const sc = targetH / Math.max(1, sprite.height);
        const dw = Math.round(sprite.width * sc);
        const dh = Math.round(sprite.height * sc);
        const srcCanvas = tintSpriteCanvas(sprite, flash, [255, 255, 255]);
        ctx.drawImage(
          srcCanvas,
          Math.round(posPt.x - dw / 2),
          Math.round(posPt.y - dh * 0.78),
          dw,
          dh,
        );
      }
    };

    const drawBoth = () => {
      if (atkDepth <= defDepth) {
        drawUnit(atkSprite, atkBase, atkPos, atkLiftZ, 0, 'rgba(56, 189, 248, 0.65)');
        drawUnit(defSprite, defBase, defPos, 0, defFlash, 'rgba(251, 113, 133, 0.65)');
      } else {
        drawUnit(defSprite, defBase, defPos, 0, defFlash, 'rgba(251, 113, 133, 0.65)');
        drawUnit(atkSprite, atkBase, atkPos, atkLiftZ, 0, 'rgba(56, 189, 248, 0.65)');
      }
    };

    drawBoth();

    // 4. Ability VFX Pass (drawn identically onto vfxCanvas AND composited onto mainCanvas!)
    const drawVfx = (targetCtx: CanvasRenderingContext2D) => {
      // Jetpack thrusters + landing dust ring
      if (config.ability === 'jetpack_ambush') {
        if (atkLiftZ > 2) {
          const jetH = 8 + (f % 3) * 3;
          for (const side of [-4, 4]) {
            drawPixelLine(targetCtx, atkPos.x + side, atkPos.y - 6, atkPos.x + side, atkPos.y - 6 + jetH, accStr, 2);
            drawPixelLine(targetCtx, atkPos.x + side, atkPos.y - 6, atkPos.x + side, atkPos.y - 6 + Math.round(jetH * 0.55), '#FFF9E6', 1);
          }
          drawIsoRingCtx(targetCtx, atkBase.x, atkBase.y + 1, 10 + (f % 4) * 3, 'rgba(226,232,240,0.45)', 1);
        }
        if (effF === 16 || effF === 17) {
          drawIsoRingCtx(targetCtx, atkBase.x, atkBase.y + 1, 12 + (effF - 16) * 8, '#E2E8F0', 2);
        }
      }

      // Telegraph laser sightlock for Railgun Snipe
      if (config.ability === 'railgun_snipe' && f >= 1 && f < mf) {
        const lockProgress = f / mf;
        drawPixelLine(targetCtx, muzzleX, muzzleY, targetX, targetY, 'rgba(255, 51, 75, 0.62)', 1, f < mf - 2);
        const reticleR = Math.max(4, Math.round(14 * (1 - lockProgress * 0.65)));
        drawIsoRingCtx(targetCtx, targetX, targetY, reticleR, accStr, 1);
        // Crosshair ticks
        targetCtx.fillStyle = '#FFF1F2';
        targetCtx.fillRect(targetX - reticleR - 2, targetY, 3, 1);
        targetCtx.fillRect(targetX + reticleR, targetY, 3, 1);
      }

      // Muzzle flash star
      if (f >= mf && f <= mf + 2) {
        const mr = f === mf ? 7 : f === mf + 1 ? 5 : 3;
        targetCtx.fillStyle = accStr;
        targetCtx.fillRect(muzzleX - mr, muzzleY - 1, mr * 2 + 1, 3);
        targetCtx.fillRect(muzzleX - 1, muzzleY - mr, 3, mr * 2 + 1);
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.fillRect(muzzleX - Math.round(mr * 0.5), muzzleY - 1, mr + 1, 3);
      }

      // Railgun hyper-beam + sonic shock rings
      if (config.ability === 'railgun_snipe' && f >= mf && f <= hf + stopLen + 3) {
        const fade = f <= hf + stopLen ? 1 : Math.max(0.2, 1 - (f - hf - stopLen) / 4);
        const beamW = f <= hf + stopLen ? 3 : 1;
        drawPixelLine(targetCtx, muzzleX, muzzleY, targetX + dirX * 14, targetY + dirY * 8, accGlowStr, beamW + 2);
        drawPixelLine(targetCtx, muzzleX, muzzleY, targetX + dirX * 10, targetY + dirY * 6, accStr, beamW);
        if (fade > 0.5) {
          drawPixelLine(targetCtx, muzzleX, muzzleY, targetX + dirX * 8, targetY + dirY * 4, '#FFFFFF', 1);
        }
        // Sonic rings along rail beam
        for (let k = 1; k <= 3; k++) {
          const frac = k * 0.25;
          const rx = Math.round(muzzleX + (targetX - muzzleX) * frac);
          const ry = Math.round(muzzleY + (targetY - muzzleY) * frac);
          drawIsoRingCtx(targetCtx, rx, ry, 4 + (f - mf), accStr, 1);
        }
      }

      // Twin Plasma Salvo / Jetpack Volley / Shield Incoming Shot
      if (
        (config.ability === 'plasma_salvo' ||
          config.ability === 'aegis_shield_absorb' ||
          config.ability === 'jetpack_ambush') &&
        f >= mf &&
        f <= hf
      ) {
        const t = Math.min(1, (f - mf) / Math.max(1, hf - mf));
        const bolts = config.ability === 'plasma_salvo' ? [-3, 3] : [0];
        const perpX = -dirY;
        const perpY = dirX;
        for (const off of bolts) {
          const bx = muzzleX + (targetX - muzzleX) * t + perpX * off;
          const by = muzzleY + (targetY - muzzleY) * t + perpY * off;
          const tailT = Math.max(0, t - 0.28);
          const tx = muzzleX + (targetX - muzzleX) * tailT + perpX * off;
          const ty = muzzleY + (targetY - muzzleY) * tailT + perpY * off;
          drawPixelLine(targetCtx, tx, ty, bx, by, accGlowStr, 4);
          drawPixelLine(targetCtx, tx, ty, bx, by, accStr, 2);
          targetCtx.fillStyle = '#FFFFFF';
          targetCtx.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 3, 3);
        }
      }

      // Parabolic Siege Missile Barrage (3 arcing micro-missiles with pixel smoke ribbons!)
      if (config.ability === 'siege_missile_barrage' && f >= mf && f <= hf + 2) {
        const missileSpecs = [
          { delay: 0, arcH: 38, side: -8 },
          { delay: 1, arcH: 48, side: 0 },
          { delay: 2, arcH: 34, side: 8 },
        ];
        for (const ms of missileSpecs) {
          const localF = f - mf - ms.delay;
          const span = Math.max(1, hf - mf);
          if (localF < 0 || localF > span) continue;
          const t = localF / span;
          // Draw smoke ribbon trail
          for (let s = 1; s <= 5; s++) {
            const st = Math.max(0, t - s * 0.08);
            const sx = muzzleX + (targetX - muzzleX) * st + ms.side * Math.sin(st * Math.PI);
            const sy = muzzleY + (targetY - muzzleY) * st - Math.sin(st * Math.PI) * ms.arcH;
            targetCtx.fillStyle = s <= 2 ? accStr : 'rgba(148, 163, 184, 0.55)';
            targetCtx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2);
          }
          const mx = muzzleX + (targetX - muzzleX) * t + ms.side * Math.sin(t * Math.PI);
          const my = muzzleY + (targetY - muzzleY) * t - Math.sin(t * Math.PI) * ms.arcH;
          targetCtx.fillStyle = accStr;
          targetCtx.fillRect(Math.round(mx) - 2, Math.round(my) - 2, 4, 4);
          targetCtx.fillStyle = '#FFFFFF';
          targetCtx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 2, 2);
        }
      }

      // Aegis Hex-Grid Shield Bubble Ripple Absorption!
      if (config.ability === 'aegis_shield_absorb' && f >= hf - 1 && f <= hf + stopLen + 7) {
        const age = Math.max(0, f - hf);
        const shieldR = 22;
        const domeX = defBase.x;
        const domeY = defBase.y - 16;

        // Hex-segmented pixel dome outline
        for (let a = 0; a < 36; a++) {
          const ang = (a / 36) * Math.PI * 2;
          const px = Math.round(domeX + Math.cos(ang) * shieldR);
          const py = Math.round(domeY + Math.sin(ang) * shieldR * 0.85);
          targetCtx.fillStyle = age <= 2 ? '#E0F2FE' : accStr;
          targetCtx.fillRect(px, py, 2, 2);
        }

        // Interior hex lattice cells lighting up as impact ripple expands from hit side!
        const impactEdgeX = domeX - dirX * (shieldR * 0.78);
        const impactEdgeY = domeY - dirY * (shieldR * 0.65);
        const rippleR = 3 + age * 4.5;
        for (let gy = -18; gy <= 18; gy += 6) {
          for (let gx = -18; gx <= 18; gx += 7) {
            const hx = domeX + gx + ((Math.abs(gy) / 6) % 2 === 1 ? 3 : 0);
            const hy = domeY + gy;
            if ((hx - domeX) ** 2 + ((hy - domeY) / 0.85) ** 2 > (shieldR - 2) ** 2) continue;
            const dImp = Math.hypot(hx - impactEdgeX, hy - impactEdgeY);
            const onWave = Math.abs(dImp - rippleR) < 6;
            targetCtx.fillStyle = onWave ? '#FFFFFF' : 'rgba(56, 189, 248, 0.35)';
            targetCtx.fillRect(Math.round(hx) - 1, Math.round(hy), 3, 1);
            targetCtx.fillRect(Math.round(hx), Math.round(hy) - 1, 1, 3);
          }
        }
      }

      // Explosive Impact Burst + Shockwave + Sparks
      if (config.ability !== 'aegis_shield_absorb' && f >= hf && f <= hf + stopLen + 6) {
        const age = Math.max(0, effF - hf);
        const burstR = age === 0 ? 13 : age === 1 ? 18 : Math.max(4, 20 - age * 3);
        drawIsoRingCtx(targetCtx, defBase.x, defBase.y + 1, 10 + age * 5, accStr, age <= 1 ? 2 : 1);

        if (age <= 2) {
          targetCtx.fillStyle = accGlowStr;
          targetCtx.beginPath();
          targetCtx.arc(targetX, targetY, burstR, 0, Math.PI * 2);
          targetCtx.fill();

          targetCtx.fillStyle = '#FFFFFF';
          targetCtx.beginPath();
          targetCtx.arc(targetX, targetY, Math.round(burstR * 0.45), 0, Math.PI * 2);
          targetCtx.fill();
        }

        // Flying pixel sparks
        for (let s = 0; s < 10; s++) {
          const ang = (s / 10) * Math.PI * 2 + config.seed * 0.3;
          const spDist = 5 + age * 5.2 + (s % 3) * 2;
          const sx = Math.round(targetX + Math.cos(ang) * spDist);
          const sy = Math.round(targetY + Math.sin(ang) * spDist * 0.72 + age * age * 0.4);
          targetCtx.fillStyle = s % 2 === 0 ? '#FFFBEB' : accStr;
          targetCtx.fillRect(sx, sy, 2, 2);
        }
      }

      // Floating Pixel Crit / Blocked Damage Numbers!
      if (config.damageNumbersEnabled && f >= hf + stopLen && f <= hf + stopLen + 11) {
        const age = f - (hf + stopLen);
        const rise = Math.round(age * 2.1);
        const label =
          config.ability === 'aegis_shield_absorb'
            ? 'BLOCKED!'
            : abilityDef.isCrit
              ? `-${abilityDef.defaultDamage} CRIT!`
              : `-${abilityDef.defaultDamage}`;
        const textColor =
          config.ability === 'aegis_shield_absorb'
            ? '#38BDF8'
            : abilityDef.isCrit
              ? '#FDE047'
              : '#FFFFFF';
        drawPixelText(targetCtx, label, defPos.x, defPos.y - 44 - rise, textColor, 1);
      }
    };

    drawVfx(vctx);
    ctx.drawImage(vfxCanvas, 0, 0);

    // Hit-stop high-contrast impact frame vignette flash
    if (isHitStop) {
      ctx.strokeStyle = accStr;
      ctx.lineWidth = 2;
      ctx.strokeRect(1 - shakeX, 1 - shakeY, STAGE_W - 2, STAGE_H - 2);
    }

    ctx.restore();

    frames.push({
      frameIndex: f,
      imageData: ctx.getImageData(0, 0, STAGE_W, STAGE_H),
      vfxOnlyImageData: vctx.getImageData(0, 0, STAGE_W, STAGE_H),
      eventMarker,
      shakeX,
      shakeY,
      isHitStop,
      phaseLabel,
    });
  }

  return {
    frames,
    width: STAGE_W,
    height: STAGE_H,
    attackerDir,
    defenderDir,
    abilityDef,
  };
}

/**
 * Generates a drop-in Godot 4 GDScript CombatSequence controller with frame-exact
 * muzzle, hit-stop, screen-shake impulse, and VFX synchronization signals.
 */
export function buildGodotCombatSequenceScript(
  config: BattleDirectorConfig,
  seq: BattleSequenceResult,
): string {
  const ab = seq.abilityDef;
  const hitStopSec = config.hitStopEnabled
    ? (ab.hitStopDuration / Math.max(1, config.fps)).toFixed(3)
    : '0.000';

  return `extends Node2D
# Auto-generated by IsoTide Studio Battle Director
# Ability: ${ab.name} (${config.attackerId} [${seq.attackerDir}] -> ${config.defenderId} [${seq.defenderDir}])

signal muzzle_fired(origin: Vector2, target: Vector2)
signal impact_landed(target: Vector2, damage: int, is_crit: bool)
signal camera_shake_requested(intensity: float)

@export var ability_id: String = "${ab.id}"
@export var fps: float = ${config.fps.toFixed(1)}
@export var total_frames: int = ${config.frameCount}
@export var muzzle_frame: int = ${ab.muzzleFrame}
@export var hit_frame: int = ${ab.hitFrame}
@export var hitstop_duration_sec: float = ${hitStopSec}
@export var shake_peak_px: float = ${config.screenShakeEnabled ? ab.shakePeak.toFixed(1) : '0.0'}
@export var base_damage: int = ${ab.defaultDamage}
@export var is_crit: bool = ${ab.isCrit ? 'true' : 'false'}

var _frame: int = -1
var _elapsed: float = 0.0
var _active: bool = false
var _origin: Vector2 = Vector2.ZERO
var _target: Vector2 = Vector2.ZERO

func trigger_sequence(attacker_pos: Vector2, defender_pos: Vector2) -> void:
\t_origin = attacker_pos
\t_target = defender_pos
\t_frame = -1
\t_elapsed = 0.0
\t_active = true

func _process(delta: float) -> void:
\tif not _active:
\t\treturn
\t_elapsed += delta
\tvar next_frame := int(_elapsed * fps)
\tif next_frame == _frame:
\t\treturn
\t_frame = next_frame
\tif _frame == muzzle_frame:
\t\temit_signal("muzzle_fired", _origin, _target)
\tif _frame == hit_frame:
\t\temit_signal("impact_landed", _target, base_damage, is_crit)
\t\tif shake_peak_px > 0.0:
\t\t\temit_signal("camera_shake_requested", shake_peak_px)
\t\tif hitstop_duration_sec > 0.0:
\t\t\t_apply_hitstop(hitstop_duration_sec)
\tif _frame >= total_frames:
\t\t_active = false

func _apply_hitstop(duration: float) -> void:
\tEngine.time_scale = 0.05
\tawait get_tree().create_timer(duration, true, false, true).timeout
\tEngine.time_scale = 1.0
`;
}
