import { describe, expect, it } from 'vitest';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import { buildLevelDef, createDefaultLevelNames } from '../utils/evalLevels';
import { analyzeEvalTables, extractEvalItems, type TableMatrix } from '../utils/fileParser';
import {
  extractPlanStandardEntries,
  matchHeaderToStandards,
} from '../utils/planStandardMatcher';

describe('planStandardMatcher & plan-assisted NEIS parsing', () => {
  const def3 = buildLevelDef('3', createDefaultLevelNames());

  it('matches NEIS headers WITHOUT codes using uploaded performance plan context', () => {
    const planContext = [
      '국어 | 듣기·말하기 | [6국01-03] | 토의 절차와 규칙을 지키며 근거를 들어 토의하기',
      '국어 | 쓰기 | [6국03-04] | 적절한 근거를 들어 주장하는 글 쓰기',
      '국어 | 문학 | [6국05-02] | 시와 이야기를 읽고 공감하며 감상 나누기',
    ].join('\n');

    const entries = extractPlanStandardEntries(planContext);
    expect(entries).toHaveLength(3);

    const debate = matchHeaderToStandards('듣기·말하기 근거를 들어 토의하기', entries);
    expect(debate.source).toBe('plan');
    expect(debate.standard).toContain('[6국01-03]');

    const writing = matchHeaderToStandards('주장하는 글 쓰기', entries);
    expect(writing.source).toBe('plan');
    expect(writing.standard).toContain('[6국03-04]');
  });

  it('handles multi-line PDF/HWPX plan entries where description follows code line', () => {
    const planContext = [
      '[6수01-05]',
      '분모가 다른 분수의 덧셈과 뺄셈 원리 탐구 및 계산',
      '[6수02-01]',
      '합동과 대칭의 뜻을 알고 도형 그리기',
    ].join('\n');

    const entries = extractPlanStandardEntries(planContext);
    const res = matchHeaderToStandards('분수의 덧셈과 뺄셈', entries);
    expect(res.source).toBe('plan');
    expect(res.standard).toContain('[6수01-05]');
  });

  it('enriches direct code matches from curriculum and plan inside extractEvalItems', async () => {
    const curriculum56 = await loadCurriculumForGrade(5);
    const planContext =
      '수학 | 수와 연산 | [6수01-05] | 분수의 덧셈과 뺄셈 원리 설명하기\n수학 | 도형 | [6수02-01] | 합동과 대칭 도형 찾기';

    const tables: TableMatrix[] = [
      [
        ['번호', '수와 연산', '도형'],
        ['번호', '분수의 덧셈과 뺄셈', '합동과 대칭'],
        ['1', '상', '중'],
        ['2', '중', '상'],
        ['3', '하', '중'],
      ],
    ];

    const analysis = analyzeEvalTables(tables, curriculum56, def3, planContext);
    expect(analysis.planStandardCount).toBe(2);
    expect(analysis.standards.some((s) => s.includes('6수01-05'))).toBe(true);
    expect(analysis.standards.some((s) => s.includes('6수02-01'))).toBe(true);

    const items = extractEvalItems(tables, def3, curriculum56, planContext);
    expect(items).toHaveLength(2);
    expect(items[0].standardSource).toBe('plan');
    expect(items[0].standard).toContain('[6수01-05]');
    expect(items[1].standardSource).toBe('plan');
    expect(items[1].standard).toContain('[6수02-01]');
  });

  it('does not falsely match unrelated headers', () => {
    const entries = extractPlanStandardEntries(
      '수학 | [6수01-05] | 분수의 덧셈과 뺄셈 계산하기',
    );
    const res = matchHeaderToStandards('비고란', entries);
    expect(res.source).toBe('none');
    expect(res.standard).toBe('');
  });
});
