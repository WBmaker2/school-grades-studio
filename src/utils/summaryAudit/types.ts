import type { PeerNameLeakFinding, SummarySheetRecord } from '../../types/audit';
import type { GradeCurriculumMap, GradeLevel } from '../../types/domain';
import type { AuditConsistencyRule, CustomNeisRule, NeisWarningRule } from '../../types/neis';

export interface LocalAuditOptions {
  gradeLevel?: GradeLevel | null;
  customRules?: CustomNeisRule[];
  auditConsistencyRules?: AuditConsistencyRule[];
  schoolYear?: number;
  curriculum?: GradeCurriculumMap;
  oneShotNameLeaks?: PeerNameLeakFinding[];
  baselineRecords?: SummarySheetRecord[];
}

export interface SingleRecordAuditContext {
  mergedNeisRules: NeisWarningRule[];
  consistencyRules: AuditConsistencyRule[];
  currentSchoolYear: number;
  targetGrade: GradeLevel | null;
  subjectKeywordIndex: Record<string, string[]>;
  oneShotLeaksByRecord: Map<string, PeerNameLeakFinding[]>;
}

export const CROSS_RULE_CODES = new Set<string>([
  'CREATIVE_BEHAVIOR_OVERLAP',
  'SAME_STUDENT_CROSS_AREA_DUP',
  'STUDENT_TRAIT_CONTRADICTION_HINT',
  'CROSS_STUDENT_DUPLICATE',
  'AUTO_TERM_DRIFT',
  'SEMESTER_COPY_PASTE',
]);
