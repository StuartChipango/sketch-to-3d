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
});
