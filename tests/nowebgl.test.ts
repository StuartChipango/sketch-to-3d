// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { it, expect } from 'vitest';
(globalThis as any).ResizeObserver = class { observe() {} disconnect() {} };
(globalThis as any).matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
import { siteView } from '../src/modes/site/siteView';
import { newSite } from '../src/modes/site/model';

// A device with no 3D graphics must still get a working plan.
it('opens the site view with no WebGL', async () => {
  document.body.innerHTML = '<div id="app"></div>';
  const app = document.getElementById('app')!;
  siteView(app, newSite('Site 1'), () => {});
  await new Promise((r) => setTimeout(r, 50));
  expect(app.textContent).toContain('Add your plot');
  expect(app.textContent).toContain("3D can't start here");
});
