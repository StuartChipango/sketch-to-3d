import { h, toast } from './dom';
import { icon } from './icons';
import { MODES } from '../modes/registry';
import { listDocs, putDoc, deleteDoc, restoreDoc, onStoreChange } from '../core/store';
import { newSite } from '../modes/site/model';
import { openSettings } from './settings';

const when = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

export function startScreen(root: HTMLElement, go: (path: string) => void) {
  const recent = h('div', { class: 'recent' });
  const head = h('div', { class: 'recent-head' }, h('h2', { class: 'hd' }, 'Recent'), h('p', {}, 'Your sites show up here, on every device.'));
  async function refresh() {
    const docs = await listDocs();
    recent.replaceChildren(...docs.map((d) => h('div', { class: 'recent-item' },
      h('button', { type: 'button', class: 'recent-open', onclick: () => go(`/${d.mode}/${d.id}`) }, h('b', {}, d.name), h('span', {}, `Site and house · ${when(d.updatedAt)}`)),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete ${d.name}`, onclick: async () => {
        await deleteDoc(d.id);
        toast(`Deleted ${d.name}`, { label: 'Undo', run: () => restoreDoc(d.id) });
      } }, icon('trash', 24)))));
    (head.querySelector('p') as HTMLElement).hidden = docs.length > 0;
  }
  async function startSite() {
    const n = (await listDocs()).filter((d) => d.mode === 'site').length + 1;
    const doc = newSite(`Site ${n}`);
    await putDoc(doc);
    go(`/site/${doc.id}`);
  }
  const cards = MODES.map((m) => h('button', {
    type: 'button', class: 'mode' + (m.ready ? ' on' : ''), 'aria-label': m.ready ? `${m.title}, start` : `${m.title}, coming next`,
    onclick: () => (m.ready ? startSite() : toast(`${m.title} is coming next. Site and house is ready now.`)),
  },
    h('div', { class: 'mode-art', style: `background:${({ site: '#CDE9F7', interior: '#FFE3CC', parts: '#E6E0FF', freestyle: '#FFF3B8' } as any)[m.id]}`, html: m.art }),
    h('div', { class: 'mode-body' }, h('span', { class: 'hd mode-title' }, m.title), h('span', { class: 'mode-desc' }, m.desc),
      h('span', { class: 'mode-foot' }, m.ready ? 'Start' : 'Coming next'))));
  root.replaceChildren(h('main', { class: 'start' },
    h('div', { class: 'start-head' },
      h('div', { class: 'brand hd' }, h('span', { class: 'brand-mark' }, icon('cube')), 'Sketch to 3D'),
      h('button', { type: 'button', class: 'icon-btn', style: 'background:#fff;border:2px solid var(--line)', 'aria-label': 'Settings', onclick: openSettings }, icon('settings'))),
    h('h1', { class: 'hd' }, 'What are we making?'),
    h('div', { class: 'modes' }, ...cards),
    head, recent));
  refresh();
  return onStoreChange(refresh);
}
