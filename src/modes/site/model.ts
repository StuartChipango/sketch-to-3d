import { type Pt, centroid, pointInPolygon } from '../../core/geometry';
import { entry, type WallStyle } from './catalog';

export type Item = { id: string; kind: string; x: number; y: number; w: number; d: number; rot: number };
export type Underlay = { src: string; x: number; y: number; mPerPx: number; opacity: number; wpx: number; hpx: number };
export type SiteDoc = {
  id: string;
  mode: 'site';
  name: string;
  plot: Pt[];
  wall: WallStyle;
  items: Item[];
  underlay?: Underlay;
  updatedAt: number;
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function newSite(name: string): SiteDoc {
  return { id: uid(), mode: 'site', name, plot: [], wall: 'high', items: [], updatedAt: Date.now() };
}

export function makeItem(kind: string, x: number, y: number): Item {
  const e = entry(kind);
  return { id: uid(), kind, x, y, w: e.w, d: e.d, rot: 0 };
}

/** Plain-English summary of the site, used for the render prompt. */
export function describe(doc: SiteDoc): string[] {
  const counts = new Map<string, number>();
  for (const it of doc.items) counts.set(it.kind, (counts.get(it.kind) ?? 0) + 1);
  return [...counts.entries()].map(([k, n]) => {
    const e = entry(k);
    const name = e.name.toLowerCase();
    return n > 1 ? `${n} x ${name}` : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
  });
}

/** Half-size of an item's footprint on the plan, allowing for its turn. */
function half(i: { w: number; d: number; rot: number }) {
  const r = ((i.rot % 180) + 180) % 180;
  return r === 90 ? { hx: i.d / 2, hy: i.w / 2 } : { hx: i.w / 2, hy: i.d / 2 };
}

/**
 * Where a new w x d thing should go: the free spot nearest the middle of the plot
 * that fits fully inside it and touches nothing already placed. Falls back to the middle.
 */
export function findFreeSpot(doc: SiteDoc, w: number, d: number): { x: number; y: number } {
  const plot = doc.plot;
  const c = centroid(plot);
  const xs = plot.map((p) => p.x), ys = plot.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const gap = 0.5;
  const fits = (x: number, y: number) =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([sx, sy]) => pointInPolygon({ x: x + (sx * w) / 2, y: y + (sy * d) / 2 }, plot)) &&
    !doc.items.some((i) => {
      const { hx, hy } = half(i);
      return Math.abs(i.x - x) < hx + w / 2 + gap && Math.abs(i.y - y) < hy + d / 2 + gap;
    });
  let best: { x: number; y: number } | null = null, bestD = Infinity;
  for (let x = x0; x <= x1; x += 0.5) for (let y = y0; y <= y1; y += 0.5) {
    const dd = (x - c.x) ** 2 + (y - c.y) ** 2;
    if (dd < bestD && fits(x, y)) { best = { x, y }; bestD = dd; }
  }
  return best ?? c;
}
