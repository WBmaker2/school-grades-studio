import { describe, expect, it } from 'vitest';
import {
  analyzeEvalTables,
  detectPersonalInfo,
  extractEvalItems,
  findMissingStudentNumbers,
  type TableMatrix,
} from '../utils/fileParser';
import { buildLevelDef, createDefaultLevelNames } from '../utils/evalLevels';
import { loadCurriculumForGrade } from '../data/curriculum/loader';

describe('Evaluation file table parser', () => {
  const def4 = buildLevelDef('4', createDefaultLevelNames());

  it('detects sensitive personal info (resident ID, phone, school name, name column)', () => {
    const risky: TableMatrix[] = [
      [
        ['번호', '성명', '비고'],
        ['1', '홍길동', '행복초등학교 010-1234-5678'],
        ['2', '김철수', '120304-3123456'],
      ],
    ];
    const detected = detectPersonalInfo(risky);
    expect(detected).toEqual(
      expect.arrayContaining(['학생 이름 열', '학교명', '연락처', '주민등록번호']),
    );
  });

  it('analyzes achievement standards, rating columns, and missing student numbers', async () => {
    const curriculum56 = await loadCurriculumForGrade(5);
    const tables: TableMatrix[] = [
      [
        ['평가요소', '분수의 덧셈과 뺄셈 원리 이해'],
        ['번호', '[6수01-05] 분수의 덧셈', '도형의 대칭'],
        ['1', '매우잘함', '잘함'],
        ['2', '잘함', '잘함'],
        ['4', '보통', '노력요함'],
        ['5', '노력요함', '매우잘함'],
      ],
    ];

    const analysis = analyzeEvalTables(tables, curriculum56, def4);
    expect(analysis.topics).toContain('분수의 덧셈과 뺄셈 원리 이해');
    expect(analysis.standards.some((s) => s.includes('6수01-05'))).toBe(true);
    expect(analysis.ratingCols).toHaveLength(2);
    expect(analysis.ratingCols[0].counts).toEqual({
      매우잘함: 1,
      잘함: 1,
      보통: 1,
      노력요함: 1,
    });

    const items = extractEvalItems(tables, def4);
    expect(items).toHaveLength(2);
    expect(items[0].standard).toBe('[6수01-05]');

    const missing = findMissingStudentNumbers(tables, def4);
    expect(missing).toEqual([3]);
  });
});
