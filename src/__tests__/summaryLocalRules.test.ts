import { describe, expect, it } from 'vitest';
import type { SummarySheetRecord } from '../types/audit';
import { runLocalSummaryAudit } from '../utils/summaryLocalRules';

function makeRecord(overrides: Partial<SummarySheetRecord>): SummarySheetRecord {
  const text = overrides.currentText ?? overrides.originalText ?? '';
  return {
    id: overrides.id ?? 'rec_1',
    studentNo: overrides.studentNo ?? 1,
    section: overrides.section ?? 'subject',
    areaLabel: overrides.areaLabel ?? '국어',
    byteLimit: overrides.byteLimit ?? 1500,
    originalText: overrides.originalText ?? text,
    currentText: text,
    aiAudited: false,
    isTransfer: overrides.isTransfer ?? false,
  };
}

describe('1단계 로컬 정밀 검사 엔진 (summaryLocalRules)', () => {
  it('2칸 띄어쓰기, 문장부호 앞 공백, 마침표/쉼표 뒤 공백 누락, 앞뒤 공백, 제어문자를 정확히 탐지한다', () => {
    const rec = makeRecord({
      currentText:
        ' 글의  내용을 파악함 .다음 문장에서,핵심을 정리하고\u200B 마무리함 ',
    });
    const issues = runLocalSummaryAudit([rec]);
    const codes = issues.map((i) => i.ruleCode);

    expect(codes).toContain('EDGE_SPACE');
    expect(codes).toContain('DOUBLE_SPACE');
    expect(codes).toContain('SPACE_BEFORE_PUNCT');
    expect(codes).toContain('MISSING_SPACE_AFTER_PERIOD');
    expect(codes).toContain('MISSING_SPACE_AFTER_COMMA');
    expect(codes).toContain('INVISIBLE_CHAR');
    expect(codes).toContain('MISSING_END_PERIOD');
  });

  it('소수점(3.14), 날짜(2026.03.01.), 천단위 숫자(1,000)는 띄어쓰기 오류로 오탐하지 않는다', () => {
    const rec = makeRecord({
      areaLabel: '수학',
      currentText:
        '원주율 3.14와 큰 수 1,000 단위의 개념을 정확히 이해하고 2026.03.01. 활동 기록을 스스로 정리함.',
    });
    const issues = runLocalSummaryAudit([rec], { schoolYear: 2026 });
    const spacingCodes = issues
      .filter((i) => i.category === 'spacing' || i.category === 'format')
      .map((i) => i.ruleCode);
    expect(spacingCodes).toEqual([]);
  });

  it('NEIS 금지어, 커스텀 금지어, 명사형 종결어미 혼용, 바이트 초과, 본문 PII를 탐지한다', () => {
    const longText = '성실하게 학습 활동에 참여하며 자신의 생각을 발표함. '.repeat(40);
    const rec1 = makeRecord({
      id: 'r1',
      areaLabel: '행동특성 및 종합의견',
      currentText:
        '김민준 학생은 어학원에서 배운 내용을 발표합니다. 평소 금지단어를 자주 사용함.',
    });
    const rec2 = makeRecord({
      id: 'r2',
      studentNo: 2,
      areaLabel: '국어',
      byteLimit: 1500,
      currentText: longText,
    });

    const issues = runLocalSummaryAudit([rec1, rec2], {
      customRules: [{ id: 'c1', keyword: '금지단어', level: 'error', tip: '사용 금지' }],
    });

    expect(issues.some((i) => i.recordId === 'r1' && i.ruleCode.startsWith('NEIS_'))).toBe(true);
    expect(issues.some((i) => i.recordId === 'r1' && i.ruleCode === 'NON_NOMINAL_ENDING')).toBe(true);
    expect(issues.some((i) => i.recordId === 'r1' && i.ruleCode === 'PII_IN_BODY')).toBe(true);
    expect(issues.some((i) => i.recordId === 'r2' && i.ruleCode === 'BYTE_OVERFLOW')).toBe(true);
  });

  it('과목 내용 불일치, 전년도 날짜 잔존, 타 학년 표기, 오탈자를 탐지한다', () => {
    const mathMismatch = makeRecord({
      id: 'm1',
      areaLabel: '수학',
      currentText:
        '리코더로 제재곡의 가락을 정확하게 연주하고 4학년 때보다 역활을 잘 수행함. (2024.03.01.~2024.08.31.)',
    });

    const issues = runLocalSummaryAudit([mathMismatch], { gradeLevel: 5, schoolYear: 2026 });
    const codes = issues.map((i) => i.ruleCode);
    expect(codes).toContain('SUBJECT_KEYWORD_MISMATCH');
    expect(codes).toContain('WRONG_GRADE_MENTION');
    expect(codes).toContain('WRONG_SCHOOL_YEAR');
    expect(codes).toContain('COMMON_TYPO');
  });

  it('공란(전출생 제외), 셀 내 중복, 동일 학생 과목 간 복붙, 타 학생 복붙을 탐지한다', () => {
    const dupSentence = '자신의 생각을 근거를 들어 조리 있게 발표하고 모둠 토의에 적극 참여함.';
    const records: SummarySheetRecord[] = [
      makeRecord({ id: 's1_kor', studentNo: 1, areaLabel: '국어', currentText: `${dupSentence} ${dupSentence}` }),
      makeRecord({ id: 's1_soc', studentNo: 1, areaLabel: '사회', currentText: dupSentence }),
      makeRecord({ id: 's2_soc', studentNo: 2, areaLabel: '사회', currentText: dupSentence }),
      makeRecord({ id: 's3_kor', studentNo: 3, areaLabel: '국어', currentText: '' }),
      makeRecord({ id: 's4_kor', studentNo: 4, areaLabel: '국어', currentText: '', isTransfer: true }),
    ];

    const issues = runLocalSummaryAudit(records);
    expect(issues.some((i) => i.recordId === 's1_kor' && i.ruleCode === 'IN_CELL_DUPLICATE')).toBe(true);
    expect(issues.some((i) => i.recordId === 's1_soc' && i.ruleCode === 'SAME_STUDENT_CROSS_AREA_DUP')).toBe(true);
    expect(issues.some((i) => i.recordId === 's2_soc' && i.ruleCode === 'CROSS_STUDENT_DUPLICATE')).toBe(true);
    expect(issues.some((i) => i.recordId === 's3_kor' && i.ruleCode === 'EMPTY_ENTRY')).toBe(true);
    expect(issues.some((i) => i.recordId === 's4_kor' && i.ruleCode === 'EMPTY_ENTRY')).toBe(false);
  });
});
