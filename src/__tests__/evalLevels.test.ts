import { describe, expect, it } from 'vitest';
import {
  buildLevelDef,
  createDefaultLevelNames,
  evalItemHasContent,
  makeEvalItem,
  splitCountsIntoChunks,
  sumLevelCounts,
} from '../utils/evalLevels';

describe('Evaluation level definitions & chunking', () => {
  it('builds 4-level and 3-level definitions with custom label overrides', () => {
    const defaults = createDefaultLevelNames();
    const def4 = buildLevelDef('4', { ...defaults, 매우잘함: '탁월' });
    expect(def4.ids).toEqual(['매우잘함', '잘함', '보통', '노력요함']);
    expect(def4.labels['매우잘함']).toBe('탁월');
    expect(def4.labels['잘함']).toBe('잘함');

    const def3 = buildLevelDef('3', defaults);
    expect(def3.ids).toEqual(['상', '중', '하']);
  });

  it('sums counts and splits evenly into chunks without losing any student', () => {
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
  });
});
