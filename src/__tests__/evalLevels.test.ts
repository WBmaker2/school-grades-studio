import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeDefaultBatchRows,
  resizeBehaviorBatchRows,
  snapshotToFields,
} from '../stores/workspaceDefaults';
import {
  buildLevelDef,
  createDefaultLevelNames,
  evalItemHasContent,
  LEVEL_PREFERENCE_STORAGE_KEY,
  levelTone,
  loadSavedLevelPreference,
  makeEvalItem,
  saveLevelPreference,
  splitCountsIntoChunks,
  sumLevelCounts,
} from '../utils/evalLevels';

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

describe('Evaluation level definitions & chunking', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('persists level preference in localStorage and hydrates new projects automatically', () => {
    expect(loadSavedLevelPreference()).toBeNull();
    saveLevelPreference('4', {
      ...createDefaultLevelNames(),
      매우잘함: '탁월',
      노력요함: '기초',
    });

    const loaded = loadSavedLevelPreference();
    expect(loaded?.mode).toBe('4');
    expect(loaded?.names['매우잘함']).toBe('탁월');
    expect(loaded?.names['노력요함']).toBe('기초');

    const freshProject = snapshotToFields();
    expect(freshProject.levelMode).toBe('4');
    expect(freshProject.levelNames['매우잘함']).toBe('탁월');
    expect(freshProject.levelNames['노력요함']).toBe('기초');

    // Explicit project snapshot still preserves its own level settings
    const explicit = snapshotToFields({ levelMode: '5', levelNames: { A: '최상' } });
    expect(explicit.levelMode).toBe('5');
    expect(explicit.levelNames.A).toBe('최상');

    localStorage.removeItem(LEVEL_PREFERENCE_STORAGE_KEY);
  });
  it('builds 3-level, 4-level, and 5-level definitions with custom label overrides', () => {
    const defaults = createDefaultLevelNames();
    const def3 = buildLevelDef('3', defaults);
    expect(def3.ids).toEqual(['상', '중', '하']);

    const def4 = buildLevelDef('4', { ...defaults, 매우잘함: '탁월' });
    expect(def4.ids).toEqual(['매우잘함', '잘함', '보통', '노력요함']);
    expect(def4.labels['매우잘함']).toBe('탁월');
    expect(def4.labels['잘함']).toBe('잘함');

    const def5 = buildLevelDef('5', { ...defaults, A: '최상', E: '기초' });
    expect(def5.ids).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(def5.labels.A).toBe('최상');
    expect(def5.labels.C).toBe('C');
    expect(def5.labels.E).toBe('기초');
    expect(levelTone('E')).toContain('rose');
  });

  it('defaults workspace levelMode to 3-level and hydrates 5-level defaults for legacy snapshots', () => {
    const fresh = snapshotToFields();
    expect(fresh.levelMode).toBe('3');
    expect(fresh.levelNames.A).toBe('A');
    expect(fresh.subjectData.items[0].counts.E).toBe(2);

    const legacy = snapshotToFields({
      levelMode: '4',
      levelNames: { 매우잘함: '탁월' },
    });
    expect(legacy.levelMode).toBe('4');
    expect(legacy.levelNames['매우잘함']).toBe('탁월');
    expect(legacy.levelNames.A).toBe('A');
  });

  it('resizes behavior batch rows cleanly to arbitrary counts (e.g. 8, 9, 1, 45)', () => {
    const initial = makeDefaultBatchRows(10);
    initial[0].memo = '1번 관찰 메모';
    initial[7].memo = '8번 관찰 메모';

    const eight = resizeBehaviorBatchRows(initial, 8);
    expect(eight).toHaveLength(8);
    expect(eight[0].memo).toBe('1번 관찰 메모');
    expect(eight[7].memo).toBe('8번 관찰 메모');

    const nine = resizeBehaviorBatchRows(eight, 9);
    expect(nine).toHaveLength(9);
    expect(nine[8].studentNo).toBe(9);
    expect(nine[7].memo).toBe('8번 관찰 메모');

    // Clamp boundaries
    expect(resizeBehaviorBatchRows(nine, 0)).toHaveLength(1);
    expect(resizeBehaviorBatchRows(nine, 99)).toHaveLength(45);
  });

  it('sums counts and splits evenly into chunks without losing any student', () => {
    const def5 = buildLevelDef('5', createDefaultLevelNames());
    const counts5 = { A: 4, B: 6, C: 6, D: 4, E: 2 };
    expect(sumLevelCounts(counts5, def5)).toBe(22);

    const def4 = buildLevelDef('4', createDefaultLevelNames());
    const counts = { 매우잘함: 5, 잘함: 9, 보통: 4, 노력요함: 2 };
    expect(sumLevelCounts(counts, def4)).toBe(20);

    const chunks = splitCountsIntoChunks(counts, def4, 8);
    expect(chunks).toHaveLength(3);
    expect(chunks.map((c) => c.size)).toEqual([8, 8, 4]);

    const merged: Record<string, number> = { 매우잘함: 0, 잘함: 0, 보통: 0, 노력요함: 0 };
    for (const ch of chunks) {
      for (const id of def4.ids) merged[id] += ch.counts[id];
    }
    expect(merged).toEqual(counts);
  });

  it('detects whether an evaluation item has usable content', () => {
    const empty = makeEvalItem('국어');
    expect(evalItemHasContent(empty)).toBe(false);
    expect(evalItemHasContent({ ...empty, topic: '의견을 제시하고 토의하기' })).toBe(true);
    expect(
      evalItemHasContent({
        ...empty,
        performancePlanContext: '[6수01-05] 분수의 덧셈 원리 탐구하기',
      }),
    ).toBe(true);
  });
});
