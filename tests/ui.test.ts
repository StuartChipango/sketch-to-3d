// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/modes/site/scene3d', () => ({
  Scene3D: class { update() {} fit() {} resize() {} dispose() {} startWalk() {} stopWalk() {} setMove() {} snapshot() { return 'data:image/png;base64,'; } },
}));
vi.mock('../src/modes/site/thumbs', () => ({ thumb: () => 'data:image/png;base64,' }));
(globalThis as any).ResizeObserver = class { observe() {} disconnect() {} };
(globalThis as any).matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });

import { startScreen } from '../src/ui/start';
import { siteView } from '../src/modes/site/siteView';
import { newSite } from '../src/modes/site/model';
import { getDoc } from '../src/core/store';

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const btn = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.trim().includes(text)) as HTMLButtonElement;

describe('screens', () => {
  beforeEach(() => { document.body.innerHTML = '<div id="app"></div>'; });

  it('start screen shows four modes and starts a site', async () => {
    const app = document.getElementById('app')!;
    let went = '';
    startScreen(app, (p) => (went = p));
    expect(app.querySelectorAll('.mode')).toHaveLength(4);
    expect(app.querySelector('h1')!.textContent).toBe('What are we making?');
    btn(app, 'Site and house').click();
    await tick(60);
    expect(went).toMatch(/^\/site\/\w+/);
    expect((await getDoc(went.split('/')[2]))?.name).toBe('Site 1');
  });

  it('site: type lengths, add a house, select, turn, undo', async () => {
    const app = document.getElementById('app')!;
    const doc = newSite('Site 1');
    siteView(app, doc, () => {});
    // Empty plot shows the three ways in.
    expect(app.querySelector('.empty')!.hasAttribute('hidden')).toBe(false);
    btn(app, 'Type the lengths').click();
    const sheet = document.querySelector('.sheet')!;
    expect(sheet.querySelectorAll('.sides input[inputmode="decimal"]').length).toBeGreaterThanOrEqual(4);
    btn(sheet as HTMLElement, 'Make my plot').click();
    await tick();
    expect(document.querySelector('.sheet')).toBeNull();
    expect(app.querySelector('.overlay-tl .chip')!.textContent).toBe('Plot 600 m²');
    expect(app.querySelector('.empty')!.hasAttribute('hidden')).toBe(true);
    // Four side labels are drawn on the plan.
    expect(app.querySelectorAll('[data-hit="side"]')).toHaveLength(4);

    // House picker: six houses plus "draw your own".
    (app.querySelector('.tool[data-t="House"]') as HTMLElement).click();
    const picker = app.querySelector('.picker')!;
    expect(picker.hasAttribute('hidden')).toBe(false);
    expect(picker.querySelectorAll('.tile')).toHaveLength(6);
    btn(picker as HTMLElement, 'Classic 2-bed').click();
    await tick();
    expect(app.querySelectorAll('[data-hit="item"]')).toHaveLength(1);
    const bar = app.querySelector('.bar')!;
    expect(bar.textContent).toContain('Classic 2-bed · 10.0 x 8.0 m');
    btn(bar as HTMLElement, 'Turn').click();
    await tick(350);
    const saved = await getDoc(doc.id);
    expect((saved as any).items[0].rot).toBe(90);

    // Outdoor has the amenities he asked for.
    (app.querySelector('.tool[data-t="Outdoor"]') as HTMLElement).click();
    const names = [...app.querySelectorAll('.picker .tile b')].map((b) => b.textContent);
    expect(names).toEqual(expect.arrayContaining(['Swimming pool', 'Pergola', 'Car park', 'Garden bed', 'Dig area']));
    (app.querySelector('.tool[data-t="Trees"]') as HTMLElement).click();
    expect([...app.querySelectorAll('.picker .tile b')].map((b) => b.textContent)).toContain('Orchard');

    // Undo takes back the turn.
    (app.querySelector('[aria-label="Undo"]') as HTMLElement).click();
    await tick();
    expect(app.querySelector('.bar')!.textContent ?? '').not.toContain('x 10.0');
  });

  it('tapping a side lets you type its length', async () => {
    const app = document.getElementById('app')!;
    const doc = newSite('Site 2');
    doc.plot = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 20 }, { x: 0, y: 20 }];
    siteView(app, doc, () => {});
    const side = app.querySelector('[data-hit="side"][data-i="1"] rect')!;
    side.dispatchEvent(new (window as any).PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'pen', clientX: 0, clientY: 0 }));
    const bar = app.querySelector('.bar')!;
    expect(bar.textContent).toContain('Side B to C');
    const input = bar.querySelector('input') as HTMLInputElement;
    input.value = '25';
    btn(bar as HTMLElement, 'Done').click();
    await tick();
    expect(app.querySelector('.overlay-tl .chip')!.textContent).toBe('Plot 675 m²');
  });

  it('measure tool does not move corners; done returns to select without a sheet', async () => {
    const app = document.getElementById('app')!;
    const doc = newSite('Site 3');
    doc.plot = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 20 }, { x: 0, y: 20 }];
    siteView(app, doc, () => {});
    (app.querySelector('.tool[data-t="Measure"]') as HTMLElement).click();
    const corner = app.querySelector('[data-hit="corner"][data-i="0"] circle')!;
    const ev = (t: string, x: number, y: number) => new (window as any).PointerEvent(t, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y });
    corner.dispatchEvent(ev('pointerdown', 10, 10));
    app.querySelector('svg')!.dispatchEvent(ev('pointermove', 200, 200));
    app.querySelector('svg')!.dispatchEvent(ev('pointerup', 200, 200));
    await tick();
    expect(app.querySelector('.overlay-tl .chip')!.textContent).toBe('Plot 600 m²');
    btn(app.querySelector('.bar') as HTMLElement, 'Done').click();
    expect(document.querySelector('.sheet')).toBeNull();
    expect(app.querySelector('.bar')!.hasAttribute('hidden')).toBe(true);
  });

  it('the add-your-plot card comes back with a photo but no plot, and the picker marks the main area', async () => {
    const app = document.getElementById('app')!;
    const doc = newSite('Site 4');
    doc.underlay = { src: 'data:image/png;base64,', x: 0, y: 0, mPerPx: 0.1, opacity: 0.6, wpx: 100, hpx: 100 };
    siteView(app, doc, () => {});
    expect(app.querySelector('.empty')!.hasAttribute('hidden')).toBe(false);
    btn(app, 'Type the lengths').click();
    btn(document.querySelector('.sheet') as HTMLElement, 'Make my plot').click();
    await tick();
    (app.querySelector('.tool[data-t="Trees"]') as HTMLElement).click();
    expect(app.querySelector('.main')!.classList.contains('picking')).toBe(true);
    btn(app.querySelector('.picker') as HTMLElement, 'Done').click();
    expect(app.querySelector('.main')!.classList.contains('picking')).toBe(false);
    // Undo the plot: the photo is still there afterwards.
    (app.querySelector('[aria-label="Undo"]') as HTMLElement).click();
    await tick(350);
    const saved: any = await getDoc(doc.id);
    expect(saved.plot).toEqual([]);
    expect(saved.underlay.src).toBe('data:image/png;base64,');
  });
});
