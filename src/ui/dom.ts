type Attrs = Record<string, string | number | boolean | ((e: any) => void) | undefined | null>;
/** Tiny element builder. Strings starting with "<svg" are inserted as markup (our own icons only). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as any);
    else if (k === 'html') el.innerHTML = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) {
    if (c == null || c === false) continue;
    if (typeof c === 'string' && c.startsWith('<svg')) el.insertAdjacentHTML('beforeend', c);
    else el.append(c);
  }
  return el;
}

let toastTimer = 0;
export function toast(msg: string, action?: { label: string; run: () => void }) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, msg),
    action ? h('button', { type: 'button', class: 'btn btn-light', onclick: () => { action.run(); t.remove(); } }, action.label) : null);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), action ? 6000 : 3000);
}

const openSheets = new Set<() => void>();
export const closeAllSheets = () => [...openSheets].forEach((c) => c());
/** A sheet that slides up on phones and sits centred on bigger screens. */
export function sheet(title: string, body: HTMLElement, opts: { wide?: boolean } = {}) {
  const close = () => { wrap.remove(); removeEventListener('keydown', esc); openSheets.delete(close); };
  openSheets.add(close);
  const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e: MouseEvent) => e.target === wrap && close() },
    h('section', { class: 'sheet' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header', { class: 'sheet-head' }, h('h2', { class: 'hd' }, title),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: close, html: '' })),
      body));
  (wrap.querySelector('.icon-btn') as HTMLElement).innerHTML = '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  document.body.append(wrap);
  addEventListener('keydown', esc);
  (wrap.querySelector('input,button.btn,textarea') as HTMLElement | null)?.focus();
  return close;
}

export function download(name: string, data: Blob | string) {
  const url = typeof data === 'string' ? data : URL.createObjectURL(data);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 4000);
}
