import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { siteModel } from './models3d';
import type { SiteDoc } from './model';
import type { Scene3D } from './scene3d';
import { renderPrompt } from './prompt';
import { h, sheet, download, toast } from '../../ui/dom';
import { icon } from '../../ui/icons';

const LITE = import.meta.env.VITE_LITE === '1';
const fileName = (doc: SiteDoc, ext: string) => `${doc.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'site'}.${ext}`;

/** The exported model: meshes only (outlines are a screen effect), in metres, y up. */
function exportScene(doc: SiteDoc) {
  const g = siteModel(doc);
  const drop: THREE.Object3D[] = [];
  g.traverse((o) => { if ((o as THREE.LineSegments).isLineSegments) drop.push(o); });
  drop.forEach((o) => o.removeFromParent());
  g.name = doc.name;
  return g;
}

export async function exportGLB(doc: SiteDoc) {
  const buf = (await new GLTFExporter().parseAsync(exportScene(doc), { binary: true })) as ArrayBuffer;
  download(fileName(doc, 'glb'), new Blob([buf], { type: 'model/gltf-binary' }));
}
export function exportOBJ(doc: SiteDoc) {
  download(fileName(doc, 'obj'), new Blob([new OBJExporter().parse(exportScene(doc))], { type: 'text/plain' }));
}
export function exportSTL(doc: SiteDoc) {
  const data = new STLExporter().parse(exportScene(doc), { binary: true }) as unknown as DataView;
  download(fileName(doc, 'stl'), new Blob([data.buffer as ArrayBuffer], { type: 'model/stl' }));
}
export async function exportPlanPNG(doc: SiteDoc, svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.querySelectorAll('[fill="transparent"]').forEach((n) => n.remove());
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = '.pl-t{font:700 17px Inter,Arial,sans-serif;fill:#14161C}';
  clone.prepend(style);
  const [, , w, hgt] = (svg.getAttribute('viewBox') || '0 0 800 600').split(' ').map(Number);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  await img.decode();
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = hgt * 2;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FBF8F2'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  download(fileName(doc, 'png').replace('.png', '-plan.png'), c.toDataURL('image/png'));
}

async function dataUrlToFile(url: string, name: string) {
  const blob = await (await fetch(url)).blob();
  return new File([blob], name, { type: blob.type });
}

export function openRenderPrompt(doc: SiteDoc, scene: Scene3D) {
  const views = ['corner', 'front', 'side', 'top'] as const;
  const names = { corner: 'Corner', front: 'Front', side: 'Side', top: 'Top' };
  const shots = views.map((v) => ({ v, url: scene.snapshot(doc, v) }));
  const text = h('textarea', { id: 'prompt-text', spellcheck: 'false' });
  text.value = renderPrompt(doc);
  const files = () => Promise.all(shots.map((s) => dataUrlToFile(s.url, `${doc.name}-${s.v}.png`)));
  const body = h('div', { style: 'display:flex;flex-direction:column;gap:14px' },
    h('p', { class: 'note' }, 'Send the 4 views and the prompt to Claude or any image tool to get realistic pictures.'),
    h('div', { class: 'shots' }, ...shots.map((s) => h('figure', {}, h('img', { src: s.url, alt: `${names[s.v]} view of the model` }), h('figcaption', {}, names[s.v])))),
    h('label', { class: 'field', for: 'prompt-text' }, 'Prompt (you can edit it)', text),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-tan', onclick: async () => {
        try { await navigator.clipboard.writeText(text.value); toast('Prompt copied.'); return; } catch { /* blocked here, try the old way */ }
        text.focus(); text.select();
        try { if (document.execCommand('copy')) { toast('Prompt copied.'); return; } } catch { /* fall through */ }
        toast('The prompt is selected. Long-press it and tap Copy.');
      } }, icon('copy', 22), 'Copy prompt'),
      !LITE && 'share' in navigator ? h('button', { type: 'button', class: 'btn', onclick: async () => {
        const fs = await files();
        try {
          if (navigator.canShare?.({ files: fs })) await navigator.share({ files: fs, text: text.value, title: doc.name });
          else await navigator.share({ text: text.value, title: doc.name });
        } catch { /* closed by the user */ }
      } }, icon('share', 22), 'Share') : null,
      LITE ? null : h('button', { type: 'button', class: 'btn', onclick: () => {
        shots.forEach((s) => download(`${doc.name}-${s.v}.png`, s.url));
        download(`${doc.name}-prompt.txt`, new Blob([text.value], { type: 'text/plain' }));
      } }, icon('export', 22), 'Save all')));
  sheet('Render prompt', body, { wide: true });
}

export function openExport(doc: SiteDoc, scene: Scene3D, planSvg: SVGSVGElement) {
  let close = () => {};
  const opt = (ic: string, t: string, s: string, run: () => void | Promise<void>) =>
    h('button', { type: 'button', class: 'list-btn', onclick: async () => { close(); try { await run(); } catch (e) { console.error(e); toast('That export did not work. Try again.'); } } }, icon(ic, 26), h('span', {}, t, h('small', {}, s)));
  if (LITE) {
    close = sheet('Export', h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
      opt('sparkle', 'Render prompt', '4 views and a ready prompt you can copy', () => openRenderPrompt(doc, scene)),
      h('p', { class: 'note' }, 'Saving 3D files (.glb, .obj, .stl) and plan pictures works in the installed app. This quick version runs inside Claude, which does not allow downloads.')));
    return;
  }
  const body = h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
    opt('sparkle', 'Render prompt', '4 views and a ready prompt for realistic pictures', () => openRenderPrompt(doc, scene)),
    opt('cube', '3D model for Claude (.glb)', 'Best for Claude, Blender and most 3D apps', () => exportGLB(doc)),
    opt('cube', '3D model (.obj)', 'For SketchUp and older 3D apps', () => exportOBJ(doc)),
    opt('cube', '3D print (.stl)', 'For a 3D printer', () => exportSTL(doc)),
    opt('photo', 'Plan picture (.png)', 'The top-down plan with lengths', () => exportPlanPNG(doc, planSvg)));
  close = sheet('Export', body);
}
