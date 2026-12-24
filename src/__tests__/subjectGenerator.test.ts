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
import { generateSubjectBatch } from '../services/subjectGenerator';

async function* makeSseStream(events: Array<Record<string, unknown>>) {
  for (const ev of events) {
    yield ev;
  }
}

describe('Gemini streaming recovery & subject batch generation', () => {
  beforeEach(() => {
    createMock.mockReset();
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
});
