import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { siteModel, wallRuns, itemModel } from '../src/modes/site/models3d';
import { ALL } from '../src/modes/site/catalog';
import { newSite, makeItem } from '../src/modes/site/model';
import { rectPlot } from '../src/core/geometry';
import { renderPrompt } from '../src/modes/site/prompt';

describe('3D models', () => {
  it('every catalogue item builds a model with meshes', () => {
    for (const e of ALL) {
      const g = itemModel(makeItem(e.kind, 0, 0));
      let meshes = 0;
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
      expect(meshes, e.kind).toBeGreaterThan(0);
      const box = new THREE.Box3().setFromObject(g);
      expect(box.isEmpty(), e.kind).toBe(false);
      expect(Number.isFinite(box.max.y), e.kind).toBe(true);
    }
  });
  it('houses stay inside their footprint (with roof overhang)', () => {
    for (const k of ['small', 'trad2', 'trad3', 'modern', 'double', 'modern2']) {
      const it = makeItem(k, 0, 0);
      const box = new THREE.Box3().setFromObject(itemModel(it));
      expect(box.max.x, k).toBeLessThanOrEqual(it.w / 2 + 0.7);
      expect(box.max.z, k).toBeLessThanOrEqual(it.d / 2 + 1.5);
      expect(box.min.y, k).toBeGreaterThanOrEqual(-0.01);
    }
  });
  it('a rotated item turns the right way (plan clockwise)', () => {
    const it = { ...makeItem('driveway', 0, 0), rot: 90 };
    const box = new THREE.Box3().setFromObject(itemModel(it));
    // 3.5 x 10 turned 90° becomes 10 wide along x
    expect(box.max.x - box.min.x).toBeCloseTo(10, 1);
  });
  it('walls leave a gap where the gate is', () => {
    const plot = rectPlot(30, 20);
    const gate = { ...makeItem('gate', 6, 20), rot: 180 };
    const runs = wallRuns(plot, [gate]);
    const bottom = runs.filter((r) => Math.abs(r.a.y - 20) < 1e-6 && Math.abs(r.b.y - 20) < 1e-6);
    expect(bottom).toHaveLength(2);
    const total = runs.reduce((s, r) => s + Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y), 0);
    expect(total).toBeCloseTo(100 - 4, 3);
  });
  it('a full site builds and exports to OBJ', () => {
    const s = newSite('Test');
    s.plot = rectPlot(30, 20);
    s.items.push(makeItem('trad2', 15, 8), makeItem('pool', 6, 6), { ...makeItem('gate', 6, 20) });
    const g = siteModel(s);
    const obj = new OBJExporter().parse(g);
    expect(obj).toContain('v ');
    expect(obj.split('\nf ').length).toBeGreaterThan(50);
  });
  it('render prompt names the plot, house and extras', () => {
    const s = newSite('Test');
    s.plot = rectPlot(30, 20);
    s.items.push(makeItem('modern2', 15, 8), makeItem('pool', 6, 6), makeItem('shade', 3, 3), makeItem('gate', 6, 20));
    const p = renderPrompt(s);
    expect(p).toContain('30 x 20 m (600 m²)');
    expect(p).toContain('modern double-storey');
    expect(p).toContain('a swimming pool');
    expect(p).toContain('sliding gate');
    expect(p).toContain('4 images');
  });
});
