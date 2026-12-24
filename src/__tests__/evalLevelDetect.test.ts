import { describe, expect, it } from 'vitest';
import {
  buildLevelPatchFromSuggestion,
  detectRatingCandidates,
} from '../utils/evalLevelDetect';
import { buildLevelDef, createDefaultLevelNames } from '../utils/evalLevels';
import type { TableMatrix } from '../utils/fileParser';

describe('evalLevelDetect', () => {
  const defaultNames = createDefaultLevelNames();
  const def3 = buildLevelDef('3', defaultNames); // 상/중/하
  const def4 = buildLevelDef('4', defaultNames); // 매우잘함/잘함/보통/노력요함

  it('detects 3-level scale (우수/보통/미흡) and orders highest to lowest', () => {
    const tables: TableMatrix[] = [
      [
        ['번호', '[6국01-03] 토론하기', '[6국03-04] 글쓰기'],
        ['1', '미흡', '보통'],
        ['2', '보통', '우수'],
        ['3', '우수', '우수'],
        ['4', '보통', '미흡'],
      ],
    ];

    const suggestion = detectRatingCandidates(tables, def3);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.mode).toBe('3');
    expect(suggestion?.labels).toEqual(['우수', '보통', '미흡']);
    expect(suggestion?.matchedColumns).toBe(2);
    expect(suggestion?.sampleCount).toBe(8);
  });

  it('detects 4-level scale (아주잘함/잘함/보통/노력요함) when app is set to 3-level', () => {
    const tables: TableMatrix[] = [
      [
        ['번호', '듣기·말하기'],
        ['1', '잘함'],
        ['2', '아주잘함'],
        ['3', '보통'],
        ['4', '노력요함'],
      ],
    ];

    const suggestion = detectRatingCandidates(tables, def3);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.mode).toBe('4');
    expect(suggestion?.labels).toEqual(['아주잘함', '잘함', '보통', '노력요함']);
  });

  it('detects 5-level scale (수/우/미/양/가) in pedagogical order', () => {
    const tables: TableMatrix[] = [
      [
        ['번호', '수학 평가'],
        ['1', '가'],
        ['2', '양'],
        ['3', '미'],
        ['4', '우'],
        ['5', '수'],
      ],
    ];

    const suggestion = detectRatingCandidates(tables, def4);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.mode).toBe('5');
    expect(suggestion?.labels).toEqual(['수', '우', '미', '양', '가']);
  });

  it('pads missing lowest tier from known scale when only 2 tokens appear', () => {
    const tables: TableMatrix[] = [
      [
        ['번호', '쓰기 평가'],
        ['1', '우수'],
        ['2', '보통'],
        ['3', '우수'],
      ],
    ];

    const suggestion = detectRatingCandidates(tables, def3);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.mode).toBe('3');
    expect(suggestion?.labels).toEqual(['우수', '보통', '미흡']);
    expect(suggestion?.rawUniqueCount).toBe(2);
  });

  it('ignores non-rating columns like 성별(남/여), O/X, and 비고', () => {
    const tables: TableMatrix[] = [
      [
        ['번호', '성별', '제출여부', '비고'],
        ['1', '남', 'O', '참여'],
        ['2', '여', 'X', '결석'],
        ['3', '남', 'O', '참여'],
        ['4', '여', 'O', '지각'],
      ],
    ];

    expect(detectRatingCandidates(tables, def3)).toBeNull();
  });

  it('returns null when table values already match the current levelDef', () => {
    const tables: TableMatrix[] = [
      [
        ['번호', '국어'],
        ['1', '상'],
        ['2', '중'],
        ['3', '하'],
      ],
    ];

    expect(detectRatingCandidates(tables, def3)).toBeNull();
  });

  it('builds workspace levelNames patch cleanly without mutating original names', () => {
    const next = buildLevelPatchFromSuggestion('3', ['탁월', '보통', '노력'], defaultNames);
    expect(next['상']).toBe('탁월');
    expect(next['중']).toBe('보통');
    expect(next['하']).toBe('노력');
    expect(defaultNames['상']).toBe('상');
  });
});
