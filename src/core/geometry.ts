export type Pt = { x: number; y: number };

export const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** Shoelace area, always positive (m²). */
export function polygonArea(pts: Pt[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export function edgeLengths(pts: Pt[]): number[] {
  return pts.map((p, i) => dist(p, pts[(i + 1) % pts.length]));
}

/**
 * Build a plot from side lengths and inside corner angles (degrees).
 * Side 1 runs east from (0,0); the outline goes clockwise on screen (y down).
 * angles[i] is the inside angle at the end of side i (default 90).
 * Returns the corner points and how far the last side misses the start.
 */
export function fromLengths(lengths: number[], angles: number[] = []): { pts: Pt[]; gap: number } {
  const pts: Pt[] = [{ x: 0, y: 0 }];
  let heading = 0; // radians, 0 = east, positive = clockwise on screen (y down)
  for (let i = 0; i < lengths.length; i++) {
    const p = pts[pts.length - 1];
    const q = { x: p.x + lengths[i] * Math.cos(heading), y: p.y + lengths[i] * Math.sin(heading) };
    pts.push(q);
    const inside = angles[i] ?? 90;
    heading += ((180 - inside) * Math.PI) / 180;
  }
  const last = pts.pop()!;
  return { pts: pts.map(round), gap: +dist(last, { x: 0, y: 0 }).toFixed(3) };
}

export const rectPlot = (w: number, d: number): Pt[] => [
  { x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d },
];

/** Change the length of side i (from corner i to corner i+1) by moving corner i+1 along the side. */
export function setEdgeLength(pts: Pt[], i: number, len: number): Pt[] {
  const n = pts.length;
  const a = pts[i], b = pts[(i + 1) % n];
  const cur = dist(a, b);
  if (cur === 0 || len <= 0) return pts;
  const k = len / cur;
  const out = pts.slice();
  out[(i + 1) % n] = round({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  return out;
}

export function round(p: Pt): Pt {
  return { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 };
}

export const snap = (v: number, step = 0.5) => Math.round(v / step) * step;

export function centroid(pts: Pt[]): Pt {
  const n = pts.length || 1;
  return { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n };
}

export function bounds(pts: Pt[]) {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** Corners of a w×d rectangle centred at (x,y), rotated by rot degrees. */
export function rectCorners(x: number, y: number, w: number, d: number, rot: number): Pt[] {
  const r = (rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => ({
    x: x + u * c - v * s,
    y: y + u * s + v * c,
  }));
}

/** Nearest side to p: index and distance. */
export function nearestEdge(pts: Pt[], p: Pt): { i: number; d: number; t: number } {
  let best = { i: -1, d: Infinity, t: 0 };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const vx = b.x - a.x, vy = b.y - a.y;
    const L2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2));
    const d = Math.hypot(a.x + t * vx - p.x, a.y + t * vy - p.y);
    if (d < best.d) best = { i, d, t };
  }
  return best;
}

export function pointInPolygon(p: Pt, pts: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
