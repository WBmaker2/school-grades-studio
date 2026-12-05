import { describe, expect, it } from 'vitest';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import { extractChoseong, matchKoreanQuery } from '../utils/hangulSearch';

describe('Korean choseong search & 2022 curriculum DB', () => {
  it('matches Hangul initial consonants and normal substrings', () => {
    expect(extractChoseong('분수의 덧셈')).toBe('ㅂㅅㅇ ㄷㅅ');
    expect(matchKoreanQuery('분모가 같은 분수의 덧셈과 뺄셈', 'ㅂㅅ')).toBe(true);
    expect(matchKoreanQuery('분모가 같은 분수의 덧셈과 뺄셈', 'ㄷㅅ')).toBe(true);
    expect(matchKoreanQuery('분모가 같은 분수의 덧셈과 뺄셈', 'ㅊㄱ')).toBe(false);
    expect(matchKoreanQuery('[6수01-04] 분수의 덧셈', '6수01')).toBe(true);
  });

  it('loads full 2022 curriculum datasets across grade groups and merges custom standards', async () => {
    const g12 = await loadCurriculumForGrade(1);
    const g34 = await loadCurriculumForGrade(4);
    const g56 = await loadCurriculumForGrade(6, [
      {
        id: 'cs_1',
        gradeGroup: '56',
        subject: '학교자율',
        standard: { code: '자율01-01', domain: '생태전환', text: '우리 마을 생태 지도를 제작한다.' },
      },
    ]);

    expect(Object.keys(g12)).toEqual(expect.arrayContaining(['국어', '수학', '바른생활', '슬기로운생활', '즐거운생활']));
    expect(Object.keys(g34).length).toBeGreaterThanOrEqual(9);
    expect(Object.keys(g56)).toContain('학교자율');
    expect(g56['실과'].length).toBeGreaterThanOrEqual(10);
  });
});
