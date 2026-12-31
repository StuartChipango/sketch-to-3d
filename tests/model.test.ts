import { describe as d, it, expect } from 'vitest';
import { newSite, makeItem, describe } from '../src/modes/site/model';

d('site model', () => {
  it('starts empty with a full wall', () => {
    const s = newSite('Site 1');
    expect(s.plot).toEqual([]);
    expect(s.wall).toBe('high');
  });
  it('items take their catalogue size', () => {
    const h = makeItem('trad3', 5, 5);
    expect([h.w, h.d]).toEqual([13, 11]);
  });
  it('describes the site in plain words', () => {
    const s = newSite('x');
    s.items.push(makeItem('modern', 0, 0), makeItem('shade', 0, 0), makeItem('shade', 1, 1));
    expect(describe(s)).toEqual(['a modern box', '2 x shade tree']);
  });
});

import { findFreeSpot } from '../src/modes/site/model';
d('placing new things', () => {
  it('puts a pool beside a turned house, not under it', () => {
    const doc = { ...newSite('t'), plot: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 20 }, { x: 0, y: 20 }] };
    doc.items = [{ id: 'h', kind: 'trad3', x: 15, y: 10, w: 13, d: 11, rot: 90 }];
    const p = findFreeSpot(doc, 8, 4);
    expect(Math.abs(p.x - 15) >= 5.5 + 4 || Math.abs(p.y - 10) >= 6.5 + 2).toBe(true);
    expect(p.x - 4 >= 0 && p.x + 4 <= 30 && p.y - 2 >= 0 && p.y + 2 <= 20).toBe(true);
  });
});
