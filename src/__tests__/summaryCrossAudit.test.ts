// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import type { SummarySheetRecord } from '../types/audit';
import { buildSubjectKeywordIndex } from '../utils/curriculumKeywordIndex';
import { runLocalSummaryAudit } from '../utils/summaryLocalRules';
import { detectPeerNameLeakOneShot } from '../utils/summaryNameCrossCheck';
import { mergePdfPageBoundaryFragments, parseSummaryPaste } from '../utils/summaryParser';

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
    achievementLevel: overrides.achievementLevel,
    achievementTier: overrides.achievementTier,
  };
}

describe('Phase 2 정밀 검수 엔진 (성취도 모순 · 교차 일관성 · 2022 전교과 · 1회성 실명대조 · PDF 병합)', () => {
  it('성취도(노력요함) ↔ 최상위 칭찬 서술 모순을 정확히 탐지한다', () => {
    const rec = makeRec({
      id: 'ach_1',
      areaLabel: '국어',
      achievementLevel: '노력요함',
      achievementTier: 'low',
      currentText: '글의 중심 내용을 매우 우수하고 완벽하게 이해하며 탁월한 표현력을 발휘함.',
    });
    const issues = runLocalSummaryAudit([rec]);
    expect(issues.some((i) => i.ruleCode === 'ACHIEVEMENT_TEXT_MISMATCH')).toBe(true);
  });

  it('창체(자율활동)와 행동특성 및 종합의견 간 중복 기재를 탐지하고, 영역 간 성향 모순을 경고한다', () => {
    const shared =
      '학급 자치 회의에서 친구들의 의견을 경청하고 합리적인 대안을 제시하며 학급 문제를 주도적으로 해결함.';
    const creative = makeRec({
      id: 'c1',
      studentNo: 1,
      section: 'creative',
      areaLabel: '자율활동',
      currentText: shared,
    });
    const behavior = makeRec({
      id: 'b1',
      studentNo: 1,
      section: 'behavior',
      areaLabel: '행동특성 및 종합의견',
      currentText: `${shared} 평소 발표에 소극적이며 자신감이 부족한 모습을 보임.`,
    });
    const korean = makeRec({
      id: 'k1',
      studentNo: 1,
      section: 'subject',
      areaLabel: '국어',
      currentText: '국어 수업 시간에 항상 적극적으로 발표를 주도하며 또래를 이끌어감.',
    });

    const issues = runLocalSummaryAudit([creative, behavior, korean]);
    expect(issues.some((i) => i.ruleCode === 'CREATIVE_BEHAVIOR_OVERLAP')).toBe(true);
    expect(issues.some((i) => i.ruleCode === 'STUDENT_TRAIT_CONTRADICTION_HINT')).toBe(true);
  });

  it('2022 개정 교육과정(1~2학년 통합교과 포함) 기반 키워드 인덱스로 전 교과 불일치를 탐지한다', async () => {
    const curriculum12 = await loadCurriculumForGrade(1);
    const index = buildSubjectKeywordIndex(curriculum12);
    expect(Object.keys(index)).toEqual(expect.arrayContaining(['국어', '수학', '바른생활', '즐거운생활']));

    const rec = makeRec({
      id: 'g1_math',
      areaLabel: '수학',
      currentText: '리코더 연주와 합창 활동에서 가락과 박자를 정확히 맞추며 노래를 즐겁게 표현함.',
    });
    const issues = runLocalSummaryAudit([rec], { curriculum: curriculum12 });
    expect(issues.some((i) => i.ruleCode === 'SUBJECT_KEYWORD_MISMATCH')).toBe(true);
  });

  it('1회성 로컬 타 학생 이름 혼입 대조 후 성명 Map을 즉시 비우고, 결과에는 마스킹(김*수)만 남긴다', () => {
    const tsv = [
      '번호\t성명\t행동특성 및 종합의견',
      '1\t김민준\t평소 친구들을 배려하며 모둠 활동에 성실히 참여함.',
      '2\t이서연\t김민준 친구와 함께 학급 정리 정돈을 솔선수범하여 실천함.',
    ].join('\n');

    const parsed = parseSummaryPaste(tsv);
    // 파싱 결과 객체 어디에도 원본 실명이 남지 않아야 함 (성명 열 폐기 + 마스킹 결과만 보관)
    expect(parsed.strippedPiiSummary).toContain('성명 열 완전 폐기');
    expect(parsed.oneShotNameLeaks).toHaveLength(1);
    expect(parsed.oneShotNameLeaks?.[0].maskedName).toBe('김*준');
    expect(parsed.oneShotNameLeaks?.[0].leakedStudentNo).toBe(1);
    expect(JSON.stringify(parsed.sanitizedRawTables)).not.toContain('이서연');

    // 로컬 검사에서 PEER_NAME_IN_BODY 이슈로 정확히 노출
    const issues = runLocalSummaryAudit(parsed.records, {
      oneShotNameLeaks: parsed.oneShotNameLeaks,
    });
    const leakIssue = issues.find((i) => i.ruleCode === 'PEER_NAME_IN_BODY');
    expect(leakIssue).toBeDefined();
    expect(leakIssue?.title).toContain('김*준');
    expect(leakIssue?.message).not.toContain('김민준');

    // detectPeerNameLeakOneShot 직접 호출 시 전달된 Map이 즉시 clear됨을 검증
    const nameMap = new Map<number, string>([[1, '박지훈']]);
    detectPeerNameLeakOneShot(parsed.records, nameMap);
    expect(nameMap.size).toBe(0);
  });

  it('PDF 페이지 경계에서 종결부호 없이 끊긴 문장을 자동으로 1개 문장으로 병합한다', () => {
    const pages = [
      ['1번', '국어', '글의 중심 내용을 파악하고 자신의 생각을 근거를 들어'],
      ['조리 있게 발표하며 모둠 토의에 적극 참여함.', '2번', '국어', '독서 습관이 바름.'],
    ];
    const res = mergePdfPageBoundaryFragments(pages);
    expect(res.mergedCount).toBe(1);
    expect(res.lines[2]).toBe(
      '글의 중심 내용을 파악하고 자신의 생각을 근거를 들어 조리 있게 발표하며 모둠 토의에 적극 참여함.',
    );
  });
});
