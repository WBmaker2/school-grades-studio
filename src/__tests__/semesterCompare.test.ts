import { describe, expect, it } from 'vitest';
import type { SummarySheetRecord } from '../types/audit';
import {
  buildTeacherPresetPack,
  decodePresetCode,
  encodePresetCode,
} from '../utils/presetShare';
import { compareSemesterSheets } from '../utils/semesterCompare';
import { runLocalSummaryAudit } from '../utils/summaryLocalRules';

function makeRec(
  id: string,
  studentNo: number,
  areaLabel: string,
  text: string,
): SummarySheetRecord {
  return {
    id,
    studentNo,
    section: 'subject',
    areaLabel,
    byteLimit: 1500,
    originalText: text,
    currentText: text,
    aiAudited: false,
  };
}

describe('Phase 3: 1학기↔2학기 비교 · 동학년 표기 통일 · 자동 표기 흔들림 · 프리셋 공유', () => {
  it('1학기 문장을 2학기에 그대로 복붙한 항목과 누락 항목을 정확히 탐지한다', () => {
    const sem1 = [
      makeRec('b1', 1, '국어 - 세부능력 및 특기사항', '글의 중심 내용을 정확히 파악하고 발표함.'),
      makeRec('b2', 2, '국어 - 세부능력 및 특기사항', '독서 습관이 잘 형성되어 감상문을 충실히 작성함.'),
    ];
    const sem2 = [
      makeRec('c1', 1, '국어', '글의 중심 내용을 정확히 파악하고 발표함.'),
      makeRec('c2', 2, '국어', ''),
    ];

    const res = compareSemesterSheets(sem1, sem2);
    expect(res.matchedCount).toBe(2);
    expect(res.copyPasteCount).toBe(1);
    expect(res.issues.some((i) => i.recordId === 'c1' && i.ruleCode === 'SEMESTER_COPY_PASTE')).toBe(
      true,
    );
    expect(
      res.issues.some((i) => i.recordId === 'c2' && i.ruleCode === 'SEMESTER_MISSING_ENTRY'),
    ).toBe(true);
    expect(res.baselineTextByRecordId.c1).toContain('중심 내용');
  });

  it('동학년 표기 통일 규칙과 학급 내 자동 표기 흔들림(띄어쓰기 혼용)을 탐지하고 치환 제안을 제공한다', () => {
    const records = [
      makeRec('r1', 1, '자율활동', '가을 소풍에 참여해 안전 규칙을 지키며 현장체험학습을 마침.'),
      makeRec('r2', 2, '자율활동', '가을 현장체험학습에서 모둠 친구들과 협력하여 현장체험학습 보고서를 작성함.'),
      makeRec('r3', 3, '자율활동', '현장 체험 학습 활동에서 규칙을 준수하며 성실히 참여함.'),
    ];

    const issues = runLocalSummaryAudit(records, {
      auditConsistencyRules: [
        {
          id: 'ac1',
          preferredTerm: '가을 현장체험학습',
          variantTerms: ['가을 소풍'],
          tip: '공식 명칭으로 통일하세요.',
        },
      ],
    });

    const termIssue = issues.find((i) => i.recordId === 'r1' && i.ruleCode === 'TERM_INCONSISTENCY');
    expect(termIssue).toBeDefined();
    expect(termIssue?.suggestion).toBe('가을 현장체험학습');

    const driftIssue = issues.find((i) => i.recordId === 'r3' && i.ruleCode === 'AUTO_TERM_DRIFT');
    expect(driftIssue).toBeDefined();
    expect(driftIssue?.suggestion).toBe('현장체험학습');
  });

  it('동학년 프리셋 공유 코드에 auditConsistencyRules가 안전하게 인코딩·디코딩된다', async () => {
    const pack = buildTeacherPresetPack({
      title: '5학년 동학년 검수 프리셋',
      gradeLevel: 5,
      includeSubjectTemplates: false,
      includeWritingStyle: false,
      includeCreativeEvents: false,
      includeCustomRules: false,
      includeAuditConsistencyRules: true,
      includeCustomStandards: false,
      subjectItems: [],
      writingStyle: { tone: 'balanced', length: 'standard', exampleText: '' },
      levelMode: '3',
      levelNames: {},
      creativeEvents: [],
      customRules: [],
      auditConsistencyRules: [
        {
          id: 'ac_share_1',
          preferredTerm: '학급자치회',
          variantTerms: ['학급 자치회', '어린이회'],
          tip: '공식 기구명 통일',
        },
      ],
      customStandards: [],
    });

    const code = await encodePresetCode(pack);
    const decoded = await decodePresetCode(code);
    expect(decoded.auditConsistencyRules).toHaveLength(1);
    expect(decoded.auditConsistencyRules?.[0].preferredTerm).toBe('학급자치회');
    expect(decoded.auditConsistencyRules?.[0].variantTerms).toEqual(['학급 자치회', '어린이회']);
  });
});
