import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EvalItem, LevelDef } from '../types/domain';

const createMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    interactions = {
      create: createMock,
    };
  },
}));

import { callGeminiStructured } from '../services/geminiClient';
import { globalGeminiRateLimiter } from '../services/rateLimiter';
import {
  generateSubjectBatch,
  parseTaggedSentence,
  placeSentencesIntoSlots,
  regenerateStudentSubject,
  replaceStudentResults,
  resolveStudentLevelForItem,
} from '../services/subjectGenerator';

async function* makeSseStream(events: Array<Record<string, unknown>>) {
  for (const ev of events) {
    yield ev;
  }
}

describe('Gemini streaming recovery & subject batch generation', () => {
  beforeEach(() => {
    createMock.mockReset();
    globalGeminiRateLimiter.reset();
  });

  it('retries with non-streaming when initial SSE stream returns truncated JSON', async () => {
    const truncatedChunk = `{
  "result": "success",
  "list": [
    " 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 대화의 세부 정보를 완벽하게 파악함.",
    " 일상생활`;

    createMock
      .mockResolvedValueOnce(
        makeSseStream([
          { event_type: 'step.delta', delta: { type: 'text', text: truncatedChunk } },
        ]),
      )
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          list: [
            '[매우잘함] 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 대화의 세부 정보를 파악함.',
            '[잘함] 일상생활과 관련된 빈도 표현을 듣고 핵심 내용을 자연스럽게 이해함.',
          ],
        }),
      });

    const previews: string[] = [];
    const res = await callGeminiStructured(
      {
        apiKey: 'test-key',
        model: 'gemini-3.5-flash-lite',
        onStreamDelta: (p) => previews.push(p),
      },
      '평가 문장 2개를 생성해주세요.',
      '시스템 프롬프트',
      { mode: 'list' },
    );

    expect(createMock).toHaveBeenCalledTimes(2);
    // 첫 호출은 스트리밍 + LIST_SCHEMA(required: ['list'], result 필드 없음)
    const firstArgs = createMock.mock.calls[0][0];
    expect(firstArgs.stream).toBe(true);
    expect(firstArgs.response_format.schema).toEqual({
      type: 'object',
      properties: {
        list: { type: 'array', items: { type: 'string' } },
      },
      required: ['list'],
    });
    // 재시도 호출은 비스트리밍 단건 응답으로 전환
    const retryArgs = createMock.mock.calls[1][0];
    expect(retryArgs.stream).toBeUndefined();

    expect(previews.length).toBeGreaterThan(0);
    expect(res.list).toEqual([
      '[매우잘함] 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 대화의 세부 정보를 파악함.',
      '[잘함] 일상생활과 관련된 빈도 표현을 듣고 핵심 내용을 자연스럽게 이해함.',
    ]);
  });

  it('retries when SSE stream finishes with incomplete status', async () => {
    createMock
      .mockResolvedValueOnce(
        makeSseStream([
          {
            event_type: 'step.delta',
            delta: { type: 'text', text: '{"list": ["[매우잘함] 잘 들음."]}' },
          },
          {
            event_type: 'interaction.completed',
            interaction: { id: 'int_1', status: 'incomplete' },
          },
        ]),
      )
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          list: ['[매우잘함] 빈도를 묻고 답하는 대화를 정확하게 듣고 세부 내용을 파악함.'],
        }),
      });

    const res = await callGeminiStructured(
      {
        apiKey: 'test-key',
        model: 'gemini-3.5-flash-lite',
        onStreamDelta: () => {},
      },
      '평가 문장 1개를 생성해주세요.',
      '시스템 프롬프트',
      { mode: 'list' },
    );

    expect(createMock).toHaveBeenCalledTimes(2);
    expect(res.list).toEqual([
      '[매우잘함] 빈도를 묻고 답하는 대화를 정확하게 듣고 세부 내용을 파악함.',
    ]);
  });

  it('recovers cleanly in generateSubjectBatch without leaking JSON syntax into evaluation items', async () => {
    const truncatedChunk = `{
  "result": "success",
  "list": [
    " 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 대화의 세부 정보를 완벽하게 파악함.",
    " 일상생활`;

    createMock
      .mockResolvedValueOnce(
        makeSseStream([
          { event_type: 'step.delta', delta: { type: 'text', text: truncatedChunk } },
        ]),
      )
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          list: [
            '[매우잘함] 빈도를 묻고 답하는 표현을 정확히 듣고 대화의 세부 정보를 파악함.',
            '[잘함] 일상생활 속 빈도 표현을 듣고 주요 내용을 자연스럽게 이해함.',
          ],
        }),
      });

    const levelDef: LevelDef = {
      mode: '4',
      ids: ['매우잘함', '잘함', '보통', '노력요함'],
      labels: { 매우잘함: '매우잘함', 잘함: '잘함', 보통: '보통', 노력요함: '노력요함' },
    };
    const items: EvalItem[] = [
      {
        id: 'eval_4',
        subject: '영어',
        achievementStandard: '[6영01-03] 일상생활 속 친숙한 주제의 대화를 듣고 세부 정보를 파악한다.',
        manualStandard: '',
        topic: '빈도를 묻고 답하는 대화를 듣고 이해하기',
        counts: { 매우잘함: 1, 잘함: 1, 보통: 0, 노력요함: 0 },
        specificPositions: {},
      },
    ];

    const results = await generateSubjectBatch({
      config: { apiKey: 'test-key', model: 'gemini-3.5-flash-lite' },
      gradeLevel: 6,
      items,
      levelDef,
      transferList: [],
      randomPick: 0,
      onProgress: () => {},
    });

    expect(results).toHaveLength(2);
    for (const item of results) {
      expect(item.text).not.toContain('"result"');
      expect(item.text).not.toContain('"list"');
      expect(item.text).not.toMatch(/^"/);
    }
    expect(results[0].level).toBe('매우잘함');
    expect(results[1].level).toBe('잘함');
  });

  it('fills all 10 students across 3 PE evaluation items even when items 1 & 2 initially return 9 unique sentences and a refill transiently fails', async () => {
    const levelDef: LevelDef = {
      mode: '3',
      ids: ['상', '중', '하'],
      labels: { 상: '상', 중: '중', 하: '하' },
    };

    const makePeItem = (id: string, topic: string): EvalItem => ({
      id,
      subject: '체육',
      achievementStandard: '[4체01-01] 운동의 즐거움을 경험하고 기초 체력을 기른다.',
      manualStandard: '',
      topic,
      counts: { 상: 6, 중: 3, 하: 1 },
      specificPositions: {
        상: '1, 2, 3, 4, 5, 6',
        중: '7, 8, 9',
        하: '10',
      },
    });

    const items: EvalItem[] = [
      makePeItem('pe_1', '줄넘기 기본 뛰기'),
      makePeItem('pe_2', '공 주고받기'),
      makePeItem('pe_3', '매트 구르기'),
    ];

    const makeUnique = (prefix: string, level: string, count: number) =>
      Array.from(
        { length: count },
        (_, i) => `[${level}] ${prefix} ${level} 활동 ${i + 1}번째 장면에서 바른 자세로 참여함.`,
      );

    createMock
      // 평가요소 1 초기 호출: 10개 요청했지만 [하] 1개가 빠진 9개만 반환
      .mockResolvedValueOnce(
        makeSseStream([
          {
            event_type: 'step.delta',
            delta: {
              type: 'text',
              text: JSON.stringify({
                list: [...makeUnique('줄넘기', '상', 6), ...makeUnique('줄넘기', '중', 3)],
              }),
            },
          },
        ]),
      )
      // 평가요소 1 단건 보충 호출([하] 수준 1개, 태그 없이 응답해도 [하]로 귀속)
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          result: '줄넘기 기초 동작을 차분히 연습하며 끝까지 도전하려는 태도를 보임.',
        }),
      })
      // 평가요소 2 초기 호출: 10개 중 1개가 완전 중복이라 dedupe 후 9개([상] 5, [중] 3, [하] 1)만 남음
      .mockResolvedValueOnce(
        makeSseStream([
          {
            event_type: 'step.delta',
            delta: {
              type: 'text',
              text: JSON.stringify({
                list: [
                  ...makeUnique('공던지기', '상', 5),
                  '[상] 공던지기 상 활동 1번째 장면에서 바른 자세로 참여함.',
                  ...makeUnique('공던지기', '중', 3),
                  ...makeUnique('공던지기', '하', 1),
                ],
              }),
            },
          },
        ]),
      )
      // 평가요소 2 보충 1차: 일시 오류(503) -> geminiClient 내부 재시도 후 2차 시도에서 성공하도록 응답
      .mockRejectedValueOnce(new Error('503 temporary error'))
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          result: '[상] 친구와 호흡을 맞추어 정확한 거리로 공을 안정적으로 주고받음.',
        }),
      })
      // 평가요소 3 초기 호출: 10개 정상 반환
      .mockResolvedValueOnce(
        makeSseStream([
          {
            event_type: 'step.delta',
            delta: {
              type: 'text',
              text: JSON.stringify({
                list: [
                  ...makeUnique('매트', '상', 6),
                  ...makeUnique('매트', '중', 3),
                  ...makeUnique('매트', '하', 1),
                ],
              }),
            },
          },
        ]),
      );

    const results = await generateSubjectBatch({
      config: { apiKey: 'test-key', model: 'gemini-3.5-flash-lite' },
      gradeLevel: 4,
      items,
      levelDef,
      transferList: [],
      randomPick: 0,
      onProgress: () => {},
    });

    // 10명 × 3개 평가요소 = 30건
    expect(results).toHaveLength(30);

    // 1번~10번 모든 학생이 평가요소 1, 2, 3을 빠짐없이 가져야 함
    for (let pos = 0; pos < 10; pos++) {
      const studentRows = results.filter((r) => r.position === pos);
      expect(studentRows.map((r) => r.itemIndex)).toEqual([0, 1, 2]);
    }

    // 특히 마지막 10번 학생(position === 9)이 평가요소 1, 2, 3 모두 [하] 수준으로 생성되었는지 확인
    const student10 = results.filter((r) => r.position === 9);
    expect(student10).toHaveLength(3);
    expect(student10.map((r) => r.levelId)).toEqual(['하', '하', '하']);
  });

  it('refills missing specific levels when AI returns wrong level distribution with matching total length', async () => {
    const levelDef: LevelDef = {
      mode: '3',
      ids: ['상', '중', '하'],
      labels: { 상: '상', 중: '중', 하: '하' },
    };
    const items: EvalItem[] = [
      {
        id: 'pe_lvl',
        subject: '체육',
        achievementStandard: '[4체02-01] 규칙을 지키며 게임에 참여한다.',
        manualStandard: '',
        topic: '피구 경기 규칙 지키기',
        counts: { 상: 2, 중: 1, 하: 1 },
        specificPositions: { 상: '1, 2', 중: '3', 하: '4' },
      },
    ];

    // 총 4개이지만 [상] 3개 + [중] 1개 + [하] 0개로 잘못 배분된 응답
    createMock
      .mockResolvedValueOnce(
        makeSseStream([
          {
            event_type: 'step.delta',
            delta: {
              type: 'text',
              text: JSON.stringify({
                list: [
                  '[상] 경기 규칙을 정확히 이해하고 친구를 배려하며 주도적으로 참여함.',
                  '[상] 공의 움직임을 빠르게 예측하여 안전하게 피하고 패스함.',
                  '[상] 모둠원과 협력하여 전략을 세우고 즐겁게 경기를 이끎.',
                  '[중] 기본 규칙을 지키며 친구들과 어울려 경기에 성실히 참여함.',
                ],
              }),
            },
          },
        ]),
      )
      // 부족한 [하] 수준 1건 보충
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          result: '[하] 교사의 안내에 따라 기본 규칙을 익히며 경기에 차분히 참여함.',
        }),
      });

    const results = await generateSubjectBatch({
      config: { apiKey: 'test-key', model: 'gemini-3.5-flash-lite' },
      gradeLevel: 4,
      items,
      levelDef,
      transferList: [],
      randomPick: 0,
      onProgress: () => {},
    });

    expect(results).toHaveLength(4);
    expect(results.find((r) => r.position === 3)?.levelId).toBe('하');
  });

  it('preserves student #10 slot in placeSentencesIntoSlots even when a middle student is absent from that item', () => {
    const levelDef: LevelDef = {
      mode: '3',
      ids: ['상', '중', '하'],
      labels: { 상: '상', 중: '중', 하: '하' },
    };
    const item: EvalItem = {
      id: 'pe_absent',
      subject: '체육',
      achievementStandard: '',
      manualStandard: '',
      topic: '줄넘기',
      counts: { 상: 6, 중: 3, 하: 0 },
      specificPositions: {
        // 5번 결시로 9명만 응시했으나 10번이 지정 번호에 포함됨
        상: '1, 2, 3, 4, 6, 7',
        중: '8, 9, 10',
        하: '',
      },
    };
    const raw = [
      ...Array.from({ length: 6 }, (_, i) => `[상] 상 수준 문장 ${i + 1}번임.`),
      ...Array.from({ length: 3 }, (_, i) => `[중] 중 수준 문장 ${i + 1}번임.`),
    ];

    const placed = placeSentencesIntoSlots(raw, item, 0, levelDef, []);
    expect(placed).toHaveLength(9);
    // 5번(position 4)은 비어 있고, 10번(position 9)이 잘리지 않고 [중]으로 정확히 배치되어야 함
    expect(placed.some((r) => r.position === 4)).toBe(false);
    expect(placed.find((r) => r.position === 9)?.levelId).toBe('중');
  });

  it('parses numbered prefixes and suffix variants in level tags cleanly', () => {
    const levelDef: LevelDef = {
      mode: '4',
      ids: ['매우잘함', '잘함', '보통', '노력요함'],
      labels: { 매우잘함: '매우잘함', 잘함: '잘함', 보통: '보통', 노력요함: '노력요함' },
    };

    expect(parseTaggedSentence('1. [매우잘함 수준] 동작을 정확하게 수행함.', levelDef)).toEqual({
      levelId: '매우잘함',
      level: '매우잘함',
      body: '동작을 정확하게 수행함.',
    });
    expect(parseTaggedSentence('- [단계: 잘함] 규칙을 지키며 활동함.', levelDef)).toEqual({
      levelId: '잘함',
      level: '잘함',
      body: '규칙을 지키며 활동함.',
    });
  });

  it('throws a clear error instead of silently dropping the last student when refills keep failing', async () => {
    const levelDef: LevelDef = {
      mode: '3',
      ids: ['상', '중', '하'],
      labels: { 상: '상', 중: '중', 하: '하' },
    };
    const items: EvalItem[] = [
      {
        id: 'pe_short',
        subject: '체육',
        achievementStandard: '',
        manualStandard: '',
        topic: '달리기',
        counts: { 상: 2, 중: 0, 하: 0 },
        specificPositions: { 상: '1, 2', 중: '', 하: '' },
      },
    ];

    // 초기 호출에서 1개만 오고, 이후 보충 호출은 모두 중복 문장만 반환
    createMock
      .mockResolvedValueOnce(
        makeSseStream([
          {
            event_type: 'step.delta',
            delta: {
              type: 'text',
              text: JSON.stringify({ list: ['[상] 바른 자세로 힘차게 달림.'] }),
            },
          },
        ]),
      )
      .mockResolvedValue({
        status: 'completed',
        output_text: JSON.stringify({ result: '[상] 바른 자세로 힘차게 달림.' }),
      });

    await expect(
      generateSubjectBatch({
        config: { apiKey: 'test-key', model: 'gemini-3.5-flash-lite' },
        gradeLevel: 4,
        items,
        levelDef,
        transferList: [],
        randomPick: 0,
        onProgress: () => {},
      }),
    ).rejects.toThrow('평가요소 1의 문장이 요청 인원(2명)보다 부족하게 생성되었습니다');
  });

  it('propagates AbortError immediately during refill instead of swallowing cancellation', async () => {
    const levelDef: LevelDef = {
      mode: '3',
      ids: ['상', '중', '하'],
      labels: { 상: '상', 중: '중', 하: '하' },
    };
    const items: EvalItem[] = [
      {
        id: 'pe_abort',
        subject: '체육',
        achievementStandard: '',
        manualStandard: '',
        topic: '달리기',
        counts: { 상: 2, 중: 0, 하: 0 },
        specificPositions: { 상: '1, 2', 중: '', 하: '' },
      },
    ];
    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';

    createMock
      .mockResolvedValueOnce(
        makeSseStream([
          {
            event_type: 'step.delta',
            delta: {
              type: 'text',
              text: JSON.stringify({ list: ['[상] 바른 자세로 힘차게 달림.'] }),
            },
          },
        ]),
      )
      .mockRejectedValueOnce(abortErr);

    await expect(
      generateSubjectBatch({
        config: { apiKey: 'test-key', model: 'gemini-3.5-flash-lite' },
        gradeLevel: 4,
        items,
        levelDef,
        transferList: [],
        randomPick: 0,
        onProgress: () => {},
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('regenerates all active evaluation items for a student even when some elements were previously missing', async () => {
    const levelDef: LevelDef = {
      mode: '3',
      ids: ['상', '중', '하'],
      labels: { 상: '상', 중: '중', 하: '하' },
    };
    const items: EvalItem[] = [
      {
        id: 'e1',
        subject: '체육',
        achievementStandard: '[4체01-01] 기초 체력을 기른다.',
        manualStandard: '',
        topic: '줄넘기 기본 뛰기',
        counts: { 상: 2, 중: 1, 하: 0 },
        specificPositions: { 상: '1, 2', 중: '3', 하: '' },
      },
      {
        id: 'e2',
        subject: '체육',
        achievementStandard: '[4체01-02] 공을 다루는 기능을 익힌다.',
        manualStandard: '',
        topic: '공 주고받기',
        counts: { 상: 1, 중: 2, 하: 0 },
        specificPositions: { 상: '1', 중: '2, 3', 하: '' },
      },
      {
        id: 'e3',
        subject: '체육',
        achievementStandard: '[4체01-03] 매트 운동의 기본 동작을 수행한다.',
        manualStandard: '',
        topic: '매트 앞구르기',
        counts: { 상: 1, 중: 1, 하: 1 },
        specificPositions: { 상: '1', 중: '2', 하: '3' },
      },
    ];

    // 3번 학생(position === 2)은 평가요소 1만 있고 평가요소 2, 3이 누락된 상태
    const existingResults = [
      {
        id: 's1_0',
        level: '상',
        levelId: '상',
        text: '줄넘기 동작을 리듬감 있게 연속으로 수행함.',
        position: 0,
        itemIndex: 0,
        itemLabel: '평가요소 1',
      },
      {
        id: 's3_0',
        level: '중',
        levelId: '중',
        text: '기존 3번 학생의 줄넘기 문장임.',
        position: 2,
        itemIndex: 0,
        itemLabel: '평가요소 1',
      },
    ];

    createMock
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          result: '[중] 줄넘기 기본 자세를 익혀 일정한 박자로 꾸준히 연습함.',
        }),
      })
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          result: '[중] 짝과 거리를 맞추어 안정적으로 공을 주고받으며 활동에 참여함.',
        }),
      })
      .mockResolvedValueOnce({
        status: 'completed',
        output_text: JSON.stringify({
          result: '[하] 교사의 안내에 따라 매트 위에서 안전하게 앞구르기 동작을 시도함.',
        }),
      });

    const regenerated = await regenerateStudentSubject({
      config: { apiKey: 'test-key', model: 'gemini-3.5-flash-lite' },
      gradeLevel: 4,
      items,
      levelDef,
      transferList: [],
      position: 2,
      existingResults,
    });

    expect(createMock).toHaveBeenCalledTimes(3);
    expect(regenerated).toHaveLength(3);
    expect(regenerated.map((r) => r.itemIndex)).toEqual([0, 1, 2]);
    expect(regenerated.map((r) => r.levelId)).toEqual(['중', '중', '하']);
    expect(regenerated.every((r) => r.position === 2)).toBe(true);
    // 기존에 있던 평가요소 1의 id는 유지하여 히스토리 복원을 지원
    expect(regenerated[0].id).toBe('s3_0');

    const merged = replaceStudentResults(existingResults, 2, regenerated);
    expect(merged.map((r) => `${r.position}:${r.itemIndex}`)).toEqual(['0:0', '2:0', '2:1', '2:2']);
  });

  it('resolveStudentLevelForItem falls back from specificPositions to slot counts and sibling levels', () => {
    const levelDef: LevelDef = {
      mode: '3',
      ids: ['상', '중', '하'],
      labels: { 상: '상', 중: '중', 하: '하' },
    };
    const itemWithoutSpecific: EvalItem = {
      id: 'item_counts',
      subject: '수학',
      achievementStandard: '',
      manualStandard: '',
      topic: '분수의 덧셈',
      counts: { 상: 2, 중: 1, 하: 1 },
      specificPositions: { 상: '', 중: '', 하: '' },
    };
    // 슬롯 0,1 = 상, 슬롯 2 = 중, 슬롯 3 = 하
    expect(
      resolveStudentLevelForItem({
        item: itemWithoutSpecific,
        itemIndex: 1,
        position: 3,
        levelDef,
        transferList: [],
        existingResults: [],
      }),
    ).toBe('하');

    // 인원수 범위를 벗어난 번호(position=5)는 같은 학생의 다른 평가요소 수준을 우선 참조
    expect(
      resolveStudentLevelForItem({
        item: itemWithoutSpecific,
        itemIndex: 1,
        position: 5,
        levelDef,
        transferList: [],
        existingResults: [
          { id: 'x', level: '중', levelId: '중', text: '기존 문장임.', position: 5, itemIndex: 0 },
        ],
      }),
    ).toBe('중');
  });
});
