import { describe, expect, it } from 'vitest';
import type { AuditIssue } from '../types/audit';
import {
  applyIssueSuggestion,
  applyMechanicalAutoFixes,
  computeCharAwareDiff,
} from '../utils/summaryAutoFix';

describe('기계적 공백·서식 일괄 자동 수정 및 공백 보존 Diff', () => {
  it('2칸 공백, 특수 공백, 문장부호 공백, 마침표 누락, 중복 문장을 안전하게 교정한다', () => {
    const input =
      ' 글의  중심 내용을\u3000파악함 .다음 활동에서,친구와 협력함..  ( 활동 결과 ) 원주율 3.14와 1,000을 이해함';
    const res = applyMechanicalAutoFixes(input);

    expect(res.totalFixed).toBeGreaterThan(0);
    expect(res.doubleSpaces).toBeGreaterThan(0);
    expect(res.fixedText).toBe(
      '글의 중심 내용을 파악함. 다음 활동에서, 친구와 협력함. (활동 결과) 원주율 3.14와 1,000을 이해함.',
    );
  });

  it('셀 내 동일 문장 중복을 1회로 정리한다', () => {
    const sent = '글의 중심 내용을 정확히 파악하여 발표함.';
    const res = applyMechanicalAutoFixes(`${sent}  ${sent}`);
    expect(res.duplicateSentences).toBe(1);
    expect(res.fixedText).toBe(sent);
  });

  it('개별 이슈의 제안을 정확한 위치 또는 스니펫으로 반영한다', () => {
    const issue: AuditIssue = {
      id: 'i1',
      recordId: 'r1',
      source: 'local',
      category: 'grammar',
      ruleCode: 'COMMON_TYPO',
      severity: 'warn',
      title: '맞춤법 오류',
      message: '역할로 수정',
      start: 6,
      end: 8,
      snippet: '역활',
      suggestion: '역할',
      status: 'open',
    };
    expect(applyIssueSuggestion('학급에서 역활을 다함.', issue)).toBe('학급에서 역할을 다함.');
  });

  it('공백 보존 Diff는 2칸 공백이 1칸으로 줄어든 차이를 정확히 표현한다', () => {
    const diff = computeCharAwareDiff('내용을  파악함.', '내용을 파악함.');
    expect(diff.some((c) => c.type === 'del' && c.value === ' ')).toBe(true);
    expect(diff.map((c) => (c.type === 'del' ? '' : c.value)).join('')).toBe('내용을 파악함.');
  });
});
