import { h, sheet, toast, closeAllSheets } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { putDoc } from '../../core/store';
import { polygonArea, fromLengths, setEdgeLength, edgeLengths, rectPlot, centroid, pointInPolygon, type Pt } from '../../core/geometry';
import { type SiteDoc, makeItem, findFreeSpot } from './model';
import { HOUSES, TREES, OUTDOOR, WALL_STYLES, entry, type CatalogEntry } from './catalog';
import { PlanEditor } from './plan';
import { Scene3D } from './scene3d';
import { thumb } from './thumbs';
import { openExport } from './export';

type Tool = 'Plot' | 'House' | 'Trees' | 'Outdoor' | 'Walls' | 'Measure';
const TOOLS: [Tool, string][] = [['Plot', 'boundary'], ['House', 'roof'], ['Trees', 'tree'], ['Outdoor', 'outdoor'], ['Walls', 'fence'], ['Measure', 'measure']];
const phone = () => matchMedia('(max-width: 760px)').matches;

export function siteView(root: HTMLElement, start: SiteDoc, go: (p: string) => void) {
  let doc = start;
  const history: string[] = [];
  let tool: Tool = 'Plot';
  let view: 'plan' | 'split' | '3d' = phone() ? (doc.plot.length ? '3d' : 'plan') : 'split';
  let saveT = 0;
  let lastPhoto = doc.underlay?.src ?? '';
  // Undo keeps the layout only; the photo itself is remembered once, not in every step.
  const snap = (d: SiteDoc) => JSON.stringify(d.underlay ? { ...d, underlay: { ...d.underlay, src: '' } } : d);
  const unsnap = (s: string): SiteDoc => { const d = JSON.parse(s) as SiteDoc; if (d.underlay && !d.underlay.src) d.underlay.src = lastPhoto; return d; };
  const LITE = import.meta.env.VITE_LITE === '1';

  /* ---------- layout ---------- */
  const segBtns = (cls = '') => (['plan', 'split', '3d'] as const).map((v) =>
    h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(view === v), class: cls, onclick: () => setView(v) }, v === '3d' ? '3D' : v[0].toUpperCase() + v.slice(1)));
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'View' }, ...segBtns());
  const segPhone = h('div', { class: 'seg', role: 'group', 'aria-label': 'View' }, ...segBtns());
  const areaChip = h('span', { class: 'chip' });
  const undoBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Undo', onclick: undo }, icon('undo'));
  const title = h('button', { type: 'button', class: 'title-btn', onclick: rename }, doc.name);
  const top = h('header', { class: 'topbar' },
    h('div', { class: 'left' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Back to modes', onclick: () => go('/') }, icon('back')), title),
    seg,
    h('div', { class: 'right' }, undoBtn,
      h('button', { type: 'button', class: 'btn btn-tan', style: 'border-color:var(--tan)', onclick: () => openExport(doc, scene, plan.svg) }, icon('export', 24), h('span', { class: 'export-label' }, 'Export'))));
  const sub = h('div', { class: 'sub' }, segPhone, areaChip.cloneNode() as HTMLElement);
  const rail = h('nav', { class: 'rail', 'aria-label': 'Tools' }, ...TOOLS.map(([t, ic]) =>
    h('button', { type: 'button', class: 'tool', 'aria-pressed': String(t === tool), 'data-t': t, onclick: () => pickTool(t) }, icon(ic, 30), h('span', {}, t))));
  const planHost = h('div', { class: 'plan-host' });
  const bar = h('div', { class: 'bar', hidden: true });
  const empty = h('div', { class: 'empty', hidden: true });
  const planPane = h('div', { class: 'pane pane-plan' }, planHost,
    h('div', { class: 'overlay-tl' }, areaChip),
    h('div', { class: 'north', 'aria-label': 'North is up' }, icon('north', 34), 'N'),
    empty, bar);
  const threeHost = h('div', { class: 'plan-host' });
  const walkBtn = h('button', { type: 'button', class: 'btn', onclick: toggleWalk }, icon('eye', 24), h('span', {}, 'Walk around'));
  const walkPad = h('div', { class: 'walk-pad', hidden: true },
    holdBtn('Walk forward', 'Forward', 1), holdBtn('Walk back', 'Back', -1));
  const pane3d = h('div', { class: 'pane pane-3d' }, threeHost, h('div', { class: 'walk' }, walkBtn), walkPad);
  const picker = h('aside', { class: 'picker', hidden: true });
  const main = h('div', { class: 'main', 'data-view': view }, planPane, pane3d, picker);
  root.replaceChildren(h('div', { class: 'site' }, top, sub, rail, main));

  const plan = new PlanEditor(planHost, doc, {
    change: (d, commit) => change(d, commit),
    select: () => renderBar(),
    side: () => renderBar(),
    calibrated: (m) => askCalib(m),
    measure: () => renderBar(),
  });
  // If this device cannot draw 3D, the plan still works and the 3D pane says why.
  let scene: Scene3D;
  try {
    scene = new Scene3D(threeHost);
    scene.update(doc);
  } catch (err) {
    console.error('3D could not start', err);
    const msg = (err as Error)?.message || String(err);
    threeHost.replaceChildren(h('div', { class: 'empty' }, h('div', { class: 'empty-card' },
      h('h2', { class: 'hd', style: 'margin:0;font-size:28px' }, '3D can\'t start here'),
      h('p', { class: 'note', style: 'text-align:center' }, 'This browser has 3D graphics switched off. The plan still works. Try Chrome or Edge with hardware acceleration on.'),
      h('p', { class: 'note', style: 'font-size:14px' }, msg))));
    walkBtn.hidden = true;
    const noop = () => {};
    scene = { update: noop, fit: noop, resize: noop, dispose: noop, startWalk: noop, stopWalk: noop, setMove: noop, snapshot: () => '' } as unknown as Scene3D;
  }

  /* ---------- state ---------- */
  function change(d: SiteDoc, commit: boolean, pushHistory = commit) {
    if (pushHistory) history.push(snap(doc));
    if (d.underlay?.src) lastPhoto = d.underlay.src;
    if (history.length > 60) history.shift();
    doc = d;
    plan.doc !== d && plan.setDoc(d);
    if (commit) {
      scene.update(doc);
      clearTimeout(saveT);
      saveT = window.setTimeout(() => putDoc(doc as any), 300);
    }
    refresh();
  }
  // Commit pushes the state *before* the drag; drags call change(…, false) while moving.
  let dragStart: string | null = null;
  const origChange = change;
  function changeWrapped(d: SiteDoc, commit: boolean) {
    if (!commit) { dragStart ??= snap(doc); origChange(d, false, false); return; }
    if (dragStart) {
      const before = dragStart; dragStart = null;
      if (before !== snap(d)) history.push(before);
      origChange(d, true, false);
    } else origChange(d, true, snap(d) !== snap(doc));
  }
  (plan as any).on.change = changeWrapped;
  const commit = (d: SiteDoc) => changeWrapped(d, true);

  function undo() {
    const prev = history.pop();
    if (!prev) return toast('Nothing to undo.');
    doc = unsnap(prev);
    plan.selected = null; plan.side = null;
    plan.setDoc(doc);
    scene.update(doc);
    putDoc(doc as any);
    refresh();
  }
  function refresh() {
    const a = doc.plot.length >= 3 ? `Plot ${polygonArea(doc.plot).toFixed(0)} m²` : '';
    areaChip.textContent = a; areaChip.hidden = !a;
    const pc = sub.querySelector('.chip') as HTMLElement;
    pc.textContent = a.replace('Plot ', ''); pc.hidden = !a;
    undoBtn.toggleAttribute('disabled', !history.length);
    title.textContent = doc.name;
    empty.hidden = !(doc.plot.length < 3 && plan.tool === 'select');
    main.classList.toggle('picking', !picker.hidden);
    renderBar();
  }
  function setView(v: typeof view) {
    view = v;
    main.dataset.view = v;
    root.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === v)));
    requestAnimationFrame(() => { plan.render(); scene.resize(); });
  }
  // Phones have no split view: if the window narrows to phone size, fall back to the plan.
  const mq = matchMedia('(max-width: 760px)');
  const onSize = () => { if (mq.matches && view === 'split') setView('plan'); };
  mq.addEventListener?.('change', onSize);
  function pickTool(t: Tool) {
    tool = t;
    rail.querySelectorAll('.tool').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.t === t)));
    plan.setTool(t === 'Measure' ? 'measure' : 'select');
    picker.hidden = true;
    if (t === 'Plot' && doc.plot.length >= 3) openPlotSheet();
    if (t === 'Plot' && doc.plot.length < 3 && view === '3d') setView(phone() ? 'plan' : 'split');
    if (t === 'House') openPicker('Pick a house', HOUSES, h('button', { type: 'button', class: 'wide-opt', onclick: () => { closePicker(); startDraw('walls'); } }, icon('pen', 24), 'Draw your own walls'));
    if (t === 'Trees') openPicker('Trees and plants', TREES);
    if (t === 'Outdoor') openPicker('Outdoor', OUTDOOR);
    if (t === 'Walls') openWalls();
    if (t === 'Measure' && phone() && view === '3d') setView('plan');
    refresh();
  }

  /* ---------- pickers ---------- */
  function closePicker() { picker.hidden = true; pickTool2('Plot'); refresh(); }
  function pickTool2(t: Tool) { tool = t; rail.querySelectorAll('.tool').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.t === t))); }
  function tile(e: CatalogEntry, run: () => void, on = false) {
    return h('button', { type: 'button', class: 'tile' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: run },
      h('div', { class: 'tile-art' }, thumb(e) ? h('img', { src: thumb(e), alt: '' }) : null),
      h('div', { class: 'tile-body' }, h('b', {}, e.name), h('span', {}, e.note ?? `about ${e.w} x ${e.d} m`)));
  }
  function openPicker(name: string, list: CatalogEntry[], extra?: HTMLElement) {
    picker.replaceChildren(
      h('div', { class: 'picker-head' }, h('h2', { class: 'hd' }, name), h('button', { type: 'button', class: 'btn btn-ink', onclick: closePicker }, 'Done')),
      h('div', { class: 'tiles' }, ...list.map((e) => tile(e, () => addItem(e.kind))), extra ?? null),
      h('p', { class: 'hint' }, 'Tap one to add it. Drag it to move, pull the orange corner to resize.'));
    picker.hidden = false;
    refresh();
  }
  function openWalls() {
    const styles = WALL_STYLES.map((w) => h('button', { type: 'button', class: 'list-btn' + (doc.wall === w.style ? ' on' : ''), 'aria-pressed': String(doc.wall === w.style), style: doc.wall === w.style ? 'background:var(--tan)' : '', onclick: () => { commit({ ...doc, wall: w.style }); openWalls(); } },
      h('span', {}, w.name, h('small', {}, w.h ? `${w.h} m high around the plot` : 'Open boundary'))));
    picker.replaceChildren(
      h('div', { class: 'picker-head' }, h('h2', { class: 'hd' }, 'Walls and gate'), h('button', { type: 'button', class: 'btn btn-ink', onclick: closePicker }, 'Done')),
      ...styles,
      h('div', { class: 'tiles' }, tile(entry('gate'), () => addItem('gate'))),
      h('p', { class: 'hint' }, 'The gate sticks to the plot edge. Drag it along to move it.'));
    picker.hidden = false;
    refresh();
  }
  // (placement search lives in model.ts so it can be tested)
  function freeSpot(e: CatalogEntry): Pt {
    if (doc.plot.length < 3) return { x: plan.view.cx, y: plan.view.cy };
    return findFreeSpot(doc, e.w, e.d);
  }
  function addItem(kind: string) {
    if (doc.plot.length < 3 && kind === 'gate') return toast('Add your plot first, then the gate.');
    const e = entry(kind);
    const p = freeSpot(e);
    let it = makeItem(kind, Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2);
    if (kind === 'gate') {
      // On the bottom edge, a third of the way along, so the side's length label never hides it.
      const xs = doc.plot.map((q) => q.x);
      const pos = plan.onEdge({ x: Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) / 3, y: Math.max(...doc.plot.map((q) => q.y)) });
      it = { ...it, ...pos };
    }
    commit({ ...doc, items: [...doc.items, it] });
    plan.selected = it.id; plan.side = null; plan.render();
    renderBar();
    if (phone()) { picker.hidden = true; if (view === '3d') setView('plan'); }
    else if (view === '3d') setView('split');
    refresh();
    toast(`${e.name} added. Drag it where you want it.`);
  }

  /* ---------- plot ---------- */
  function emptyCard() {
    const opt = (ic: string, t: string, s: string, run: () => void) =>
      h('button', { type: 'button', class: 'big-opt', onclick: run }, h('span', { class: 'ic' }, icon(ic, 30)), h('span', {}, h('b', {}, t), h('span', { class: 's' }, s)));
    empty.replaceChildren(h('div', { class: 'empty-card' }, h('h1', { class: 'hd' }, 'Add your plot'),
      opt('keypad', 'Type the lengths', 'From a survey plan', typeLengths),
      opt('camera', 'Trace a plan photo', 'Tap the corners on the photo', tracePhoto),
      opt('pen', 'Draw it', 'Rough is fine, fix lengths after', () => startDraw('plot'))));
  }
  function openPlotSheet() {
    let close = () => {};
    const b = (t: string, s: string, run: () => void) => h('button', { type: 'button', class: 'list-btn', onclick: () => { close(); run(); } }, h('span', {}, t, h('small', {}, s)));
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
      h('p', { class: 'note' }, 'Tap a length on the plan to change it, or drag a corner.'),
      b('Type the lengths again', 'Replaces the plot outline', typeLengths),
      b('Trace a plan photo', 'Put a photo under the plan and tap its corners', tracePhoto),
      b('Draw it again', 'Replaces the plot outline', () => startDraw('plot')),
      doc.underlay ? b(doc.underlay.opacity > 0 ? 'Hide the plan photo' : 'Show the plan photo', 'You can bring it back any time', () => commit({ ...doc, underlay: { ...doc.underlay!, opacity: doc.underlay!.opacity > 0 ? 0 : 0.6 } })) : null,
      doc.underlay ? b('Remove the plan photo', 'Undo brings it back', () => commit({ ...doc, underlay: undefined })) : null);
    close = sheet('Plot', body);
  }
  let drawing: 'plot' | 'walls' | null = null;
  function startDraw(what: 'plot' | 'walls') {
    drawing = what;
    if (phone() && view === '3d') setView('plan');
    plan.setTool('draw');
    refresh();
  }
  // When the draft closes, the editor saves it as the plot; for "own walls" we turn it into a house outline instead.
  const origEmit = (plan as any).emit.bind(plan);
  (plan as any).emit = (d: SiteDoc, c: boolean) => {
    if (drawing === 'walls' && d.plot !== doc.plot && c) {
      const outline = d.plot;
      drawing = null;
      const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y);
      const w = Math.max(...xs) - Math.min(...xs), dd = Math.max(...ys) - Math.min(...ys);
      const it = { ...makeItem('trad2', (Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2), w: Math.max(3, w), d: Math.max(3, dd) };
      plan.doc = doc;
      commit({ ...doc, items: [...doc.items, it] });
      plan.fit();
      toast('Your walls became a house. Pick a different style from House any time.');
      return;
    }
    if (drawing === 'plot' && c) drawing = null;
    origEmit(d, c);
  };

  function typeLengths() {
    const rows = h('div', { class: 'sides' });
    const angleBox = h('input', { type: 'checkbox', id: 'odd-corners' });
    const warn = h('p', { class: 'warn', hidden: true });
    let n = 4;
    const vals: { len: string; ang: string }[] = [{ len: '30', ang: '90' }, { len: '20', ang: '90' }, { len: '30', ang: '90' }, { len: '20', ang: '90' }];
    if (doc.plot.length >= 3) { const L = edgeLengths(doc.plot); n = L.length; vals.splice(0, vals.length, ...L.map((l) => ({ len: l.toFixed(2), ang: '90' }))); }
    const draw = () => {
      rows.replaceChildren(...vals.slice(0, n).flatMap((v, i) => {
        const len = h('input', { type: 'text', inputmode: 'decimal', value: v.len, id: `side-${i}`, 'aria-label': `Side ${i + 1} length in metres`, oninput: (e: any) => { v.len = e.target.value; check(); } });
        const ang = h('input', { type: 'text', inputmode: 'decimal', value: v.ang, 'aria-label': `Corner after side ${i + 1}, degrees`, oninput: (e: any) => { v.ang = e.target.value; check(); }, hidden: !angleBox.checked, style: 'width:90px' });
        return [h('label', { for: `side-${i}` }, `Side ${i + 1}`), len, angleBox.checked ? h('span', { style: 'display:flex;gap:6px;align-items:center;font-weight:700' }, ang, '°') : h('span', {}, 'm')];
      }));
      check();
    };
    const parse = () => ({ L: vals.slice(0, n).map((v) => parseFloat(v.len.replace(',', '.'))), A: vals.slice(0, n).map((v) => parseFloat(v.ang) || 90) });
    const check = () => {
      const { L, A } = parse();
      if (L.some((x) => !(x > 0))) { warn.hidden = false; warn.textContent = 'Every side needs a length in metres.'; return false; }
      const { gap } = fromLengths(L, angleBox.checked ? A : []);
      warn.hidden = gap < 0.05;
      warn.textContent = `These sides miss the start by ${gap.toFixed(2)} m. I'll join the last corner straight back to the start.`;
      return true;
    };
    angleBox.addEventListener('change', draw);
    let close = () => {};
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:14px' },
      h('p', { class: 'note' }, 'Go round the plot in order, starting at the top left side.'),
      rows,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: () => { n++; vals[n - 1] ??= { len: '10', ang: '90' }; draw(); } }, icon('plus', 22), 'Add a side'),
        h('button', { type: 'button', class: 'btn', onclick: () => { if (n > 3) { n--; draw(); } } }, 'Remove last side')),
      h('label', { style: 'display:flex;gap:12px;align-items:center;font-size:18px;font-weight:700;min-height:48px' }, angleBox, 'Corners are not square'),
      warn,
      h('button', { type: 'button', class: 'btn btn-tan', onclick: () => {
        if (!check()) return;
        const { L, A } = parse();
        const { pts } = fromLengths(L, angleBox.checked ? A : []);
        close();
        commit({ ...doc, plot: pts });
        plan.fit(); scene.fit(doc);
      } }, 'Make my plot'));
    draw();
    close = sheet('Type the lengths', body);
  }

  function tracePhoto() {
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      if (!f) return;
      const img = new Image();
      img.src = URL.createObjectURL(f);
      await img.decode();
      const k = Math.min(1, (LITE ? 1200 : 2000) / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const mPerPx = 40 / c.width;
      commit({ ...doc, underlay: { src: c.toDataURL('image/jpeg', 0.8), x: 0, y: 0, mPerPx, opacity: 0.6, wpx: c.width, hpx: c.height } });
      plan.view = { cx: 20, cy: (c.height * mPerPx) / 2, s: Math.min(plan.W / 44, plan.H / (c.height * mPerPx + 6)) };
      if (phone() && view === '3d') setView('plan');
      plan.setTool('calib');
      refresh();
    });
    document.body.append(input);
    input.click();
    setTimeout(() => input.remove(), 60000);
  }
  function askCalib(measured: number) {
    const inp = h('input', { type: 'text', inputmode: 'decimal', id: 'calib-len', placeholder: 'e.g. 30' });
    let close = () => {};
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:14px' },
      h('label', { class: 'field', for: 'calib-len' }, 'How long is that line in real life, in metres?', inp),
      h('button', { type: 'button', class: 'btn btn-tan', onclick: () => {
        const real = parseFloat(inp.value.replace(',', '.'));
        if (!(real > 0)) return toast('Type the length in metres, like 30.');
        const u = doc.underlay!;
        const k = real / measured, p0 = plan.calibPts[0];
        // Scale the photo about the first tapped point so it stays under the finger.
        commit({ ...doc, underlay: { ...u, mPerPx: u.mPerPx * k, x: p0.x - (p0.x - u.x) * k, y: p0.y - (p0.y - u.y) * k } });
        close();
        plan.view = { ...plan.view, s: plan.view.s / k, cx: p0.x - (p0.x - plan.view.cx) * k, cy: p0.y - (p0.y - plan.view.cy) * k };
        startDraw('plot');
        toast('Photo sized. Now tap the plot corners on it.');
      } }, 'Set size'));
    close = sheet('Size the photo', body);
  }

  /* ---------- contextual bar ---------- */
  function renderBar() {
    const items: (HTMLElement | string)[] = [];
    const sel = plan.selected ? doc.items.find((i) => i.id === plan.selected) : null;
    if (plan.tool === 'draw') {
      items.push(h('span', { class: 'grow' }, plan.draft.length < 3 ? 'Tap each corner in order.' : 'Tap the first corner to finish.'),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => plan.undoDraft() }, 'Undo point'),
        h('button', { type: 'button', class: 'btn btn-light', onclick: () => { drawing = null; plan.setTool('select'); refresh(); } }, 'Cancel'));
    } else if (plan.tool === 'calib') {
      items.push(h('span', { class: 'grow' }, 'Tap both ends of a side whose length you know.'),
        h('button', { type: 'button', class: 'btn btn-light', onclick: () => { plan.setTool('select'); refresh(); } }, 'Skip'));
    } else if (plan.tool === 'measure') {
      const m = plan.measurePts.length === 2 ? Math.hypot(plan.measurePts[1].x - plan.measurePts[0].x, plan.measurePts[1].y - plan.measurePts[0].y) : null;
      items.push(h('span', { class: 'grow' }, m == null ? 'Tap two points to measure.' : `${m.toFixed(2)} m`),
        h('button', { type: 'button', class: 'btn btn-light', onclick: () => { pickTool2('Plot'); plan.setTool('select'); refresh(); } }, 'Done'));
    } else if (plan.side != null && doc.plot.length >= 3) {
      const i = plan.side, n = doc.plot.length;
      const letter = (k: number) => String.fromCharCode(65 + (k % 26));
      const inp = h('input', { type: 'text', inputmode: 'decimal', value: edgeLengths(doc.plot)[i].toFixed(2), 'aria-label': 'Length in metres' });
      const apply = () => {
        const v = parseFloat(inp.value.replace(',', '.'));
        if (!(v > 0)) return toast('Type a length in metres.');
        commit({ ...doc, plot: setEdgeLength(doc.plot, i, v) });
        plan.side = null; plan.render(); renderBar(); scene.fit(doc);
      };
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && apply());
      items.push(h('span', { class: 'grow' }, `Side ${letter(i)} to ${letter((i + 1) % n)}`), h('label', { style: 'display:flex;align-items:center;gap:8px;font-weight:700;font-size:18px' }, inp, 'm'),
        h('button', { type: 'button', class: 'btn btn-tan', onclick: apply }, icon('check', 22), 'Done'));
      setTimeout(() => inp.focus(), 0);
    } else if (sel) {
      const e = entry(sel.kind);
      items.push(h('span', { class: 'grow' }, `${e.name} · ${sel.w.toFixed(1)} x ${sel.d.toFixed(1)} m`),
        sel.kind !== 'gate' ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => commit({ ...doc, items: doc.items.map((i) => (i.id === sel.id ? { ...i, rot: (i.rot + 90) % 360 } : i)) }) }, icon('rotate', 22), 'Turn') : null as any,
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { commit({ ...doc, items: doc.items.filter((i) => i.id !== sel.id) }); plan.selected = null; plan.render(); renderBar(); toast(`${e.name} removed.`, { label: 'Undo', run: undo }); } }, icon('trash', 22), 'Remove'));
    }
    bar.replaceChildren(...items.filter(Boolean));
    bar.hidden = !items.length;
  }

  /* ---------- walk ---------- */
  let walking = false;
  function toggleWalk() {
    walking = !walking;
    if (walking) { if (view === 'plan') setView('3d'); scene.startWalk(doc); } else scene.stopWalk(doc);
    (walkBtn.querySelector('span') as HTMLElement).textContent = walking ? 'Done walking' : 'Walk around';
    walkPad.hidden = !walking;
  }
  function holdBtn(label: string, text: string, dir: number) {
    const b = h('button', { type: 'button', class: 'btn', 'aria-label': label, oncontextmenu: (e: Event) => e.preventDefault() }, text);
    b.addEventListener('pointerdown', () => scene.setMove(dir));
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => scene.setMove(0));
    return b;
  }

  function rename() {
    const inp = h('input', { type: 'text', value: doc.name, id: 'site-name' });
    let close = () => {};
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:14px' }, h('label', { class: 'field', for: 'site-name' }, 'Site name', inp),
      h('button', { type: 'button', class: 'btn btn-tan', onclick: () => { const v = inp.value.trim(); if (v) { commit({ ...doc, name: v }); title.textContent = v; } close(); } }, 'Save'));
    close = sheet('Rename', body);
  }

  emptyCard();
  setView(view);
  refresh();
  if (!doc.plot.length) plan.fit();
  return () => { mq.removeEventListener?.('change', onSize); closeAllSheets(); plan.dispose(); scene.dispose(); clearTimeout(saveT); putDoc(doc as any); };
}
export { rectPlot };
