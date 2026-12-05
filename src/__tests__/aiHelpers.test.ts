import { describe, expect, it } from 'vitest';
import {
  buildForbiddenOpeningHint,
  extractForbiddenOpenings,
  runWithConcurrency,
} from '../utils/aiHelpers';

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
});
