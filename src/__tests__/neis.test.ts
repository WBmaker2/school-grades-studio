import { describe, expect, it } from 'vitest';
import {
  analyzeDuplicates,
  checkNeisWarnings,
  computeTextSimilarity,
  getNeisByteLength,
  selectDedupTargets,
} from '../utils/neis';
import { buildHighlightSegments } from '../components/common/HighlightedNeisText';

describe('NEIS byte length & validation utilities', () => {
  it('computes UTF-8 NEIS bytes accurately (Korean=3, ASCII=1, newline=2)', () => {
    expect(getNeisByteLength('')).toBe(0);
    expect(getNeisByteLength('abc')).toBe(3);
    expect(getNeisByteLength('가나다')).toBe(9);
    expect(getNeisByteLength('가\n나')).toBe(8);
    expect(getNeisByteLength('A 가 1')).toBe(7);
  });

  it('flags forbidden NEIS phrases and non-nominal endings', () => {
    const clean = checkNeisWarnings(
      '모둠 토의 활동에서 친구의 의견을 경청하고 핵심 근거를 정리하여 발표함.',
    );
    expect(clean).toEqual([]);

    const withForbidden = checkNeisWarnings(
      '수학 경시대회에서 우수한 성적을 거두었으며 영어학원에서 꾸준히 연습했습니다.',
    );
    const categories = withForbidden.map((w) => w.category);
    expect(categories).toContain('교외 대회·수상');
    expect(categories).toContain('대학·사교육·기관명');
    expect(categories).toContain('종결어미 점검');
  });

  it('detects near-duplicate sentences and identical openings across students', () => {
    const items = [
      {
        id: '1',
        text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 협력하여 과제를 해결함.',
      },
      {
        id: '2',
        text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 성실하게 과제를 완성함.',
      },
      {
        id: '3',
        text: '분수의 덧셈과 뺄셈 원리를 그림으로 설명하고 다양한 문장제에 정확하게 적용함.',
      },
    ];
    expect(computeTextSimilarity(items[0].text, items[1].text)).toBeGreaterThan(0.5);
    const dups = analyzeDuplicates(items, (_item, idx) => `${idx + 1}번`);
    expect(dups['1']).toBeDefined();
    expect(dups['1'].peer).toBe('2번');
    expect(dups['1'].sameOpening).toBe(true);
    expect(dups['3']).toBeUndefined();
  });

  it('splits text into highlight segments for inline NEIS markings', () => {
    const text = '교내 수학 경시대회 준비에 참여하며 서울대학교 진학을 꿈꿈.';
    const segments = buildHighlightSegments(text);
    const highlighted = segments.filter((s) => s.severity);
    expect(highlighted.length).toBeGreaterThanOrEqual(2);
    expect(highlighted.some((s) => s.severity === 'error')).toBe(true);
    expect(segments.map((s) => s.text).join('')).toBe(text);
  });

  it('selectDedupTargets picks only redundant trailing duplicates while keeping anchors', () => {
    const items = [
      { id: 'a', text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 협력하여 과제를 해결함.' },
      { id: 'b', text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 성실하게 과제를 완성함.' },
      { id: 'c', text: '분수의 덧셈과 뺄셈 원리를 그림으로 설명하고 다양한 문장제에 정확하게 적용함.' },
      { id: 'd', text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 즐겁게 모둠을 이끎.' },
    ];
    const targets = selectDedupTargets(items);
    expect(targets.map((t) => t.item.id)).toEqual(['b', 'd']);
    expect(targets[0].peerText).toBe(items[0].text);
  });
});
