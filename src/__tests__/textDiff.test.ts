import { describe, expect, it } from 'vitest';
import { computeWordDiff } from '../utils/textDiff';

describe('computeWordDiff', () => {
  it('identifies unchanged, deleted, and added Korean word segments', () => {
    const chunks = computeWordDiff(
      '수업 시간에 발표를 매우 잘함.',
      '수업 시간에 적극적으로 의견을 발표함.',
    );
    expect(chunks.some((c) => c.type === 'same' && c.value.includes('수업 시간에'))).toBe(true);
    expect(chunks.some((c) => c.type === 'del' && c.value.includes('발표를'))).toBe(true);
    expect(chunks.some((c) => c.type === 'add' && c.value.includes('적극적으로'))).toBe(true);
  });
});
