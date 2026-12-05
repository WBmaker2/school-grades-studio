import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PROJECTS_STORAGE_KEY, WORKSPACE_STORAGE_KEY } from '../data/models';
import {
  loadFavoriteStandards,
  loadProjectStore,
  saveFavoriteStandards,
} from '../utils/storage';
import { buildDemoWorkspaceSnapshot } from '../data/demoSamples';
import { analyzeDuplicates, checkNeisWarnings } from '../utils/neis';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('ProjectStoreV3 migration & demo workspace snapshot', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('migrates legacy v2 workspace snapshot automatically into ProjectStoreV3', () => {
    localStorage.setItem(
      WORKSPACE_STORAGE_KEY,
      JSON.stringify({ gradeLevel: 6, savedAt: '2026-06-01T00:00:00.000Z' }),
    );
    const store = loadProjectStore();
    expect(store.version).toBe(3);
    expect(store.slots).toHaveLength(1);
    expect(store.slots[0].snapshot.gradeLevel).toBe(6);
    expect(localStorage.getItem(PROJECTS_STORAGE_KEY)).not.toBeNull();
  });

  it('deduplicates favorite achievement standard codes', () => {
    saveFavoriteStandards(['6국01-01', '6수01-05', '6국01-01']);
    expect(loadFavoriteStandards()).toEqual(['6국01-01', '6수01-05']);
  });

  it('provides demo snapshot containing inspectable NEIS warnings & duplicate pair', () => {
    const demo = buildDemoWorkspaceSnapshot();
    expect(demo.gradeLevel).toBe(5);
    expect((demo.subjectData?.items ?? []).length).toBeGreaterThanOrEqual(1);
    const results = demo.subjectResults ?? [];
    expect(results.length).toBeGreaterThanOrEqual(4);

    const anyWarning = results.some((r) => checkNeisWarnings(r.text).length > 0);
    expect(anyWarning).toBe(true);

    const dups = analyzeDuplicates(results, (_item, idx) => `${idx + 1}번`);
    expect(Object.keys(dups).length).toBeGreaterThanOrEqual(2);
  });
});
