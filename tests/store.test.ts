import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { putDoc, listDocs, getDoc, deleteDoc, restoreDoc } from '../src/core/store';

describe('store', () => {
  it('saves, lists newest first, hides deleted and can restore', async () => {
    await putDoc({ id: 'a', mode: 'site', name: 'A', updatedAt: 0 });
    await new Promise((r) => setTimeout(r, 5));
    await putDoc({ id: 'b', mode: 'site', name: 'B', updatedAt: 0 });
    expect((await listDocs()).map((d) => d.id)).toEqual(['b', 'a']);
    await deleteDoc('a');
    expect((await listDocs()).map((d) => d.id)).toEqual(['b']);
    expect((await getDoc('a'))?.deleted).toBe(true);
    await restoreDoc('a');
    expect((await listDocs()).length).toBe(2);
  });
  it('keeps the sync time when saving from sync', async () => {
    await putDoc({ id: 'c', mode: 'site', name: 'C', updatedAt: 123 }, true);
    expect((await getDoc('c'))?.updatedAt).toBe(123);
  });
});
