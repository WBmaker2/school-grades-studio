import { describe, expect, it } from 'vitest';
import {
  buildForbiddenExactHint,
  buildForbiddenOpeningHint,
  dedupeExactSentences,
  enforceSingleSentence,
  extractForbiddenOpenings,
  isMalformedSentenceArtifact,
  normalizeSentenceKey,
  runWithConcurrency,
} from '../utils/aiHelpers';
import { buildStyleInstruction, DEFAULT_WRITING_STYLE } from '../data/stylePresets';

describe('AI batch helpers (forbidden openings & concurrency pool)', () => {
  it('extracts unique 3-word openings and builds prompt hint block', () => {
    const openings = extractForbiddenOpenings([
      '[매우잘함] 수업 시간에 적극적으로 발표하며 과제를 해결함.',
      '[잘함] 수업 시간에 적극적으로 친구를 돕고 협력함.',
      '[보통] 모둠 활동에서 자신의 역할을 성실히 수행함.',
    ]);
    expect(openings).toEqual(['수업 시간에 적극적으로', '모둠 활동에서 자신의']);
    const hint = buildForbiddenOpeningHint(['수업 시간에 적극적으로 발표함.']);
    expect(hint).toContain('사용 금지 도입부');
    expect(hint).toContain('수업 시간에 적극적으로');
  });

  it('runs tasks with bounded concurrency and preserves order', async () => {
    let active = 0;
    let maxActive = 0;
    const res = await runWithConcurrency(
      [1, 2, 3, 4, 5],
      async (n) => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 15));
        active--;
        return n * 10;
      },
      { concurrency: 2, minIntervalMs: 5 },
    );

    expect(maxActive).toBeLessThanOrEqual(2);
    expect(res.map((r) => r.value)).toEqual([10, 20, 30, 40, 50]);
  });

  it('enforces exactly 1 sentence per evaluation item without splitting decimal numbers', () => {
    expect(
      enforceSingleSentence(
        '분수의 덧셈 원리를 정확히 이해하고 계산함. 모둠 활동에서도 적극적으로 협력함.',
      ),
    ).toBe('분수의 덧셈 원리를 정확히 이해하고 계산함.');

    expect(enforceSingleSentence('길이를 3.14 미터로 정확히 측정하여 정리함.')).toBe(
      '길이를 3.14 미터로 정확히 측정하여 정리함.',
    );

    const style = buildStyleInstruction(
      { ...DEFAULT_WRITING_STYLE, length: 'detailed' },
      { singleSentencePerItem: true },
    );
    expect(style).toContain('정확히 1문장');
    expect(style).not.toContain('3~4문장');
  });

  it('deduplicates exact duplicate sentences ignoring tags, whitespace, and punctuation', () => {
    const existing = new Set<string>([
      normalizeSentenceKey('[상] 근거를 들어 자신의 의견을 명확히 말함.'),
    ]);
    const accepted = dedupeExactSentences(
      [
        '[상] 근거를 들어 자신의 의견을 명확히 말함',
        '[중] 친구의 발표를 경청하며 핵심 내용을 파악함.',
        '[중] 친구의 발표를 경청하며 핵심 내용을 파악함!',
        '[하] 도움 자료를 활용해 기본 표현을 따라 말함.',
      ],
      existing,
    );
    expect(accepted).toEqual([
      '[중] 친구의 발표를 경청하며 핵심 내용을 파악함.',
      '[하] 도움 자료를 활용해 기본 표현을 따라 말함.',
    ]);

    const hint = buildForbiddenExactHint(['[상] 근거를 들어 말함.']);
    expect(hint).toContain('완전 중복 금지');
    expect(hint).toContain('근거를 들어 말함.');
  });

  it('detects JSON/protocol artifacts while preserving valid Korean sentences with quotes', () => {
    expect(isMalformedSentenceArtifact('"result": "success",')).toBe(true);
    expect(isMalformedSentenceArtifact('"result": "success",.')).toBe(true);
    expect(isMalformedSentenceArtifact('"list": [')).toBe(true);
    expect(isMalformedSentenceArtifact('"list": [.')).toBe(true);
    expect(
      isMalformedSentenceArtifact(
        '" 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 대화의 세부 정보를 완벽하게 파악함.",',
      ),
    ).toBe(true);
    expect(isMalformedSentenceArtifact('" 일상생활')).toBe(true);
    expect(isMalformedSentenceArtifact('" 일상생활.')).toBe(true);
    expect(isMalformedSentenceArtifact('success')).toBe(true);

    expect(
      isMalformedSentenceArtifact(
        '[매우잘함] 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 대화의 세부 정보를 완벽하게 파악함.',
      ),
    ).toBe(false);
    expect(
      isMalformedSentenceArtifact(
        '"어린 왕자"를 읽고 주인공의 마음에 공감하며 자신의 생각을 표현함.',
      ),
    ).toBe(false);
    expect(
      isMalformedSentenceArtifact(
        '수업 시간에 "왜 그럴까?"라고 질문하며 적극적으로 탐구함.',
      ),
    ).toBe(false);
  });
});
