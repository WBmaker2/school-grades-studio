import { describe, expect, it } from 'vitest';
import { detectPromptPii, hasHighSeverityPii, maskPromptPii } from '../utils/piiGuard';

describe('PII guard before AI submission', () => {
  it('detects phone, RRN, email, school name, and suspected student names', () => {
    const sample =
      '행복초등학교 김철수 학생은 발표력이 좋고 연락처는 010-1234-5678, test@school.kr, 120304-3123456임.';
    const findings = detectPromptPii(sample);
    const categories = findings.map((f) => f.category);
    expect(categories).toEqual(
      expect.arrayContaining(['주민등록번호', '전화번호', '이메일', '학교명', '학생 실명 의심']),
    );
    expect(hasHighSeverityPii(findings)).toBe(true);

    const masked = maskPromptPii(sample);
    expect(masked).not.toContain('010-1234-5678');
    expect(masked).not.toContain('120304-3123456');
    expect(masked).not.toContain('행복초등학교');
    expect(masked).not.toContain('김철수');
  });

  it('does not false-positive on normal classroom observation text', () => {
    const clean =
      '분수의 덧셈 원리를 구체물로 탐구하며 모둠 친구의 이야기를 경청하고 과제를 성실하게 해결함.';
    expect(detectPromptPii(clean)).toEqual([]);
  });
});
