import './styles.css';
import { startScreen } from './ui/start';
import { siteView } from './modes/site/siteView';
import { getDoc } from './core/store';
import { initSync } from './core/sync';
import type { SiteDoc } from './modes/site/model';
import { toast } from './ui/dom';

const app = document.getElementById('app')!;
let cleanup: (() => void) | void;
export const LITE = import.meta.env.VITE_LITE === '1';
let litePath = '/';
const go = (path: string) => { if (LITE) { litePath = path; route(); } else location.hash = '#' + path; };

async function route() {
  cleanup?.();
  cleanup = undefined;
  const [, mode, id] = (LITE ? litePath : location.hash.slice(1) || '/').split('/');
  if (mode === 'site' && id) {
    const doc = await getDoc(id);
    if (doc && !doc.deleted) { cleanup = siteView(app, doc as unknown as SiteDoc, go); return; }
    toast('That sketch was not found on this device.');
    go('/');
    return;
  }
  cleanup = startScreen(app, go);
}
if (!LITE) addEventListener('hashchange', route);
addEventListener('error', (e) => { console.error(e.error ?? e.message); });
addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Something went wrong. Your work is saved.'); });
let warned = false;
addEventListener('s3d-save-failed', () => { if (!warned) { warned = true; toast('This device is out of room to save. Remove the plan photo or an old sketch.'); } });
route();
initSync();
if (!LITE) import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true, onNeedRefresh() { toast('A new version is ready.', { label: 'Update', run: () => location.reload() }); } })).catch(() => {});
