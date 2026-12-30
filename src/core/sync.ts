import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { allDocs, putDoc, getDoc, onStoreChange, type Doc } from './store';

/** Cloud sync with Supabase. Off until the project's address and public key are set at build time. */
const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const syncConfigured = !!(URL && KEY);
let sb: SupabaseClient | null = null;
let session: Session | null = null;
export type SyncState = 'off' | 'signed-out' | 'syncing' | 'synced' | 'offline' | 'error';
let state: SyncState = syncConfigured ? 'signed-out' : 'off';
const subs = new Set<(s: SyncState) => void>();
const set = (s: SyncState) => { state = s; subs.forEach((f) => f(s)); };
export const syncState = () => state;
export const onSync = (f: (s: SyncState) => void) => (subs.add(f), f(state), () => subs.delete(f));
export const userEmail = () => session?.user.email ?? null;

export async function initSync() {
  if (!syncConfigured) return;
  sb = createClient(URL!, KEY!, { auth: { persistSession: true, detectSessionInUrl: true } });
  session = (await sb.auth.getSession()).data.session;
  sb.auth.onAuthStateChange((_e, s) => { session = s; s ? syncNow() : set('signed-out'); });
  if (session) syncNow();
  let t: number | undefined;
  onStoreChange(() => { clearTimeout(t); t = window.setTimeout(() => !pulling && syncNow(), 1500); });
  addEventListener('online', () => syncNow());
}

export async function sendSignInLink(email: string) {
  if (!sb) throw new Error('Sync is not set up yet.');
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
}
export async function signOut() { await sb?.auth.signOut(); }

let running = false, pulling = false;
export async function syncNow() {
  if (!sb || !session || running) return;
  if (!navigator.onLine) return set('offline');
  running = true; set('syncing');
  try {
    const since = Number(localStorage.getItem('s3d-pulled') || 0);
    const { data, error } = await sb.from('sketches').select('id,data,updated_at').gt('updated_at', since).order('updated_at');
    if (error) throw error;
    pulling = true;
    let newest = since;
    for (const row of data ?? []) {
      const local = await getDoc(row.id);
      if (!local || row.updated_at > local.updatedAt) await putDoc(row.data as Doc, true);
      newest = Math.max(newest, row.updated_at);
    }
    pulling = false;
    localStorage.setItem('s3d-pulled', String(newest));
    const pushed = Number(localStorage.getItem('s3d-pushed') || 0);
    const out = (await allDocs()).filter((d) => d.updatedAt > pushed);
    if (out.length) {
      const rows = out.map((d) => ({ id: d.id, mode: d.mode, name: d.name, data: d, updated_at: d.updatedAt, deleted: !!d.deleted }));
      const { error: e2 } = await sb.from('sketches').upsert(rows);
      if (e2) throw e2;
      localStorage.setItem('s3d-pushed', String(Math.max(...out.map((d) => d.updatedAt))));
    }
    set('synced');
  } catch (e) {
    console.error('Sync failed', e);
    pulling = false;
    set(navigator.onLine ? 'error' : 'offline');
  } finally {
    running = false;
  }
}
