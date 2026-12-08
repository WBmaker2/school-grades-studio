import type { AuditIssue, SummarySheetRecord } from '../types/audit';
import { runCrossRecordAudit } from './summaryAudit/crossRecordRules';
import { buildSingleAuditContext, runSingleRecordAudit } from './summaryAudit/singleRecordRules';
import {
  CROSS_RULE_CODES,
  type LocalAuditOptions,
  type SingleRecordAuditContext,
} from './summaryAudit/types';

export type { LocalAuditOptions, SingleRecordAuditContext };
export { buildSingleAuditContext, CROSS_RULE_CODES, runCrossRecordAudit, runSingleRecordAudit };

/**
 * 1단계 로컬 즉시 정밀 검사 엔진 (API 불필요 · 100% 결정적 탐지)
 * 개별 레코드 규칙과 학급 교차 규칙을 결합해 전체 이슈를 반환합니다.
 */
export function runLocalSummaryAudit(
  records: SummarySheetRecord[],
  options: LocalAuditOptions = {},
): AuditIssue[] {
  const ctx = buildSingleAuditContext(options);
  const singleIssues: AuditIssue[] = [];
  for (const record of records) {
    singleIssues.push(...runSingleRecordAudit(record, ctx));
  }
  const crossIssues = runCrossRecordAudit(records, options);
  return [...singleIssues, ...crossIssues];
}
