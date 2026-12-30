/** Sketches are saved on the device first (IndexedDB), so the app works offline. Sync copies them to the cloud. */
export type Doc = { id: string; mode: string; name: string; updatedAt: number; deleted?: boolean; [k: string]: unknown };

const DB = 'sketch-to-3d', STORE = 'docs';
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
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
