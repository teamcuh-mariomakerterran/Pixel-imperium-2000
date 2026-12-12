import type { BuiltinUnitId, CompassDir8, RigUnitKind } from '../types/studio';

export interface BuiltinUnitDefinition {
  id: BuiltinUnitId;
  name: string;
  shortName: string;
  kind: RigUnitKind;
  neonAccentHex: string;
  stripCornerBg: boolean;
  dirUrls: Record<CompassDir8, string>;
}

export const COMPASS_DIRS_8: CompassDir8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

export const BUILTIN_UNIT_PACKS: BuiltinUnitDefinition[] = [
  {
    id: 'recon_sniper',
    name: 'Recon 09 — Rail-Sniper & Cloak',
    shortName: 'Recon Sniper',
    kind: 'infantry',
    neonAccentHex: '#FF334B',
    stripCornerBg: true,
    dirUrls: {
      S: '/assets/aistudio/south_ec63aaca.png',
      SE: '/assets/aistudio/south-east_ab99b162.png',
      E: '/assets/aistudio/east_dd839a74.png',
      NE: '/assets/aistudio/north-east_b88875ae.png',
      N: '/assets/aistudio/north_b12cf725.png',
      NW: '/assets/aistudio/north-west_ff93593c.png',
      W: '/assets/aistudio/west_f5125241.png',
      SW: '/assets/aistudio/south-west_b83d9e5c.png',
    },
  },
  {
    id: 'recon_trooper',
    name: 'Recon 09 — Jetpack Spec-Ops',
    shortName: 'Recon Trooper',
    kind: 'infantry',
    neonAccentHex: '#FF334B',
    stripCornerBg: true,
    dirUrls: {
      S: '/assets/aistudio/south_af687d21.png',
      SE: '/assets/aistudio/south-east_646830ea.png',
      E: '/assets/aistudio/east_d31ced4e.png',
      NE: '/assets/aistudio/north-east_6be7fb00.png',
      N: '/assets/aistudio/north_2a21f49b.png',
      NW: '/assets/aistudio/north-west_f72d07c7.png',
      W: '/assets/aistudio/west_81b9fcad.png',
      SW: '/assets/aistudio/south-west_9f2c97b1.png',
    },
  },
  {
    id: 'boss_68',
    name: 'Boss 68 — Heavy Siege Mech',
    shortName: 'Boss 68 Mech',
    kind: 'mech',
    neonAccentHex: '#38F0FF',
    stripCornerBg: false,
    dirUrls: {
      S: '/assets/aistudio/boss_68_s_74b618a4.png',
      SE: '/assets/aistudio/boss_68_se_74927f2e.png',
      E: '/assets/aistudio/boss_68_e_a6b20112.png',
      NE: '/assets/aistudio/boss_68_ne_23266dad.png',
      N: '/assets/aistudio/boss_68_n_503de1cc.png',
      NW: '/assets/aistudio/boss_68_nw_b99f64bb.png',
      W: '/assets/aistudio/boss_68_w_0d2f0f4d.png',
      SW: '/assets/aistudio/boss_68_sw_42289cc1.png',
    },
  },
  {
    id: 'tank_37',
    name: 'Tank 37 — Plasma Siege Tank',
    shortName: 'Tank 37 Plasma',
    kind: 'tank',
    neonAccentHex: '#F43FE6',
    stripCornerBg: true,
    dirUrls: {
      S: '/assets/aistudio/tank_37_s_42588d2f.png',
      SE: '/assets/aistudio/tank_37_se_e278693d.png',
      E: '/assets/aistudio/tank_37_e_1fa07aa5.png',
      NE: '/assets/aistudio/tank_37_ne_04532607.png',
      N: '/assets/aistudio/tank_37_n_4d85de6d.png',
      NW: '/assets/aistudio/tank_37_nw_9636c57f.png',
      W: '/assets/aistudio/tank_37_w_168c1a58.png',
      SW: '/assets/aistudio/tank_37_sw_87af0e5d.png',
    },
  },
];

export interface LoadedUnitPack {
  def: BuiltinUnitDefinition;
  frames: Record<CompassDir8, ImageData>;
  width: number;
  height: number;
}

/**
 * Clean corner-connected flood-fill background stripper (preserves all dark interior steel
 * and 1px black outlines while cleanly removing a solid matte backdrop like Tank_37's slate bg).
 */
export function stripCornerBackground(img: ImageData, tolerance = 24): ImageData {
  const { width, height, data } = img;
  const out = new ImageData(new Uint8ClampedArray(data), width, height);
  const d = out.data;

  // Check if corners are already transparent
  if (d[3] < 128 && d[(width - 1) * 4 + 3] < 128) {
    return out;
  }

  const bgR = d[0];
  const bgG = d[1];
  const bgB = d[2];
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const i = y * width + x;
    if (visited[i]) return;
    const p = i * 4;
    if (d[p + 3] < 128) {
      visited[i] = 1;
      queue[tail++] = i;
      return;
    }
    const diff =
      Math.abs(d[p] - bgR) + Math.abs(d[p + 1] - bgG) + Math.abs(d[p + 2] - bgB);
    if (diff <= tolerance) {
      visited[i] = 1;
      d[p + 3] = 0;
      queue[tail++] = i;
    }
  };

  // Seed all 4 borders
  for (let x = 0; x < width; x++) {
    tryPush(x, 0);
    tryPush(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tryPush(0, y);
    tryPush(width - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    tryPush(cx + 1, cy);
    tryPush(cx - 1, cy);
    tryPush(cx, cy + 1);
    tryPush(cx, cy - 1);
  }

  return out;
}

const unitPackCache = new Map<string, Promise<LoadedUnitPack>>();

function loadSingleSprite(url: string, stripBg: boolean): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not get 2D canvas context'));
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);
      const raw = ctx.getImageData(0, 0, c.width, c.height);
      resolve(stripBg ? stripCornerBackground(raw, 26) : raw);
    };
    img.onerror = () => reject(new Error(`Failed to load unit sprite: ${url}`));
    img.src = url;
  });
}

export function loadBuiltinUnitPack(def: BuiltinUnitDefinition): Promise<LoadedUnitPack> {
  const cached = unitPackCache.get(def.id);
  if (cached) return cached;

  const promise = Promise.all(
    COMPASS_DIRS_8.map(async (dir) => {
      const img = await loadSingleSprite(def.dirUrls[dir], def.stripCornerBg);
      return [dir, img] as const;
    }),
  ).then((entries) => {
    const frames = Object.fromEntries(entries) as Record<CompassDir8, ImageData>;
    const first = frames.S;
    return {
      def,
      frames,
      width: first.width,
      height: first.height,
    };
  });

  unitPackCache.set(def.id, promise);
  return promise;
}
