import * as THREE from 'three';
import type { Pt } from '../../core/geometry';
import type { SiteDoc, Item } from './model';
import { WALL_STYLES } from './catalog';

/* Clay look: flat colours, soft light, ink outlines. Plan (x, y) maps to 3D (x, z); y is up. */
const INK = 0x14161c;
const mats = new Map<number, THREE.Material>();
const mat = (c: number) => {
  if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
  return mats.get(c)!;
};
const lineMat = new THREE.LineBasicMaterial({ color: INK });
const C = {
  wall: 0xfff3df, wall2: 0xf4ddb8, roof: 0xff7a3d, roofDark: 0xe2622b, door: 0x5b3a29, glass: 0x9fd3f0,
  darkGlass: 0x2f4258, white: 0xffffff, grey: 0xd5dce3, charcoal: 0x3a4150, timber: 0xc98b55,
  grass: 0x9ad98f, grassSide: 0x6db765, paving: 0xd3d8df, sand: 0xe9dcc2, water: 0x5ec8f0,
  trunk: 0x8a5a3c, leaf: 0x3fae6a, leafLight: 0x6fd08f, fruit: 0xff8a2a, soil: 0x7a5236, wallGrey: 0xeae4d9, gate: 0xff6b2c,
};

function outline(mesh: THREE.Mesh) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), lineMat);
  e.raycast = () => {};
  mesh.add(e);
  return mesh;
}
function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return o;
}
/** Box from its minimum corner (x, y, z) with size (w, h, d). */
export function box(g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: number, edges = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x + w / 2, y + h / 2, z + d / 2);
  if (edges) outline(m);
  g.add(m);
  return m;
}
function cyl(g: THREE.Object3D, x: number, y: number, z: number, r: number, h: number, color: number, seg = 8) {
  const m = outline(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(color)));
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}
function blob(g: THREE.Object3D, x: number, y: number, z: number, r: number, color: number, sy = 1) {
  const m = outline(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(color)));
  m.position.set(x, y, z);
  m.scale.y = sy;
  g.add(m);
  return m;
}
/** Gable roof prism along x, sitting at height h over a w × d footprint centred on (cx, cz). */
function gable(g: THREE.Object3D, cx: number, cz: number, w: number, d: number, h: number, rh: number, alongZ = false) {
  const o = 0.4;
  const span = (alongZ ? w : d) / 2 + o, len = (alongZ ? d : w) + 2 * o;
  const s = new THREE.Shape([new THREE.Vector2(-span, 0), new THREE.Vector2(span, 0), new THREE.Vector2(0, rh)]);
  const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2);
  const m = outline(new THREE.Mesh(geo, mat(C.roof)));
  if (!alongZ) m.rotation.y = Math.PI / 2;
  m.position.set(cx, h - 0.25, cz);
  g.add(m);
}
/** A panel (door/window) on the front (+z) or side (+x) face. */
function panel(g: THREE.Object3D, face: 'front' | 'side', w: number, d: number, a: number, b: number, z0: number, z1: number, color: number) {
  const t = 0.06;
  if (face === 'front') box(g, -w / 2 + a, z0, d / 2, b - a, z1 - z0, t, color);
  else box(g, w / 2, z0, -d / 2 + a, t, z1 - z0, b - a, color);
}

function gableHouse(w: number, d: number, h: number, storeys = 1) {
  const g = new THREE.Group();
  box(g, -w / 2, 0, -d / 2, w, h, d, C.wall);
  gable(g, 0, 0, w, d, h, Math.min(w, d) * 0.28);
  panel(g, 'front', w, d, w * 0.15, w * 0.15 + 1, 0, 2.1, C.door);
  for (let s = 0; s < storeys; s++) {
    const z0 = 0.9 + s * 2.9;
    panel(g, 'front', w, d, w * 0.45, w * 0.45 + Math.min(2.4, w * 0.25), z0, z0 + 1.2, C.glass);
    panel(g, 'side', w, d, d * 0.2, d * 0.2 + Math.min(2, d * 0.25), z0, z0 + 1.2, C.glass);
    if (w > 9) panel(g, 'front', w, d, w * 0.74, w * 0.74 + 1.6, z0, z0 + 1.2, C.glass);
  }
  if (storeys > 1) box(g, w * 0.02, 2.8, d / 2, w * 0.42, 0.22, 1.3, C.charcoal);
  return g;
}

export function houseModel(kind: string, w: number, d: number): THREE.Group {
  let g: THREE.Group;
  switch (kind) {
    case 'small': g = gableHouse(w, d, 2.8); break;
    case 'trad2': g = gableHouse(w, d, 3); break;
    case 'cottage': g = gableHouse(w, d, 2.7); break;
    case 'double': g = gableHouse(w, d, 6, 2); break;
    case 'trad3': {
      g = new THREE.Group();
      const md = d * 0.7, ww = w * 0.4, wd = d * 0.55;
      box(g, -w / 2, 0, -d / 2, w, 3, md, C.wall);
      gable(g, 0, -d / 2 + md / 2, w, md, 3, md * 0.3);
      box(g, w / 2 - ww, 0, d / 2 - wd, ww, 3, wd, C.wall);
      gable(g, w / 2 - ww / 2, d / 2 - wd / 2 + 0.2, ww, wd, 3, ww * 0.35, true);
      box(g, -w / 2 + 1.2, 0, -d / 2 + md, 1, 2.1, 0.06, C.door);
      box(g, -w / 2 + 3, 0.9, -d / 2 + md, 2.2, 1.2, 0.06, C.glass);
      box(g, w / 2 - ww + 0.8, 0.9, d / 2, ww - 1.6, 1.2, 0.06, C.glass);
      box(g, w / 2, 0.9, -d / 2 + 1.2, 0.06, 1.2, 2.4, C.glass);
      break;
    }
    case 'modern': {
      g = new THREE.Group();
      box(g, -w / 2, 0, -d / 2, w, 3.4, d, C.white);
      box(g, -w / 2 - 0.3, 3.4, -d / 2 - 0.3, w + 0.6, 0.35, d + 0.6, C.charcoal);
      box(g, -w / 2 + 0.8, 0.2, d / 2, w * 0.5, 2.8, 0.06, C.darkGlass);
      box(g, w / 2 - w * 0.22, 0, d / 2, w * 0.18, 3.4, 0.08, C.timber);
      box(g, w / 2, 0.8, -d / 2 + 1.2, 0.06, 2, d * 0.4, C.darkGlass);
      break;
    }
    case 'modern2': {
      g = new THREE.Group();
      box(g, -w / 2, 0, -d / 2, w, 3.2, d, C.white);
      box(g, -w / 2 - 0.2, 3.2, -d / 2 - 0.2, w + 0.4, 0.25, d + 0.4, C.charcoal);
      box(g, -w / 2 + 0.8, 0.2, d / 2, w * 0.35, 2.7, 0.06, C.darkGlass);
      box(g, -w / 2 + w * 0.5, 0, d / 2, w * 0.16, 2.6, 0.08, C.timber);
      const uw = w * 0.75, ud = d * 0.88;
      box(g, w / 2 - uw, 3.45, -d / 2, uw, 3, ud, 0xf7f4ee);
      box(g, w / 2 - uw - 0.2, 6.45, -d / 2 - 0.2, uw + 0.4, 0.25, ud + 0.4, C.charcoal);
      box(g, w / 2 - uw + 0.8, 3.8, -d / 2 + ud, uw - 1.6, 2.2, 0.06, C.darkGlass);
      box(g, w / 2, 3.9, -d / 2 + 1, 0.06, 2, ud * 0.45, C.darkGlass);
      break;
    }
    default: g = gableHouse(w, d, 3);
  }
  return shadowed(g);
}

function tree(g: THREE.Object3D, x: number, z: number, r: number, fruit = false) {
  cyl(g, x, 0, z, Math.max(0.12, r * 0.09), r * 0.7, C.trunk, 6);
  blob(g, x, r * 0.7 + r * 0.75, z, r * 0.85, C.leaf, 0.85);
  blob(g, x - r * 0.3, r * 0.7 + r * 1.05, z + r * 0.25, r * 0.35, C.leafLight, 0.85);
  if (fruit) for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    blob(g, x + Math.cos(a) * r * 0.75, r * 1.3, z + Math.sin(a) * r * 0.75, r * 0.1, C.fruit);
  }
}
export function treeModel(kind: string, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const r = Math.min(w, d) / 2;
  switch (kind) {
    case 'fruit': tree(g, 0, 0, r * 0.9, true); break;
    case 'palm': {
      const h = 5.5;
      for (let i = 0; i < 5; i++) cyl(g, Math.sin(i * 0.5) * 0.15 * i, i * (h / 5), 0, 0.18 - i * 0.015, h / 5, C.trunk, 6);
      for (let i = 0; i < 7; i++) {
        const leaf = box(g, 0, 0, 0, r * 1.1, 0.08, 0.45, C.leaf);
        leaf.geometry.translate(r * 0.55, 0, 0);
        leaf.position.set(0.5, h, 0);
        leaf.rotation.set(0, (i / 7) * Math.PI * 2, -0.35);
      }
      break;
    }
    case 'shrub': blob(g, 0, r * 0.75, 0, r, C.leaf, 0.8); break;
    case 'hedge': box(g, -w / 2, 0, -d / 2, w, 1.3, d, C.leaf); break;
    case 'orchard': {
      const n = 3, sx = w / n, sz = d / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) tree(g, -w / 2 + sx * (i + 0.5), -d / 2 + sz * (j + 0.5), Math.min(sx, sz) * 0.38, true);
      break;
    }
    default: tree(g, 0, 0, r * 0.85);
  }
  return shadowed(g);
}

export function outdoorModel(kind: string, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const flat = (c: number, h = 0.08) => box(g, -w / 2, 0, -d / 2, w, h, d, c);
  switch (kind) {
    case 'pool':
      box(g, -w / 2 - 0.6, 0, -d / 2 - 0.6, w + 1.2, 0.12, 0.6, C.sand); box(g, -w / 2 - 0.6, 0, d / 2, w + 1.2, 0.12, 0.6, C.sand);
      box(g, -w / 2 - 0.6, 0, -d / 2, 0.6, 0.12, d, C.sand); box(g, w / 2, 0, -d / 2, 0.6, 0.12, d, C.sand);
      box(g, -w / 2, 0.02, -d / 2, w, 0.04, d, C.water);
      break;
    case 'pergola': {
      flat(C.sand, 0.1);
      for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, px * (w / 2 - 0.15) - 0.1, 0, pz * (d / 2 - 0.15) - 0.1, 0.2, 2.5, 0.2, C.timber);
      box(g, -w / 2, 2.5, -d / 2 + 0.05, w, 0.18, 0.12, C.timber); box(g, -w / 2, 2.5, d / 2 - 0.17, w, 0.18, 0.12, C.timber);
      for (let i = 0; i <= 6; i++) box(g, -w / 2 + (i * (w - 0.1)) / 6, 2.68, -d / 2 - 0.2, 0.1, 0.12, d + 0.4, C.timber);
      break;
    }
    case 'carport':
      flat(C.paving, 0.08);
      for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cyl(g, px * (w / 2 - 0.2), 0, pz * (d / 2 - 0.2), 0.08, 2.4, C.charcoal);
      box(g, -w / 2 - 0.2, 2.4, -d / 2 - 0.2, w + 0.4, 0.12, d + 0.4, C.grey);
      break;
    case 'carpark': {
      flat(C.paving, 0.06);
      const bays = Math.max(1, Math.round(w / 3));
      for (let i = 1; i < bays; i++) box(g, -w / 2 + (i * w) / bays - 0.05, 0.06, -d / 2 + 0.3, 0.1, 0.01, d - 0.6, C.white, false);
      break;
    }
    case 'driveway': flat(C.paving, 0.05); break;
    case 'patio': flat(C.sand, 0.12); break;
    case 'garden': {
      box(g, -w / 2, 0, -d / 2, w, 0.4, d, C.timber);
      box(g, -w / 2 + 0.1, 0.4, -d / 2 + 0.1, w - 0.2, 0.02, d - 0.2, C.soil, false);
      const n = Math.max(2, Math.round(w / 0.8));
      for (let i = 0; i < n; i++) blob(g, -w / 2 + ((i + 0.5) * w) / n, 0.6, (i % 2 ? 0.2 : -0.2) * d, 0.28, i % 3 ? C.leaf : C.leafLight);
      break;
    }
    case 'dig': {
      box(g, -w / 2 - 0.5, 0, -d / 2 - 0.5, w + 1, 0.25, 0.5, C.soil); box(g, -w / 2 - 0.5, 0, d / 2, w + 1, 0.25, 0.5, C.soil);
      box(g, -w / 2 - 0.5, 0, -d / 2, 0.5, 0.25, d, C.soil); box(g, w / 2, 0, -d / 2, 0.5, 0.25, d, C.soil);
      box(g, -w / 2, 0.01, -d / 2, w, 0.02, d, 0x3b2a1e, false);
      break;
    }
    case 'tank':
      for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, px * w * 0.3 - 0.06, 0, pz * d * 0.3 - 0.06, 0.12, 2, 0.12, C.charcoal);
      box(g, -w / 2, 2, -d / 2, w, 0.12, d, C.charcoal);
      cyl(g, 0, 2.12, 0, Math.min(w, d) * 0.45, 2, 0x2b2f38, 14);
      break;
    case 'gate': {
      for (let i = 0; i <= 8; i++) box(g, -w / 2 + (i * (w - 0.08)) / 8, 0, -0.05, 0.08, 1.8, 0.1, C.gate);
      box(g, -w / 2, 1.5, -0.06, w, 0.12, 0.12, C.gate); box(g, -w / 2, 0.3, -0.06, w, 0.12, 0.12, C.gate);
      break;
    }
    case 'cottage': return houseModel('cottage', w, d);
  }
  return shadowed(g);
}

export function itemModel(it: Item): THREE.Group {
  const { kind, w, d } = it;
  let g: THREE.Group;
  if (['small', 'trad2', 'trad3', 'modern', 'double', 'modern2'].includes(kind)) g = houseModel(kind, w, d);
  else if (['shade', 'fruit', 'palm', 'shrub', 'hedge', 'orchard'].includes(kind)) g = treeModel(kind, w, d);
  else g = outdoorModel(kind, w, d);
  g.position.set(it.x, 0, it.y);
  g.rotation.y = -(it.rot * Math.PI) / 180;
  g.userData.itemId = it.id;
  return g;
}

/** Split each plot side around any gates on it, so walls leave an opening. */
export function wallRuns(plot: Pt[], gates: Item[]): { a: Pt; b: Pt }[] {
  const runs: { a: Pt; b: Pt }[] = [];
  for (let i = 0; i < plot.length; i++) {
    const a = plot[i], b = plot[(i + 1) % plot.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 0.01) continue;
    const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const cuts: [number, number][] = [];
    for (const gt of gates) {
      const t = (gt.x - a.x) * ux + (gt.y - a.y) * uy;
      const off = Math.abs((gt.x - a.x) * -uy + (gt.y - a.y) * ux);
      if (off < 1 && t > -1 && t < L + 1) cuts.push([Math.max(0, t - gt.w / 2), Math.min(L, t + gt.w / 2)]);
    }
    cuts.sort((p, q) => p[0] - q[0]);
    let s = 0;
    for (const [c0, c1] of cuts) {
      if (c0 > s + 0.05) runs.push({ a: { x: a.x + ux * s, y: a.y + uy * s }, b: { x: a.x + ux * c0, y: a.y + uy * c0 } });
      s = Math.max(s, c1);
    }
    if (L > s + 0.05) runs.push({ a: { x: a.x + ux * s, y: a.y + uy * s }, b });
  }
  return runs;
}

export function siteModel(doc: SiteDoc): THREE.Group {
  const root = new THREE.Group();
  if (doc.plot.length >= 3) {
    const shape = new THREE.Shape(doc.plot.map((p) => new THREE.Vector2(p.x, -p.y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); // shape y (−plan y) → z
    geo.translate(0, -0.6, 0);
    const slab = outline(new THREE.Mesh(geo, [mat(C.grass), mat(C.grassSide)]));
    slab.receiveShadow = true;
    root.add(slab);
    const style = WALL_STYLES.find((s) => s.style === doc.wall)!;
    if (style.h > 0) {
      const gates = doc.items.filter((i) => i.kind === 'gate');
      for (const { a, b } of wallRuns(doc.plot, gates)) {
        const L = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        const seg = new THREE.Group();
        if (style.style === 'palisade') {
          const n = Math.max(1, Math.round(L / 0.25));
          for (let k = 0; k <= n; k++) box(seg, (k * L) / n - 0.03, 0, -0.03, 0.06, style.h, 0.06, C.charcoal, false);
          box(seg, 0, style.h - 0.3, -0.04, L, 0.06, 0.08, C.charcoal); box(seg, 0, 0.3, -0.04, L, 0.06, 0.08, C.charcoal);
        } else box(seg, 0, 0, -0.12, L, style.h, 0.24, C.wallGrey);
        seg.position.set(a.x, 0, a.y);
        seg.rotation.y = -ang;
        root.add(shadowed(seg));
      }
    }
  }
  for (const it of doc.items) root.add(itemModel(it));
  return root;
}
