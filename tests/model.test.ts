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
