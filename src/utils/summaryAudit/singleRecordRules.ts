import type { AuditIssue, PeerNameLeakFinding, SummarySheetRecord } from '../../types/audit';
import { buildSubjectKeywordIndex } from '../curriculumKeywordIndex';
import { getMergedNeisRules } from '../neis';
import { getCurrentSchoolYear } from '../text';
import { collectContentAndNeisIssues } from './contentNeisRules';
import { collectSpacingAndFormatIssues } from './spacingFormatRules';
import { makeIssueId } from './textHelpers';
import type { LocalAuditOptions, SingleRecordAuditContext } from './types';

export function buildSingleAuditContext(
  options: LocalAuditOptions = {},
): SingleRecordAuditContext {
  const customRules = options.customRules ?? [];
  const consistencyRules = options.auditConsistencyRules ?? [];
  const mergedNeisRules = getMergedNeisRules(customRules);
  const currentSchoolYear = options.schoolYear ?? getCurrentSchoolYear();
  const targetGrade = options.gradeLevel ?? null;
  const subjectKeywordIndex = buildSubjectKeywordIndex(options.curriculum);
  const oneShotLeaksByRecord = new Map<string, PeerNameLeakFinding[]>();

  for (const leak of options.oneShotNameLeaks ?? []) {
    const list = oneShotLeaksByRecord.get(leak.recordId) ?? [];
    list.push(leak);
    oneShotLeaksByRecord.set(leak.recordId, list);
  }

  return {
    mergedNeisRules,
    consistencyRules,
    currentSchoolYear,
    targetGrade,
    subjectKeywordIndex,
    oneShotLeaksByRecord,
  };
}

/**
 * 단일 레코드 단위 1단계 로컬 정밀 검사 (O(1) 레코드 · ~1ms 미만)
 */
export function runSingleRecordAudit(
  record: SummarySheetRecord,
  ctxOrOptions: SingleRecordAuditContext | LocalAuditOptions = {},
): AuditIssue[] {
  const ctx: SingleRecordAuditContext =
    'mergedNeisRules' in ctxOrOptions
      ? ctxOrOptions
      : buildSingleAuditContext(ctxOrOptions);

  let seq = 0;
  const nextId = (recordId: string, ruleCode: string) => makeIssueId(recordId, ruleCode, ++seq);

  const text = record.currentText ?? '';
  const trimmed = text.trim();

  if (!trimmed) {
    if (!record.isTransfer) {
      return [
        {
          id: nextId(record.id, 'EMPTY_ENTRY'),
          recordId: record.id,
          source: 'local',
          category: 'consistency',
          ruleCode: 'EMPTY_ENTRY',
          severity: 'error',
          title: '미입력(공란)',
          message: `${record.studentNo}번 학생의 '${record.areaLabel}' 내용이 비어 있습니다. 누락 여부를 확인하세요.`,
          autoFixable: false,
          status: 'open',
        },
      ];
    }
    return [];
  }

  const spacingIssues = collectSpacingAndFormatIssues(record, text, trimmed, nextId);
  const contentNeisIssues = collectContentAndNeisIssues(record, text, trimmed, ctx, nextId);
  return [...spacingIssues, ...contentNeisIssues];
}
