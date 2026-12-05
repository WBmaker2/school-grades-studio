import { describe, expect, it } from 'vitest';
import { DEFAULT_WRITING_STYLE } from '../data/stylePresets';
import { createDefaultLevelNames, makeEvalItem } from '../utils/evalLevels';
import {
  buildTeacherPresetPack,
  decodePresetCode,
  encodePresetCode,
  inspectPresetPackPii,
} from '../utils/presetShare';

describe('Serverless colleague preset sharing', () => {
  it('encodes and decodes a preset pack without student counts or API keys', async () => {
    const item = makeEvalItem();
    item.subject = '수학';
    item.topic = '분모가 다른 분수의 덧셈 원리를 그림으로 설명하기';
    item.achievementStandard = '[6수01-04] 분모가 다른 분수의 덧셈과 뺄셈의 계산 원리를 이해하고 그 계산을 할 수 있다.';
    item.counts = { 매우잘함: 10, 잘함: 8, 보통: 4, 노력요함: 1 };

    const pack = buildTeacherPresetPack({
      title: '5학년 1학기 수학 평가계획',
      gradeLevel: 5,
      includeSubjectTemplates: true,
      includeWritingStyle: true,
      includeCreativeEvents: true,
      includeCustomRules: true,
      includeCustomStandards: false,
      subjectItems: [item],
      writingStyle: DEFAULT_WRITING_STYLE,
      levelMode: '4',
      levelNames: createDefaultLevelNames(),
      creativeEvents: ['학급 자치 회의', '독서 주간 행사'],
      customRules: [{ id: 'r1', keyword: '다독상', level: 'error', tip: '수상명 제외' }],
      customStandards: [],
    });

    expect(inspectPresetPackPii(pack)).toEqual([]);
    const code = await encodePresetCode(pack);
    expect(code.startsWith('VB1')).toBe(true);

    const decoded = await decodePresetCode(`https://example.github.io/app/#preset=${code}`);
    expect(decoded.title).toBe('5학년 1학기 수학 평가계획');
    expect(decoded.gradeLevel).toBe(5);
    expect(decoded.subjectTemplates).toHaveLength(1);
    expect(decoded.subjectTemplates?.[0].topic).toContain('분모가 다른 분수');
    expect(decoded.creativeEvents).toEqual(['학급 자치 회의', '독서 주간 행사']);
    expect(decoded.customRules?.[0].keyword).toBe('다독상');
  });
});
