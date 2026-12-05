import { describe, expect, it } from 'vitest';
import { checkSpelling, getCurrentSchoolYear, officerPeriod } from '../utils/text';

describe('text utilities (safe Latin replacement & dynamic school year)', () => {
  it('replaces common units and acronyms safely without deleting unknown English words', () => {
    expect(checkSpelling('길이를 12cm와 2m로 측정하고 AI와 PPT로 발표함')).toBe(
      '길이를 12센티미터와 2미터로 측정하고 인공지능와 발표 자료로 발표함.',
    );
    // 치환 사전에 없는 영어 단어는 삭제하지 않고 보존(NEIS 검수 경고가 잡도록)
    expect(checkSpelling('파닉스 Phonics 활동을 즐겁게 참여함')).toContain('Phonics');
  });

  it('calculates Korean school year dynamically (Jan-Feb belong to previous school year)', () => {
    expect(getCurrentSchoolYear(new Date(2027, 1, 15))).toBe(2026);
    expect(getCurrentSchoolYear(new Date(2027, 2, 2))).toBe(2027);
    expect(officerPeriod('1학기', new Date(2027, 4, 10))).toBe('(2027.03.01.~2027.08.31.)');
    expect(officerPeriod('2학기', new Date(2027, 1, 10))).toBe('(2026.09.01.~2027.02.28.)');
  });
});
