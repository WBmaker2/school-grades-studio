import { describe, expect, it } from 'vitest';
import { buildLevelDef, createDefaultLevelNames } from '../utils/evalLevels';
import { detectRatingCandidates } from '../utils/evalLevelDetect';
import { sanitizePersonalInfoFromTables, type TableMatrix } from '../utils/fileParser';
import { parseNeisSubjectBlockTables } from '../utils/neisSubjectParser';

/**
 * 실제 NEIS [교과평가(교과별)] 엑셀의 병합·반복 헤더 구조를 모사한 가상 샘플 데이터
 * (학생 성명·학교명은 모두 가상 데이터)
 */
function buildSyntheticNeisBlockTables(): TableMatrix[] {
  const makeStudentBlock = (
    no: number,
    fakeName: string,
    levels: [string, string, string, string],
  ): TableMatrix => [
    ['', '', '', '', '', '', '', '', '', '', '', '', '', '2026.12.24.'],
    ['', '2026학년도 3학년 1반 교과평가(교과별)', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['', '반/번호', '성명', '영역', '성취기준', '성취기준', '성취기준', '성취기준', '평가요소', '평가요소', '단계', '단계', '평가결과', '평가결과'],
    [
      '',
      `${no} `,
      fakeName,
      '이해',
      '[4영01-05] 쉽고 간단한 단어, 어구, 문장의 의미를 이해한다.',
      '[4영01-05] 쉽고 간단한 단어, 어구, 문장의 의미를 이해한다.',
      '[4영01-05] 쉽고 간단한 단어, 어구, 문장의 의미를 이해한다.',
      '[4영01-05] 쉽고 간단한 단어, 어구, 문장의 의미를 이해한다.',
      '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
      '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
      levels[0],
      levels[0],
      '대체로 이해할 수 있다.',
      '대체로 이해할 수 있다.',
    ],
    [
      '',
      '',
      '',
      '',
      '[4영01-05] 쉽고 간단한 단어, 어구, 문장의 의미를 이해한다.\n[4영01-06] 자기 주변 주제에 관한 담화의 주요 정보를 파악한다.\n[4영01-07] 적절한 전략을 활용하여 담화나 문장을 듣거나 읽는다.',
      '',
      '',
      '',
      '감정이나 상태를 나타내는 문장을 읽고 의미 이해하기',
      '',
      levels[1],
      levels[1],
      '정확하게 이해할 수 있다.',
      '',
    ],
    [
      '',
      '',
      '',
      '표현',
      '[4영02-04] 실물, 그림, 동작 등을 보고 쉽고 간단한 문장으로 말하거나 단어나 어구를 쓴다.\n[4영02-08] 자기 주변 주제에 관한 담화의 주요 정보를 묻거나 답한다.',
      '',
      '',
      '',
      '가지고 있는지 묻고 답하는 말하기',
      '',
      levels[2],
      levels[2],
      '명확하게 말할 수 있다.',
      '',
    ],
    [
      '',
      '',
      '',
      '',
      '[4영02-04] 실물, 그림, 동작 등을 보고 쉽고 간단한 문장으로 말하거나 단어나 어구를 쓴다.\n[4영01-05] 쉽고 간단한 단어, 어구, 문장의 의미를 이해한다.',
      '',
      '',
      '',
      '색깔과 관련된 낱말의 의미를 알고 쓰기',
      '',
      levels[3],
      levels[3],
      '정확하게 쓸 수 있다.',
      '',
    ],
    ['', '', '', '', '', `${no}`, '/', '5', '', '', '', '행복초등학교', '', ''],
  ];

  return [
    [
      ...makeStudentBlock(1, '학생가', ['○', '◎', '◎', '◎']),
      ...makeStudentBlock(2, '학생나', ['◎', '◎', '◎', '◎']),
      ...makeStudentBlock(3, '학생다', ['△', '△', '△', '△']),
      ...makeStudentBlock(4, '학생라', ['◎', '◎', '◎', '◎']),
      ...makeStudentBlock(6, '학생마', ['◎', '◎', '◎', '◎']),
    ],
  ];
}

describe('NEIS 교과평가(교과별) vertical student-block parser', () => {
  const def3 = buildLevelDef('3', createDefaultLevelNames()); // 상/중/하
  const def4 = buildLevelDef('4', createDefaultLevelNames()); // 매우잘함/잘함/보통/노력요함

  it('extracts all 4 evaluation elements, strips PII, maps ◎/○/△ to 상/중/하, and detects missing student number', () => {
    const raw = buildSyntheticNeisBlockTables();
    const { sanitizedTables, strippedItems } = sanitizePersonalInfoFromTables(raw);
    expect(strippedItems).toEqual(expect.arrayContaining(['학생 이름 열', '학교명']));

    const res = parseNeisSubjectBlockTables(sanitizedTables, undefined, def3);
    expect(res).not.toBeNull();
    expect(res?.items).toHaveLength(4);
    expect(res?.missingNumbers).toEqual([5]);
    expect(res?.levelMappingNotice).toContain('◎→상');
    expect(res?.levelMappingNotice).toContain('○→중');
    expect(res?.levelMappingNotice).toContain('△→하');

    // 1번 요소: 1=중, 2=상, 3=하, 4=상, 6=상
    expect(res?.items[0].label).toBe('[이해] 할 수 있는 것을 묻는 문장을 읽고 의미 이해하기');
    expect(res?.items[0].standard).toContain('[4영01-05]');
    expect(res?.items[0].counts).toEqual({ 상: 3, 중: 1, 하: 1 });
    expect(res?.items[0].positions).toEqual({ 상: '2, 4, 6', 중: '1', 하: '3' });

    // 2번 요소: 멀티라인 성취기준 3개 모두 보존
    expect(res?.items[1].standard).toContain('[4영01-05]');
    expect(res?.items[1].standard).toContain('[4영01-06]');
    expect(res?.items[1].standard).toContain('[4영01-07]');
    expect(res?.items[1].counts).toEqual({ 상: 4, 중: 0, 하: 1 });

    // 3·4번 요소: 표현 영역 병합 carry-forward
    expect(res?.items[2].label).toBe('[표현] 가지고 있는지 묻고 답하는 말하기');
    expect(res?.items[3].label).toBe('[표현] 색깔과 관련된 낱말의 의미를 알고 쓰기');
  });

  it('extracts exactly 3 evaluation elements when a NEIS file has 3 items', () => {
    const table: TableMatrix = [
      ['반/번호', '성명', '영역', '성취기준', '평가요소', '단계', '평가결과'],
      ['1', '학생가', '듣기', '[6국01-01] 이야기를 듣고 이해한다.', '요소 하나', '◎', '잘함'],
      ['', '', '말하기', '[6국01-02] 근거를 들어 말한다.', '요소 둘', '○', '보통'],
      ['', '', '쓰기', '[6국03-01] 글을 쓴다.', '요소 셋', '△', '노력'],
      ['반/번호', '성명', '영역', '성취기준', '평가요소', '단계', '평가결과'],
      ['2', '학생나', '듣기', '[6국01-01] 이야기를 듣고 이해한다.', '요소 하나', '○', '보통'],
      ['', '', '말하기', '[6국01-02] 근거를 들어 말한다.', '요소 둘', '◎', '잘함'],
      ['', '', '쓰기', '[6국03-01] 글을 쓴다.', '요소 셋', '◎', '잘함'],
    ];
    const { sanitizedTables } = sanitizePersonalInfoFromTables([table]);
    const res = parseNeisSubjectBlockTables(sanitizedTables, undefined, def3);
    expect(res?.items).toHaveLength(3);
    expect(res?.items.map((it) => it.topic)).toEqual(['요소 하나', '요소 둘', '요소 셋']);
  });

  it('suggests 3-level ◎/○/△ cleanly when app is set to 4-level mode', () => {
    const raw = buildSyntheticNeisBlockTables();
    const { sanitizedTables } = sanitizePersonalInfoFromTables(raw);
    expect(parseNeisSubjectBlockTables(sanitizedTables, undefined, def4)).toBeNull();

    const suggestion = detectRatingCandidates(sanitizedTables, def4);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.mode).toBe('3');
    expect(suggestion?.labels).toEqual(['◎', '○', '△']);
  });
});
