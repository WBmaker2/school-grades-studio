import { describe, expect, it } from 'vitest';
import {
  detectSubjectsInPlanLines,
  extractSubjectPlanSection,
  MAX_PLAN_CONTEXT_CHARS,
  type PlanLine,
} from '../utils/performancePlanParser';

describe('performancePlanParser', () => {
  it('extracts only the requested subject rows from a multi-subject table with merged cells', () => {
    const lines: PlanLine[] = [
      { kind: 'row', text: '', cells: ['교과', '영역', '성취기준', '평가 요소'] },
      { kind: 'row', text: '', cells: ['국어', '듣기·말하기', '[6국01-03]', '근거를 들어 토의하기'] },
      { kind: 'row', text: '', cells: ['', '쓰기', '[6국03-04]', '주장하는 글 쓰기'] },
      { kind: 'row', text: '', cells: ['수학', '수와 연산', '[6수01-05]', '분수의 덧셈과 뺄셈'] },
      { kind: 'row', text: '', cells: ['', '도형', '[6수02-01]', '합동과 대칭 이해'] },
      { kind: 'row', text: '', cells: ['과학', '운동과 에너지', '[6과01-02]', '빛의 굴절 관찰'] },
    ];

    expect(detectSubjectsInPlanLines(lines)).toEqual(['국어', '수학', '과학']);

    const math = extractSubjectPlanSection(lines, '수학');
    expect(math.method).toBe('table');
    expect(math.matchedLineCount).toBe(2);
    expect(math.extractedText).toContain('분수의 덧셈과 뺄셈');
    expect(math.extractedText).toContain('합동과 대칭 이해');
    expect(math.extractedText).not.toContain('토의하기');
    expect(math.extractedText).not.toContain('빛의 굴절');
  });

  it('extracts only the requested subject section from heading-based document lines', () => {
    const lines: PlanLine[] = [
      { kind: 'text', text: '1. 국어과 평가 계획' },
      { kind: 'text', text: '시사 문제에 대해 타당한 근거를 들어 토론한다.' },
      { kind: 'text', text: '[사회]' },
      { kind: 'text', text: '우리나라 경제 성장의 특징을 탐구하여 보고서를 작성한다.' },
      { kind: 'text', text: '■ 과학 평가 계획' },
      { kind: 'text', text: '간이 전동기를 제작하여 원리를 설명한다.' },
    ];

    expect(detectSubjectsInPlanLines(lines)).toEqual(['국어', '사회', '과학']);

    const social = extractSubjectPlanSection(lines, '사회');
    expect(social.method).toBe('section');
    expect(social.extractedText).toContain('경제 성장');
    expect(social.extractedText).not.toContain('토론한다');
    expect(social.extractedText).not.toContain('전동기');
  });

  it('falls back to achievement standard code matching when headers/columns are absent', () => {
    const lines: PlanLine[] = [
      { kind: 'text', text: '[6국01-03] 상대의 의견을 존중하며 토의하기' },
      { kind: 'text', text: '[6수01-08] 소수의 나눗셈 원리를 이해하고 문제 해결하기' },
    ];

    const math = extractSubjectPlanSection(lines, '수학');
    expect(math.method).toBe('code');
    expect(math.matchedLineCount).toBe(1);
    expect(math.extractedText).toContain('소수의 나눗셈');
    expect(math.extractedText).not.toContain('토의하기');
  });

  it('supports 통합교과 matching 바른생활/슬기로운생활/즐거운생활', () => {
    const lines: PlanLine[] = [
      { kind: 'row', text: '', cells: ['교과', '평가 내용'] },
      { kind: 'row', text: '', cells: ['바른생활', '규칙을 지키며 생활하기'] },
      { kind: 'row', text: '', cells: ['즐거운생활', '리듬에 맞춰 표현하기'] },
      { kind: 'row', text: '', cells: ['국어', '낱말을 바르게 읽기'] },
    ];

    const integrated = extractSubjectPlanSection(lines, '통합교과');
    expect(integrated.matchedLineCount).toBe(2);
    expect(integrated.extractedText).toContain('규칙을 지키며');
    expect(integrated.extractedText).toContain('리듬에 맞춰');
    expect(integrated.extractedText).not.toContain('낱말을 바르게');
  });

  it('returns none cleanly when target subject is not present', () => {
    const lines: PlanLine[] = [
      { kind: 'text', text: '1. 국어과 평가 계획' },
      { kind: 'text', text: '시를 읽고 느낌을 나누기' },
    ];
    const music = extractSubjectPlanSection(lines, '음악');
    expect(music.method).toBe('none');
    expect(music.matchedLineCount).toBe(0);
    expect(music.extractedText).toBe('');
  });

  it('combines overview table and detailed per-subject section headings without losing teaching-learning content', () => {
    const lines: PlanLine[] = [
      { kind: 'row', text: '', cells: ['교과', '평가영역', '반영비율'] },
      { kind: 'row', text: '', cells: ['영어', '이해·표현', '100%'] },
      { kind: 'row', text: '', cells: ['수학', '수와 연산', '100%'] },
      { kind: 'text', text: '2026학년도 3학년 1학기 영어과 교수학습 및 평가 운영 계획' },
      { kind: 'row', text: '', cells: ['단원명', '성취기준', '교수학습 내용', '평가요소'] },
      {
        kind: 'row',
        text: '',
        cells: [
          '3. 할 수 있는 것 묻고 답하기',
          '[4영01-05]',
          '동작 카드와 짝 대화를 통해 할 수 있는 일을 묻고 답하며 문장의 의미를 익힘.',
          '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
        ],
      },
      { kind: 'text', text: '2026학년도 3학년 1학기 수학과 교수학습 및 평가 운영 계획' },
      { kind: 'row', text: '', cells: ['1. 덧셈과 뺄셈', '[4수01-01]', '세 자리 수 덧셈', '덧셈하기'] },
    ];

    const eng = extractSubjectPlanSection(lines, '영어');
    expect(eng.extractedText).toContain('3. 할 수 있는 것 묻고 답하기');
    expect(eng.extractedText).toContain('동작 카드와 짝 대화를 통해');
    expect(eng.extractedText).not.toContain('세 자리 수 덧셈');
  });

  it('truncates overly long subject sections safely', () => {
    const lines: PlanLine[] = [
      { kind: 'text', text: '1. 수학 평가 계획' },
      ...Array.from({ length: 180 }, (_, i) => ({
        kind: 'text' as const,
        text: `수행과제 ${i + 1}: 분수와 소수의 크기를 비교하고 실생활 문제를 풀이하는 활동입니다.`,
      })),
    ];
    const math = extractSubjectPlanSection(lines, '수학');
    expect(math.truncated).toBe(true);
    expect(math.extractedText.length).toBeLessThanOrEqual(MAX_PLAN_CONTEXT_CHARS + 20);
    expect(math.extractedText).toContain('이후 내용 생략');
  });
});
