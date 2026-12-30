import type { Pt } from '../../core/geometry';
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
