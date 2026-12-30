import { h, sheet, toast } from './dom';
import { onSync, sendSignInLink, signOut, syncNow, userEmail, syncConfigured, type SyncState } from '../core/sync';

const words: Record<SyncState, string> = {
  off: 'Sync is not switched on yet. Your sketches are saved on this device.',
  'signed-out': 'Sign in once on each device to see the same sketches everywhere.',
  syncing: 'Syncing now.', synced: 'All your sketches are synced.', offline: 'You are offline. Changes sync when you are back online.',
  error: 'Sync could not finish. Your sketches are still safe on this device.',
};

export function openSettings() {
  const status = h('p', { class: 'note', role: 'status' });
  const box = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
  const render = (s: SyncState) => {
    status.textContent = words[s];
    if (!syncConfigured) { box.replaceChildren(); return; }
    if (s === 'signed-out') {
      const email = h('input', { type: 'email', autocomplete: 'email', placeholder: 'you@example.com', id: 'sync-email' });
      box.replaceChildren(h('label', { class: 'field', for: 'sync-email' }, 'Email for your sign-in link', email),
        h('button', { type: 'button', class: 'btn btn-tan', onclick: async () => {
          try { await sendSignInLink(email.value.trim()); toast('Check your email for the sign-in link.'); } catch (e: any) { toast(e.message || 'That did not work. Try again.'); }
        } }, 'Send sign-in link'));
    } else {
      box.replaceChildren(h('p', { class: 'note' }, `Signed in as ${userEmail()}`),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: syncNow }, 'Sync now'), h('button', { type: 'button', class: 'btn', onclick: signOut }, 'Sign out')));
    }
  };
  const off = onSync(render);
  const body = h('div', { style: 'display:flex;flex-direction:column;gap:16px' },
    h('h3', { class: 'hd', style: 'margin:0;font-size:22px' }, 'Sync'), status, box,
    h('h3', { class: 'hd', style: 'margin:8px 0 0;font-size:22px' }, 'Install'),
    h('p', { class: 'note' }, 'On Android: Chrome menu, then Install app. On Windows: the install icon in the Edge or Chrome address bar.'),
    h('p', { class: 'note' }, 'Units: metres.'));
  const close = sheet('Settings', body);
  const obs = new MutationObserver(() => { if (!body.isConnected) { off(); obs.disconnect(); } });
  obs.observe(document.body, { childList: true });
  return close;
}
