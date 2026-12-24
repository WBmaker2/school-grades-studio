import { describe, expect, it } from 'vitest';
import { buildLevelDef, createDefaultLevelNames } from '../utils/evalLevels';
import { sanitizePersonalInfoFromTables, type TableMatrix } from '../utils/fileParser';
import { parseNeisSubjectBlockTables } from '../utils/neisSubjectParser';
import { extractSubjectPlanSection, type PlanLine } from '../utils/performancePlanParser';
import {
  buildEnrichedTopicFromPlan,
  extractPlanTeachingBlocks,
} from '../utils/planTopicEnricher';

describe('planTopicEnricher (단원명 + 교수학습 내용 반영)', () => {
  it('preserves table header row in extractSubjectPlanSection and extracts detailed teaching-learning text', () => {
    const planLines: PlanLine[] = [
      {
        kind: 'row',
        text: '',
        cells: ['교과', '단원명', '성취기준', '교수·학습 내용', '평가 요소'],
      },
      {
        kind: 'row',
        text: '',
        cells: [
          '영어',
          '3. 할 수 있는 것 묻고 답하기',
          '[4영01-05]',
          '동작 카드를 활용하여 친구가 할 수 있는 것을 묻고 답하는 역할 놀이를 진행하며 문장의 의미를 이해함.',
          '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
        ],
      },
      {
        kind: 'row',
        text: '',
        cells: [
          '수학',
          '2. 분수의 덧셈과 뺄셈',
          '[4수01-06]',
          '색종이 띠를 이용해 분모가 같은 분수의 덧셈 원리를 탐구함.',
          '분수의 덧셈 계산하기',
        ],
      },
    ];

    const section = extractSubjectPlanSection(planLines, '영어');
    expect(section.matchedLineCount).toBe(1);
    expect(section.extractedText).toContain('교수·학습 내용');

    const blocks = extractPlanTeachingBlocks(section.extractedText);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].unitName).toBe('3. 할 수 있는 것 묻고 답하기');
    expect(blocks[0].teachingLearning).toContain('역할 놀이를 진행하며');

    const enriched = buildEnrichedTopicFromPlan({
      baseTopic: '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
      standardText: '[4영01-05] 쉽고 간단한 문장의 의미를 이해한다.',
      blocks,
    });
    expect(enriched.enriched).toBe(true);
    expect(enriched.topic).toContain('[단원] 3. 할 수 있는 것 묻고 답하기');
    expect(enriched.topic).toContain('[교수·학습 내용] 동작 카드를 활용하여');
  });

  it('extracts teaching-learning text directly below unit heading in paragraph format', () => {
    const planText = [
      '단원명: 4. 감정과 상태 표현하기',
      '[4영01-06] 담화의 주요 정보를 파악한다.',
      '교수학습 내용',
      '표정 그림 카드를 보며 기분과 상태를 나타내는 대화를 듣고 짝과 역할극으로 연습함.',
      '평가 방법: 관찰·구술',
    ].join('\n');

    const blocks = extractPlanTeachingBlocks(planText);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].unitName).toBe('4. 감정과 상태 표현하기');
    expect(blocks[0].teachingLearning).toContain('표정 그림 카드를 보며');
  });

  it('enriches NEIS vertical student-block topic while keeping card label concise', () => {
    const planContext = [
      '교과 | 단원명 | 성취기준 | 교수학습 내용 | 평가 요소',
      '영어 | 3. 할 수 있는 것 | [4영01-05] | 그림과 동작 카드로 할 수 있는 것을 묻고 답하며 문장의 의미를 익히는 활동 | 할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
    ].join('\n');

    const neisTable: TableMatrix = [
      ['반/번호', '성명', '영역', '성취기준', '평가요소', '단계'],
      [
        '1',
        '학생가',
        '이해',
        '[4영01-05] 쉽고 간단한 문장의 의미를 이해한다.',
        '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
        '◎',
      ],
      ['2', '학생나', '이해', '[4영01-05]', '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기', '○'],
    ];

    const { sanitizedTables } = sanitizePersonalInfoFromTables([neisTable]);
    const def3 = buildLevelDef('3', createDefaultLevelNames());
    const parsed = parseNeisSubjectBlockTables(sanitizedTables, undefined, def3, planContext);
    expect(parsed).not.toBeNull();
    expect(parsed?.items[0].label).toBe('[이해] 할 수 있는 것을 묻는 문장을 읽고 의미 이해하기');
    expect(parsed?.items[0].topicEnrichedFromPlan).toBe(true);
    expect(parsed?.items[0].topic).toContain('[단원] 3. 할 수 있는 것');
    expect(parsed?.items[0].topic).toContain('[교수·학습 내용] 그림과 동작 카드로');
  });

  it('handles merged-cell column alignment and unit+teaching stacked in one cell', () => {
    const planText = [
      '교과 | 단원명 | 성취기준 | 평가 요소',
      '국어 | 2. 문단의 짜임 / 중심 문장과 뒷받침 문장을 찾아 문단의 구조를 분석하고 짧은 설명글을 작성함 | [4국02-01] | 문단의 중심 내용 파악하기',
      ' | 3. 자신의 의견을 나타내요 / 근거 자료를 모아 모둠 토의 후 주장하는 글을 완성하고 친구와 돌려 읽음 | [4국03-04] | 근거를 들어 주장하는 글 쓰기',
    ].join('\n');

    const blocks = extractPlanTeachingBlocks(planText);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].unitName).toBe('2. 문단의 짜임');
    expect(blocks[0].teachingLearning).toContain('중심 문장과 뒷받침 문장을 찾아');
    expect(blocks[1].unitName).toBe('3. 자신의 의견을 나타내요');
    expect(blocks[1].teachingLearning).toContain('근거 자료를 모아 모둠 토의');
  });

  it('leaves unrelated topic unchanged when no teaching block matches', () => {
    const blocks = extractPlanTeachingBlocks(
      '교과 | 단원명 | 교수학습 내용\n수학 | 1. 큰 수 | 억과 조의 자리값 이해하기',
    );
    const res = buildEnrichedTopicFromPlan({
      baseTopic: '리코더로 제재곡 연주하기',
      standardText: '[4음01-01]',
      blocks,
    });
    expect(res.enriched).toBe(false);
    expect(res.topic).toBe('리코더로 제재곡 연주하기');
  });
});
