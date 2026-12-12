import type {
  ArchitectCategory,
  ArchitectConfig,
  ArchitectPaletteTheme,
  VoxelVolume,
} from '../types/studio';
import {
  bakeVoxelAoAndRadiosity,
  createEmptyVoxelVolume,
  setVoxel,
  voxelIdx,
} from './voxelTurntableEngine';

export interface ArchitectPaletteSpec {
  id: ArchitectPaletteTheme;
  label: string;
  swatchHex: string;
  armorLight: [number, number, number];
  armorMid: [number, number, number];
  metalDark: [number, number, number];
  metalMid: [number, number, number];
  neonPrimary: [number, number, number];
  neonSecondary: [number, number, number];
  windowWarm: [number, number, number];
}

export const ARCHITECT_THEMES: ReadonlyArray<ArchitectPaletteSpec> = [
  {
    id: 'ivory_cyan',
    label: 'Boss 68 (Ivory + Cyan)',
    swatchHex: '#38F0FF',
    armorLight: [224, 221, 208],
    armorMid: [176, 174, 162],
    metalDark: [42, 50, 62],
    metalMid: [76, 88, 104],
    neonPrimary: [56, 240, 255],
    neonSecondary: [220, 252, 255],
    windowWarm: [255, 210, 108],
  },
  {
    id: 'ivory_magenta',
    label: 'Tank 37 (Ivory + Magenta)',
    swatchHex: '#F43FE6',
    armorLight: [222, 218, 202],
    armorMid: [172, 168, 154],
    metalDark: [44, 52, 60],
    metalMid: [82, 92, 104],
    neonPrimary: [244, 63, 230],
    neonSecondary: [255, 190, 248],
    windowWarm: [255, 180, 110],
  },
  {
    id: 'steel_amber',
    label: 'Gunmetal + Amber',
    swatchHex: '#F59E0B',
    armorLight: [148, 164, 184],
    armorMid: [96, 112, 134],
    metalDark: [36, 44, 58],
    metalMid: [66, 78, 96],
    neonPrimary: [255, 168, 42],
    neonSecondary: [255, 236, 172],
    windowWarm: [255, 200, 88],
  },
  {
    id: 'plague_toxic',
    label: 'Dark Slate + Toxic',
    swatchHex: '#4ADE80',
    armorLight: [118, 132, 120],
    armorMid: [76, 90, 82],
    metalDark: [30, 38, 36],
    metalMid: [56, 68, 64],
    neonPrimary: [74, 222, 128],
    neonSecondary: [190, 255, 190],
    windowWarm: [163, 230, 53],
  },
];

export const ARCHITECT_CATEGORIES: ReadonlyArray<{
  id: ArchitectCategory;
  label: string;
  desc: string;
}> = [
  {
    id: 'scifi_bunker',
    label: 'Sci-Fi Military Bunker',
    desc: 'Armored compound with firing slits, blast doors, radar domes & ruin damage',
  },
  {
    id: 'cyber_tower',
    label: 'Cyberpunk Neon Tower',
    desc: 'Multi-floor modular skyscraper with lit windows, neon signs & roof billboards',
  },
  {
    id: 'industrial_factory',
    label: 'Industrial Factory',
    desc: 'Twin smokestacks, sawtooth bays, pressurized silos & glowing furnace vents',
  },
  {
    id: 'kitbash_mech',
    label: 'Kitbashed Boss Mech',
    desc: 'Infinite Boss_68-styled heavy walkers with randomized armor, cannons & 360° torso',
  },
  {
    id: 'kitbash_tank',
    label: 'Kitbashed Plasma Tank',
    desc: 'Infinite Tank_37-styled plasma tanks with randomized barrels, pods & 360° turret',
  },
];

export const DEFAULT_ARCHITECT_CONFIG: ArchitectConfig = {
  category: 'scifi_bunker',
  seed: 6837,
  floors: 3,
  damageLevel: 15,
  neonDensity: 75,
  theme: 'ivory_cyan',
  addRoofProps: true,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillBox(
  vol: VoxelVolume,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  rgb: [number, number, number],
  occType: 0 | 1 | 2 | 3 = 1,
  partId: 0 | 1 = 0,
  panelShade = false,
): void {
  const minX = Math.round(Math.min(x0, x1));
  const maxX = Math.round(Math.max(x0, x1));
  const minY = Math.round(Math.min(y0, y1));
  const maxY = Math.round(Math.max(y0, y1));
  const minZ = Math.round(Math.min(z0, z1));
  const maxZ = Math.round(Math.max(z0, z1));
  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        let delta = 0;
        if (panelShade) {
          const seam =
            x === minX || x === maxX || y === minY || y === maxY || z === minZ || z === maxZ;
          delta = seam ? -11 : ((x + y + z) & 1) === 0 ? 4 : 0;
        }
        setVoxel(
          vol,
          x,
          y,
          z,
          rgb[0] + delta,
          rgb[1] + delta,
          rgb[2] + delta,
          occType,
          partId,
        );
      }
    }
  }
}

function fillCylY(
  vol: VoxelVolume,
  cx: number,
  y0: number,
  y1: number,
  cz: number,
  radius: number,
  rgb: [number, number, number],
  occType: 0 | 1 | 2 | 3 = 1,
  partId: 0 | 1 = 0,
): void {
  const r2 = radius * radius;
  const rc = Math.ceil(radius);
  for (let y = Math.round(y0); y <= Math.round(y1); y++) {
    for (let dz = -rc; dz <= rc; dz++) {
      for (let dx = -rc; dx <= rc; dx++) {
        if (dx * dx + dz * dz <= r2 + 0.15) {
          setVoxel(vol, cx + dx, y, cz + dz, rgb[0], rgb[1], rgb[2], occType, partId);
        }
      }
    }
  }
}

/**
 * Carves realistic battle-damage blast craters, scorched edges, and fallen rubble onto any VoxelVolume!
 */
function applyBattleDamage(
  vol: VoxelVolume,
  damageLevel: number,
  rand: () => number,
  isBuilding: boolean,
): void {
  if (damageLevel <= 2) return;
  const craterCount = Math.max(1, Math.round((damageLevel / 100) * (isBuilding ? 9 : 5)));
  const maxRad = isBuilding ? 3.5 + (damageLevel / 100) * 5.2 : 1.8 + (damageLevel / 100) * 2.8;

  for (let i = 0; i < craterCount; i++) {
    const cx = Math.round(10 + rand() * 20);
    const cy = Math.round((isBuilding ? 8 : 10) + rand() * (isBuilding ? 24 : 18));
    const cz = Math.round(10 + rand() * 20);
    const rad = maxRad * (0.65 + rand() * 0.55);
    const rOuter = rad + 1.4;
    const rc = Math.ceil(rOuter);

    for (let dy = -rc; dy <= rc; dy++) {
      for (let dz = -rc; dz <= rc; dz++) {
        for (let dx = -rc; dx <= rc; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          const z = cz + dz;
          if (x < 0 || x >= vol.sizeX || y <= 2 || y >= vol.sizeY || z < 0 || z >= vol.sizeZ) {
            continue;
          }
          const idx = voxelIdx(vol, x, y, z);
          if (vol.occ[idx] === 0) continue;

          const d = Math.hypot(dx, dy * 1.15, dz) + (rand() - 0.5) * 0.9;
          if (d < rad) {
            // Blast away voxel
            vol.occ[idx] = 0;
          } else if (d < rOuter && vol.occ[idx] !== 2) {
            // Scorch exposed blast rim
            vol.rgb[idx * 3] = Math.round(vol.rgb[idx * 3] * 0.52);
            vol.rgb[idx * 3 + 1] = Math.round(vol.rgb[idx * 3 + 1] * 0.48);
            vol.rgb[idx * 3 + 2] = Math.round(vol.rgb[idx * 3 + 2] * 0.46);
            // Occasional glowing ember spark inside heavy ruin craters
            if (damageLevel >= 55 && rand() < 0.08) {
              vol.occ[idx] = 2;
              vol.rgb[idx * 3] = 255;
              vol.rgb[idx * 3 + 1] = 110;
              vol.rgb[idx * 3 + 2] = 40;
            }
          }
        }
      }
    }
  }

  // Scatter crisp ground rubble chunks around damaged buildings
  if (isBuilding && damageLevel >= 20) {
    const rubbleCount = Math.round((damageLevel / 100) * 26);
    for (let k = 0; k < rubbleCount; k++) {
      const rx = Math.round(7 + rand() * 26);
      const rz = Math.round(7 + rand() * 26);
      setVoxel(vol, rx, 3, rz, 74, 82, 96, 1, 0);
      if (rand() < 0.4) setVoxel(vol, rx, 4, rz, 98, 106, 118, 1, 0);
    }
  }
}

/**
 * Generates an infinite seeded 3D Voxel Architecture or Kitbashed Mech/Tank model
 * styled directly after the user's Boss_68 & Tank_37 ivory/gunmetal/neon art direction!
 */
export function generateProceduralArchitecture(cfg: ArchitectConfig): VoxelVolume {
  const rand = mulberry32(Math.max(1, Math.floor(cfg.seed)));
  const pal = ARCHITECT_THEMES.find((t) => t.id === cfg.theme) ?? ARCHITECT_THEMES[0];
  const neonProb = cfg.neonDensity / 100;
  const cx = 20;
  const cz = 20;

  if (cfg.category === 'scifi_bunker') {
    const vol = createEmptyVoxelVolume(40, 40, 40, false);
    const tiers = Math.max(1, Math.min(4, cfg.floors));
    const baseHalf = 11 + Math.min(2, Math.floor(tiers / 2));

    // Reinforced armored foundation pad
    fillBox(vol, cx - 14, 0, cz - 14, cx + 14, 2, cz + 14, pal.metalDark, 1, 0, true);
    fillBox(vol, cx - baseHalf - 1, 3, cz - baseHalf - 1, cx + baseHalf + 1, 4, cz + baseHalf + 1, pal.metalMid, 3, 0);

    // Tiered sloped ceramic-ivory bunker fortress
    let curY = 5;
    for (let t = 0; t < tiers; t++) {
      const hw = Math.max(5, baseHalf - t * 2);
      const tierH = t === 0 ? 7 : 5;
      fillBox(vol, cx - hw, curY, cz - hw, cx + hw, curY + tierH, cz + hw, pal.armorMid, 1, 0, true);
      // Corner heavy steel buttress ribs
      for (const sx of [-hw, hw]) {
        for (const sz of [-hw, hw]) {
          fillBox(
            vol,
            cx + sx - (sx > 0 ? 1 : 0),
            curY,
            cz + sz - (sz > 0 ? 1 : 0),
            cx + sx + (sx < 0 ? 1 : 0),
            curY + tierH + 1,
            cz + sz + (sz < 0 ? 1 : 0),
            pal.armorLight,
            3,
            0,
          );
        }
      }

      // Recessed glowing visor firing slits on all 4 sides
      if (neonProb > 0.1) {
        const slitY = curY + Math.floor(tierH * 0.58);
        const slitW = Math.max(2, hw - 3);
        fillBox(vol, cx - slitW, slitY, cz + hw, cx + slitW, slitY, cz + hw, pal.neonPrimary, 2, 0);
        fillBox(vol, cx + hw, slitY, cz - slitW, cx + hw, slitY, cz + slitW, pal.neonPrimary, 2, 0);
        if (rand() < neonProb) {
          fillBox(vol, cx - slitW, slitY, cz - hw, cx + slitW, slitY, cz - hw, pal.neonPrimary, 2, 0);
          fillBox(vol, cx - hw, slitY, cz - slitW, cx - hw, slitY, cz + slitW, pal.neonPrimary, 2, 0);
        }
      }

      // Heavy armored front blast door on ground tier
      if (t === 0) {
        fillBox(vol, cx - 3, 5, cz + hw, cx + 3, 10, cz + hw + 1, pal.metalDark, 3, 0, true);
        fillBox(vol, cx - 2, 6, cz + hw + 1, cx + 2, 9, cz + hw + 1, pal.metalMid, 3, 0);
        if (neonProb > 0.25) {
          setVoxel(vol, cx - 3, 10, cz + hw + 1, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 0);
          setVoxel(vol, cx + 3, 10, cz + hw + 1, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 0);
        }
      }

      curY += tierH + 1;
    }

    // Optional roof military radar dome, comms mast & automated turret pillbox
    if (cfg.addRoofProps) {
      const roofY = Math.min(34, curY);
      const domeSide = rand() > 0.5 ? -3 : 3;
      fillCylY(vol, cx + domeSide, roofY, roofY + 2, cz - 2, 3.2, pal.armorLight, 3, 0);
      fillCylY(vol, cx + domeSide, roofY + 3, roofY + 3, cz - 2, 2.0, pal.metalMid, 3, 0);
      // Twin tactical antennas with glowing tips
      const antX = cx - domeSide;
      fillBox(vol, antX, roofY, cz + 1, antX, Math.min(38, roofY + 6), cz + 1, pal.metalMid, 3, 0);
      setVoxel(vol, antX, Math.min(39, roofY + 7), cz + 1, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 0);
      if (rand() > 0.35) {
        fillBox(vol, antX - 2, roofY, cz - 2, antX - 2, Math.min(37, roofY + 4), cz - 2, pal.metalMid, 3, 0);
        setVoxel(vol, antX - 2, Math.min(38, roofY + 5), cz - 2, pal.neonSecondary[0], pal.neonSecondary[1], pal.neonSecondary[2], 2, 0);
      }
    }

    applyBattleDamage(vol, cfg.damageLevel, rand, true);
    return bakeVoxelAoAndRadiosity(vol);
  }

  if (cfg.category === 'cyber_tower') {
    const vol = createEmptyVoxelVolume(40, 40, 40, false);
    const floors = Math.max(1, Math.min(4, cfg.floors));
    const floorH = 6;
    const totalH = Math.min(30, 4 + floors * floorH);

    // Wet street curb base
    fillBox(vol, cx - 13, 0, cz - 13, cx + 13, 2, cz + 13, pal.metalDark, 1, 0, true);
    fillBox(vol, cx - 11, 3, cz - 11, cx + 11, 3, cz + 11, pal.metalMid, 1, 0);

    // Modular multi-floor tower with slight upper setback!
    for (let f = 0; f < floors; f++) {
      const y0 = 4 + f * floorH;
      const y1 = Math.min(33, y0 + floorH - 1);
      const setback = f >= 2 ? 1 : 0;
      const hw = 9 - setback;

      fillBox(vol, cx - hw, y0, cz - hw, cx + hw, y1, cz + hw, f % 2 === 0 ? pal.metalMid : pal.armorMid, 1, 0, true);
      // Ledge trim
      fillBox(vol, cx - hw - 1, y1, cz - hw - 1, cx + hw + 1, y1, cz + hw + 1, pal.metalDark, 3, 0);

      // Lit warm/neon windows along all 4 walls
      for (let wx = -hw + 2; wx <= hw - 2; wx += 2) {
        for (const wy of [y0 + 2, y0 + 3]) {
          const winCol = rand() < 0.25 ? pal.neonPrimary : pal.windowWarm;
          if (rand() < 0.35 + neonProb * 0.6) {
            setVoxel(vol, cx + wx, wy, cz + hw, winCol[0], winCol[1], winCol[2], 2, 0);
          }
          if (rand() < 0.35 + neonProb * 0.6) {
            setVoxel(vol, cx + hw, wy, cz + wx, winCol[0], winCol[1], winCol[2], 2, 0);
          }
          if (rand() < 0.35 + neonProb * 0.6) {
            setVoxel(vol, cx - hw, wy, cz + wx, winCol[0], winCol[1], winCol[2], 2, 0);
          }
          if (rand() < 0.35 + neonProb * 0.6) {
            setVoxel(vol, cx + wx, wy, cz - hw, winCol[0], winCol[1], winCol[2], 2, 0);
          }
        }
      }
    }

    // Hanging vertical neon blade signage (casts genuine 3D radiosity onto tower wall!)
    if (neonProb > 0.15) {
      const signH = Math.min(totalH - 2, 16 + Math.floor(rand() * 8));
      const signSide = rand() > 0.5 ? 1 : -1;
      fillBox(vol, cx + signSide * 10, 10, cz + 2, cx + signSide * 12, signH, cz + 4, pal.metalDark, 3, 0);
      fillBox(vol, cx + signSide * 12, 11, cz + 3, cx + signSide * 12, signH - 1, cz + 3, pal.neonPrimary, 2, 0);
      fillBox(vol, cx + signSide * 11, 11, cz + 4, cx + signSide * 11, signH - 1, cz + 4, pal.neonSecondary, 2, 0);
    }

    if (cfg.addRoofProps) {
      const roofY = Math.min(34, 4 + floors * floorH);
      // Rooftop glowing holographic billboard
      if (neonProb > 0.2) {
        fillBox(vol, cx - 5, roofY, cz + 6, cx + 5, Math.min(38, roofY + 5), cz + 6, pal.metalDark, 3, 0);
        fillBox(vol, cx - 4, roofY + 1, cz + 7, cx + 4, Math.min(37, roofY + 4), cz + 7, pal.neonPrimary, 2, 0);
      }
      // HVAC boxes + blinking spire
      fillBox(vol, cx - 6, roofY, cz - 6, cx - 1, Math.min(36, roofY + 3), cz - 1, pal.armorLight, 3, 0, true);
      fillBox(vol, cx + 3, roofY, cz - 5, cx + 3, Math.min(38, roofY + 6), cz - 5, pal.armorLight, 3, 0);
      setVoxel(vol, cx + 3, Math.min(39, roofY + 7), cz - 5, 255, 64, 96, 2, 0);
    }

    applyBattleDamage(vol, cfg.damageLevel, rand, true);
    return bakeVoxelAoAndRadiosity(vol);
  }

  if (cfg.category === 'industrial_factory') {
    const vol = createEmptyVoxelVolume(40, 40, 40, false);
    const sizeScale = Math.max(1, Math.min(4, cfg.floors));
    const bayH = 10 + sizeScale * 2;

    // Industrial steel concrete slab
    fillBox(vol, cx - 14, 0, cz - 14, cx + 14, 2, cz + 14, pal.metalDark, 1, 0, true);

    // Main factory hall
    fillBox(vol, cx - 11, 3, cz - 8, cx + 6, bayH, cz + 9, pal.metalMid, 1, 0, true);
    // Sawtooth corrugated roof ridges
    for (let rx = -10; rx <= 5; rx += 5) {
      fillBox(vol, cx + rx, bayH + 1, cz - 7, cx + rx + 3, bayH + 2, cz + 8, pal.armorMid, 3, 0);
      fillBox(vol, cx + rx, bayH + 3, cz - 7, cx + rx + 1, bayH + 3, cz + 8, pal.armorLight, 3, 0);
    }

    // Twin cylindrical pressurized fuel silos on +X flank!
    for (const sz of [-5, 4]) {
      fillCylY(vol, cx + 10, 3, bayH + 2, cz + sz, 3.6, pal.armorLight, 3, 0);
      if (neonProb > 0.2) {
        fillCylY(vol, cx + 10, bayH - 2, bayH - 2, cz + sz, 3.8, pal.neonPrimary, 2, 0);
      }
    }

    // Glowing furnace intake vents & loading bay door
    fillBox(vol, cx - 8, 4, cz + 9, cx - 1, 9, cz + 10, pal.metalDark, 3, 0);
    if (neonProb > 0.15) {
      fillBox(vol, cx - 7, 5, cz + 10, cx - 2, 7, cz + 10, pal.neonPrimary, 2, 0);
      fillBox(vol, cx - 11, 7, cz - 4, cx - 11, 9, cz + 4, pal.windowWarm, 2, 0);
    }

    // Tall twin industrial smokestacks
    if (cfg.addRoofProps) {
      const stackTop = Math.min(37, bayH + 12);
      fillCylY(vol, cx - 8, bayH, stackTop, cz - 5, 2.2, pal.metalDark, 3, 0);
      fillCylY(vol, cx - 2, bayH, stackTop - 3, cz - 5, 2.0, pal.metalDark, 3, 0);
      if (neonProb > 0.25) {
        fillCylY(vol, cx - 8, stackTop - 1, stackTop - 1, cz - 5, 2.4, pal.neonPrimary, 2, 0);
        fillCylY(vol, cx - 2, stackTop - 4, stackTop - 4, cz - 5, 2.2, pal.neonPrimary, 2, 0);
      }
    }

    applyBattleDamage(vol, cfg.damageLevel, rand, true);
    return bakeVoxelAoAndRadiosity(vol);
  }

  if (cfg.category === 'kitbash_mech') {
    // Procedural infinite BOSS_68-styled Heavy Siege Mech with independent 360° upper torso!
    const vol = createEmptyVoxelVolume(40, 40, 40, true);
    vol.turretPivotX = cx;
    vol.turretPivotZ = cz;

    const bulk = Math.max(0, Math.min(3, cfg.floors - 1)); // size class 0..3
    const legSpan = 5 + (bulk >= 2 ? 1 : 0);
    const hasShoulderPods = rand() > 0.35;
    const twinCannons = rand() > 0.4;
    const dorsalAntennas = cfg.addRoofProps;

    // PART 0: Heavy armored Boss_68 Legs & Pelvis
    for (const side of [-1, 1]) {
      const lx = cx + side * legSpan;
      // Heavy grounded mech boots
      fillBox(vol, lx - 3, 1, cz - 4, lx + 3, 3, cz + 5, pal.metalDark, 3, 0, true);
      fillBox(vol, lx - 2, 2, cz + 4, lx + 2, 3, cz + 6, pal.armorMid, 3, 0);
      // Ivory ceramic shin greaves
      fillBox(vol, lx - 2, 4, cz - 2, lx + 2, 11, cz + 3, pal.armorLight, 3, 0, true);
      // Knee armor guard + glowing cyan/magenta knee slit
      fillBox(vol, lx - 2, 9, cz + 3, lx + 2, 11, cz + 3, pal.metalMid, 3, 0);
      if (neonProb > 0.35) {
        setVoxel(vol, lx, 10, cz + 4, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 0);
      }
      // Thighs
      fillBox(vol, lx - 2, 11, cz - 3, lx + 2, 15, cz + 2, pal.metalDark, 3, 0);
    }
    // Pelvis & waist ring
    fillBox(vol, cx - legSpan - 1, 14, cz - 3, cx + legSpan + 1, 17, cz + 3, pal.metalDark, 3, 0, true);
    fillBox(vol, cx - 3, 14, cz + 3, cx + 3, 17, cz + 4, pal.armorLight, 3, 0);

    // PART 1: Independent 360° Rotating Heavy Siege Torso, Pauldrons & Forearm Cannons!
    const torsoW = 6 + (bulk >= 1 ? 1 : 0);
    fillBox(vol, cx - torsoW, 18, cz - 5, cx + torsoW, 28, cz + 5, pal.armorLight, 3, 1, true);
    fillBox(vol, cx - torsoW + 1, 19, cz - 6, cx + torsoW - 1, 27, cz + 6, pal.armorLight, 3, 1, true);
    // Chest reactor core vent
    if (neonProb > 0.15) {
      fillBox(vol, cx - 2, 20, cz + 6, cx + 2, 21, cz + 6, pal.neonPrimary, 2, 1);
      setVoxel(vol, cx, 20, cz + 6, pal.neonSecondary[0], pal.neonSecondary[1], pal.neonSecondary[2], 2, 1);
    }

    // Armored Helmet Head + Signature V-Shaped Glowing Visor (Boss_68 homage!)
    fillBox(vol, cx - 4, 28, cz - 3, cx + 4, 33, cz + 4, pal.armorLight, 3, 1, true);
    fillBox(vol, cx - 3, 29, cz + 4, cx + 3, 31, cz + 4, pal.metalDark, 3, 1);
    fillBox(vol, cx - 3, 30, cz + 4, cx + 3, 31, cz + 4, pal.neonPrimary, 2, 1);
    setVoxel(vol, cx, 29, cz + 4, pal.neonSecondary[0], pal.neonSecondary[1], pal.neonSecondary[2], 2, 1);

    // Massive Ceramic Shoulder Pauldrons
    const pauldronW = 4 + (bulk >= 2 ? 1 : 0);
    for (const side of [-1, 1]) {
      const px0 = side > 0 ? cx + torsoW + 1 : cx - torsoW - pauldronW;
      const px1 = side > 0 ? cx + torsoW + pauldronW : cx - torsoW - 1;
      fillBox(vol, px0, 21, cz - 4, px1, 30, cz + 4, pal.armorLight, 3, 1, true);
      if (neonProb > 0.25) {
        const edgeX = side > 0 ? px1 : px0;
        fillBox(vol, edgeX, 25, cz - 1, edgeX, 27, cz + 1, pal.neonPrimary, 2, 1);
      }

      // Heavy Charcoal Forearm Siege Cannons!
      const armX = side > 0 ? cx + torsoW + 2 : cx - torsoW - 2;
      fillBox(vol, armX - 2, 14, cz - 2, armX + 2, 21, cz + 3, pal.metalDark, 3, 1);
      const barrelLen = twinCannons || side > 0 ? 11 + Math.floor(rand() * 3) : 8;
      fillBox(vol, armX - 2, 13, cz + 2, armX + 2, 18, cz + barrelLen, pal.metalDark, 3, 1, true);
      fillBox(vol, armX - 1, 14, cz + 3, armX + 1, 17, cz + 6, pal.armorLight, 3, 1);
      if (neonProb > 0.2) {
        setVoxel(vol, armX, 16, cz + barrelLen, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 1);
        setVoxel(vol, armX, 15, cz + barrelLen, pal.neonSecondary[0], pal.neonSecondary[1], pal.neonSecondary[2], 2, 1);
      }
    }

    // Rear Backpack + Glowing Cyan Reactor Vent + Twin Dorsal Antennas / Missile Pods
    fillBox(vol, cx - 5, 19, cz - 9, cx + 5, 29, cz - 6, pal.armorMid, 3, 1, true);
    fillBox(vol, cx - 2, 21, cz - 9, cx + 2, 26, cz - 9, pal.neonPrimary, 2, 1);
    if (dorsalAntennas) {
      for (const side of [-1, 1]) {
        const ax = cx + side * 4;
        fillBox(vol, ax, 29, cz - 7, ax, 37, cz - 7, pal.metalMid, 3, 1);
        setVoxel(vol, ax, 38, cz - 7, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 1);
      }
    }
    if (hasShoulderPods) {
      fillBox(vol, cx - torsoW - 3, 31, cz - 3, cx - torsoW + 1, 35, cz + 2, pal.metalDark, 3, 1, true);
      setVoxel(vol, cx - torsoW - 2, 33, cz + 2, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 1);
      setVoxel(vol, cx - torsoW, 33, cz + 2, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 1);
    }

    applyBattleDamage(vol, cfg.damageLevel, rand, false);
    return bakeVoxelAoAndRadiosity(vol);
  }

  // --- CATEGORY 5: KITBASHED TANK_37-STYLED PLASMA TANK (360° ROTATING TURRET!) ---
  const vol = createEmptyVoxelVolume(40, 40, 40, true);
  vol.turretPivotX = cx;
  vol.turretPivotZ = cz;

  const hullBulk = Math.max(0, Math.min(3, cfg.floors - 1));
  const twinBarrel = rand() > 0.55;
  const sideMissilePods = rand() > 0.45;

  // PART 0: Heavy Armored Track Pods + Ivory Reactive Armor Skirts (Tank_37 homage!)
  for (const side of [-1, 1]) {
    const tx = cx + side * (8 + (hullBulk >= 2 ? 1 : 0));
    // Dark steel tracks & roadwheels
    fillBox(vol, tx - 2, 1, cz - 12, tx + 2, 6, cz + 12, pal.metalDark, 3, 0, true);
    // Ceramic ivory upper track fenders
    fillBox(vol, tx - 2, 6, cz - 9, tx + 2, 10, cz + 10, pal.armorLight, 3, 0, true);
    // Glowing front headlights & rear thruster vents
    if (neonProb > 0.15) {
      fillBox(vol, tx - 1, 7, cz + 11, tx + 1, 8, cz + 11, pal.neonPrimary, 2, 0);
      fillBox(vol, tx - 1, 6, cz - 12, tx + 1, 7, cz - 12, pal.neonPrimary, 2, 0);
    }
  }
  // Central sloped armored hull + glowing rear plasma thruster nozzles
  fillBox(vol, cx - 7, 4, cz - 11, cx + 7, 10, cz + 10, pal.armorMid, 3, 0, true);
  fillBox(vol, cx - 6, 9, cz - 8, cx + 6, 11, cz + 8, pal.armorLight, 3, 0, true);
  if (neonProb > 0.15) {
    fillBox(vol, cx - 4, 5, cz - 12, cx - 2, 8, cz - 12, pal.neonPrimary, 2, 0);
    fillBox(vol, cx + 2, 5, cz - 12, cx + 4, 8, cz - 12, pal.neonPrimary, 2, 0);
  }

  // PART 1: Independent 360° Rotating Ceramic Plasma Turret!
  fillCylY(vol, cx, 11, 12, cz, 6.2, pal.metalDark, 3, 1);
  fillBox(vol, cx - 6, 12, cz - 7, cx + 6, 18, cz + 5, pal.armorLight, 3, 1, true);
  fillBox(vol, cx - 5, 18, cz - 5, cx + 5, 20, cz + 3, pal.armorLight, 3, 1);
  // Turret rear bustle & glowing reactor vents
  fillBox(vol, cx - 5, 13, cz - 10, cx + 5, 18, cz - 7, pal.metalDark, 3, 1, true);
  if (neonProb > 0.2) {
    fillBox(vol, cx - 4, 15, cz - 10, cx + 4, 16, cz - 10, pal.neonPrimary, 2, 1);
  }

  // Glowing Plasma Cannon Barrel(s) — signature neon core tube + dark muzzle brake!
  const barrelLen = 15 + Math.floor(rand() * 3);
  if (twinBarrel) {
    for (const bx of [cx - 2, cx + 2]) {
      fillBox(vol, bx - 1, 14, cz + 5, bx, 16, cz + 7, pal.metalDark, 3, 1);
      fillBox(vol, bx - 1, 14, cz + 8, bx, 16, cz + barrelLen - 3, pal.neonPrimary, 2, 1);
      fillBox(vol, bx - 1, 14, cz + barrelLen - 2, bx, 16, cz + barrelLen, pal.metalDark, 3, 1);
    }
  } else {
    // Iconic heavy central plasma barrel like Tank_37!
    fillBox(vol, cx - 2, 14, cz + 5, cx + 2, 17, cz + 8, pal.metalDark, 3, 1);
    fillBox(vol, cx - 1, 14, cz + 9, cx + 1, 16, cz + barrelLen - 3, pal.neonPrimary, 2, 1);
    fillBox(vol, cx, 15, cz + 9, cx, 16, cz + barrelLen - 3, pal.neonSecondary, 2, 1);
    fillBox(vol, cx - 2, 14, cz + barrelLen - 2, cx + 2, 17, cz + barrelLen, pal.metalDark, 3, 1);
  }

  // Optional side turret armor pods & twin whip antennas
  if (sideMissilePods) {
    for (const side of [-1, 1]) {
      fillBox(vol, cx + side * 7, 13, cz - 4, cx + side * 8, 17, cz + 1, pal.metalDark, 3, 1);
      setVoxel(vol, cx + side * 8, 15, cz + 1, pal.neonPrimary[0], pal.neonPrimary[1], pal.neonPrimary[2], 2, 1);
    }
  }
  if (cfg.addRoofProps) {
    fillBox(vol, cx - 3, 20, cz - 8, cx - 3, 27, cz - 8, pal.metalDark, 3, 1);
    fillBox(vol, cx + 3, 20, cz - 8, cx + 3, 26, cz - 8, pal.metalDark, 3, 1);
  }

  applyBattleDamage(vol, cfg.damageLevel, rand, false);
  return bakeVoxelAoAndRadiosity(vol);
}

/**
 * Generates a ready-to-drop Godot 4 Prefab (.tscn) with exact Isometric CollisionPolygon2D,
 * Shadow-Casting LightOccluder2D, and CanvasTexture PBR Sprite2D (Albedo + True 3D Normals)!
 */
export function buildGodotArchitectPrefabTscn(
  assetSlug: string,
  frameSize: number,
  category: ArchitectCategory,
): string {
  const isUnit = category === 'kitbash_mech' || category === 'kitbash_tank';
  const rootType = isUnit ? 'CharacterBody2D' : 'StaticBody2D';
  const rx = Math.round(frameSize * 0.36);
  const ry = Math.round(frameSize * 0.18);
  const cy = Math.round(frameSize * 0.24);

  return `[gd_scene load_steps=6 format=3]

; Generated by IsoTide Studio — Procedural Isometric Architect
; Asset: ${assetSlug} | Category: ${category} | Frame: ${frameSize}x${frameSize}px

[ext_resource type="Texture2D" path="res://assets/${assetSlug}_albedo.png" id="1_albedo"]
[ext_resource type="Texture2D" path="res://assets/${assetSlug}_normal.png" id="2_normal"]

[sub_resource type="CanvasTexture" id="CanvasTexture_pbr"]
diffuse_texture = ExtResource("1_albedo")
normal_texture = ExtResource("2_normal")
specular_shininess = 0.68

[sub_resource type="AtlasTexture" id="AtlasTexture_SE"]
atlas = SubResource("CanvasTexture_pbr")
region = Rect2(0, 0, ${frameSize}, ${frameSize})

[sub_resource type="OccluderPolygon2D" id="OccluderPolygon2D_iso"]
polygon = PackedVector2Array(0, ${cy - ry}, ${rx}, ${cy}, 0, ${cy + ry}, ${-rx}, ${cy})

[node name="${assetSlug}" type="${rootType}"]
y_sort_enabled = true

[node name="Sprite2D" type="Sprite2D" parent="."]
texture_filter = 1
texture = SubResource("AtlasTexture_SE")

[node name="CollisionPolygon2D" type="CollisionPolygon2D" parent="."]
polygon = PackedVector2Array(0, ${cy - ry}, ${rx}, ${cy}, 0, ${cy + ry}, ${-rx}, ${cy})

[node name="LightOccluder2D" type="LightOccluder2D" parent="."]
occluder = SubResource("OccluderPolygon2D_iso")
`;
}
