import type { AuditIssue, SummarySheetRecord } from '../../types/audit';
import { computeTextSimilarity } from '../neis';
import { compareSemesterSheets } from '../semesterCompare';
import { COMMON_COMPOUND_BASES, TRAIT_CONTRADICTION_PAIRS } from './dictionaries';
import type { LocalAuditOptions } from './types';

/**
 * 학급 전체 레코드 간 교차 정합성·중복·표기 흔들림·학기 비교 검사
 */
export function runCrossRecordAudit(
  records: SummarySheetRecord[],
  options: LocalAuditOptions = {},
): AuditIssue[] {
  const issues: AuditIssue[] = [];
  let seq = 0;
  const nextId = (recordId: string, ruleCode: string) => `${recordId}__${ruleCode}__x${++seq}`;

  // 1. 같은 학생의 서로 다른 영역/과목 간 중복·창체↔행발 중복·성향 모순 힌트
  const byStudent = new Map<number, SummarySheetRecord[]>();
  for (const r of records) {
    if (!r.currentText.trim()) continue;
    const list = byStudent.get(r.studentNo) ?? [];
    list.push(r);
    byStudent.set(r.studentNo, list);
  }

  for (const [, studentRecords] of byStudent) {
    for (let i = 0; i < studentRecords.length; i++) {
      for (let j = i + 1; j < studentRecords.length; j++) {
        const a = studentRecords[i];
        const b = studentRecords[j];
        if (a.areaLabel === b.areaLabel) continue;
        if (a.currentText.trim().length < 20 || b.currentText.trim().length < 20) continue;
        const sim = computeTextSimilarity(a.currentText, b.currentText);
        const isCreativeVsBehavior =
          (a.section === 'creative' && b.section === 'behavior') ||
          (a.section === 'behavior' && b.section === 'creative');

        if (isCreativeVsBehavior && sim >= 0.65) {
          const pct = Math.round(sim * 100);
          issues.push({
            id: nextId(b.id, 'CREATIVE_BEHAVIOR_OVERLAP'),
            recordId: b.id,
            source: 'local',
            category: 'neis',
            ruleCode: 'CREATIVE_BEHAVIOR_OVERLAP',
            severity: 'error',
            title: `창체↔행발 중복 기재 의심 (${a.areaLabel}과 ${pct}% 유사)`,
            message: `교육부 기재요령상 창의적 체험활동('${a.areaLabel}')과 행동특성 및 종합의견('${b.areaLabel}')에 동일한 내용을 중복 기재할 수 없습니다.`,
            autoFixable: false,
            status: 'open',
          });
        } else if (sim >= 0.85) {
          const pct = Math.round(sim * 100);
          issues.push({
            id: nextId(b.id, 'SAME_STUDENT_CROSS_AREA_DUP'),
            recordId: b.id,
            source: 'local',
            category: 'consistency',
            ruleCode: 'SAME_STUDENT_CROSS_AREA_DUP',
            severity: 'error',
            title: `동일 학생 타 영역 복붙 의심 (${a.areaLabel}과 ${pct}% 일치)`,
            message: `${b.studentNo}번 학생의 '${a.areaLabel}' 내용과 '${b.areaLabel}' 내용이 ${pct}% 일치합니다. 다른 과목 칸에 잘못 붙여넣기했는지 확인하세요.`,
            autoFixable: false,
            status: 'open',
          });
        }
      }
    }

    for (const pair of TRAIT_CONTRADICTION_PAIRS) {
      const lowRec = studentRecords.find((r) => pair.lowPattern.test(r.currentText));
      const highRec = studentRecords.find(
        (r) => r.id !== lowRec?.id && pair.highPattern.test(r.currentText),
      );
      if (lowRec && highRec) {
        issues.push({
          id: nextId(highRec.id, 'STUDENT_TRAIT_CONTRADICTION_HINT'),
          recordId: highRec.id,
          source: 'local',
          category: 'content',
          ruleCode: 'STUDENT_TRAIT_CONTRADICTION_HINT',
          severity: 'warn',
          title: `영역 간 성향 모순 의심 (${pair.label}: ${lowRec.areaLabel} ↔ ${highRec.areaLabel})`,
          message: `${highRec.studentNo}번 학생의 '${lowRec.areaLabel}' 서술과 '${highRec.areaLabel}' 서술에서 '${pair.label}' 관련 상반된 표현이 함께 발견되었습니다. 맥락상 자연스러운지 확인하세요.`,
          autoFixable: false,
          status: 'open',
        });
      }
    }
  }

  // 2. 같은 영역 내 타 학생 간 완전 복붙/고유사 중복 (85% 이상)
  const byArea = new Map<string, SummarySheetRecord[]>();
  for (const r of records) {
    if (!r.currentText.trim() || r.currentText.trim().length < 25) continue;
    const list = byArea.get(r.areaLabel) ?? [];
    list.push(r);
    byArea.set(r.areaLabel, list);
  }
  for (const [, areaRecords] of byArea) {
    if (areaRecords.length < 2) continue;
    for (let i = 0; i < areaRecords.length; i++) {
      let bestSim = 0;
      let bestPeerNo = 0;
      for (let j = 0; j < areaRecords.length; j++) {
        if (i === j) continue;
        if (areaRecords[i].studentNo === areaRecords[j].studentNo) continue;
        const sim = computeTextSimilarity(areaRecords[i].currentText, areaRecords[j].currentText);
        if (sim > bestSim) {
          bestSim = sim;
          bestPeerNo = areaRecords[j].studentNo;
        }
      }
      if (bestSim >= 0.85) {
        const pct = Math.round(bestSim * 100);
        issues.push({
          id: nextId(areaRecords[i].id, 'CROSS_STUDENT_DUPLICATE'),
          recordId: areaRecords[i].id,
          source: 'local',
          category: 'consistency',
          ruleCode: 'CROSS_STUDENT_DUPLICATE',
          severity: 'warn',
          title: `타 학생과 문장 거의 동일 (${bestPeerNo}번과 ${pct}% 일치)`,
          message: `같은 '${areaRecords[i].areaLabel}' 영역에서 ${bestPeerNo}번 학생과 내용이 ${pct}% 일치합니다. 학생 개별 특성이 드러나도록 표현을 다변화하거나 오붙여넣기 여부를 확인하세요.`,
          autoFixable: false,
          status: 'open',
        });
      }
    }
  }

  // 3. 학급 내 자동 표기 흔들림 탐지
  for (const baseTerm of COMMON_COMPOUND_BASES) {
    const spacedPattern = new RegExp(baseTerm.split('').join('\\s*'), 'g');
    const variantCounts = new Map<string, number>();
    const occurrences: Array<{ recordId: string; surface: string; start: number; end: number }> = [];

    for (const r of records) {
      if (!r.currentText.trim()) continue;
      let match = spacedPattern.exec(r.currentText);
      while (match !== null) {
        const surface = match[0];
        if (!/ {2,}/.test(surface)) {
          variantCounts.set(surface, (variantCounts.get(surface) ?? 0) + 1);
          occurrences.push({
            recordId: r.id,
            surface,
            start: match.index,
            end: match.index + surface.length,
          });
        }
        match = spacedPattern.exec(r.currentText);
      }
    }

    if (variantCounts.size >= 2) {
      const sorted = [...variantCounts.entries()].sort((a, b) => b[1] - a[1]);
      const [majoritySurface, majorityCount] = sorted[0];
      if (majorityCount >= 2) {
        for (const occ of occurrences) {
          if (occ.surface === majoritySurface) continue;
          issues.push({
            id: nextId(occ.recordId, 'AUTO_TERM_DRIFT'),
            recordId: occ.recordId,
            source: 'local',
            category: 'consistency',
            ruleCode: 'AUTO_TERM_DRIFT',
            severity: 'info',
            title: `학급 내 띄어쓰기 표기 혼용 ('${occ.surface}' ↔ '${majoritySurface}')`,
            message: `학급 전체에서 '${majoritySurface}'(${majorityCount}회)로 주로 기재되었으나 이 항목은 '${occ.surface}'로 표기되었습니다. 표기를 통일하면 완성도가 높아집니다.`,
            start: occ.start,
            end: occ.end,
            snippet: occ.surface,
            suggestion: majoritySurface,
            autoFixable: false,
            status: 'open',
          });
        }
      }
    }
  }

  // 4. 1학기 ↔ 2학기 비교 검수
  if (options.baselineRecords && options.baselineRecords.length > 0) {
    const cmp = compareSemesterSheets(options.baselineRecords, records);
    issues.push(...cmp.issues);
  }

  return issues;
}
