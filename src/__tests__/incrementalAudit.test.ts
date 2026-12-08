// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuditStore } from '../stores/useAuditStore';
import type { ParsedSummarySheet, SummarySheetRecord } from '../types/audit';
import {
  buildSingleAuditContext,
  runCrossRecordAudit,
  runLocalSummaryAudit,
  runSingleRecordAudit,
} from '../utils/summaryLocalRules';

function makeRec(overrides: Partial<SummarySheetRecord>): SummarySheetRecord {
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
  };
}

describe('Incremental local audit engine & debounced cross-record sync', () => {
  afterEach(() => {
    vi.useRealTimers();
    useAuditStore.getState().clearSession();
  });

  it('produces the exact same rule codes from single + cross split as full runLocalSummaryAudit', () => {
    const shared =
      '글의 중심 내용을  정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함.';
    const records: SummarySheetRecord[] = [
      makeRec({ id: 'r1', studentNo: 1, areaLabel: '국어', currentText: shared }),
      makeRec({ id: 'r2', studentNo: 2, areaLabel: '국어', currentText: shared }),
    ];

    const full = runLocalSummaryAudit(records, { gradeLevel: 5 });
    const ctx = buildSingleAuditContext({ gradeLevel: 5 });
    const split = [
      ...records.flatMap((r) => runSingleRecordAudit(r, ctx)),
      ...runCrossRecordAudit(records, { gradeLevel: 5 }),
    ];

    const sortSig = (list: typeof full) =>
      list.map((i) => `${i.recordId}:${i.ruleCode}:${i.start ?? -1}`).sort();

    expect(sortSig(split)).toEqual(sortSig(full));
  });

  it('updates single-record issues synchronously and refreshes cross-record duplicates after 350ms debounce', () => {
    vi.useFakeTimers();
    const identical =
      '글의 중심 내용을  정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함.';
    const records: SummarySheetRecord[] = [
      makeRec({ id: 'r1', studentNo: 1, areaLabel: '국어', currentText: identical }),
      makeRec({ id: 'r2', studentNo: 2, areaLabel: '국어', currentText: identical }),
    ];
    const sheet: ParsedSummarySheet = {
      fileName: 'test.xlsx',
      format: 'xlsx',
      detectedLayout: 'wide-matrix',
      records,
      areas: ['국어'],
      studentCount: 2,
      strippedPiiSummary: [],
      sanitizedRawTables: [],
      parseWarnings: [],
    };

    useAuditStore.getState().loadParsedSheet(sheet, { gradeLevel: 5 });
    expect(
      useAuditStore
        .getState()
        .issues.some((i) => i.recordId === 'r1' && i.ruleCode === 'DOUBLE_SPACE'),
    ).toBe(true);
    expect(
      useAuditStore
        .getState()
        .issues.some((i) => i.recordId === 'r1' && i.ruleCode === 'CROSS_STUDENT_DUPLICATE'),
    ).toBe(true);

    // r1을 완전히 다른 깨끗한 문장으로 수정
    useAuditStore
      .getState()
      .updateRecordText(
        'r1',
        '모둠 토의에서 다양한 자료를 조사하여 친구들의 질문에 차분하게 답하며 협력하는 태도가 돋보임.',
        { gradeLevel: 5 },
      );

    // 1) 개별 레코드 이슈(DOUBLE_SPACE)는 즉시 사라져야 함
    expect(
      useAuditStore
        .getState()
        .issues.some((i) => i.recordId === 'r1' && i.ruleCode === 'DOUBLE_SPACE'),
    ).toBe(false);

    // 2) 교차 중복 이슈는 350ms 디바운스 후 해소됨
    vi.advanceTimersByTime(400);
    expect(
      useAuditStore
        .getState()
        .issues.some((i) => i.ruleCode === 'CROSS_STUDENT_DUPLICATE'),
    ).toBe(false);
  });
});
