import type {
  RenderedVoxelFrame,
  VoxelInflationProfile,
  VoxelModelPresetId,
  VoxelRenderConfig,
  VoxelVolume,
} from '../types/studio';

const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

// Face normal lookup for hit face codes 0..5
export const FACE_NORMALS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 0],   // 0: +X
  [-1, 0, 0],  // 1: -X
  [0, 1, 0],   // 2: +Y
  [0, -1, 0],  // 3: -Y
  [0, 0, 1],   // 4: +Z
  [0, 0, -1],  // 5: -Z
];

export const ISO_8_DIRECTIONS: ReadonlyArray<{ id: string; label: string; yawDeg: number }> = [
  { id: 'SE', label: 'SE', yawDeg: 45 },
  { id: 'S', label: 'S', yawDeg: 0 },
  { id: 'SW', label: 'SW', yawDeg: 315 },
  { id: 'W', label: 'W', yawDeg: 270 },
  { id: 'NW', label: 'NW', yawDeg: 225 },
  { id: 'N', label: 'N', yawDeg: 180 },
  { id: 'NE', label: 'NE', yawDeg: 135 },
  { id: 'E', label: 'E', yawDeg: 90 },
];

export const DEFAULT_VOXEL_RENDER_CONFIG: VoxelRenderConfig = {
  canvasSize: 96,
  yawDeg: 35,
  pitchDeg: 30,
  turretYawDeg: 0,
  sunYawDeg: -48,
  sunElevDeg: 52,
  selfShadows: true,
  aoStrength: 78,
  radiosityStrength: 105,
  bayerDither: true,
  celBands: 4,
  silhouetteOutline: true,
  interiorCreases: true,
  rimLight: true,
  ambientLevel: 32,
  nightMode: false,
};

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function voxelIdx(vol: VoxelVolume, x: number, y: number, z: number): number {
  return (y * vol.sizeZ + z) * vol.sizeX + x;
}

export function unpackVoxelIdx(
  vol: VoxelVolume,
  idx: number,
): { x: number; y: number; z: number } {
  const x = idx % vol.sizeX;
  const rem = Math.floor(idx / vol.sizeX);
  const z = rem % vol.sizeZ;
  const y = Math.floor(rem / vol.sizeZ);
  return { x, y, z };
}

export function createEmptyVoxelVolume(
  sizeX = 40,
  sizeY = 40,
  sizeZ = 40,
  hasTurret = false,
): VoxelVolume {
  const total = sizeX * sizeY * sizeZ;
  return {
    sizeX,
    sizeY,
    sizeZ,
    occ: new Uint8Array(total),
    rgb: new Uint8Array(total * 3),
    part: new Uint8Array(total),
    ao: new Float32Array(total).fill(1),
    radiosity: new Float32Array(total * 3),
    turretPivotX: sizeX * 0.5,
    turretPivotZ: sizeZ * 0.5,
    hasTurret,
  };
}

export function cloneVoxelVolume(src: VoxelVolume): VoxelVolume {
  return {
    sizeX: src.sizeX,
    sizeY: src.sizeY,
    sizeZ: src.sizeZ,
    occ: new Uint8Array(src.occ),
    rgb: new Uint8Array(src.rgb),
    part: new Uint8Array(src.part),
    ao: new Float32Array(src.ao),
    radiosity: new Float32Array(src.radiosity),
    turretPivotX: src.turretPivotX,
    turretPivotZ: src.turretPivotZ,
    hasTurret: src.hasTurret,
  };
}

export function setVoxel(
  vol: VoxelVolume,
  x: number,
  y: number,
  z: number,
  r: number,
  g: number,
  b: number,
  occType: 0 | 1 | 2 | 3 = 1,
  partId: 0 | 1 = 0,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iz = Math.round(z);
  if (ix < 0 || ix >= vol.sizeX || iy < 0 || iy >= vol.sizeY || iz < 0 || iz >= vol.sizeZ) {
    return;
  }
  const idx = voxelIdx(vol, ix, iy, iz);
  vol.occ[idx] = occType;
  vol.part[idx] = partId;
  vol.rgb[idx * 3] = clampByte(r);
  vol.rgb[idx * 3 + 1] = clampByte(g);
  vol.rgb[idx * 3 + 2] = clampByte(b);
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
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const minZ = Math.min(z0, z1);
  const maxZ = Math.max(z0, z1);
  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        let delta = 0;
        if (panelShade) {
          const isSeam =
            x === minX || x === maxX || y === minY || y === maxY || z === minZ || z === maxZ;
          delta = isSeam ? -10 : ((x + y + z) & 1) === 0 ? 4 : 0;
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

function fillCylinderY(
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
  const rCeil = Math.ceil(radius);
  for (let y = y0; y <= y1; y++) {
    for (let dz = -rCeil; dz <= rCeil; dz++) {
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        if (dx * dx + dz * dz <= r2 + 0.15) {
          setVoxel(vol, cx + dx, y, cz + dz, rgb[0], rgb[1], rgb[2], occType, partId);
        }
      }
    }
  }
}

// ============================================================================
// PRE-BAKER: 26-NEIGHBOR VOXEL AO + TRUE 3D EMISSIVE RADIOSITY BOUNCE LIGHT!
// ============================================================================

function hasLineOfSight3D(
  vol: VoxelVolume,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  if (steps <= 1) return true;
  const inv = 1 / steps;
  for (let s = 1; s < steps; s++) {
    const sx = Math.round(x0 + dx * s * inv);
    const sy = Math.round(y0 + dy * s * inv);
    const sz = Math.round(z0 + dz * s * inv);
    const o = vol.occ[voxelIdx(vol, sx, sy, sz)];
    if (o !== 0 && o !== 2) return false;
  }
  return true;
}

/**
 * Computes exact 26-neighbor Voxel Ambient Occlusion AND true 3D Emissive Radiosity
 * bounce lighting (every neon/visor/reactor voxel casts real colored light onto nearby surfaces!).
 */
export function bakeVoxelAoAndRadiosity(vol: VoxelVolume): VoxelVolume {
  const { sizeX, sizeY, sizeZ, occ, rgb, ao, radiosity } = vol;
  ao.fill(1);
  radiosity.fill(0);

  // Collect all emissive light-emitting voxels (occ === 2)
  interface Emitter {
    x: number;
    y: number;
    z: number;
    r: number;
    g: number;
    b: number;
  }
  const rawEmitters: Emitter[] = [];
  for (let y = 0; y < sizeY; y++) {
    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        const idx = voxelIdx(vol, x, y, z);
        if (occ[idx] === 2) {
          rawEmitters.push({
            x,
            y,
            z,
            r: rgb[idx * 3] / 255,
            g: rgb[idx * 3 + 1] / 255,
            b: rgb[idx * 3 + 2] / 255,
          });
        }
      }
    }
  }

  // Subsample emitters cleanly if a huge neon sign has > 72 emissive voxels
  const stride = Math.max(1, Math.ceil(rawEmitters.length / 72));
  const emitters: Emitter[] = [];
  for (let i = 0; i < rawEmitters.length; i += stride) {
    emitters.push(rawEmitters[i]);
  }
  const emitterBoost = Math.min(2.2, Math.sqrt(stride));

  for (let y = 0; y < sizeY; y++) {
    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        const idx = voxelIdx(vol, x, y, z);
        if (occ[idx] === 0) continue;

        // Skip completely buried interior voxels (6-connected solid on all 6 faces)
        const buried =
          x > 0 &&
          x < sizeX - 1 &&
          y > 0 &&
          y < sizeY - 1 &&
          z > 0 &&
          z < sizeZ - 1 &&
          occ[voxelIdx(vol, x + 1, y, z)] !== 0 &&
          occ[voxelIdx(vol, x - 1, y, z)] !== 0 &&
          occ[voxelIdx(vol, x, y + 1, z)] !== 0 &&
          occ[voxelIdx(vol, x, y - 1, z)] !== 0 &&
          occ[voxelIdx(vol, x, y, z + 1)] !== 0 &&
          occ[voxelIdx(vol, x, y, z - 1)] !== 0;
        if (buried) continue;

        // 1. 26-Neighbor Weighted Voxel Ambient Occlusion (heavier penalty for upward occlusion!)
        let occCount = 0;
        let maxWeight = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          for (let dz = -1; dz <= 1; dz++) {
            const nz = z + dz;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0 && dz === 0) continue;
              const nx = x + dx;
              const w = dy > 0 ? 1.4 : dy === 0 ? 0.9 : 0.45;
              maxWeight += w;
              if (
                nx >= 0 &&
                nx < sizeX &&
                ny >= 0 &&
                ny < sizeY &&
                nz >= 0 &&
                nz < sizeZ
              ) {
                if (occ[voxelIdx(vol, nx, ny, nz)] !== 0) {
                  occCount += w;
                }
              } else if (ny < 0) {
                // Ground contact AO!
                occCount += w * 0.7;
              }
            }
          }
        }
        const occRatio = occCount / Math.max(1, maxWeight);
        ao[idx] = Math.max(0.28, 1.0 - occRatio * 0.85);

        // 2. True 3D Emissive Radiosity Bounce Light with 3D Line-of-Sight Occlusion!
        if (occ[idx] !== 2 && emitters.length > 0) {
          let radR = 0;
          let radG = 0;
          let radB = 0;
          for (let e = 0; e < emitters.length; e++) {
            const em = emitters[e];
            const ddx = em.x - x;
            const ddy = em.y - y;
            const ddz = em.z - z;
            const distSq = ddx * ddx + ddy * ddy + ddz * ddz;
            if (distSq > 110 || distSq < 0.5) continue;
            if (!hasLineOfSight3D(vol, x, y, z, em.x, em.y, em.z)) continue;
            const atten = (1.65 * emitterBoost) / (1.4 + distSq * 0.42);
            radR += em.r * atten;
            radG += em.g * atten;
            radB += em.b * atten;
          }
          radiosity[idx * 3] = Math.min(1.4, radR);
          radiosity[idx * 3 + 1] = Math.min(1.4, radG);
          radiosity[idx * 3 + 2] = Math.min(1.4, radB);
        }
      }
    }
  }

  return vol;
}

// ============================================================================
// 3 LEGENDARY PROCEDURAL 3D VOXEL MODELS (WITH INDEPENDENT ROTATING TURRETS!)
// ============================================================================

export const VOXEL_MODEL_PRESETS: ReadonlyArray<{
  id: VoxelModelPresetId;
  label: string;
  desc: string;
}> = [
  {
    id: 'siege_mech',
    label: 'Valkyrie Siege Mech',
    desc: 'Armored walker with independent 360° upper torso, visor & rotary cannons',
  },
  {
    id: 'hover_tank',
    label: 'Vanguard Hover-Tank',
    desc: 'Sci-fi hover-hull with glowing underside jets + independent 360° railgun turret',
  },
  {
    id: 'cyber_tower',
    label: 'Neo-Tokyo Cyber Tower',
    desc: 'Isometric neon skyscraper casting live 3D magenta & cyan radiosity bounce',
  },
];

export function buildVoxelPresetModel(presetId: VoxelModelPresetId): VoxelVolume {
  if (presetId === 'siege_mech') {
    const vol = createEmptyVoxelVolume(40, 40, 40, true);
    const cx = 20;
    const cz = 20;
    vol.turretPivotX = cx;
    vol.turretPivotZ = cz;

    const armorDark: [number, number, number] = [44, 54, 72];
    const armorMid: [number, number, number] = [88, 104, 130];
    const armorLight: [number, number, number] = [138, 156, 182];
    const accentOrange: [number, number, number] = [234, 88, 12];
    const gunMetal: [number, number, number] = [62, 72, 88];

    // --- PART 0: BIPEDAL LEGS & PELVIS CHASSIS ---
    for (const side of [-1, 1]) {
      const lx = cx + side * 6;
      // Heavy stomping mech foot + toe claws
      fillBox(vol, lx - 3, 1, cz - 4, lx + 3, 3, cz + 5, armorDark, 1, 0, true);
      fillBox(vol, lx - 2, 1, cz + 5, lx + 2, 2, cz + 7, armorMid, 3, 0);
      // Lower shin armor + hydraulic knee
      fillBox(vol, lx - 2, 4, cz - 2, lx + 2, 10, cz + 2, armorMid, 3, 0, true);
      fillBox(vol, lx - 2, 8, cz + 2, lx + 2, 11, cz + 3, accentOrange, 1, 0);
      // Upper thigh
      fillBox(vol, lx - 2, 10, cz - 3, lx + 2, 15, cz + 1, armorLight, 3, 0, true);
    }
    // Pelvis & waist swivel ring
    fillBox(vol, cx - 7, 14, cz - 3, cx + 7, 17, cz + 3, armorDark, 3, 0, true);
    fillCylinderY(vol, cx, 17, 18, cz, 4.2, gunMetal, 3, 0);

    // --- PART 1: INDEPENDENT 360° ROTATING UPPER TORSO & WEAPONS ---
    // Heavy armored cockpit torso
    fillBox(vol, cx - 7, 19, cz - 5, cx + 7, 29, cz + 5, armorMid, 3, 1, true);
    fillBox(vol, cx - 6, 20, cz - 6, cx + 6, 28, cz + 6, armorLight, 3, 1, true);
    // Sloped top armored roof hatch
    fillBox(vol, cx - 5, 30, cz - 4, cx + 5, 31, cz + 4, armorLight, 3, 1);

    // Glowing Cyan Panoramic Cockpit Visor (EMISSIVE -> casts real 3D cyan radiosity!)
    fillBox(vol, cx - 4, 24, cz + 6, cx + 4, 27, cz + 6, [56, 225, 255], 2, 1);
    fillBox(vol, cx - 2, 25, cz + 6, cx + 2, 26, cz + 6, [224, 250, 255], 2, 1);

    // Glowing Orange Chest Fusion Reactor Core (EMISSIVE!)
    fillBox(vol, cx - 2, 20, cz + 6, cx + 2, 22, cz + 6, [255, 160, 45], 2, 1);
    setVoxel(vol, cx, 21, cz + 6, 255, 248, 200, 2, 1);

    // Rear Twin Jetpack Thruster Nozzles (EMISSIVE cyan exhaust!)
    for (const side of [-1, 1]) {
      const jx = cx + side * 4;
      fillBox(vol, jx - 2, 21, cz - 8, jx + 2, 28, cz - 6, armorDark, 3, 1, true);
      fillBox(vol, jx - 1, 19, cz - 8, jx + 1, 20, cz - 7, [56, 189, 248], 2, 1);
    }

    // Left Shoulder Heavy Shield Pauldron + Red Missile Pod
    fillBox(vol, cx - 12, 21, cz - 4, cx - 8, 29, cz + 4, armorLight, 3, 1, true);
    fillBox(vol, cx - 12, 24, cz - 4, cx - 12, 26, cz + 4, accentOrange, 1, 1);
    fillBox(vol, cx - 11, 30, cz - 3, cx - 7, 34, cz + 3, armorDark, 3, 1, true);
    // Missile tips
    for (const mx of [cx - 10, cx - 8]) {
      for (const my of [31, 33]) {
        setVoxel(vol, mx, my, cz + 3, 248, 70, 70, 2, 1);
      }
    }

    // Right Shoulder Arm + Twin Long Rotary Autocannons!
    fillBox(vol, cx + 8, 22, cz - 3, cx + 12, 28, cz + 3, armorMid, 3, 1, true);
    fillBox(vol, cx + 9, 23, cz + 3, cx + 11, 26, cz + 14, gunMetal, 3, 1);
    // Glowing overheated muzzle tips
    setVoxel(vol, cx + 9, 25, cz + 15, 255, 140, 40, 2, 1);
    setVoxel(vol, cx + 11, 25, cz + 15, 255, 140, 40, 2, 1);

    // Comm Antenna with glowing beacon
    fillBox(vol, cx + 5, 31, cz - 3, cx + 5, 36, cz - 3, armorLight, 3, 1);
    setVoxel(vol, cx + 5, 37, cz - 3, 56, 225, 255, 2, 1);

    return bakeVoxelAoAndRadiosity(vol);
  }

  if (presetId === 'hover_tank') {
    const vol = createEmptyVoxelVolume(40, 40, 40, true);
    const cx = 20;
    const cz = 20;
    vol.turretPivotX = cx;
    vol.turretPivotZ = cz;

    const hullDark: [number, number, number] = [38, 52, 62];
    const hullOlive: [number, number, number] = [74, 98, 92];
    const hullLight: [number, number, number] = [118, 146, 138];
    const stripeGold: [number, number, number] = [234, 179, 8];
    const barrelDark: [number, number, number] = [52, 62, 78];

    // --- PART 0: SLOPED HOVER-TANK CHASSIS + GLOWING UNDERSIDE HOVER PADS ---
    // 4 Glowing Cyan Hover-Repulsor Thruster Rings underneath!
    for (const sx of [-7, 7]) {
      for (const sz of [-8, 8]) {
        fillCylinderY(vol, cx + sx, 3, 4, cz + sz, 3.2, hullDark, 3, 0);
        fillCylinderY(vol, cx + sx, 2, 2, cz + sz, 2.3, [56, 225, 255], 2, 0);
      }
    }

    // Wide armored hover-skirt + sloped glacis plate
    fillBox(vol, cx - 10, 5, cz - 12, cx + 10, 9, cz + 12, hullOlive, 3, 0, true);
    fillBox(vol, cx - 11, 6, cz - 10, cx + 11, 8, cz + 10, hullDark, 3, 0);
    // Upper sloped deck
    fillBox(vol, cx - 8, 10, cz - 10, cx + 8, 12, cz + 9, hullLight, 3, 0, true);
    // Tactical gold armor chevrons on side skirts
    fillBox(vol, cx - 11, 7, cz - 4, cx - 11, 7, cz + 5, stripeGold, 1, 0);
    fillBox(vol, cx + 11, 7, cz - 4, cx + 11, 7, cz + 5, stripeGold, 1, 0);

    // Front glowing headlights!
    fillBox(vol, cx - 8, 8, cz + 12, cx - 6, 9, cz + 12, [255, 244, 180], 2, 0);
    fillBox(vol, cx + 6, 8, cz + 12, cx + 8, 9, cz + 12, [255, 244, 180], 2, 0);

    // Rear glowing plasma exhaust grille
    fillBox(vol, cx - 5, 7, cz - 12, cx + 5, 9, cz - 12, [251, 113, 45], 2, 0);

    // --- PART 1: INDEPENDENT 360° ROTATING TWIN-RAILGUN TURRET! ---
    fillCylinderY(vol, cx, 13, 14, cz, 6.2, hullDark, 3, 1);
    fillBox(vol, cx - 6, 14, cz - 7, cx + 6, 19, cz + 5, hullOlive, 3, 1, true);
    fillBox(vol, cx - 5, 19, cz - 5, cx + 5, 20, cz + 4, hullLight, 3, 1);
    // Turret rear ammo bustle
    fillBox(vol, cx - 5, 15, cz - 10, cx + 5, 19, cz - 7, hullDark, 3, 1, true);

    // Commander optic cupola with glowing emerald scanner
    fillBox(vol, cx - 3, 21, cz - 2, cx + 1, 22, cz + 1, hullDark, 3, 1);
    fillBox(vol, cx - 2, 21, cz + 2, cx, 22, cz + 2, [52, 211, 153], 2, 1);

    // Twin Heavy Electromagnetic Railgun Barrels with glowing cyan coils!!
    for (const bx of [cx - 2, cx + 2]) {
      fillBox(vol, bx, 16, cz + 5, bx + 1, 17, cz + 18, barrelDark, 3, 1);
      // Glowing railgun accelerator rings
      for (const rz of [8, 12, 16]) {
        setVoxel(vol, bx, 17, cz + rz, 56, 225, 255, 2, 1);
        setVoxel(vol, bx + 1, 17, cz + rz, 56, 225, 255, 2, 1);
      }
    }

    return bakeVoxelAoAndRadiosity(vol);
  }

  // --- PRESET 3: NEO-TOKYO CYBERPUNK NEON TOWER (RADIOSITY SHOWCASE!) ---
  const vol = createEmptyVoxelVolume(40, 40, 40, false);
  const cx = 20;
  const cz = 20;

  const roadDark: [number, number, number] = [34, 40, 52];
  const wallDark: [number, number, number] = [48, 56, 74];
  const wallMid: [number, number, number] = [68, 78, 100];
  const trimSteel: [number, number, number] = [104, 118, 144];

  // Wet asphalt sidewalk pedestal base
  fillBox(vol, cx - 13, 0, cz - 13, cx + 13, 2, cz + 13, roadDark, 1, 0, true);
  // Subtle sidewalk curb
  fillBox(vol, cx - 11, 3, cz - 11, cx + 11, 3, cz + 11, [74, 84, 102], 1, 0);

  // Main multi-story brutalist cyberpunk tower body
  fillBox(vol, cx - 9, 4, cz - 9, cx + 9, 28, cz + 9, wallMid, 1, 0, true);
  // Corner reinforced structural concrete pillars
  for (const sx of [-9, 9]) {
    for (const sz of [-9, 9]) {
      fillBox(vol, cx + sx, 4, cz + sz, cx + sx, 30, cz + sz, trimSteel, 3, 0);
    }
  }
  // Horizontal floor ledges (catch colored radiosity bounce from neon signs!)
  for (const fy of [11, 19, 28]) {
    fillBox(vol, cx - 10, fy, cz - 10, cx + 10, fy, cz + 10, wallDark, 1, 0);
  }

  // Recessed warm golden shopfront & apartment windows on all 4 walls!
  for (const wy of [6, 7, 14, 15, 22, 23]) {
    for (const wx of [-6, -5, -4, -1, 0, 1, 4, 5, 6]) {
      // Front (+Z) & Right (+X) & Left (-X) & Back (-Z) lit golden windows
      if ((wx + wy) % 5 !== 0) {
        setVoxel(vol, cx + wx, wy, cz + 9, 255, 206, 92, 2, 0);
      }
      if ((wx + wy) % 4 !== 0) {
        setVoxel(vol, cx + 9, wy, cz + wx, 255, 198, 80, 2, 0);
      }
      if ((wx + wy) % 3 !== 0) {
        setVoxel(vol, cx - 9, wy, cz + wx, 255, 190, 74, 2, 0);
      }
      if ((wx + wy) % 4 !== 1) {
        setVoxel(vol, cx + wx, wy, cz - 9, 255, 198, 86, 2, 0);
      }
    }
  }

  // Street-level awning over front ramen counter
  fillBox(vol, cx - 8, 10, cz + 10, cx + 8, 10, cz + 12, [190, 42, 68], 1, 0);

  // BLAZING VERTICAL MAGENTA NEON SIGN mounted off Right Wall (+X) -> casts real magenta radiosity!
  fillBox(vol, cx + 10, 13, cz + 2, cx + 12, 25, cz + 5, [30, 18, 42], 3, 0);
  fillBox(vol, cx + 12, 14, cz + 3, cx + 12, 24, cz + 4, [244, 63, 180], 2, 0);
  fillBox(vol, cx + 11, 14, cz + 5, cx + 11, 24, cz + 5, [255, 180, 235], 2, 0);

  // BLAZING CYAN HOLO-BILLBOARD mounted off Front Roof (+Z) -> casts real cyan radiosity!
  fillBox(vol, cx - 6, 29, cz + 7, cx + 6, 36, cz + 8, [18, 30, 52], 3, 0);
  fillBox(vol, cx - 5, 30, cz + 8, cx + 5, 35, cz + 8, [45, 220, 255], 2, 0);
  fillBox(vol, cx - 3, 32, cz + 8, cx + 3, 33, cz + 8, [230, 252, 255], 2, 0);

  // Rooftop HVAC AC units + blinking red warning antenna
  fillBox(vol, cx - 7, 29, cz - 7, cx - 2, 32, cz - 2, trimSteel, 3, 0, true);
  fillBox(vol, cx + 2, 29, cz - 6, cx + 6, 31, cz - 3, wallDark, 3, 0, true);
  fillBox(vol, cx - 5, 32, cz - 5, cx - 5, 38, cz - 5, trimSteel, 3, 0);
  setVoxel(vol, cx - 5, 39, cz - 5, 255, 56, 86, 2, 0);

  return bakeVoxelAoAndRadiosity(vol);
}

// ============================================================================
// ALGORITHMIC 2D SPRITE -> 3D VOXEL VOLUME RECONSTRUCTOR (EDT + INFLATION)
// ============================================================================

/**
 * Reconstructs a genuine 3D Voxel Volume directly from ANY flat 2D pixel-art sprite
 * using exact 2D Euclidean Distance Transform (EDT) silhouette inflation & emissive detection!
 */
export function inflateSpriteToVoxelVolume(
  source: ImageData,
  profile: VoxelInflationProfile,
  thicknessPct = 75,
): VoxelVolume {
  const size = 40;
  const vol = createEmptyVoxelVolume(size, size, size, false);

  // 1. Find tight opaque bounding box of source 2D sprite
  const sw = source.width;
  const sh = source.height;
  let minX = sw;
  let maxX = -1;
  let minY = sh;
  let maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (source.data[(y * sw + x) * 4 + 3] >= 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return buildVoxelPresetModel('siege_mech');

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const targetSpan = 32;
  const scale = Math.min(targetSpan / bw, targetSpan / bh);
  const dstW = Math.max(4, Math.round(bw * scale));
  const dstH = Math.max(4, Math.round(bh * scale));
  const offX = Math.floor((size - dstW) * 0.5);
  const offY = 2; // sit cleanly on ground plane

  // 2. Resample sprite crisp nearest-neighbor onto 40x40 front silhouette grid
  const mask = new Uint8Array(size * size);
  const colorR = new Uint8Array(size * size);
  const colorG = new Uint8Array(size * size);
  const colorB = new Uint8Array(size * size);

  for (let gy = 0; gy < dstH; gy++) {
    const sy = Math.min(maxY, minY + Math.floor((gy / dstH) * bh));
    const vy = offY + (dstH - 1 - gy); // invert Y so top of sprite is high Y in 3D!
    for (let gx = 0; gx < dstW; gx++) {
      const sx = Math.min(maxX, minX + Math.floor((gx / dstW) * bw));
      const p = (sy * sw + sx) * 4;
      if (source.data[p + 3] < 128) continue;
      const vx = offX + gx;
      const idx2d = vy * size + vx;
      mask[idx2d] = 1;
      colorR[idx2d] = source.data[p];
      colorG[idx2d] = source.data[p + 1];
      colorB[idx2d] = source.data[p + 2];
    }
  }

  // 3. Exact 2D Chamfer / Euclidean Distance Transform (EDT) from silhouette boundary
  const dist = new Float32Array(size * size);
  let maxDist = 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (!mask[i]) {
        dist[i] = 0;
        continue;
      }
      // Compute exact nearest transparent pixel distance within radius 14
      let bestSq = 196;
      for (let ry = -12; ry <= 12; ry++) {
        const ny = y + ry;
        for (let rx = -12; rx <= 12; rx++) {
          const nx = x + rx;
          const sq = rx * rx + ry * ry;
          if (sq >= bestSq) continue;
          if (nx < 0 || nx >= size || ny < 0 || ny >= size || !mask[ny * size + nx]) {
            bestSq = sq;
          }
        }
      }
      const d = Math.sqrt(bestSq);
      dist[i] = d;
      if (d > maxDist) maxDist = d;
    }
  }

  // 4. Inflate 2D pixels into symmetric 3D voxels along Z using chosen geometric profile!
  const cz = Math.floor(size * 0.5);
  const thickMul = (thicknessPct / 100) * 1.15;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (!mask[i]) continue;

      const dNorm = dist[i] / maxDist;
      let halfDepth = 1;
      if (profile === 'cylindrical_unit') {
        // Rounded elliptical cross-section (ideal for mechs, characters, trees, turrets!)
        halfDepth = Math.max(1, Math.round(Math.sqrt(dNorm) * 8.5 * thickMul));
      } else if (profile === 'isometric_block') {
        // Architectural / vehicle thick extruded box with slight bevel edges!
        halfDepth = Math.max(2, Math.round((0.45 + 0.55 * Math.pow(dNorm, 0.35)) * 10 * thickMul));
      } else {
        // Relief prop / shield / sign
        halfDepth = Math.max(1, Math.round(dNorm * 4.5 * thickMul));
      }

      const r = colorR[i];
      const g = colorG[i];
      const b = colorB[i];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const isEmissive = (maxC >= 205 && maxC - minC >= 95) || maxC >= 242;
      const occType: 1 | 2 = isEmissive ? 2 : 1;

      for (let dz = -halfDepth; dz <= halfDepth; dz++) {
        // Slight rear darkening for authentic 3D depth modeling
        const backShade = dz < -halfDepth + 2 ? 0.88 : 1.0;
        setVoxel(
          vol,
          x,
          y,
          cz + dz,
          r * backShade,
          g * backShade,
          b * backShade,
          occType,
          0,
        );
      }
    }
  }

  return bakeVoxelAoAndRadiosity(vol);
}

// ============================================================================
// EXACT ORTHOGRAPHIC 3D DDA RAYTRACER (ZERO GAPS + TRUE RAYTRACED SELF-SHADOWS!)
// ============================================================================

interface RayHit {
  hit: boolean;
  t: number;
  vx: number;
  vy: number;
  vz: number;
  idx: number;
  faceCode: number; // 0..5
  partId: 0 | 1;
}

/**
 * Exact Amanatides & Woo 3D DDA traversal against a specific part (0 = chassis, 1 = turret, -1 = any).
 */
function traceVoxelDDA(
  vol: VoxelVolume,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  partFilter: -1 | 0 | 1,
  maxDist = 140,
): RayHit {
  const { sizeX, sizeY, sizeZ, occ, part } = vol;

  // Slab ray-AABB intersection against [0..sizeX, 0..sizeY, 0..sizeZ]
  const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
  const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;

  const tx0 = (0 - ox) * invX;
  const tx1 = (sizeX - ox) * invX;
  const ty0 = (0 - oy) * invY;
  const ty1 = (sizeY - oy) * invY;
  const tz0 = (0 - oz) * invZ;
  const tz1 = (sizeZ - oz) * invZ;

  const tminX = Math.min(tx0, tx1);
  const tmaxX = Math.max(tx0, tx1);
  const tminY = Math.min(ty0, ty1);
  const tmaxY = Math.max(ty0, ty1);
  const tminZ = Math.min(tz0, tz1);
  const tmaxZ = Math.max(tz0, tz1);

  const tEnter = Math.max(0, tminX, tminY, tminZ);
  const tExit = Math.min(maxDist, tmaxX, tmaxY, tmaxZ);

  if (tExit <= tEnter) {
    return { hit: false, t: 1e9, vx: 0, vy: 0, vz: 0, idx: -1, faceCode: 2, partId: 0 };
  }

  // Entry position slightly nudged inside the AABB
  const startT = tEnter + 1e-4;
  let px = ox + dx * startT;
  let py = oy + dy * startT;
  let pz = oz + dz * startT;

  let vx = Math.floor(px);
  let vy = Math.floor(py);
  let vz = Math.floor(pz);
  if (vx < 0) vx = 0;
  if (vx >= sizeX) vx = sizeX - 1;
  if (vy < 0) vy = 0;
  if (vy >= sizeY) vy = sizeY - 1;
  if (vz < 0) vz = 0;
  if (vz >= sizeZ) vz = sizeZ - 1;

  // Initial entry face code
  let faceCode = 2;
  if (tEnter === tminX) faceCode = dx > 0 ? 1 : 0;
  else if (tEnter === tminY) faceCode = dy > 0 ? 3 : 2;
  else if (tEnter === tminZ) faceCode = dz > 0 ? 5 : 4;

  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;
  const stepZ = dz >= 0 ? 1 : -1;

  const nextBoundX = stepX > 0 ? vx + 1 : vx;
  const nextBoundY = stepY > 0 ? vy + 1 : vy;
  const nextBoundZ = stepZ > 0 ? vz + 1 : vz;

  let tMaxX = Math.abs(dx) > 1e-6 ? (nextBoundX - ox) * invX : 1e9;
  let tMaxY = Math.abs(dy) > 1e-6 ? (nextBoundY - oy) * invY : 1e9;
  let tMaxZ = Math.abs(dz) > 1e-6 ? (nextBoundZ - oz) * invZ : 1e9;

  const tDeltaX = Math.abs(dx) > 1e-6 ? Math.abs(invX) : 1e9;
  const tDeltaY = Math.abs(dy) > 1e-6 ? Math.abs(invY) : 1e9;
  const tDeltaZ = Math.abs(dz) > 1e-6 ? Math.abs(invZ) : 1e9;

  let curT = startT;

  for (let steps = 0; steps < 135; steps++) {
    const idx = (vy * sizeZ + vz) * sizeX + vx;
    const o = occ[idx];
    if (o !== 0 && (partFilter === -1 || part[idx] === partFilter)) {
      return {
        hit: true,
        t: curT,
        vx,
        vy,
        vz,
        idx,
        faceCode,
        partId: part[idx] === 1 ? 1 : 0,
      };
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        curT = tMaxX;
        tMaxX += tDeltaX;
        vx += stepX;
        faceCode = stepX > 0 ? 1 : 0;
        if (vx < 0 || vx >= sizeX) break;
      } else {
        curT = tMaxZ;
        tMaxZ += tDeltaZ;
        vz += stepZ;
        faceCode = stepZ > 0 ? 5 : 4;
        if (vz < 0 || vz >= sizeZ) break;
      }
    } else {
      if (tMaxY < tMaxZ) {
        curT = tMaxY;
        tMaxY += tDeltaY;
        vy += stepY;
        faceCode = stepY > 0 ? 3 : 2;
        if (vy < 0 || vy >= sizeY) break;
      } else {
        curT = tMaxZ;
        tMaxZ += tDeltaZ;
        vz += stepZ;
        faceCode = stepZ > 0 ? 5 : 4;
        if (vz < 0 || vz >= sizeZ) break;
      }
    }
    if (curT > tExit) break;
  }

  return { hit: false, t: 1e9, vx: 0, vy: 0, vz: 0, idx: -1, faceCode: 2, partId: 0 };
}

/**
 * Renders a crisp pixel-snapped orthographic 3D isometric view of the VoxelVolume with:
 * - Independent 360° rotating turret/head (part === 1)
 * - True 3D DDA Raymarched Self-Shadows
 * - 26-Neighbor Voxel AO + 3D Emissive Radiosity Bounce Light
 * - Ordered Bayer 4x4 Cel Shading
 * - Depth-Discontinuity Silhouette Outlines & Interior Crease Lines
 * - Synchronized True 3D Tangent-Space Normal Map, Depth Map, and HDR Emission Map!
 */
export function renderVoxelAngle(
  vol: VoxelVolume,
  cfg: VoxelRenderConfig,
  label = 'Preview',
): RenderedVoxelFrame {
  const S = cfg.canvasSize;
  const albedo = new ImageData(S, S);
  const normal = new ImageData(S, S);
  const emission = new ImageData(S, S);
  const depth = new ImageData(S, S);

  const pickVoxelIndex = new Int32Array(S * S).fill(-1);
  const pickFaceCode = new Int8Array(S * S).fill(-1);
  const depthBuf = new Float32Array(S * S).fill(1e9);

  // Camera orthographic basis vectors from (yawDeg, pitchDeg)
  const yaw = (cfg.yawDeg * Math.PI) / 180;
  const pitch = (cfg.pitchDeg * Math.PI) / 180;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  // Forward ray direction (from camera toward volume center)
  const fwdX = -sinY * cosP;
  const fwdY = -sinP;
  const fwdZ = -cosY * cosP;

  // Camera Right vector (screen +X)
  const rightX = cosY;
  const rightY = 0;
  const rightZ = -sinY;

  // Camera Up vector (screen -Y, pointing up in world)
  const upX = -sinY * sinP;
  const upY = cosP;
  const upZ = -cosY * sinP;

  // Volume center & orthographic zoom framing (fits 40^3 cleanly with 4px outline margin)
  const centerX = vol.sizeX * 0.5;
  const centerY = vol.sizeY * 0.48;
  const centerZ = vol.sizeZ * 0.5;
  const camDist = 68;
  const worldSpan = 48; // orthographic view width in voxels
  const voxPerPx = worldSpan / S;

  // Sun directional unit vector
  const sYaw = ((cfg.sunYawDeg + cfg.yawDeg) * Math.PI) / 180;
  const sElev = (cfg.sunElevDeg * Math.PI) / 180;
  const sunX = Math.sin(sYaw) * Math.cos(sElev);
  const sunY = Math.sin(sElev);
  const sunZ = Math.cos(sYaw) * Math.cos(sElev);

  // Turret independent rotation matrix around (turretPivotX, turretPivotZ)
  const tRad = (cfg.turretYawDeg * Math.PI) / 180;
  const cosT = Math.cos(tRad);
  const sinT = Math.sin(tRad);
  const invCosT = cosT;
  const invSinT = -sinT;

  const useTurretTransform = vol.hasTurret && Math.abs(cfg.turretYawDeg % 360) > 0.01;
  const aoMul = cfg.aoStrength / 100;
  const radMul = cfg.radiosityStrength / 100;
  const ambBase = cfg.nightMode ? 0.14 : cfg.ambientLevel / 100;

  let minHitT = 1e9;
  let maxHitT = 0;

  // 1. Primary 3D Orthographic Raytracing Pass
  for (let py = 0; py < S; py++) {
    const syOff = (S * 0.5 - py - 0.5) * voxPerPx;
    for (let px = 0; px < S; px++) {
      const sxOff = (px + 0.5 - S * 0.5) * voxPerPx;

      const roX = centerX - fwdX * camDist + rightX * sxOff + upX * syOff;
      const roY = centerY - fwdY * camDist + rightY * sxOff + upY * syOff;
      const roZ = centerZ - fwdZ * camDist + rightZ * sxOff + upZ * syOff;

      let bestHit: RayHit;
      if (!useTurretTransform) {
        bestHit = traceVoxelDDA(vol, roX, roY, roZ, fwdX, fwdY, fwdZ, -1);
      } else {
        // Trace chassis (part 0) in world space
        const hitChassis = traceVoxelDDA(vol, roX, roY, roZ, fwdX, fwdY, fwdZ, 0);

        // Rotate ray by -turretYaw around turret pivot and trace turret (part 1)
        const relOx = roX - vol.turretPivotX;
        const relOz = roZ - vol.turretPivotZ;
        const tRoX = vol.turretPivotX + relOx * invCosT - relOz * invSinT;
        const tRoZ = vol.turretPivotZ + relOx * invSinT + relOz * invCosT;
        const tDx = fwdX * invCosT - fwdZ * invSinT;
        const tDz = fwdX * invSinT + fwdZ * invCosT;

        const hitTurret = traceVoxelDDA(vol, tRoX, roY, tRoZ, tDx, fwdY, tDz, 1);
        bestHit = hitTurret.hit && hitTurret.t < hitChassis.t ? hitTurret : hitChassis;
      }

      if (!bestHit.hit) continue;

      const pIdx = py * S + px;
      const p4 = pIdx * 4;
      depthBuf[pIdx] = bestHit.t;
      pickVoxelIndex[pIdx] = bestHit.idx;
      pickFaceCode[pIdx] = bestHit.faceCode;

      if (bestHit.t < minHitT) minHitT = bestHit.t;
      if (bestHit.t > maxHitT) maxHitT = bestHit.t;

      // Compute world-space face normal (rotate turret face normals forward by +turretYaw!)
      const rawN = FACE_NORMALS[bestHit.faceCode];
      let wnX = rawN[0];
      const wnY = rawN[1];
      let wnZ = rawN[2];
      if (useTurretTransform && bestHit.partId === 1) {
        const rx = wnX * cosT - wnZ * sinT;
        const rz = wnX * sinT + wnZ * cosT;
        wnX = rx;
        wnZ = rz;
      }

      // Compute exact world hit point for shadow ray
      const hitWX = roX + fwdX * bestHit.t + wnX * 0.08;
      const hitWY = roY + fwdY * bestHit.t + wnY * 0.08;
      const hitWZ = roZ + fwdZ * bestHit.t + wnZ * 0.08;

      const occType = vol.occ[bestHit.idx];
      const baseR = vol.rgb[bestHit.idx * 3];
      const baseG = vol.rgb[bestHit.idx * 3 + 1];
      const baseB = vol.rgb[bestHit.idx * 3 + 2];

      // Encode true 3D tangent-space Normal Map directly from camera basis!
      const nCamX = wnX * rightX + wnY * rightY + wnZ * rightZ;
      const nCamY = wnX * upX + wnY * upY + wnZ * upZ;
      const nCamZ = -(wnX * fwdX + wnY * fwdY + wnZ * fwdZ);
      normal.data[p4] = clampByte((nCamX * 0.5 + 0.5) * 255);
      normal.data[p4 + 1] = clampByte((-nCamY * 0.5 + 0.5) * 255);
      normal.data[p4 + 2] = clampByte((Math.max(0.15, nCamZ) * 0.5 + 0.5) * 255);
      normal.data[p4 + 3] = 255;

      // Emissive Voxel (occType === 2): full bright + writes to HDR Emission map!
      if (occType === 2) {
        albedo.data[p4] = baseR;
        albedo.data[p4 + 1] = baseG;
        albedo.data[p4 + 2] = baseB;
        albedo.data[p4 + 3] = 255;

        emission.data[p4] = baseR;
        emission.data[p4 + 1] = baseG;
        emission.data[p4 + 2] = baseB;
        emission.data[p4 + 3] = 255;
        continue;
      }

      // Directional Lambert diffuse
      let ndotl = Math.max(0, wnX * sunX + wnY * sunY + wnZ * sunZ);

      // True 3D DDA Raymarched Self-Shadowing!
      let inShadow = false;
      if (cfg.selfShadows && ndotl > 0.02) {
        if (!useTurretTransform) {
          const sh = traceVoxelDDA(vol, hitWX, hitWY, hitWZ, sunX, sunY, sunZ, -1, 55);
          inShadow = sh.hit;
        } else {
          const shC = traceVoxelDDA(vol, hitWX, hitWY, hitWZ, sunX, sunY, sunZ, 0, 55);
          if (shC.hit) {
            inShadow = true;
          } else {
            const relSx = hitWX - vol.turretPivotX;
            const relSz = hitWZ - vol.turretPivotZ;
            const tSx = vol.turretPivotX + relSx * invCosT - relSz * invSinT;
            const tSz = vol.turretPivotZ + relSx * invSinT + relSz * invCosT;
            const tSdx = sunX * invCosT - sunZ * invSinT;
            const tSdz = sunX * invSinT + sunZ * invCosT;
            const shT = traceVoxelDDA(vol, tSx, hitWY, tSz, tSdx, sunY, tSdz, 1, 55);
            inShadow = shT.hit;
          }
        }
      }

      if (inShadow) {
        ndotl *= 0.14;
      }

      // Metallic Blinn-Phong specular glint for occType === 3
      let spec = 0;
      if (occType === 3 && !inShadow && ndotl > 0.1) {
        const hx = sunX - fwdX;
        const hy = sunY - fwdY;
        const hz = sunZ - fwdZ;
        const hLen = Math.hypot(hx, hy, hz) || 1;
        const ndoth = Math.max(0, (wnX * hx + wnY * hy + wnZ * hz) / hLen);
        spec = Math.pow(ndoth, 18) * 0.42;
      }

      // Apply 26-neighbor Voxel AO
      const voxAo = 1 - (1 - vol.ao[bestHit.idx]) * aoMul;
      const sunStrength = cfg.nightMode ? 0.34 : 0.92;
      let lit = (ambBase + ndotl * sunStrength) * voxAo + spec;

      // Ordered Bayer 4x4 Pixel-Art Cel Quantization!
      const bands = Math.max(2, Math.min(8, cfg.celBands));
      if (cfg.bayerDither) {
        const threshold = BAYER_4X4[py & 3][px & 3] - 0.5;
        lit = Math.round(lit * bands + threshold * 0.72) / bands;
      } else {
        lit = Math.round(lit * bands) / bands;
      }
      lit = Math.max(0.14, Math.min(1.22, lit));

      // Hue-shifted shadows (cooler indigo shadows, slightly warmer sunlit highlights!)
      const coolShift = lit < 0.52 ? (0.52 - lit) * 0.25 : 0;
      const warmShift = lit > 0.85 && !cfg.nightMode ? (lit - 0.85) * 0.16 : 0;

      // Add Pre-Baked 3D Emissive Radiosity Bounce Light!!
      const bR = vol.radiosity[bestHit.idx * 3] * radMul;
      const bG = vol.radiosity[bestHit.idx * 3 + 1] * radMul;
      const bB = vol.radiosity[bestHit.idx * 3 + 2] * radMul;

      const outR = baseR * (lit + warmShift - coolShift * 0.4) + bR * 175;
      const outG = baseG * (lit + warmShift * 0.4 - coolShift * 0.15) + bG * 175;
      const outB = baseB * (lit + coolShift * 0.75) + bB * 175;

      albedo.data[p4] = clampByte(outR);
      albedo.data[p4 + 1] = clampByte(outG);
      albedo.data[p4 + 2] = clampByte(outB);
      albedo.data[p4 + 3] = 255;

      // Subtle glow bleed onto emission buffer for strong radiosity bounce in night mode
      const maxBounce = Math.max(bR, bG, bB);
      if (maxBounce > 0.35) {
        const emF = Math.min(0.65, (maxBounce - 0.35) * 0.8);
        emission.data[p4] = clampByte(bR * 210 * emF);
        emission.data[p4 + 1] = clampByte(bG * 210 * emF);
        emission.data[p4 + 2] = clampByte(bB * 210 * emF);
        emission.data[p4 + 3] = 255;
      }
    }
  }

  // 2. Normalize Depth Buffer into Crisp Grayscale Height/Depth Map
  const depthRange = Math.max(1, maxHitT - minHitT);
  for (let i = 0; i < S * S; i++) {
    if (depthBuf[i] > 1e8) continue;
    const normD = 1 - (depthBuf[i] - minHitT) / depthRange;
    const v = clampByte(35 + normD * 220);
    const p4 = i * 4;
    depth.data[p4] = v;
    depth.data[p4 + 1] = v;
    depth.data[p4 + 2] = v;
    depth.data[p4 + 3] = 255;
  }

  // 3. Post-Z-Buffer Pixel-Art Edge Pass (Dead-Cells Depth Creases + Rim Catchlight + 1px Silhouette Outline!)
  if (cfg.interiorCreases || cfg.rimLight) {
    for (let py = 1; py < S - 1; py++) {
      for (let px = 1; px < S - 1; px++) {
        const pIdx = py * S + px;
        const myD = depthBuf[pIdx];
        if (myD > 1e8) continue;
        const p4 = pIdx * 4;
        if (emission.data[p4 + 3] >= 200) continue; // never darken glowing neon/visor pixels

        const dLeft = depthBuf[pIdx - 1];
        const dUp = depthBuf[pIdx - S];
        const dRight = depthBuf[pIdx + 1];
        const dDown = depthBuf[pIdx + S];

        // Interior 3D depth-discontinuity crease (separates overlapping turret/limbs/walls crisply!)
        if (cfg.interiorCreases) {
          const hasJump =
            (dRight < 1e8 && dRight - myD > 2.4) ||
            (dDown < 1e8 && dDown - myD > 2.4);
          if (hasJump) {
            albedo.data[p4] = clampByte(albedo.data[p4] * 0.56);
            albedo.data[p4 + 1] = clampByte(albedo.data[p4 + 1] * 0.56);
            albedo.data[p4 + 2] = clampByte(albedo.data[p4 + 2] * 0.62);
            continue;
          }
        }

        // Crisp 1px top/left catchlight rim bevel
        if (cfg.rimLight && !cfg.nightMode) {
          const isTopRidge =
            (dUp > 1e8 || dUp - myD > 2.2) &&
            pickFaceCode[pIdx] === 2;
          if (isTopRidge || (dLeft > 1e8 && dRight < 1e8)) {
            albedo.data[p4] = clampByte(albedo.data[p4] + 24);
            albedo.data[p4 + 1] = clampByte(albedo.data[p4 + 1] + 26);
            albedo.data[p4 + 2] = clampByte(albedo.data[p4 + 2] + 30);
          }
        }
      }
    }
  }

  // Crisp 1px tinted dark outer silhouette outline (written onto transparent perimeter pixels)
  if (cfg.silhouetteOutline) {
    const outCopy = new Uint8ClampedArray(albedo.data);
    for (let py = 1; py < S - 1; py++) {
      for (let px = 1; px < S - 1; px++) {
        const pIdx = py * S + px;
        if (depthBuf[pIdx] < 1e8) continue;

        let neighborP4 = -1;
        if (depthBuf[pIdx - 1] < 1e8) neighborP4 = (pIdx - 1) * 4;
        else if (depthBuf[pIdx + 1] < 1e8) neighborP4 = (pIdx + 1) * 4;
        else if (depthBuf[pIdx - S] < 1e8) neighborP4 = (pIdx - S) * 4;
        else if (depthBuf[pIdx + S] < 1e8) neighborP4 = (pIdx + S) * 4;

        if (neighborP4 >= 0) {
          const p4 = pIdx * 4;
          // Rich dark color-tinted outline (looks hand-drawn instead of harsh pure black!)
          outCopy[p4] = clampByte(albedo.data[neighborP4] * 0.16 + 8);
          outCopy[p4 + 1] = clampByte(albedo.data[neighborP4 + 1] * 0.16 + 10);
          outCopy[p4 + 2] = clampByte(albedo.data[neighborP4 + 2] * 0.22 + 16);
          outCopy[p4 + 3] = 255;
        }
      }
    }
    albedo.data.set(outCopy);
  }

  return {
    label,
    yawDeg: cfg.yawDeg,
    albedoImageData: albedo,
    normalImageData: normal,
    emissionImageData: emission,
    depthImageData: depth,
    pickVoxelIndex,
    pickFaceCode,
  };
}

// ============================================================================
// 8-DIRECTIONAL ATLAS & GODOT 4 EXPORTERS (.tres SpriteFrames + Iso8DirUnit.gd)
// ============================================================================

export function render8DirVoxelFrames(
  vol: VoxelVolume,
  cfg: VoxelRenderConfig,
): RenderedVoxelFrame[] {
  return ISO_8_DIRECTIONS.map((dir) =>
    renderVoxelAngle(vol, { ...cfg, yawDeg: dir.yawDeg }, dir.label),
  );
}

export function renderTurntableVoxelFrames(
  vol: VoxelVolume,
  cfg: VoxelRenderConfig,
  frameCount = 16,
): RenderedVoxelFrame[] {
  const frames: RenderedVoxelFrame[] = [];
  for (let i = 0; i < frameCount; i++) {
    const yawDeg = Math.round((i / frameCount) * 360);
    frames.push(renderVoxelAngle(vol, { ...cfg, yawDeg }, `${yawDeg}°`));
  }
  return frames;
}

export function renderTurretSweepVoxelFrames(
  vol: VoxelVolume,
  cfg: VoxelRenderConfig,
  frameCount = 12,
): RenderedVoxelFrame[] {
  const frames: RenderedVoxelFrame[] = [];
  for (let i = 0; i < frameCount; i++) {
    const turretYawDeg = Math.round((i / frameCount) * 360 - 180);
    frames.push(
      renderVoxelAngle(vol, { ...cfg, turretYawDeg }, `T${turretYawDeg}°`),
    );
  }
  return frames;
}

export function buildVoxelAtlasCanvas(
  frames: RenderedVoxelFrame[],
  channel: 'albedoImageData' | 'normalImageData' | 'emissionImageData' | 'depthImageData',
): HTMLCanvasElement {
  const first = frames[0]?.[channel];
  const w = first?.width ?? 96;
  const h = first?.height ?? 96;
  const canvas = document.createElement('canvas');
  canvas.width = w * Math.max(1, frames.length);
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  frames.forEach((fr, idx) => {
    ctx.putImageData(fr[channel], idx * w, 0);
  });
  return canvas;
}

/**
 * Generates a Godot 4 SpriteFrames (.tres) resource with named 8-way compass animations
 * (dir_SE, dir_S, dir_SW, dir_W, dir_NW, dir_N, dir_NE, dir_E) OR turntable spin!
 */
export function buildGodot8DirSpriteFramesTres(
  assetSlug: string,
  frames: RenderedVoxelFrame[],
  is8Dir: boolean,
  fps = 10,
): string {
  const w = frames[0]?.albedoImageData.width ?? 96;
  const h = frames[0]?.albedoImageData.height ?? 96;

  const atlasSubs: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    atlasSubs.push(
      `[sub_resource type="AtlasTexture" id="AtlasTexture_${i}"]\natlas = SubResource("CanvasTexture_pbr")\nregion = Rect2(${i * w}, 0, ${w}, ${h})`,
    );
  }

  let animBlocks: string[];
  if (is8Dir) {
    animBlocks = frames.map(
      (fr, i) => `{
"frames": [{"duration": 1.0, "texture": SubResource("AtlasTexture_${i}")}],
"loop": true,
"name": &"dir_${fr.label}",
"speed": ${fps.toFixed(1)}
}`,
    );
  } else {
    const seq = frames
      .map((_, i) => `{"duration": 1.0, "texture": SubResource("AtlasTexture_${i}")}`)
      .join(', ');
    animBlocks = [
      `{
"frames": [${seq}],
"loop": true,
"name": &"turntable_360",
"speed": ${fps.toFixed(1)}
}`,
    ];
  }

  return `[gd_resource type="SpriteFrames" load_steps=${frames.length + 4} format=3]

; Generated by IsoTide Studio — 3D Voxel Lab (True 3D Geometric Normal + 8-Dir Atlas)
[ext_resource type="Texture2D" path="res://assets/${assetSlug}_albedo.png" id="1_albedo"]
[ext_resource type="Texture2D" path="res://assets/${assetSlug}_normal.png" id="2_normal"]

[sub_resource type="CanvasTexture" id="CanvasTexture_pbr"]
diffuse_texture = ExtResource("1_albedo")
normal_texture = ExtResource("2_normal")
specular_shininess = 0.65

${atlasSubs.join('\n\n')}

[resource]
animations = [${animBlocks.join(',\n')}]
`;
}

/**
 * Generates a ready-to-attach Godot 4 GDScript controller that automatically snaps any
 * 2D movement or aiming vector to the exact 8 isometric compass directions!
 */
export function buildGodot8DirControllerScript(assetSlug: string): string {
  return `extends AnimatedSprite2D
## IsoTide Studio — Plug-and-Play 8-Directional Isometric Unit Controller (Godot 4)
## Assign ${assetSlug}_8dir.tres to this AnimatedSprite2D's SpriteFrames property!

const DIR_NAMES: Array[StringName] = [
\t&"dir_E", &"dir_SE", &"dir_S", &"dir_SW",
\t&"dir_W", &"dir_NW", &"dir_N", &"dir_NE"
]

@export var facing_vector: Vector2 = Vector2(1.0, 0.5)

func set_facing_direction(dir: Vector2) -> void:
\tif dir.length_squared() < 0.001:
\t\treturn
\tfacing_vector = dir.normalized()
\t# Convert 2D screen/iso vector into 8 compass sectors (45 deg each)
\tvar angle: float = wrapf(facing_vector.angle(), 0.0, TAU)
\tvar sector: int = int(round(angle / (TAU / 8.0))) % 8
\tvar anim_name: StringName = DIR_NAMES[sector]
\tif sprite_frames and sprite_frames.has_animation(anim_name):
\t\tif animation != anim_name:
\t\t\tplay(anim_name)

func _ready() -> void:
\ttexture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
\tset_facing_direction(facing_vector)
`;
}
