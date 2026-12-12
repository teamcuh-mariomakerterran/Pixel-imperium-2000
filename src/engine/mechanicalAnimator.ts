import type {
  PlanePreset,
  RotorGizmo,
  SplinePoint,
  TileAnimationConfig,
  TreadGizmo,
} from '../types/studio';

export interface Matrix2x2 {
  m00: number;
  m01: number;
  m10: number;
  m11: number;
}

export interface ClosedSplineSample {
  x: number;
  y: number;
  s: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

export interface PlanePresetParams {
  aspectX: number;
  aspectY: number;
  shearX: number;
  shearY: number;
  tiltDeg: number;
}

/**
 * Exact 2:1 isometric plane presets for circular rotors:
 * - top_face: horizontal 2:1 ellipse (rooftop exhaust fans)
 * - left_wall: front-left vertical iso plane with +1/2 slope (wall vents & left tires)
 * - right_wall: front-right vertical iso plane with -1/2 slope (wall vents & right tires)
 */
export function getPlanePresetParams(preset: Exclude<PlanePreset, 'custom'>): PlanePresetParams {
  switch (preset) {
    case 'top_face':
      return { aspectX: 1.0, aspectY: 0.5, shearX: 0, shearY: 0, tiltDeg: 0 };
    case 'left_wall':
      return { aspectX: 0.84, aspectY: 0.94, shearX: 0, shearY: 0.42, tiltDeg: 0 };
    case 'right_wall':
      return { aspectX: 0.84, aspectY: 0.94, shearX: 0, shearY: -0.42, tiltDeg: 0 };
  }
}

/**
 * Builds the 2x2 forward projection matrix M mapping flat unit-circle space -> screen offset.
 * M = Rot(tiltDeg) * [[aspectX, shearX], [shearY, aspectY]]
 */
export function getRotorMatrix(rotor: RotorGizmo): Matrix2x2 {
  const rad = (rotor.tiltDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  const a00 = rotor.aspectX;
  const a01 = rotor.shearX;
  const a10 = rotor.shearY;
  const a11 = rotor.aspectY;

  return {
    m00: c * a00 - s * a10,
    m01: c * a01 - s * a11,
    m10: s * a00 + c * a10,
    m11: s * a01 + c * a11,
  };
}

/**
 * Inverts a 2x2 matrix for un-projecting isometric screen coordinates back to a flat circle.
 */
export function invertMatrix2x2(m: Matrix2x2): Matrix2x2 | null {
  const det = m.m00 * m.m11 - m.m01 * m.m10;
  if (Math.abs(det) < 1e-4) return null;
  const invDet = 1 / det;
  return {
    m00: m.m11 * invDet,
    m01: -m.m01 * invDet,
    m10: -m.m10 * invDet,
    m11: m.m00 * invDet,
  };
}

/**
 * Projects a flat circle coordinate (u, v) to screen space (x, y) around rotor center.
 */
export function projectRotorPoint(
  rotor: RotorGizmo,
  u: number,
  v: number,
): { x: number; y: number } {
  const m = getRotorMatrix(rotor);
  return {
    x: rotor.cx + m.m00 * u + m.m01 * v,
    y: rotor.cy + m.m10 * u + m.m11 * v,
  };
}

/**
 * Generates polyline points for rendering an isometric rotor ellipse ring in SVG overlay.
 */
export function sampleRotorRingSvgPoints(
  rotor: RotorGizmo,
  radius: number,
  segments = 48,
): string {
  const m = getRotorMatrix(rotor);
  const pts: string[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const u = Math.cos(a) * radius;
    const v = Math.sin(a) * radius;
    const sx = rotor.cx + m.m00 * u + m.m01 * v + 0.5;
    const sy = rotor.cy + m.m10 * u + m.m11 * v + 0.5;
    pts.push(`${sx.toFixed(2)},${sy.toFixed(2)}`);
  }
  return pts.join(' ');
}

/**
 * Evaluates a CLOSED Catmull-Rom spline (wrapping indices modulo N) into an arc-length LUT.
 */
export function sampleClosedCatmullRom(
  points: SplinePoint[],
  samplesPerSegment = 24,
): { samples: ClosedSplineSample[]; totalLength: number } {
  const n = points.length;
  if (n < 3) return { samples: [], totalLength: 0 };

  const raw: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];

    for (let j = 0; j < samplesPerSegment; j++) {
      const t = j / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      raw.push({ x, y });
    }
  }

  const m = raw.length;
  const samples: ClosedSplineSample[] = [];
  let accumS = 0;

  for (let i = 0; i < m; i++) {
    if (i > 0) {
      accumS += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    }
    const prev = raw[(i - 1 + m) % m];
    const next = raw[(i + 1) % m];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    samples.push({
      x: raw[i].x,
      y: raw[i].y,
      s: accumS,
      tx,
      ty,
      nx: -ty,
      ny: tx,
    });
  }

  const closeGap = Math.hypot(raw[0].x - raw[m - 1].x, raw[0].y - raw[m - 1].y);
  const totalLength = accumS + closeGap;
  return { samples, totalLength };
}

/**
 * Looks up a point on the closed spline by wrapped arc-length coordinate s in [0, totalLength).
 */
function lookupClosedSplineAtS(
  samples: ClosedSplineSample[],
  totalLength: number,
  sQuery: number,
): ClosedSplineSample {
  const s = ((sQuery % totalLength) + totalLength) % totalLength;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= s) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const segLen =
    lo === samples.length - 1 ? totalLength - a.s : b.s - a.s;
  const t = segLen > 1e-5 ? Math.max(0, Math.min(1, (s - a.s) / segLen)) : 0;

  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tLen = Math.hypot(tx, ty) || 1;
  const utx = tx / tLen;
  const uty = ty / tLen;

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    s,
    tx: utx,
    ty: uty,
    nx: -uty,
    ny: utx,
  };
}

export interface MechanicalPassStats {
  rotorPixelCount: number;
  treadPixelCount: number;
  totalAnimatedMech: number;
  activeRotorCount: number;
  activeTreadCount: number;
  primaryRotorAngleDeg: number;
  primaryRotorSymmetry: number;
  primaryTreadShiftPx: number;
}

/**
 * Composites all enabled Mechanical Rotors and Closed-Loop Treads onto `out`
 * using strict nearest-neighbor integer pixel sampling (zero anti-aliasing / zero blur)
 * and exact 0..2π periodic loop closure.
 */
export function applyMechanicalPass(
  out: ImageData,
  tile: TileAnimationConfig,
  frameIndex: number,
): MechanicalPassStats {
  const { width, height, sourceImageData, frameCount, rotors, treads } = tile;
  const src = sourceImageData.data;
  const dst = out.data;

  const safeFrame = ((frameIndex % frameCount) + frameCount) % frameCount;
  const phase01 = safeFrame / frameCount;
  const phaseRad = phase01 * Math.PI * 2;

  const touchedRotor = new Uint8Array(width * height);
  const touchedTread = new Uint8Array(width * height);

  let primaryRotorAngleDeg = 0;
  let primaryRotorSymmetry = 1;
  let primaryTreadShiftPx = 0;

  // 1. Render Closed-Loop Tread / Conveyor Belt Tracks first
  const activeTreads = treads.filter((t) => t.enabled && t.points.length >= 3);
  for (let ti = 0; ti < activeTreads.length; ti++) {
    const tread: TreadGizmo = activeTreads[ti];
    const { samples, totalLength } = sampleClosedCatmullRom(tread.points, 20);
    if (samples.length < 3 || totalLength < 4) continue;

    const halfW = Math.max(1, tread.trackWidth * 0.5);
    const halfWSq = halfW * halfW;

    // Exact integer step per loop (wraps cleanly at frame N -> frame 0)
    const loopShiftDist = tread.fullLoopMode
      ? totalLength
      : Math.max(1, Math.round(tread.stepPixelsPerLoop));
    const shiftS = tread.direction * Math.round(loopShiftDist * phase01);
    if (ti === 0) primaryTreadShiftPx = shiftS;

    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    for (const sp of samples) {
      if (sp.x < minX) minX = sp.x;
      if (sp.x > maxX) maxX = sp.x;
      if (sp.y < minY) minY = sp.y;
      if (sp.y > maxY) maxY = sp.y;
    }
    const bx0 = Math.max(0, Math.floor(minX - halfW - 1));
    const bx1 = Math.min(width - 1, Math.ceil(maxX + halfW + 1));
    const by0 = Math.max(0, Math.floor(minY - halfW - 1));
    const by1 = Math.min(height - 1, Math.ceil(maxY + halfW + 1));

    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const idx = y * width + x;
        if (src[idx * 4 + 3] < 128) continue;

        let bestDistSq = Infinity;
        let bestSample = samples[0];
        for (let i = 0; i < samples.length; i++) {
          const sp = samples[i];
          const dx = x - sp.x;
          const dy = y - sp.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestSample = sp;
          }
        }

        if (bestDistSq > halfWSq) continue;

        const signedOffset =
          (x - bestSample.x) * bestSample.nx + (y - bestSample.y) * bestSample.ny;

        const srcSample = lookupClosedSplineAtS(
          samples,
          totalLength,
          bestSample.s - shiftS,
        );
        const sx = Math.round(srcSample.x + srcSample.nx * signedOffset);
        const sy = Math.round(srcSample.y + srcSample.ny * signedOffset);

        const di = idx * 4;
        if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
          const si = (sy * width + sx) * 4;
          if (src[si + 3] >= 128) {
            let r = src[si];
            let g = src[si + 1];
            let b = src[si + 2];

            if (tread.treadRibHighlight) {
              const lugPitch = Math.max(2, Math.min(6, Math.round(loopShiftDist)));
              const lugPos = (((bestSample.s - shiftS) % lugPitch) + lugPitch) % lugPitch;
              if (lugPos < 1.0 && Math.abs(signedOffset) > halfW * 0.35) {
                r = Math.min(255, r + 28);
                g = Math.min(255, g + 30);
                b = Math.min(255, b + 34);
              }
            }

            dst[di] = r;
            dst[di + 1] = g;
            dst[di + 2] = b;
            dst[di + 3] = src[si + 3];
            touchedTread[idx] = 1;
          }
        }
      }
    }
  }

  // 2. Render Independent Isometric Rotor Gizmos (Perspective-Correct Nearest-Neighbor Rotation)
  const activeRotors = rotors.filter((r) => r.enabled && r.outerRadius >= 2);
  for (let ri = 0; ri < activeRotors.length; ri++) {
    const rotor: RotorGizmo = activeRotors[ri];
    const M = getRotorMatrix(rotor);
    const invM = invertMatrix2x2(M);
    if (!invM) continue;

    const sym = Math.max(1, rotor.symmetryCycles);
    const rotAngle = rotor.direction * ((Math.PI * 2) / sym) * phase01;
    if (ri === 0) {
      primaryRotorAngleDeg = (rotAngle * 180) / Math.PI;
      primaryRotorSymmetry = sym;
    }

    const cosBack = Math.cos(-rotAngle);
    const sinBack = Math.sin(-rotAngle);

    const rOuter = rotor.outerRadius;
    const rInner = Math.max(0, Math.min(rOuter - 0.5, rotor.innerHubRadius));
    const rOuterSq = rOuter * rOuter;
    const rInnerSq = rInner * rInner;

    const extentX = Math.ceil(
      rOuter * (Math.abs(M.m00) + Math.abs(M.m01)) + 2,
    );
    const extentY = Math.ceil(
      rOuter * (Math.abs(M.m10) + Math.abs(M.m11)) + 2,
    );
    const x0 = Math.max(0, Math.floor(rotor.cx - extentX));
    const x1 = Math.min(width - 1, Math.ceil(rotor.cx + extentX));
    const y0 = Math.max(0, Math.floor(rotor.cy - extentY));
    const y1 = Math.min(height - 1, Math.ceil(rotor.cy + extentY));

    const streakIntensity = rotor.specularStreaks / 100;

    for (let y = y0; y <= y1; y++) {
      const dy = y - rotor.cy;
      for (let x = x0; x <= x1; x++) {
        const idx = y * width + x;
        if (src[idx * 4 + 3] < 128) continue;

        const dx = x - rotor.cx;
        const u = invM.m00 * dx + invM.m01 * dy;
        const v = invM.m10 * dx + invM.m11 * dy;
        const distSq = u * u + v * v;

        if (distSq > rOuterSq || distSq < rInnerSq) continue;

        const us = u * cosBack - v * sinBack;
        const vs = u * sinBack + v * cosBack;

        const sx = Math.round(rotor.cx + M.m00 * us + M.m01 * vs);
        const sy = Math.round(rotor.cy + M.m10 * us + M.m11 * vs);

        if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
        const si = (sy * width + sx) * 4;
        if (src[si + 3] < 128) continue;

        let r = src[si];
        let g = src[si + 1];
        let b = src[si + 2];

        if (streakIntensity > 0) {
          const dist = Math.sqrt(distSq);
          const normR = dist / rOuter;
          if (normR >= 0.56 && normR <= 0.94) {
            const theta = Math.atan2(v, u);
            const streakArms = Math.max(2, sym);
            const arcWave = Math.sin(
              theta * streakArms - rotor.direction * phaseRad,
            );
            const ringBand = Math.abs(normR - 0.78) < 0.14;
            const threshold = 1 - streakIntensity * 0.42;
            if (arcWave > threshold && ringBand) {
              const boost = Math.round(58 + streakIntensity * 74);
              r = Math.min(255, r + boost);
              g = Math.min(255, g + boost + 8);
              b = Math.min(255, b + boost + 18);
            }
          }
        }

        const di = idx * 4;
        dst[di] = r;
        dst[di + 1] = g;
        dst[di + 2] = b;
        dst[di + 3] = src[si + 3];
        touchedRotor[idx] = 1;
      }
    }
  }

  let rotorPixelCount = 0;
  let treadPixelCount = 0;
  let totalAnimatedMech = 0;
  for (let i = 0; i < width * height; i++) {
    if (touchedRotor[i]) rotorPixelCount++;
    if (touchedTread[i]) treadPixelCount++;
    if (touchedRotor[i] || touchedTread[i]) totalAnimatedMech++;
  }

  return {
    rotorPixelCount,
    treadPixelCount,
    totalAnimatedMech,
    activeRotorCount: activeRotors.length,
    activeTreadCount: activeTreads.length,
    primaryRotorAngleDeg,
    primaryRotorSymmetry,
    primaryTreadShiftPx,
  };
}
