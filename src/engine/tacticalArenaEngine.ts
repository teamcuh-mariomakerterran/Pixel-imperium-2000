import type {
  CompassDir8,
  PlacedWorldUnit,
  PlacedWorldVfx,
  WorldPointLight,
} from '../types/studio';

export type TacticalArenaLayoutId =
  | 'outpost_crossfire'
  | 'reactor_courtyard'
  | 'sniper_alley'
  | 'bunker_siege';

export interface GeneratedTacticalArena {
  occluderGrid: boolean[][];
  lights: WorldPointLight[];
  units: PlacedWorldUnit[];
  vfx: PlacedWorldVfx[];
  sunHour: number;
}

export interface GridCell {
  r: number;
  c: number;
}

export interface FiringLineResult {
  cells: GridCell[];
  clearShot: boolean;
  blockedCell: GridCell | null;
  distanceTiles: number;
}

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

/**
 * Generates a playable isometric sci-fi tactical arena with armored cover walls,
 * atmospheric raycast lights, 3D VFX hazards, and smartly positioned squads!
 */
export function generateProceduralTacticalArena(
  layout: TacticalArenaLayoutId,
  gridSize: number,
  seed: number,
): GeneratedTacticalArena {
  const rng = mulberry32(seed + 409);
  const occ: boolean[][] = Array.from({ length: gridSize }, () =>
    Array.from({ length: gridSize }, () => false),
  );

  const setWall = (r: number, c: number) => {
    if (r >= 0 && r < gridSize && c >= 0 && c < gridSize) {
      occ[r][c] = true;
    }
  };

  const mid = Math.floor(gridSize / 2);

  if (layout === 'outpost_crossfire') {
    // Central L-shaped tactical cover clusters with flanking lanes
    setWall(1, Math.min(gridSize - 2, mid));
    setWall(2, Math.min(gridSize - 2, mid));
    setWall(Math.max(1, gridSize - 2), 1);
    setWall(Math.max(1, gridSize - 2), 2);
    if (gridSize >= 6) {
      setWall(1, 1);
      setWall(gridSize - 2, gridSize - 2);
    }
  } else if (layout === 'reactor_courtyard') {
    // Four symmetrical cover pillars around a glowing central reactor
    const p1 = 1;
    const p2 = Math.max(2, gridSize - 2);
    setWall(p1, p1);
    setWall(p1, p2);
    setWall(p2, p1);
    setWall(p2, p2);
    if (gridSize >= 8) {
      setWall(mid, 1);
      setWall(mid - 1, gridSize - 2);
    }
  } else if (layout === 'sniper_alley') {
    // Diagonal staggered bunker wall barriers creating tight sniper sightlines
    for (let i = 1; i < gridSize - 1; i++) {
      if (i !== mid) {
        setWall(i, gridSize - 1 - i);
      }
    }
    if (gridSize >= 6) {
      setWall(1, 2);
      setWall(gridSize - 2, gridSize - 3);
    }
  } else {
    // bunker_siege: fortified inner wall trench with two breach gates
    for (let c = 0; c < gridSize; c++) {
      if (c !== 1 && c !== gridSize - 2) {
        setWall(mid, c);
      }
    }
    if (gridSize >= 6) {
      setWall(1, mid);
      setWall(gridSize - 2, mid - 1);
    }
  }

  // Add 1-2 extra randomized cover blocks away from spawn corners
  const extraCount = gridSize >= 8 ? 3 : 1;
  for (let k = 0; k < extraCount; k++) {
    const rr = 1 + Math.floor(rng() * Math.max(1, gridSize - 2));
    const cc = 1 + Math.floor(rng() * Math.max(1, gridSize - 2));
    if (rr !== mid || cc !== mid) {
      occ[rr][cc] = true;
    }
  }

  // Helper to guarantee a walkable tile near target (r, c)
  const findOpenCell = (
    prefR: number,
    prefC: number,
    taken: Set<string>,
  ): { r: number; c: number } => {
    const clampedR = Math.max(0, Math.min(gridSize - 1, prefR));
    const clampedC = Math.max(0, Math.min(gridSize - 1, prefC));
    if (!occ[clampedR][clampedC] && !taken.has(`${clampedR},${clampedC}`)) {
      taken.add(`${clampedR},${clampedC}`);
      return { r: clampedR, c: clampedC };
    }
    for (let rad = 1; rad < gridSize; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          const nr = clampedR + dr;
          const nc = clampedC + dc;
          if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) continue;
          if (!occ[nr][nc] && !taken.has(`${nr},${nc}`)) {
            taken.add(`${nr},${nc}`);
            return { r: nr, c: nc };
          }
        }
      }
    }
    occ[clampedR][clampedC] = false;
    taken.add(`${clampedR},${clampedC}`);
    return { r: clampedR, c: clampedC };
  };

  const taken = new Set<string>();
  const u1 = findOpenCell(0, 1, taken);
  const u2 = findOpenCell(1, 0, taken);
  const u3 = findOpenCell(gridSize - 1, gridSize - 2, taken);
  const u4 = findOpenCell(gridSize - 2, gridSize - 1, taken);

  const units: PlacedWorldUnit[] = [
    { id: `arena_recon_sniper_${seed}`, unitId: 'recon_sniper', dir: 'SE', r: u1.r, c: u1.c },
    { id: `arena_recon_trooper_${seed}`, unitId: 'recon_trooper', dir: 'SE', r: u2.r, c: u2.c },
    { id: `arena_boss68_${seed}`, unitId: 'boss_68', dir: 'NW', r: u3.r, c: u3.c },
    { id: `arena_tank37_${seed}`, unitId: 'tank_37', dir: 'NW', r: u4.r, c: u4.c },
  ];

  const lights: WorldPointLight[] = [
    {
      id: `arena_lt_1_${seed}`,
      label: 'Cyan Reactor',
      r: Math.max(0, mid - 1),
      c: Math.max(0, mid - 1),
      hex: '#38F0FF',
      rgb: [56, 240, 255],
      radiusPx: 155,
      intensity: 1.35,
      flicker: true,
    },
    {
      id: `arena_lt_2_${seed}`,
      label: 'Magenta Plasma',
      r: Math.min(gridSize - 1, gridSize - 2),
      c: Math.min(gridSize - 1, gridSize - 1),
      hex: '#F43FE6',
      rgb: [244, 63, 230],
      radiusPx: 145,
      intensity: 1.25,
      flicker: true,
    },
    {
      id: `arena_lt_3_${seed}`,
      label: 'Amber Beacon',
      r: 0,
      c: Math.min(gridSize - 1, gridSize - 1),
      hex: '#FF9E44',
      rgb: [255, 158, 68],
      radiusPx: 130,
      intensity: 1.15,
      flicker: true,
    },
  ];

  const vfx: PlacedWorldVfx[] =
    layout === 'reactor_courtyard'
      ? [
          {
            id: `arena_vfx_core_${seed}`,
            presetId: 'arcane_chrono_vortex',
            label: 'Reactor Vortex',
            r: mid,
            c: mid,
            scale: 0.9,
          },
        ]
      : [
          {
            id: `arena_vfx_hazard_${seed}`,
            presetId: 'tesla_coil_surge',
            label: 'Tesla Relay',
            r: Math.max(0, mid - 1),
            c: Math.min(gridSize - 1, mid),
            scale: 0.8,
          },
        ];

  const sunHour =
    layout === 'sniper_alley'
      ? 22.0
      : layout === 'reactor_courtyard'
        ? 21.0
        : layout === 'bunker_siege'
          ? 18.8
          : 20.5;

  return {
    occluderGrid: occ,
    lights,
    units,
    vfx,
    sunHour,
  };
}

/**
 * Converts a single grid step (dr, dc) into its exact 8-direction isometric screen compass heading.
 */
export function gridStepToCompassDir(dr: number, dc: number): CompassDir8 {
  // Screen dx = dc - dr, Screen dy = dc + dr
  const sdx = dc - dr;
  const sdy = dc + dr;
  if (sdx === 0 && sdy < 0) return 'N';
  if (sdx > 0 && sdy < 0) return 'NE';
  if (sdx > 0 && sdy === 0) return 'E';
  if (sdx > 0 && sdy > 0) return 'SE';
  if (sdx === 0 && sdy > 0) return 'S';
  if (sdx < 0 && sdy > 0) return 'SW';
  if (sdx < 0 && sdy === 0) return 'W';
  return 'NW';
}

/**
 * Computes the shortest tactical A* path between two isometric grid cells,
 * cleanly avoiding shadow-casting wall occluders and other units.
 */
export function findTacticalPathAStar(
  start: GridCell,
  goal: GridCell,
  gridSize: number,
  occluderGrid: boolean[][],
  blockedUnits: GridCell[],
  allowDiagonal = true,
): GridCell[] | null {
  if (
    goal.r < 0 ||
    goal.r >= gridSize ||
    goal.c < 0 ||
    goal.c >= gridSize ||
    occluderGrid[goal.r]?.[goal.c]
  ) {
    return null;
  }

  const unitBlocked = new Set<string>();
  for (const u of blockedUnits) {
    if (u.r === start.r && u.c === start.c) continue;
    unitBlocked.add(`${u.r},${u.c}`);
  }
  if (unitBlocked.has(`${goal.r},${goal.c}`)) return null;

  const key = (r: number, c: number) => `${r},${c}`;
  const startK = key(start.r, start.c);
  const goalK = key(goal.r, goal.c);
  if (startK === goalK) return [start];

  const open: GridCell[] = [start];
  const openSet = new Set<string>([startK]);
  const cameFrom = new Map<string, GridCell>();
  const gScore = new Map<string, number>([[startK, 0]]);
  const fScore = new Map<string, number>([
    [startK, Math.hypot(goal.r - start.r, goal.c - start.c)],
  ]);

  const dirs4: Array<[number, number, number]> = [
    [-1, 0, 1],
    [1, 0, 1],
    [0, -1, 1],
    [0, 1, 1],
  ];
  const dirsDiag: Array<[number, number, number]> = [
    [-1, -1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [1, 1, 1.414],
  ];
  const neighbors = allowDiagonal ? [...dirs4, ...dirsDiag] : dirs4;

  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = fScore.get(key(open[0].r, open[0].c)) ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const f = fScore.get(key(open[i].r, open[i].c)) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }

    const cur = open.splice(bestIdx, 1)[0];
    const curK = key(cur.r, cur.c);
    openSet.delete(curK);

    if (curK === goalK) {
      const path: GridCell[] = [cur];
      let walkK = curK;
      while (cameFrom.has(walkK)) {
        const prev = cameFrom.get(walkK)!;
        path.push(prev);
        walkK = key(prev.r, prev.c);
      }
      path.reverse();
      return path;
    }

    const curG = gScore.get(curK) ?? Infinity;

    for (const [dr, dc, stepCost] of neighbors) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) continue;
      if (occluderGrid[nr]?.[nc]) continue;
      const nk = key(nr, nc);
      if (unitBlocked.has(nk)) continue;

      // Prevent diagonal corner-cutting through solid wall corners
      if (dr !== 0 && dc !== 0) {
        if (occluderGrid[cur.r]?.[nc] || occluderGrid[nr]?.[cur.c]) continue;
      }

      const tentG = curG + stepCost;
      if (tentG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, cur);
        gScore.set(nk, tentG);
        fScore.set(nk, tentG + Math.hypot(goal.r - nr, goal.c - nc));
        if (!openSet.has(nk)) {
          open.push({ r: nr, c: nc });
          openSet.add(nk);
        }
      }
    }
  }

  return null;
}

/**
 * Computes all cells reachable within a tactical unit's movement budget (for isometric range diamond overlay).
 */
export function computeReachableCells(
  start: GridCell,
  maxSteps: number,
  gridSize: number,
  occluderGrid: boolean[][],
  blockedUnits: GridCell[],
): Set<string> {
  const unitBlocked = new Set<string>();
  for (const u of blockedUnits) {
    if (u.r === start.r && u.c === start.c) continue;
    unitBlocked.add(`${u.r},${u.c}`);
  }

  const dist = new Map<string, number>([[`${start.r},${start.c}`, 0]]);
  const queue: Array<{ r: number; c: number; d: number }> = [{ r: start.r, c: start.c, d: 0 }];
  const reachable = new Set<string>();

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.d >= maxSteps) continue;
    for (const [dr, dc] of dirs) {
      const nr = cur.r + dr;
      const nc = cur.c + dc;
      if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) continue;
      if (occluderGrid[nr]?.[nc]) continue;
      const nk = `${nr},${nc}`;
      if (unitBlocked.has(nk)) continue;
      const nd = cur.d + 1;
      if (nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        reachable.add(nk);
        queue.push({ r: nr, c: nc, d: nd });
      }
    }
  }

  return reachable;
}

/**
 * Supercover grid line-of-sight raycaster for live tactical sniper/tank firing arcs!
 */
export function traceTacticalFiringLine(
  from: GridCell,
  to: GridCell,
  occluderGrid: boolean[][],
): FiringLineResult {
  const cells: GridCell[] = [];
  const dr = to.r - from.r;
  const dc = to.c - from.c;
  const steps = Math.max(Math.abs(dr), Math.abs(dc)) * 3;
  const seen = new Set<string>();
  let blockedCell: GridCell | null = null;

  for (let i = 0; i <= Math.max(1, steps); i++) {
    const t = steps === 0 ? 1 : i / steps;
    const r = Math.round(from.r + dr * t);
    const c = Math.round(from.c + dc * t);
    const k = `${r},${c}`;
    if (!seen.has(k)) {
      seen.add(k);
      cells.push({ r, c });
      if ((r !== from.r || c !== from.c) && occluderGrid[r]?.[c]) {
        blockedCell = { r, c };
        break;
      }
    }
  }

  return {
    cells,
    clearShot: blockedCell === null,
    blockedCell,
    distanceTiles: Number(Math.hypot(dr, dc).toFixed(1)),
  };
}
