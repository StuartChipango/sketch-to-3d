import { type Pt, dist, edgeLengths, snap, rectCorners, nearestEdge, bounds, centroid } from '../../core/geometry';
import type { SiteDoc, Item } from './model';
import { entry } from './catalog';

export type PlanTool = 'select' | 'draw' | 'measure' | 'calib';
type Handlers = {
  change: (doc: SiteDoc, commit: boolean) => void;
  select: (id: string | null) => void;
  side: (i: number | null) => void;
  calibrated: (measuredM: number) => void;
  measure: (m: number | null) => void;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmt = (m: number) => m.toFixed(2) + ' m';

export class PlanEditor {
  svg: SVGSVGElement;
  private photo: SVGImageElement;
  private layer: SVGGElement;
  private photoSrc = '';
  private needsFit = false;
  private penDown = false;
  tool: PlanTool = 'select';
  view = { cx: 15, cy: 10, s: 16 };
  selected: string | null = null;
  side: number | null = null;
  draft: Pt[] = [];
  measurePts: Pt[] = [];
  calibPts: Pt[] = [];
  private grid: SVGGElement;
  private pointers = new Map<number, { x: number; y: number; type: string }>();
  private drag: null | { kind: 'pan' | 'corner' | 'item' | 'resize' | 'pinch'; i?: number; id?: string; start: Pt; orig?: any; d0?: number; s0?: number; moved?: boolean } = null;
  private lastPen = 0;
  private ro: ResizeObserver;

  constructor(public host: HTMLElement, public doc: SiteDoc, private on: Handlers) {
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'plan-svg');
    this.svg.setAttribute('role', 'img');
    this.svg.setAttribute('aria-label', 'Plan of the plot');
    const NS = 'http://www.w3.org/2000/svg';
    this.grid = document.createElementNS(NS, 'g') as SVGGElement;
    this.photo = document.createElementNS(NS, 'image') as SVGImageElement;
    this.photo.setAttribute('preserveAspectRatio', 'none');
    this.layer = document.createElementNS(NS, 'g') as SVGGElement;
    this.svg.append(this.grid, this.photo, this.layer);
    host.appendChild(this.svg);
    this.ro = new ResizeObserver(() => { if (this.needsFit && this.host.clientWidth) this.fit(); else this.render(); });
    this.ro.observe(host);
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.moveEv(e));
    this.svg.addEventListener('pointerup', (e) => this.up(e));
    this.svg.addEventListener('pointercancel', (e) => this.up(e));
    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const m = this.toM(e);
      const k = Math.exp(-e.deltaY * 0.0015);
      this.zoomAt(m, k);
    }, { passive: false });
    this.fit();
  }

  setDoc(doc: SiteDoc) { this.doc = doc; this.render(); }
  setTool(t: PlanTool) {
    this.tool = t;
    this.draft = []; this.measurePts = []; this.calibPts = [];
    this.on.measure(null);
    this.render();
  }

  get W() { return this.host.clientWidth || 600; }
  get H() { return this.host.clientHeight || 600; }
  px = (p: Pt) => ({ x: (p.x - this.view.cx) * this.view.s + this.W / 2, y: (p.y - this.view.cy) * this.view.s + this.H / 2 });
  toM(e: { clientX: number; clientY: number }): Pt {
    const r = this.svg.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.W / 2) / this.view.s + this.view.cx, y: (e.clientY - r.top - this.H / 2) / this.view.s + this.view.cy };
  }
  zoomAt(m: Pt, k: number) {
    const s = Math.max(2, Math.min(200, this.view.s * k));
    const f = this.view.s / s;
    this.view = { s, cx: m.x + (this.view.cx - m.x) * f, cy: m.y + (this.view.cy - m.y) * f };
    this.render();
  }
  fit() {
    if (!this.host.clientWidth || !this.host.clientHeight) { this.needsFit = true; this.render(); return; }
    this.needsFit = false;
    const pts = this.doc.plot.length ? this.doc.plot : this.doc.underlay ? [] : [{ x: 0, y: 0 }, { x: 30, y: 20 }];
    if (!pts.length) { this.view = { cx: 20, cy: 15, s: 12 }; this.render(); return; }
    const b = bounds(pts), c = centroid(pts);
    const s = Math.min((this.W - 160) / Math.max(b.maxX - b.minX, 5), (this.H - 220) / Math.max(b.maxY - b.minY, 5));
    this.view = { cx: (b.minX + b.maxX) / 2 || c.x, cy: (b.minY + b.maxY) / 2 + 1, s: Math.max(3, Math.min(60, s)) };
    this.render();
  }

  /* ---------- input ---------- */
  private hit(e: PointerEvent) { return (e.target as Element).closest('[data-hit]') as HTMLElement | null; }
  private down(e: PointerEvent) {
    if (e.pointerType === 'pen') { this.lastPen = Date.now(); this.penDown = true; }
    // Palm rejection: a hand resting on the screen while the pen is down is ignored.
    if (e.pointerType === 'touch' && this.penDown) return;
    // Stops the extra mouse events a finger sends, which would steal focus from the length box.
    if (e.pointerType !== 'mouse') e.preventDefault();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    this.svg.setPointerCapture(e.pointerId);
    const m = this.toM(e);
    if (this.pointers.size === 2) {
      // Finish any drag first so it is saved and can be undone on its own.
      if (this.drag && this.drag.kind !== 'pan' && this.drag.kind !== 'pinch') this.emit(this.doc, true);
      const [a, b] = [...this.pointers.values()];
      this.drag = { kind: 'pinch', start: m, d0: Math.hypot(a.x - b.x, a.y - b.y), s0: this.view.s, orig: { ...this.view, mid: this.toM({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }) } };
      return;
    }
    // Palm rejection: while a pen is in use, a finger only pans.
    const palm = e.pointerType === 'touch' && Date.now() - this.lastPen < 4000;
    const h = this.hit(e);
    if (!palm && h && this.tool === 'select') {
      const t = h.dataset.hit!;
      if (t === 'corner') { this.drag = { kind: 'corner', i: +h.dataset.i!, start: m, orig: { ...this.doc.plot[+h.dataset.i!] } }; return; }
      if (t === 'side') { this.side = +h.dataset.i!; this.selected = null; this.on.select(null); this.on.side(this.side); this.render(); return; }
      if (t === 'resize') { const it = this.item(this.selected!); this.drag = { kind: 'resize', id: it.id, start: m, orig: { ...it } }; return; }
      if (t === 'item' && this.tool === 'select') {
        const it = this.item(h.dataset.id!);
        this.selected = it.id; this.side = null; this.on.side(null); this.on.select(it.id);
        this.drag = { kind: 'item', id: it.id, start: m, orig: { x: it.x, y: it.y } };
        this.render();
        return;
      }
    }
    if (!palm && this.tool === 'draw') { this.tapDraw(m, h); return; }
    if (!palm && this.tool === 'measure') { this.tapMeasure(m); return; }
    if (!palm && this.tool === 'calib') { this.tapCalib(m); return; }
    this.drag = { kind: 'pan', start: { x: e.clientX, y: e.clientY }, orig: { ...this.view }, moved: false };
  }
  private moveEv(e: PointerEvent) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    const d = this.drag;
    if (!d) return;
    const m = this.toM(e);
    if (d.kind === 'pinch' && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const k = Math.hypot(a.x - b.x, a.y - b.y) / d.d0!;
      this.view = { ...d.orig, s: Math.max(2, Math.min(200, d.s0! * k)) };
      const mid = this.toM({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      this.view.cx += d.orig.mid.x - mid.x; this.view.cy += d.orig.mid.y - mid.y;
      this.render();
    } else if (d.kind === 'pan') {
      const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y;
      if (Math.hypot(dx, dy) > 4) d.moved = true;
      this.view = { ...d.orig, cx: d.orig.cx - dx / this.view.s, cy: d.orig.cy - dy / this.view.s };
      this.render();
    } else if (d.kind === 'corner') {
      const plot = this.doc.plot.slice();
      plot[d.i!] = { x: snap(d.orig.x + m.x - d.start.x, 0.1), y: snap(d.orig.y + m.y - d.start.y, 0.1) };
      this.emit({ ...this.doc, plot }, false);
    } else if (d.kind === 'item') {
      const it = this.item(d.id!);
      let x = snap(d.orig.x + m.x - d.start.x, 0.1), y = snap(d.orig.y + m.y - d.start.y, 0.1), rot = it.rot;
      if (it.kind === 'gate' && this.doc.plot.length > 2) ({ x, y, rot } = this.onEdge({ x, y }));
      this.emit({ ...this.doc, items: this.doc.items.map((i) => (i.id === it.id ? { ...i, x, y, rot } : i)) }, false);
    } else if (d.kind === 'resize') {
      const o = d.orig as Item;
      const r = (-o.rot * Math.PI) / 180;
      const vx = m.x - o.x, vy = m.y - o.y;
      const u = vx * Math.cos(r) - vy * Math.sin(r), v = vx * Math.sin(r) + vy * Math.cos(r);
      const w = Math.max(1, snap(Math.abs(u) * 2, 0.1)), dd = o.kind === 'gate' ? o.d : Math.max(1, snap(Math.abs(v) * 2, 0.1));
      this.emit({ ...this.doc, items: this.doc.items.map((i) => (i.id === o.id ? { ...i, w, d: dd } : i)) }, false);
    }
  }
  private up(e: PointerEvent) {
    if (e.pointerType === 'pen') this.penDown = false;
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    const d = this.drag;
    if (this.pointers.size) return;
    this.drag = null;
    if (!d) return;
    if (d.kind === 'pan' && !d.moved) {
      // A tap on empty ground clears the selection.
      this.selected = null; this.side = null; this.on.select(null); this.on.side(null); this.render();
    }
    if (d.kind === 'corner' || d.kind === 'item' || d.kind === 'resize') this.emit(this.doc, true);
  }
  private item(id: string) { return this.doc.items.find((i) => i.id === id)!; }
  private emit(doc: SiteDoc, commit: boolean) { this.doc = doc; this.render(); this.on.change(doc, commit); }

  onEdge(p: Pt) {
    const n = nearestEdge(this.doc.plot, p);
    const a = this.doc.plot[n.i], b = this.doc.plot[(n.i + 1) % this.doc.plot.length];
    return { x: a.x + (b.x - a.x) * n.t, y: a.y + (b.y - a.y) * n.t, rot: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
  }

  private tapDraw(m: Pt, h: HTMLElement | null) {
    const p = { x: snap(m.x), y: snap(m.y) };
    if (this.draft.length >= 3 && (h?.dataset.hit === 'first' || dist(p, this.draft[0]) * this.view.s < 26)) {
      const plot = this.draft;
      this.draft = [];
      this.tool = 'select';
      this.emit({ ...this.doc, plot }, true);
      this.fit();
      return;
    }
    this.draft.push(p);
    this.render();
    this.on.measure(null);
  }
  undoDraft() { this.draft.pop(); this.render(); this.on.measure(null); }
  private tapMeasure(m: Pt) {
    if (this.measurePts.length >= 2) this.measurePts = [];
    this.measurePts.push(m);
    this.on.measure(this.measurePts.length === 2 ? dist(this.measurePts[0], this.measurePts[1]) : null);
    this.render();
  }
  private tapCalib(m: Pt) {
    if (this.calibPts.length >= 2) this.calibPts = [];
    this.calibPts.push(m);
    if (this.calibPts.length === 2) this.on.calibrated(dist(this.calibPts[0], this.calibPts[1]));
    this.render();
  }

  /* ---------- drawing ---------- */
  render() {
    const W = this.W, H = this.H, s = this.view.s;
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const g: string[] = [];
    const o: string[] = [];
    // grid: 1 m (when zoomed in) and 5 m lines
    for (const step of s > 9 ? [1, 5] : [5]) {
      const a = this.toMxy(0, 0), b = this.toMxy(W, H);
      const col = step === 5 ? '#D9D0BF' : '#EAE3D6';
      for (let x = Math.floor(a.x / step) * step; x <= b.x; x += step) { const X = this.px({ x, y: 0 }).x; g.push(`<line x1="${X}" y1="0" x2="${X}" y2="${H}" stroke="${col}"/>`); }
      for (let y = Math.floor(a.y / step) * step; y <= b.y; y += step) { const Y = this.px({ x: 0, y }).y; g.push(`<line x1="0" y1="${Y}" x2="${W}" y2="${Y}" stroke="${col}"/>`); }
    }
    const u = this.doc.underlay;
    // The photo is one element that is moved, never rebuilt, so panning stays smooth.
    if (u && u.src) {
      if (this.photoSrc !== u.src) { this.photo.setAttribute('href', u.src); this.photoSrc = u.src; }
      const tl = this.px({ x: u.x, y: u.y });
      this.photo.setAttribute('x', String(tl.x)); this.photo.setAttribute('y', String(tl.y));
      this.photo.setAttribute('width', String(u.wpx * u.mPerPx * s)); this.photo.setAttribute('height', String(u.hpx * u.mPerPx * s));
      this.photo.setAttribute('opacity', String(u.opacity));
      this.photo.style.display = '';
    } else this.photo.style.display = 'none';
    const plot = this.doc.plot;
    if (plot.length >= 3) {
      const P = plot.map(this.px);
      o.push(`<polygon points="${P.map((p) => `${p.x},${p.y}`).join(' ')}" fill="#DCF2D6" fill-opacity="${u ? 0.55 : 1}" stroke="#14161C" stroke-width="4" stroke-linejoin="round"/>`);
    }
    // items, flat ones first
    const order = (it: Item) => (['driveway', 'carpark', 'patio', 'dig', 'pool', 'garden'].includes(it.kind) ? 0 : entry(it.kind).cat === 'tree' ? 2 : 1);
    // the selected thing is drawn last so it is never hidden under another
    const rank = (it: Item) => (it.id === this.selected ? 9 : order(it));
    for (const it of [...this.doc.items].sort((a, b) => rank(a) - rank(b))) o.push(this.itemSvg(it));
    if (plot.length >= 3) {
      const L = edgeLengths(plot);
      plot.forEach((a, i) => {
        const b = plot[(i + 1) % plot.length];
        const A = this.px(a), B = this.px(b);
        const hot = this.side === i;
        if (hot) o.push(`<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="#FF6B2C" stroke-width="7" stroke-linecap="round"/>`);
        const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
        const c = this.px(centroid(plot));
        const nx = mx - c.x, ny = my - c.y, nl = Math.hypot(nx, ny) || 1;
        const lx = mx + (nx / nl) * 24, ly = my + (ny / nl) * 24;
        o.push(`<g data-hit="side" data-i="${i}" style="cursor:pointer"><rect x="${lx - 48}" y="${ly - 18}" width="96" height="36" rx="18" fill="${hot ? '#FF6B2C' : '#FFFFFF'}" stroke="#14161C" stroke-width="2"/><text x="${lx}" y="${ly + 6}" text-anchor="middle" class="pl-t">${fmt(L[i])}</text><rect x="${lx - 56}" y="${ly - 26}" width="112" height="52" fill="transparent"/></g>`);
      });
      plot.forEach((p, i) => {
        const P = this.px(p);
        o.push(`<g data-hit="corner" data-i="${i}" style="cursor:grab"><circle cx="${P.x}" cy="${P.y}" r="24" fill="transparent"/><circle cx="${P.x}" cy="${P.y}" r="9" fill="#FFFFFF" stroke="#14161C" stroke-width="3"/></g>`);
      });
    }
    if (this.draft.length) {
      const P = this.draft.map(this.px);
      o.push(`<polyline points="${P.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#14161C" stroke-width="4" stroke-dasharray="10 6"/>`);
      P.forEach((p, i) => o.push(`<circle ${i === 0 ? 'data-hit="first"' : ''} cx="${p.x}" cy="${p.y}" r="${i === 0 ? 13 : 8}" fill="${i === 0 ? '#FF6B2C' : '#FFFFFF'}" stroke="#14161C" stroke-width="3"/>`));
      for (let i = 1; i < this.draft.length; i++) {
        const A = P[i - 1], B = P[i];
        o.push(`<text x="${(A.x + B.x) / 2}" y="${(A.y + B.y) / 2 - 12}" text-anchor="middle" class="pl-t">${fmt(dist(this.draft[i - 1], this.draft[i]))}</text>`);
      }
    }
    for (const pts of [this.measurePts, this.calibPts]) {
      if (!pts.length) continue;
      const P = pts.map(this.px);
      if (P.length === 2) o.push(`<line x1="${P[0].x}" y1="${P[0].y}" x2="${P[1].x}" y2="${P[1].y}" stroke="#FF6B2C" stroke-width="4" stroke-dasharray="8 6"/>`);
      P.forEach((p) => o.push(`<circle cx="${p.x}" cy="${p.y}" r="10" fill="#FF6B2C" stroke="#14161C" stroke-width="3"/>`));
    }
    this.grid.innerHTML = g.join('');
    this.layer.innerHTML = o.join('');
  }
  private toMxy(x: number, y: number): Pt { return { x: (x - this.W / 2) / this.view.s + this.view.cx, y: (y - this.H / 2) / this.view.s + this.view.cy }; }

  private itemSvg(it: Item): string {
    const e = entry(it.kind);
    const sel = this.selected === it.id;
    const c = rectCorners(it.x, it.y, it.w, it.d, it.rot).map(this.px);
    const poly = (fill: string, stroke = '#14161C', sw = 3, extra = '') => `<polygon points="${c.map((p) => `${p.x},${p.y}`).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" ${extra}/>`;
    const C = this.px({ x: it.x, y: it.y });
    const s = this.view.s;
    const parts: string[] = [];
    const label = (t: string) => (Math.min(it.w, it.d) * s > 40 ? `<text x="${C.x}" y="${C.y + 6}" text-anchor="middle" class="pl-t">${esc(t)}</text>` : '');
    switch (e.cat) {
      case 'house':
        parts.push(poly('#FFF6E5', '#14161C', 5), label(e.name));
        break;
      case 'tree':
        if (it.kind === 'hedge') parts.push(poly('#7BD796', '#2E8A52', 2.5));
        else if (it.kind === 'orchard') {
          parts.push(poly('#E9F6E2', '#2E8A52', 2, 'stroke-dasharray="6 5"'));
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
            const p = rectCorners(it.x, it.y, it.w, it.d, it.rot)[0];
            const r = (it.rot * Math.PI) / 180, uu = (i + 0.5) * (it.w / 3), vv = (j + 0.5) * (it.d / 3);
            const q = this.px({ x: p.x + uu * Math.cos(r) - vv * Math.sin(r), y: p.y + uu * Math.sin(r) + vv * Math.cos(r) });
            parts.push(`<circle cx="${q.x}" cy="${q.y}" r="${(Math.min(it.w, it.d) / 3) * 0.36 * s}" fill="#7BD796" stroke="#2E8A52" stroke-width="2"/>`);
          }
        } else parts.push(`<circle cx="${C.x}" cy="${C.y}" r="${(Math.min(it.w, it.d) / 2) * s}" fill="#7BD796" fill-opacity="0.9" stroke="#2E8A52" stroke-width="2.5"/>`);
        break;
      default: {
        const fills: Record<string, string> = { pool: '#7FD0F2', pergola: '#F3DEC4', carpark: '#D3D8DF', carport: '#C9CED6', driveway: '#D3D8DF', patio: '#EFE3CC', garden: '#B98A62', dig: '#6B4A33', tank: '#4A5263', cottage: '#FFF6E5', gate: '#FF6B2C' };
        if (it.kind === 'gate') {
          const r = (it.rot * Math.PI) / 180, A = this.px({ x: it.x - (Math.cos(r) * it.w) / 2, y: it.y - (Math.sin(r) * it.w) / 2 }), B = this.px({ x: it.x + (Math.cos(r) * it.w) / 2, y: it.y + (Math.sin(r) * it.w) / 2 });
          parts.push(`<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="#FBF8F2" stroke-width="10"/><line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="#FF6B2C" stroke-width="6" stroke-dasharray="4 4"/>`);
          parts.push(`<polygon points="${c.map((p) => `${p.x},${p.y}`).join(' ')}" fill="transparent" stroke="none" stroke-width="16"/>`);
        } else if (it.kind === 'tank') parts.push(`<circle cx="${C.x}" cy="${C.y}" r="${(Math.min(it.w, it.d) / 2) * s * 0.9}" fill="#4A5263" stroke="#14161C" stroke-width="3"/>`);
        else parts.push(poly(fills[it.kind] ?? '#D3D8DF', '#14161C', it.kind === 'cottage' ? 5 : 2.5), label(e.name));
      }
    }
    const selParts: string[] = [];
    if (sel) {
      selParts.push(poly('none', '#FF6B2C', 3, 'stroke-dasharray="8 6"'));
      if (it.kind !== 'gate') selParts.push(`<g data-hit="resize" style="cursor:nwse-resize"><circle cx="${c[2].x}" cy="${c[2].y}" r="24" fill="transparent"/><rect x="${c[2].x - 10}" y="${c[2].y - 10}" width="20" height="20" rx="4" fill="#FF6B2C" stroke="#14161C" stroke-width="3"/></g>`);
    }
    // Generous invisible hit area so a finger can grab small things.
    const hit = it.kind === 'gate' || Math.min(it.w, it.d) * s < 44
      ? `<circle cx="${C.x}" cy="${C.y}" r="${Math.max(24, (Math.max(it.w, it.d) / 2) * s)}" fill="transparent"/>` : poly('transparent', 'none', 0);
    return `<g data-hit="item" data-id="${it.id}" style="cursor:move">${parts.join('')}${hit}${selParts.join('')}</g>`;
  }

  dispose() { this.ro.disconnect(); this.svg.remove(); }
}
