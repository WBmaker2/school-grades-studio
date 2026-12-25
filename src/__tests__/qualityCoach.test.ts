import { describe, expect, it } from 'vitest';
import { analyzeSentenceQuality } from '../utils/qualityCoach';

describe('analyzeSentenceQuality (0-API local quality coach)', () => {
  it('rewards concrete observation verbs and balanced structure with high score', () => {
    const report = analyzeSentenceQuality(
      '분모가 다른 분수의 덧셈 원리를 그림과 구체물로 탐구하여 친구에게 논리적으로 설명함. 모둠 토의 과정에서 다양한 해결 전략을 비교하고 정리하는 태도가 돋보임.',
    );
    expect(report.score).toBeGreaterThanOrEqual(85);
    expect(report.grade).toBe('우수');
    expect(report.strengths.length).toBeGreaterThanOrEqual(1);
  });

  it('flags cliche-heavy short sentences lacking concrete evidence', () => {
    const report = analyzeSentenceQuality('항상 성실함. 열심히 함. 매우 잘함.');
    expect(report.score).toBeLessThan(70);
    expect(report.grade).toBe('보완 추천');
    const categories = report.issues.map((i) => i.category);
    expect(categories).toContain('상투어 과다');
    expect(categories).toContain('구체적 근거 부족');
  });

  it('flags overly long single run-on sentences', () => {
    const longSentence =
      '수업 시간에 적극적으로 발표하며 친구의 의견을 경청하고 모둠 활동에서 자신의 역할을 성실하게 수행하며 자료를 정리하고 분석하여 다양한 문제를 창의적으로 해결하고 실생활에 적용하며 서로 배려하는 모습을 지속적으로 보여주어 학급 전체의 학습 분위기를 밝고 긍정적으로 이끌어 나가는 태도가 매우 인상적임.';
    const report = analyzeSentenceQuality(longSentence);
    expect(report.issues.some((i) => i.category === '문장 호흡 점검')).toBe(true);
  });

  it('penalizes NEIS caution and forbidden expressions so warning sentences never get 우수 grade', () => {
    const report = analyzeSentenceQuality(
      '학생은 모둠 토의에서 뛰어난 리더십과 커뮤니케이션 능력으로 유튜브 자료를 정리해 발표함.',
    );
    expect(report.score).toBeLessThan(80);
    expect(report.grade).not.toBe('우수');
    expect(report.issues.some((i) => i.category === 'NEIS 기재 유의')).toBe(true);

    const forbiddenReport = analyzeSentenceQuality(
      '영어학원에서 학습한 내용을 바탕으로 모둠 토의에서 자료를 정리하고 발표함.',
    );
    expect(forbiddenReport.score).toBeLessThanOrEqual(68);
    expect(forbiddenReport.grade).toBe('보완 추천');
  });

  it('respects custom school forbidden rules in quality score', () => {
    const customReport = analyzeSentenceQuality(
      '현장체험학습에서 친구들과 협력하여 관찰 내용을 정리하고 발표함.',
      [{ id: 'c1', keyword: '현장체험학습', level: 'error', tip: '교내 공식 명칭 사용' }],
    );
    expect(customReport.score).toBeLessThanOrEqual(68);
    expect(customReport.issues.some((i) => i.category === 'NEIS 기재 유의')).toBe(true);
  });
});
