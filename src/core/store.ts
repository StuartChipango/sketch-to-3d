/** Sketches are saved on the device first (IndexedDB), so the app works offline. Sync copies them to the cloud. */
export type Doc = { id: string; mode: string; name: string; updatedAt: number; deleted?: boolean; [k: string]: unknown };

const DB = 'sketch-to-3d', STORE = 'docs';
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((res, rej) => {
    let r: IDBOpenDBRequest;
    try { r = indexedDB.open(DB, 1); } catch (e) { rej(e); return; }
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
/* Fallback when IndexedDB is blocked (for example inside an embedded page): memory, mirrored to localStorage. */
let mem: Map<string, Doc> | null = null;
function memStore(): Map<string, Doc> {
  if (!mem) {
    mem = new Map();
    try { for (const d of JSON.parse(localStorage.getItem('s3d-docs') || '[]')) mem.set(d.id, d); } catch { /* no storage */ }
  }
  return mem;
}
function memSave() {
  try { localStorage.setItem('s3d-docs', JSON.stringify([...memStore().values()])); }
  catch { dispatchEvent(new CustomEvent('s3d-save-failed')); }
}
let useMem = false;
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  if (!useMem) {
    try { return await idbTx(mode, fn); } catch { useMem = true; }
  }
  const m = memStore();
  const fake = {
    getAll: () => ({ result: [...m.values()] }),
    get: (id: string) => ({ result: m.get(id) }),
    put: (d: Doc) => { m.set(d.id, d); memSave(); return { result: d.id }; },
  } as unknown as IDBObjectStore;
  return (fn(fake) as unknown as { result: T }).result;
}
async function idbTx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => res(r.result);
    t.onerror = () => rej(t.error);
  });
}

const listeners = new Set<() => void>();
export const onStoreChange = (f: () => void) => (listeners.add(f), () => listeners.delete(f));
const notify = () => listeners.forEach((f) => f());

export async function listDocs(): Promise<Doc[]> {
  const all = await tx<Doc[]>('readonly', (s) => s.getAll() as IDBRequest<Doc[]>);
  return all.filter((d) => !d.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
}
export const allDocs = () => tx<Doc[]>('readonly', (s) => s.getAll() as IDBRequest<Doc[]>);
export const getDoc = (id: string) => tx<Doc | undefined>('readonly', (s) => s.get(id) as IDBRequest<Doc | undefined>);
/** Save; `fromSync` keeps the incoming time so sync does not loop. */
export async function putDoc(doc: Doc, fromSync = false) {
  const d = fromSync ? doc : { ...doc, updatedAt: Date.now() };
  await tx('readwrite', (s) => s.put(d));
  notify();
  return d;
}
export async function deleteDoc(id: string) {
  const d = await getDoc(id);
  if (d) await putDoc({ ...d, deleted: true });
}
export async function restoreDoc(id: string) {
  const d = await getDoc(id);
  if (d) await putDoc({ ...d, deleted: false });
}
