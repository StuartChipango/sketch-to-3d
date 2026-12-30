// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// Regression: classes that set display:flex must not beat the hidden attribute (the Add your plot box stayed on screen).
describe('hidden things really hide', () => {
  it('every hidden panel computes to display none', () => {
    const css = readFileSync(process.cwd() + '/src/styles.css', 'utf8');
    document.head.innerHTML = `<style>${css}</style>`;
    document.body.innerHTML = `
      <div class="empty" hidden></div><div class="bar" hidden></div><aside class="picker" hidden></aside>
      <div class="walk-pad" hidden></div><div class="sheet-wrap" hidden></div><span class="chip" hidden></span>
      <div class="empty" id="shown"></div>`;
    for (const el of document.querySelectorAll('[hidden]')) expect(getComputedStyle(el).display, el.className).toBe('none');
    expect(getComputedStyle(document.getElementById('shown')!).display).toBe('flex');
  });
});
