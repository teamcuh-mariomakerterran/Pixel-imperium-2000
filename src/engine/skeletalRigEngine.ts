import type {
  CompassDir8,
  RenderedRigFrame,
  RigAnimConfig,
  RigAnimPresetId,
  RigBoneNode,
  RigUnitKind,
} from '../types/studio';
import { parseHexColor } from './paletteQuantizer';
import { COMPASS_DIRS_8 } from './unitLibrary';

export const RIG_ANIM_PRESETS: ReadonlyArray<{
  id: RigAnimPresetId;
  label: string;
  desc: string;
}> = [
  { id: 'walk_stomp', label: 'Heavy Stomp / Drive', desc: 'Alternating mech stride or rumbling tank drive + dust' },
  { id: 'weapon_barrage', label: 'Plasma Cannon Barrage', desc: 'Alternating arm/turret recoil along 2:1 barrel axis + blast' },
  { id: 'hover_thruster', label: 'Jump-Jet Thruster Hover', desc: 'Levitation bob, dorsal plasma jets & dangling limb lag' },
  { id: 'combat_idle', label: 'Combat Idle & Radar', desc: 'Hydraulic torso breathe, antenna twitch & glowing core pulse' },
  { id: 'siege_slam', label: 'Siege Slam / Overcharge', desc: 'Wind-up raise into crushing shockwave impact & recovery' },
  { id: 'hit_stagger', label: 'Hit Flash & Stagger', desc: 'Knockback torso tilt, arm recoil & electric damage sparks' },
];

export const DEFAULT_RIG_ANIM_CONFIG: RigAnimConfig = {
  preset: 'walk_stomp',
  frameCount: 8,
  fps: 10,
  amplitude: 100,
  recoilKick: 80,
  muzzleFlash: true,
  thrusterGlow: true,
  groundDust: true,
  preserveOutlines: true,
  neonAccentHex: '#38F0FF',
};

/** 2:1 isometric screen-space unit vector for each of the 8 compass directions */
export function getCompassDirVector(dir: CompassDir8): { vx: number; vy: number } {
  switch (dir) {
    case 'S': return { vx: 0, vy: 1 };
    case 'SE': return { vx: 0.894, vy: 0.447 };
    case 'E': return { vx: 1, vy: 0 };
    case 'NE': return { vx: 0.894, vy: -0.447 };
    case 'N': return { vx: 0, vy: -1 };
    case 'NW': return { vx: -0.894, vy: -0.447 };
    case 'W': return { vx: -1, vy: 0 };
    case 'SW': return { vx: -0.894, vy: 0.447 };
  }
}

/**
 * Generates direction-aware smart skeleton bone rigs tuned for Boss_68 Mechs & Tank_37 Tanks
 * (and easily draggable for any user-uploaded sprite!).
 */
export function buildDefaultRigBones(kind: RigUnitKind, dir: CompassDir8): RigBoneNode[] {
  const { vx, vy } = getCompassDirVector(dir);

  if (kind === 'tank') {
    const barrelNx = Math.max(0.14, Math.min(0.86, 0.5 + vx * 0.28));
    const barrelNy = Math.max(0.14, Math.min(0.82, 0.44 + vy * 0.22));
    const antNx = Math.max(0.16, Math.min(0.84, 0.5 - vx * 0.22));
    const antNy = Math.max(0.14, Math.min(0.55, 0.28 - vy * 0.08));

    return [
      { id: 'root', label: 'Hull Chassis', parentId: null, nx: 0.5, ny: 0.6, radius: 0.22, zBias: 1, role: 'root', colorHex: '#94A3B8' },
      { id: 'tread_l', label: 'Left Tread', parentId: 'root', nx: 0.34, ny: 0.7, radius: 0.18, zBias: 0, role: 'tread_l', colorHex: '#64748B' },
      { id: 'tread_r', label: 'Right Tread', parentId: 'root', nx: 0.66, ny: 0.7, radius: 0.18, zBias: 0, role: 'tread_r', colorHex: '#64748B' },
      { id: 'turret', label: 'Turret Dome', parentId: 'root', nx: 0.5 - vx * 0.04, ny: 0.43, radius: 0.2, zBias: 2, role: 'turret', colorHex: '#38BDF8' },
      { id: 'barrel', label: 'Plasma Cannon', parentId: 'turret', nx: barrelNx, ny: barrelNy, radius: 0.19, zBias: 3, role: 'barrel', colorHex: '#F43FE6' },
      { id: 'antenna', label: 'Whip Antennas', parentId: 'turret', nx: antNx, ny: antNy, radius: 0.15, zBias: 2, role: 'antenna', colorHex: '#FACC15' },
    ];
  }

  if (kind === 'infantry') {
    // Agile Chibi Spec-Ops Infantry / Sniper (large iconic helmet, rifle/cloak, quick boots, jetpack!)
    const rifleNx = Math.max(0.18, Math.min(0.84, 0.52 + vx * 0.2));
    const rifleNy = Math.max(0.5, Math.min(0.76, 0.64 + vy * 0.08));
    const packNx = Math.max(0.22, Math.min(0.78, 0.5 - vx * 0.14));

    return [
      { id: 'root', label: 'Waist / Pelvis', parentId: null, nx: 0.5, ny: 0.64, radius: 0.14, zBias: 1, role: 'root', colorHex: '#94A3B8' },
      { id: 'leg_l', label: 'Left Boot', parentId: 'root', nx: 0.44, ny: 0.78, radius: 0.12, zBias: 0, role: 'leg_l', colorHex: '#60A5FA' },
      { id: 'leg_r', label: 'Right Boot', parentId: 'root', nx: 0.56, ny: 0.78, radius: 0.12, zBias: 0, role: 'leg_r', colorHex: '#818CF8' },
      { id: 'torso', label: 'Armor Torso', parentId: 'root', nx: 0.5, ny: 0.56, radius: 0.15, zBias: 2, role: 'torso', colorHex: '#38BDF8' },
      { id: 'head', label: 'Recon Helmet', parentId: 'torso', nx: 0.5 + vx * 0.02, ny: 0.36, radius: 0.2, zBias: 3, role: 'head', colorHex: '#22D3EE' },
      { id: 'arm_r', label: 'Rifle / Right Arm', parentId: 'torso', nx: rifleNx, ny: rifleNy, radius: 0.21, zBias: vy >= 0 ? 4 : 2, role: 'arm_r', colorHex: '#FF334B' },
      { id: 'arm_l', label: 'Cloak / Left Arm', parentId: 'torso', nx: packNx, ny: 0.58, radius: 0.15, zBias: vy < 0 ? 4 : 1, role: 'arm_l', colorHex: '#FB923C' },
      { id: 'antenna', label: 'Jetpack / Ears', parentId: 'torso', nx: packNx, ny: 0.45, radius: 0.13, zBias: vy < 0 ? 3 : 1, role: 'antenna', colorHex: '#FACC15' },
    ];
  }

  // Bipedal Heavy Siege Mech (tuned to Boss_68 across all 8 angles!)
  const sideShift = vx * 0.06;
  const leftArmX = Math.max(0.16, Math.min(0.84, 0.25 + sideShift));
  const rightArmX = Math.max(0.16, Math.min(0.84, 0.75 + sideShift));
  const leftLegX = Math.max(0.24, Math.min(0.76, 0.38 - sideShift * 0.3));
  const rightLegX = Math.max(0.24, Math.min(0.76, 0.62 - sideShift * 0.3));

  return [
    { id: 'root', label: 'Pelvis / Root', parentId: null, nx: 0.5, ny: 0.58, radius: 0.15, zBias: 1, role: 'root', colorHex: '#94A3B8' },
    { id: 'leg_l', label: 'Left Leg', parentId: 'root', nx: leftLegX, ny: 0.79, radius: 0.17, zBias: 0, role: 'leg_l', colorHex: '#60A5FA' },
    { id: 'leg_r', label: 'Right Leg', parentId: 'root', nx: rightLegX, ny: 0.79, radius: 0.17, zBias: 0, role: 'leg_r', colorHex: '#818CF8' },
    { id: 'torso', label: 'Chest Torso', parentId: 'root', nx: 0.5, ny: 0.43, radius: 0.18, zBias: 2, role: 'torso', colorHex: '#38BDF8' },
    { id: 'head', label: 'Visor Head', parentId: 'torso', nx: 0.5 + vx * 0.04, ny: 0.31, radius: 0.12, zBias: 3, role: 'head', colorHex: '#22D3EE' },
    { id: 'arm_l', label: 'Left Cannon', parentId: 'torso', nx: leftArmX, ny: 0.55 + vy * 0.04, radius: 0.19, zBias: vx >= 0 ? 2 : 4, role: 'arm_l', colorHex: '#FB923C' },
    { id: 'arm_r', label: 'Right Cannon', parentId: 'torso', nx: rightArmX, ny: 0.55 + vy * 0.04, radius: 0.19, zBias: vx <= 0 ? 2 : 4, role: 'arm_r', colorHex: '#F472B6' },
    { id: 'antenna', label: 'Dorsal Antennas', parentId: 'torso', nx: 0.5 - vx * 0.12, ny: 0.2, radius: 0.16, zBias: 1, role: 'antenna', colorHex: '#FACC15' },
  ];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function isNeonPixel(r: number, g: number, b: number): boolean {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  // Detects bright cyan visors (#38F0FF), magenta plasma (#F43FE6), crimson recon optics (#E02030), or hot glow cores
  const isCrimsonOptic = r >= 150 && r > g * 2.1 && r > b * 2.1;
  return (
    isCrimsonOptic ||
    (maxC >= 180 && maxC - minC >= 95) ||
    (maxC >= 238 && minC >= 180 && (b > r + 20 || r > g + 45))
  );
}

function plotPx(
  img: ImageData,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255,
  emImg?: ImageData,
  emissive = false,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= img.width || iy < 0 || iy >= img.height) return;
  const p = (iy * img.width + ix) * 4;
  if (a >= 250 || img.data[p + 3] < 128) {
    img.data[p] = clampByte(r);
    img.data[p + 1] = clampByte(g);
    img.data[p + 2] = clampByte(b);
    img.data[p + 3] = clampByte(a);
  } else {
    const f = a / 255;
    img.data[p] = clampByte(img.data[p] * (1 - f) + r * f);
    img.data[p + 1] = clampByte(img.data[p + 1] * (1 - f) + g * f);
    img.data[p + 2] = clampByte(img.data[p + 2] * (1 - f) + b * f);
    img.data[p + 3] = Math.min(255, Math.max(img.data[p + 3], a));
  }
  if (emissive && emImg) {
    emImg.data[p] = Math.max(emImg.data[p], clampByte(r));
    emImg.data[p + 1] = Math.max(emImg.data[p + 1], clampByte(g));
    emImg.data[p + 2] = Math.max(emImg.data[p + 2], clampByte(b));
    emImg.data[p + 3] = 255;
  }
}

interface BonePose {
  dx: number;
  dy: number;
  rot: number; // radians
}

function computeBonePoses(
  bones: RigBoneNode[],
  kind: RigUnitKind,
  dir: CompassDir8,
  cfg: RigAnimConfig,
  phase01: number,
): Map<string, BonePose> {
  const rad = phase01 * Math.PI * 2;
  const amp = cfg.amplitude / 100;
  const kick = cfg.recoilKick / 100;
  const { vx, vy } = getCompassDirVector(dir);

  const localPoses = new Map<string, BonePose>();
  for (const b of bones) {
    let dx = 0;
    let dy = 0;
    let rot = 0;

    if (cfg.preset === 'walk_stomp') {
      if (kind === 'tank') {
        // Rumbling tracked drive: subtle chassis bounce, alternating tread rumble, turret gyro-stabilized!
        const rumble = Math.sin(rad * 2);
        if (b.role === 'root') dy = Math.round(rumble * 0.8 * amp);
        else if (b.role === 'tread_l') {
          dx = Math.sin(rad * 2) * 0.9 * amp;
          dy = Math.cos(rad * 2) * 0.6 * amp;
        } else if (b.role === 'tread_r') {
          dx = -Math.sin(rad * 2) * 0.9 * amp;
          dy = -Math.cos(rad * 2) * 0.6 * amp;
        } else if (b.role === 'turret') {
          dy = -rumble * 0.4 * amp; // gyro stabilization!
          rot = Math.sin(rad) * 0.03 * amp;
        } else if (b.role === 'barrel') {
          rot = Math.sin(rad) * 0.02 * amp;
        } else if (b.role === 'antenna') {
          rot = Math.sin(rad * 2 - 0.6) * 0.16 * amp;
        }
      } else if (kind === 'infantry') {
        // Brisk agile Spec-Ops Sniper tactical run cycle (snappy bounce + helmet bob + cloak flutter!)
        const stepSin = Math.sin(rad);
        const doubleBounce = Math.abs(Math.sin(rad));
        if (b.role === 'root') {
          dy = -doubleBounce * 2.4 * amp;
          dx = stepSin * 0.8 * amp;
        } else if (b.role === 'torso') {
          rot = stepSin * 0.05 * amp;
        } else if (b.role === 'head') {
          dy = -doubleBounce * 0.9 * amp;
          rot = -stepSin * 0.04 * amp;
        } else if (b.role === 'leg_l') {
          const lift = Math.max(0, Math.sin(rad));
          dy = -lift * 3.0 * amp + doubleBounce * 1.1 * amp;
          dx = Math.cos(rad) * 1.9 * amp;
          rot = Math.cos(rad) * 0.15 * amp;
        } else if (b.role === 'leg_r') {
          const lift = Math.max(0, -Math.sin(rad));
          dy = -lift * 3.0 * amp + doubleBounce * 1.1 * amp;
          dx = -Math.cos(rad) * 1.9 * amp;
          rot = -Math.cos(rad) * 0.15 * amp;
        } else if (b.role === 'arm_r') {
          // Steady rifle aim with subtle sprint sway
          dy = doubleBounce * 0.8 * amp;
          rot = stepSin * 0.07 * amp;
        } else if (b.role === 'arm_l') {
          // Trailing tactical cloak flutter
          rot = Math.sin(rad - 0.6) * 0.14 * amp;
        } else if (b.role === 'antenna') {
          rot = Math.sin(rad - 0.5) * 0.1 * amp;
        }
      } else {
        // Heavy bipedal mech stomp cycle!
        const stepSin = Math.sin(rad);
        const doubleBounce = Math.abs(Math.sin(rad));
        if (b.role === 'root') {
          dy = -doubleBounce * 2.2 * amp;
          dx = stepSin * 1.1 * amp;
        } else if (b.role === 'torso') {
          dy = -doubleBounce * 0.9 * amp;
          rot = stepSin * 0.065 * amp;
        } else if (b.role === 'head') {
          rot = -stepSin * 0.04 * amp;
        } else if (b.role === 'leg_l') {
          const lift = Math.max(0, Math.sin(rad));
          dy = -lift * 3.4 * amp + doubleBounce * 1.2 * amp;
          dx = Math.cos(rad) * 1.8 * amp;
          rot = Math.cos(rad) * 0.12 * amp;
        } else if (b.role === 'leg_r') {
          const lift = Math.max(0, -Math.sin(rad));
          dy = -lift * 3.4 * amp + doubleBounce * 1.2 * amp;
          dx = -Math.cos(rad) * 1.8 * amp;
          rot = -Math.cos(rad) * 0.12 * amp;
        } else if (b.role === 'arm_l') {
          dy = -stepSin * 1.8 * amp;
          rot = -stepSin * 0.14 * amp;
        } else if (b.role === 'arm_r') {
          dy = stepSin * 1.8 * amp;
          rot = stepSin * 0.14 * amp;
        } else if (b.role === 'antenna') {
          rot = Math.sin(rad - 0.7) * 0.18 * amp;
        }
      }
    } else if (cfg.preset === 'weapon_barrage') {
      // Crisp 2-shot alternating barrage for Mech, heavy plasma recoil for Tank, OR crisp sniper shot for Infantry!
      const shotA = phase01 < 0.35 ? Math.sin((phase01 / 0.35) * Math.PI) : 0;
      const shotB = phase01 >= 0.5 && phase01 < 0.85 ? Math.sin(((phase01 - 0.5) / 0.35) * Math.PI) : 0;
      if (kind === 'tank') {
        const fire = shotA;
        if (b.role === 'root') {
          dx = -vx * fire * 1.2 * kick;
          dy = -vy * fire * 0.8 * kick;
        } else if (b.role === 'turret') {
          dx = -vx * fire * 1.8 * kick;
          dy = -vy * fire * 1.1 * kick;
        } else if (b.role === 'barrel') {
          dx = -vx * fire * 4.4 * kick;
          dy = -vy * fire * 2.8 * kick;
        } else if (b.role === 'antenna') {
          rot = -fire * 0.24 * kick;
        }
      } else if (kind === 'infantry') {
        const fire = shotA;
        if (b.role === 'torso') {
          dx = -vx * fire * 1.2 * kick;
          dy = -vy * fire * 0.6 * kick;
          rot = -fire * 0.07 * kick;
        } else if (b.role === 'head') {
          rot = -fire * 0.05 * kick;
        } else if (b.role === 'arm_r') {
          dx = -vx * fire * 3.4 * kick;
          dy = -vy * fire * 2.0 * kick - fire * 0.8;
          rot = -fire * 0.14 * kick;
        } else if (b.role === 'arm_l') {
          rot = fire * 0.16 * kick; // cloak kicks back from muzzle blast!
        }
      } else {
        const totalShot = Math.max(shotA, shotB);
        if (b.role === 'torso') {
          dx = -vx * totalShot * 1.4 * kick;
          dy = -vy * totalShot * 0.8 * kick;
          rot = (shotA - shotB) * 0.08 * kick;
        } else if (b.role === 'arm_l') {
          dx = -vx * shotA * 3.8 * kick;
          dy = -vy * shotA * 2.2 * kick - shotA * 1.0;
          rot = -shotA * 0.18 * kick;
        } else if (b.role === 'arm_r') {
          dx = -vx * shotB * 3.8 * kick;
          dy = -vy * shotB * 2.2 * kick - shotB * 1.0;
          rot = shotB * 0.18 * kick;
        } else if (b.role === 'antenna') {
          rot = (shotA - shotB) * 0.22 * kick;
        }
      }
    } else if (cfg.preset === 'hover_thruster') {
      const hover = Math.sin(rad);
      if (b.role === 'root') {
        dy = (-3.2 + hover * 2.4) * amp;
      } else if (b.role === 'leg_l' || b.role === 'leg_r') {
        dy = Math.sin(rad - 0.5) * 1.4 * amp;
        rot = (b.role === 'leg_l' ? 1 : -1) * (0.08 + hover * 0.05) * amp;
      } else if (b.role === 'arm_l' || b.role === 'arm_r') {
        dy = Math.sin(rad - 0.4) * 1.5 * amp;
        rot = (b.role === 'arm_l' ? -1 : 1) * 0.1 * amp;
      } else if (b.role === 'antenna') {
        rot = Math.sin(rad * 2) * 0.15 * amp;
      }
    } else if (cfg.preset === 'combat_idle') {
      const breath = Math.sin(rad);
      if (b.role === 'torso' || b.role === 'turret') {
        dy = breath * 1.1 * amp;
      } else if (b.role === 'head') {
        dx = Math.sin(rad * 0.5) * 0.9 * amp;
      } else if (b.role === 'arm_l' || b.role === 'arm_r') {
        dy = breath * 1.2 * amp;
        rot = (b.role === 'arm_l' ? -1 : 1) * breath * 0.05 * amp;
      } else if (b.role === 'antenna') {
        rot = Math.sin(rad * 2) * 0.12 * amp;
      }
    } else if (cfg.preset === 'siege_slam') {
      // Wind-up (0..0.45), slam impact (0.45..0.65), recover (0.65..1)
      const wind = phase01 < 0.45 ? Math.sin((phase01 / 0.45) * Math.PI * 0.5) : 0;
      const slam =
        phase01 >= 0.45 && phase01 < 0.72
          ? Math.sin(((phase01 - 0.45) / 0.27) * Math.PI)
          : 0;
      if (b.role === 'root') {
        dy = (-wind * 3.5 + slam * 2.5) * amp;
      } else if (b.role === 'arm_l' || b.role === 'arm_r') {
        dy = (-wind * 4.5 + slam * 3.8) * amp;
        rot = (b.role === 'arm_l' ? -1 : 1) * (wind * 0.34 - slam * 0.24) * amp;
      } else if (b.role === 'barrel') {
        dy = (-wind * 2.4 + slam * 2.8) * amp;
      }
    } else if (cfg.preset === 'hit_stagger') {
      const hit = phase01 < 0.55 ? Math.sin((phase01 / 0.55) * Math.PI) : 0;
      const jitter = phase01 < 0.35 ? (Math.round(phase01 * 24) % 2 === 0 ? -1.4 : 1.4) : 0;
      if (b.role === 'root') {
        dx = (-vx * hit * 2.4 + jitter) * amp;
        dy = -vy * hit * 1.2 * amp;
      } else if (b.role === 'torso' || b.role === 'turret') {
        rot = -hit * 0.18 * amp;
      } else if (b.role === 'arm_l' || b.role === 'arm_r') {
        rot = (b.role === 'arm_l' ? -1 : 1) * hit * 0.28 * amp;
      }
    }

    localPoses.set(b.id, { dx, dy, rot });
  }

  // Accumulate parent -> child world deltas!
  const worldPoses = new Map<string, BonePose>();
  const resolvePose = (boneId: string): BonePose => {
    const cached = worldPoses.get(boneId);
    if (cached) return cached;
    const bone = bones.find((x) => x.id === boneId);
    const local = localPoses.get(boneId) ?? { dx: 0, dy: 0, rot: 0 };
    if (!bone || !bone.parentId) {
      worldPoses.set(boneId, local);
      return local;
    }
    const parent = resolvePose(bone.parentId);
    const combined: BonePose = {
      dx: parent.dx + local.dx,
      dy: parent.dy + local.dy,
      rot: parent.rot + local.rot,
    };
    worldPoses.set(boneId, combined);
    return combined;
  };

  bones.forEach((b) => resolvePose(b.id));
  return worldPoses;
}

/**
 * Generates a simple crisp tangent-space Normal Map directly from the animated pixel frame
 * so rotated limbs & recoiling cannons react realistically to Godot PointLight2D!
 */
function buildCrispNormalFromFrame(img: ImageData): ImageData {
  const { width, height, data } = img;
  const out = new ImageData(width, height);
  const lum = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    const p = (cy * width + cx) * 4;
    if (data[p + 3] < 128) return 0;
    return (data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114) / 255;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (data[p + 3] < 128) continue;
      const gx = (lum(x + 1, y) - lum(x - 1, y)) * 2.2;
      const gy = (lum(x, y + 1) - lum(x, y - 1)) * 2.2;
      const len = Math.hypot(-gx, -gy, 1) || 1;
      out.data[p] = clampByte(((-gx / len) * 0.5 + 0.5) * 255);
      out.data[p + 1] = clampByte(((gy / len) * 0.5 + 0.5) * 255);
      out.data[p + 2] = clampByte(((1 / len) * 0.5 + 0.5) * 255);
      out.data[p + 3] = 255;
    }
  }
  return out;
}

/**
 * Renders a complete multi-frame pixel-snapped Skeletal IK animation for any unit sprite!
 * Uses Voronoi bone-region partitioning + inverse-mapped nearest-neighbor rotation (zero blur!)
 * + Z-ordered bone compositing + plasma muzzle flash / thruster / dust VFX!
 */
export function renderSkeletalRigFrames(
  source: ImageData,
  bones: RigBoneNode[],
  kind: RigUnitKind,
  dir: CompassDir8,
  cfg: RigAnimConfig,
): RenderedRigFrame[] {
  const sw = source.width;
  const sh = source.height;
  // Add small safe padding (10px) so hovering mechs & recoiling cannons never clip edges
  const pad = 10;
  const outW = sw + pad * 2;
  const outH = sh + pad * 2;

  // 1. Assign every opaque source pixel to its nearest weighted bone!
  const boneIndexMap = new Int16Array(sw * sh).fill(-1);
  const bonePixels: Array<Array<{ x: number; y: number }>> = bones.map(() => []);

  for (let y = 0; y < sh; y++) {
    const ny = y / sh;
    for (let x = 0; x < sw; x++) {
      if (source.data[(y * sw + x) * 4 + 3] < 128) continue;
      const nx = x / sw;
      let bestIdx = 0;
      let bestScore = 1e9;
      for (let bi = 0; bi < bones.length; bi++) {
        const b = bones[bi];
        const d = Math.hypot(nx - b.nx, ny - b.ny) / Math.max(0.05, b.radius);
        if (d < bestScore) {
          bestScore = d;
          bestIdx = bi;
        }
      }
      boneIndexMap[y * sw + x] = bestIdx;
      bonePixels[bestIdx].push({ x, y });
    }
  }

  // Sort bone draw order by zBias (legs/treads back -> torso -> arms/barrel front!)
  const drawOrder = bones
    .map((b, idx) => ({ idx, zBias: b.zBias }))
    .sort((a, b) => a.zBias - b.zBias)
    .map((x) => x.idx);

  const accentRgb = parseHexColor(cfg.neonAccentHex) ?? [56, 240, 255];
  const { vx, vy } = getCompassDirVector(dir);
  const frames: RenderedRigFrame[] = [];

  for (let f = 0; f < cfg.frameCount; f++) {
    const phase01 = f / cfg.frameCount;
    const poses = computeBonePoses(bones, kind, dir, cfg, phase01);
    const out = new ImageData(outW, outH);
    const em = new ImageData(outW, outH);
    const hitWhite = cfg.preset === 'hit_stagger' && phase01 < 0.22;

    const boneScreenPositions: Record<string, { x: number; y: number }> = {};
    bones.forEach((b) => {
      const p = poses.get(b.id) ?? { dx: 0, dy: 0, rot: 0 };
      boneScreenPositions[b.id] = {
        x: (pad + b.nx * sw + p.dx) / outW,
        y: (pad + b.ny * sh + p.dy) / outH,
      };
    });

    // Optional hover thruster plumes behind the unit
    if (cfg.thrusterGlow && (cfg.preset === 'hover_thruster' || cfg.preset === 'siege_slam')) {
      const rootPose = poses.get('root') ?? { dx: 0, dy: 0, rot: 0 };
      const jetLen = 5 + ((f * 3) % 4);
      const baseX = pad + sw * 0.5 + rootPose.dx;
      const baseY = pad + sh * 0.8 + rootPose.dy;
      for (const ox of [-7, 7]) {
        for (let z = 0; z < jetLen; z++) {
          const halfW = z < 3 ? 2 : 1;
          for (let jx = -halfW; jx <= halfW; jx++) {
            const hot = z < 2 && Math.abs(jx) <= 1;
            plotPx(
              out,
              baseX + ox + jx,
              baseY + z,
              hot ? 245 : accentRgb[0],
              hot ? 252 : accentRgb[1],
              hot ? 255 : accentRgb[2],
              255,
              em,
              true,
            );
          }
        }
      }
    }

    // 2. Inverse-mapped nearest-neighbor bone rasterization (ZERO holes, ZERO blur!)
    for (const bi of drawOrder) {
      const bone = bones[bi];
      const pixList = bonePixels[bi];
      if (pixList.length === 0) continue;

      const pose = poses.get(bone.id) ?? { dx: 0, dy: 0, rot: 0 };
      const pivX = bone.nx * sw;
      const pivY = bone.ny * sh;
      const cosR = Math.cos(-pose.rot);
      const sinR = Math.sin(-pose.rot);

      // Compute tight destination bounding box for this bone's pixels
      let minX = sw;
      let maxX = 0;
      let minY = sh;
      let maxY = 0;
      for (let k = 0; k < pixList.length; k++) {
        const pt = pixList[k];
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }

      const margin = Math.ceil(Math.abs(pose.rot) * Math.max(maxX - minX, maxY - minY)) + 3;
      const dstMinX = Math.max(0, Math.floor(pad + minX + pose.dx - margin));
      const dstMaxX = Math.min(outW - 1, Math.ceil(pad + maxX + pose.dx + margin));
      const dstMinY = Math.max(0, Math.floor(pad + minY + pose.dy - margin));
      const dstMaxY = Math.min(outH - 1, Math.ceil(pad + maxY + pose.dy + margin));

      for (let dy = dstMinY; dy <= dstMaxY; dy++) {
        const relY = dy - pad - pose.dy - pivY;
        for (let dx = dstMinX; dx <= dstMaxX; dx++) {
          const relX = dx - pad - pose.dx - pivX;
          const sx = Math.round(pivX + relX * cosR - relY * sinR);
          const sy = Math.round(pivY + relX * sinR + relY * cosR);
          if (sx < 0 || sx >= sw || sy < 0 || sy >= sh) continue;
          if (boneIndexMap[sy * sw + sx] !== bi) continue;

          const sp = (sy * sw + sx) * 4;
          let r = source.data[sp];
          let g = source.data[sp + 1];
          let b = source.data[sp + 2];
          const neon = isNeonPixel(r, g, b);

          if (hitWhite && !neon) {
            r = clampByte(r * 0.35 + 255 * 0.65);
            g = clampByte(g * 0.35 + 255 * 0.65);
            b = clampByte(b * 0.35 + 255 * 0.65);
          } else if (neon) {
            // Pulse neon visor / plasma barrel vividly!
            const pulse = 0.88 + 0.24 * Math.sin(phase01 * Math.PI * 2);
            r = clampByte(r * pulse);
            g = clampByte(g * pulse);
            b = clampByte(b * pulse);
          }

          plotPx(out, dx, dy, r, g, b, 255, em, neon || hitWhite);
        }
      }
    }

    // 3. Optional 1px dark outline restoration where limbs separate
    if (cfg.preserveOutlines) {
      const copy = new Uint8ClampedArray(out.data);
      for (let y = 1; y < outH - 1; y++) {
        for (let x = 1; x < outW - 1; x++) {
          const p = (y * outW + x) * 4;
          if (out.data[p + 3] >= 128) continue;
          const hasOpaqueNeighbor =
            out.data[(y * outW + x - 1) * 4 + 3] >= 128 &&
            out.data[(y * outW + x + 1) * 4 + 3] >= 128 &&
            out.data[((y - 1) * outW + x) * 4 + 3] >= 128 &&
            out.data[((y + 1) * outW + x) * 4 + 3] >= 128;
          if (hasOpaqueNeighbor) {
            // Fill any single 1px interior seam crack cleanly with dark steel joint tone
            copy[p] = 28;
            copy[p + 1] = 34;
            copy[p + 2] = 44;
            copy[p + 3] = 255;
          }
        }
      }
      out.data.set(copy);
    }

    // 4. Muzzle Flash & Plasma/Rail Starburst on Weapon Barrage!
    if (cfg.muzzleFlash && cfg.preset === 'weapon_barrage') {
      const shotA = phase01 < 0.28;
      const shotB = kind === 'mech' && phase01 >= 0.5 && phase01 < 0.78;
      if (shotA || shotB) {
        const fireBone =
          kind === 'tank'
            ? bones.find((b) => b.role === 'barrel')
            : kind === 'infantry'
              ? bones.find((b) => b.role === 'arm_r')
              : bones.find((b) => b.role === (shotA ? 'arm_l' : 'arm_r'));
        if (fireBone) {
          const bPos = boneScreenPositions[fireBone.id];
          const tipReach = kind === 'tank' ? 11 : kind === 'infantry' ? 14 : 7;
          const mx = bPos.x * outW + vx * tipReach;
          const my = bPos.y * outH + vy * (kind === 'infantry' ? 9 : kind === 'tank' ? 8 : 5);
          const blastLen = (kind === 'infantry' ? 9 : 7) + (f % 3);
          for (let d = 0; d <= blastLen; d++) {
            const hot = d < 4;
            plotPx(
              out,
              mx + vx * d,
              my + vy * d,
              hot ? 255 : accentRgb[0],
              hot ? 248 : accentRgb[1],
              hot ? 255 : accentRgb[2],
              255,
              em,
              true,
            );
            if (d < 4) {
              plotPx(out, mx + vx * d - vy, my + vy * d + vx, accentRgb[0], accentRgb[1], accentRgb[2], 255, em, true);
              plotPx(out, mx + vx * d + vy, my + vy * d - vx, accentRgb[0], accentRgb[1], accentRgb[2], 255, em, true);
            }
          }
        }
      }
    }

    // 5. Crisp Pixel Ground Dust Puffs on Stomp / Slam!
    if (cfg.groundDust && (cfg.preset === 'walk_stomp' || cfg.preset === 'siege_slam')) {
      const stompPhase = (phase01 * 2) % 1;
      if (stompPhase < 0.5) {
        const u = stompPhase / 0.5;
        const side = phase01 < 0.5 ? -1 : 1;
        const gx = pad + sw * 0.5 + side * (7 + u * 6);
        const gy = pad + sh * 0.84 - u * 4;
        plotPx(out, gx, gy, 186, 178, 166, 220);
        if (u < 0.65) {
          plotPx(out, gx + side, gy + 1, 148, 142, 134, 190);
        }
      }
    }

    const normalImageData = buildCrispNormalFromFrame(out);
    frames.push({
      imageData: out,
      normalImageData,
      emissionImageData: em,
      boneScreenPositions,
    });
  }

  return frames;
}

// ============================================================================
// GODOT 4 STRIP, 8-DIRECTION MASTER ATLAS & SPRITEFRAMES (.tres) EXPORTERS
// ============================================================================

export function buildRigStripCanvas(
  frames: RenderedRigFrame[],
  channel: 'imageData' | 'normalImageData' | 'emissionImageData' = 'imageData',
): HTMLCanvasElement {
  const first = frames[0]?.[channel];
  const w = first?.width ?? 84;
  const h = first?.height ?? 84;
  const c = document.createElement('canvas');
  c.width = w * Math.max(1, frames.length);
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  frames.forEach((fr, i) => ctx.putImageData(fr[channel], i * w, 0));
  return c;
}

/**
 * Batch-animates ALL 8 COMPASS DIRECTIONS of a unit into one master 8-row × N-col Godot 4 Atlas!
 */
export function buildRig8DirMasterAtlas(
  dirFramesMap: Record<CompassDir8, ImageData>,
  kind: RigUnitKind,
  cfg: RigAnimConfig,
): {
  albedoCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  emissionCanvas: HTMLCanvasElement;
  frameW: number;
  frameH: number;
} {
  const allRows: RenderedRigFrame[][] = COMPASS_DIRS_8.map((dir) => {
    const src = dirFramesMap[dir];
    const bones = buildDefaultRigBones(kind, dir);
    return renderSkeletalRigFrames(src, bones, kind, dir, cfg);
  });

  const frameW = allRows[0][0].imageData.width;
  const frameH = allRows[0][0].imageData.height;
  const cols = cfg.frameCount;
  const rows = COMPASS_DIRS_8.length;

  const makeSheet = (ch: 'imageData' | 'normalImageData' | 'emissionImageData') => {
    const c = document.createElement('canvas');
    c.width = frameW * cols;
    c.height = frameH * rows;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    allRows.forEach((rowFrames, rIdx) => {
      rowFrames.forEach((fr, cIdx) => {
        ctx.putImageData(fr[ch], cIdx * frameW, rIdx * frameH);
      });
    });
    return c;
  };

  return {
    albedoCanvas: makeSheet('imageData'),
    normalCanvas: makeSheet('normalImageData'),
    emissionCanvas: makeSheet('emissionImageData'),
    frameW,
    frameH,
  };
}

export function buildGodotRig8DirTres(
  assetSlug: string,
  animPrefix: string,
  frameW: number,
  frameH: number,
  frameCount: number,
  fps: number,
  all8Dirs: boolean,
  singleDir: CompassDir8,
): string {
  const dirs = all8Dirs ? COMPASS_DIRS_8 : [singleDir];
  const atlasSubs: string[] = [];
  const animBlocks: string[] = [];
  let subIdx = 0;

  dirs.forEach((dir, rowIdx) => {
    const frameRefs: string[] = [];
    for (let c = 0; c < frameCount; c++) {
      const id = `AtlasTexture_${subIdx++}`;
      atlasSubs.push(
        `[sub_resource type="AtlasTexture" id="${id}"]\natlas = SubResource("CanvasTexture_pbr")\nregion = Rect2(${c * frameW}, ${rowIdx * frameH}, ${frameW}, ${frameH})`,
      );
      frameRefs.push(`{"duration": 1.0, "texture": SubResource("${id}")}`);
    }
    animBlocks.push(`{
"frames": [${frameRefs.join(', ')}],
"loop": true,
"name": &"${animPrefix}_${dir}",
"speed": ${fps.toFixed(1)}
}`);
  });

  return `[gd_resource type="SpriteFrames" load_steps=${subIdx + 4} format=3]

; Generated by IsoTide Studio — 2D Skeletal & Mech Rig Animator
[ext_resource type="Texture2D" path="res://assets/${assetSlug}_albedo.png" id="1_albedo"]
[ext_resource type="Texture2D" path="res://assets/${assetSlug}_normal.png" id="2_normal"]

[sub_resource type="CanvasTexture" id="CanvasTexture_pbr"]
diffuse_texture = ExtResource("1_albedo")
normal_texture = ExtResource("2_normal")
specular_shininess = 0.55

${atlasSubs.join('\n\n')}

[resource]
animations = [${animBlocks.join(',\n')}]
`;
}
