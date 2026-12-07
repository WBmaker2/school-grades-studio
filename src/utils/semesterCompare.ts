import type { AuditIssue, SummarySheetRecord } from '../types/audit';
import { computeTextSimilarity } from './neis';
import { normalizeCell } from './text';

function normalizeAreaForMatch(areaLabel: string): string {
  // '국어 - 세부능력 및 특기사항' -> '국어', '창의적 체험활동상황 - 자율활동' -> '자율활동'
  const parts = areaLabel
    .split(/[-–/|>]/)
    .map((p) => normalizeCell(p))
    .filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0];
    const last = parts[parts.length - 1];
    if (last.includes('세부능력') || last.includes('특기사항') || last.includes('내용')) {
      return first;
    }
    return last;
  }
  return normalizeCell(areaLabel);
}

export interface SemesterCompareResult {
  issues: AuditIssue[];
  baselineTextByRecordId: Record<string, string>;
  matchedCount: number;
  copyPasteCount: number;
}

/**
 * 1학기(기준) 종합일람표와 2학기(현재 검수 대상) 종합일람표를 학생 번호 + 영역 기준으로 비교
 */
export function compareSemesterSheets(
  baselineRecords: SummarySheetRecord[],
  currentRecords: SummarySheetRecord[],
): SemesterCompareResult {
  const baselineMap = new Map<string, SummarySheetRecord>();
  for (const base of baselineRecords) {
    if (!base.currentText.trim() || base.isTransfer) continue;
    const key = `${base.studentNo}::${normalizeAreaForMatch(base.areaLabel)}`;
    if (!baselineMap.has(key)) {
      baselineMap.set(key, base);
    }
  }

  const issues: AuditIssue[] = [];
  const baselineTextByRecordId: Record<string, string> = {};
  let matchedCount = 0;
  let copyPasteCount = 0;
  let seq = 0;

  for (const cur of currentRecords) {
    if (cur.isTransfer) continue;
    const key = `${cur.studentNo}::${normalizeAreaForMatch(cur.areaLabel)}`;
    const base = baselineMap.get(key);
    if (!base) continue;

    matchedCount++;
    baselineTextByRecordId[cur.id] = base.currentText;

    const curTrim = cur.currentText.trim();
    if (!curTrim) {
      seq++;
      issues.push({
        id: `${cur.id}__SEMESTER_MISSING_ENTRY__${seq}`,
        recordId: cur.id,
        source: 'local',
        category: 'consistency',
        ruleCode: 'SEMESTER_MISSING_ENTRY',
        severity: 'info',
        title: '1학기 대비 누락 영역',
        message: `1학기 '${base.areaLabel}'에는 기록이 있으나 현재 일람표에는 비어 있습니다.`,
        autoFixable: false,
        status: 'open',
      });
      continue;
    }

    if (curTrim.length >= 20 && base.currentText.trim().length >= 20) {
      const sim = computeTextSimilarity(base.currentText, cur.currentText);
      if (sim >= 0.85) {
        copyPasteCount++;
        seq++;
        const pct = Math.round(sim * 100);
        issues.push({
          id: `${cur.id}__SEMESTER_COPY_PASTE__${seq}`,
          recordId: cur.id,
          source: 'local',
          category: 'consistency',
          ruleCode: 'SEMESTER_COPY_PASTE',
          severity: 'error',
          title: `1학기 문장 그대로 복붙 의심 (${pct}% 일치)`,
          message: `1학기 '${base.areaLabel}' 기록과 현재 기록이 ${pct}% 일치합니다. 2학기 성장과 새로운 활동 내용이 반영되도록 수정하세요.`,
          autoFixable: false,
          status: 'open',
        });
      }
    }
  }

  return {
    issues,
    baselineTextByRecordId,
    matchedCount,
    copyPasteCount,
  };
}
