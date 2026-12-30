import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { startScreen } from './ui/start';
import { siteView } from './modes/site/siteView';
import { getDoc } from './core/store';
import { initSync } from './core/sync';
import type { SiteDoc } from './modes/site/model';
import { toast } from './ui/dom';

const app = document.getElementById('app')!;
let cleanup: (() => void) | void;
const go = (path: string) => { location.hash = '#' + path; };

async function route() {
  cleanup?.();
  cleanup = undefined;
  const [, mode, id] = (location.hash.slice(1) || '/').split('/');
  if (mode === 'site' && id) {
    const doc = await getDoc(id);
    if (doc && !doc.deleted) { cleanup = siteView(app, doc as unknown as SiteDoc, go); return; }
    toast('That sketch was not found on this device.');
    go('/');
    return;
  }
  cleanup = startScreen(app, go);
}
addEventListener('hashchange', route);
addEventListener('error', (e) => { console.error(e.error ?? e.message); });
addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Something went wrong. Your work is saved.'); });
route();
initSync();
registerSW({ immediate: true, onNeedRefresh() { toast('A new version is ready.', { label: 'Update', run: () => location.reload() }); } });
