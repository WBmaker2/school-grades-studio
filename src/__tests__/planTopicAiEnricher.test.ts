import { describe, expect, it, vi } from 'vitest';
import type { GeminiRequestConfig } from '../services/geminiClient';
import * as geminiClient from '../services/geminiClient';
import { enrichEvalTopicsWithAi } from '../services/planTopicAiEnricher';

const mockConfig: GeminiRequestConfig = {
  apiKey: 'test-key-123',
  model: 'gemini-3.5-flash-lite',
};

describe('enrichEvalTopicsWithAi', () => {
  it('calls Gemini with masked plan context and maps enriched topics by index', async () => {
    const spy = vi.spyOn(geminiClient, 'callGeminiJson').mockResolvedValueOnce({
      items: [
        {
          index: 0,
          unitName: '3. 할 수 있는 것 묻고 답하기',
          enrichedTopic:
            '[단원] 3. 할 수 있는 것 묻고 답하기\n[평가 과제] 할 수 있는 것을 묻는 문장 읽고 의미 이해하기\n[교수·학습 및 수업 관찰 내용] 동작 카드와 그림 자료를 활용해 친구와 할 수 있는 활동을 묻고 답하는 역할극을 진행하며 문장 의미를 정확히 이해하는 과정을 관찰함.',
          matchedFromPlan: true,
        },
        {
          index: 1,
          unitName: '',
          enrichedTopic: '색깔 낱말 쓰기',
          matchedFromPlan: false,
        },
        {
          index: 99,
          enrichedTopic: '무시되어야 할 잘못된 인덱스',
          matchedFromPlan: true,
        },
      ],
    });

    const result = await enrichEvalTopicsWithAi({
      config: mockConfig,
      gradeLevel: 3,
      subject: '영어',
      planContext:
        '행복초등학교 3학년 영어 평가계획\n단원명: 3. 할 수 있는 것 묻고 답하기\n교수학습 내용: 동작 카드와 그림 자료를 활용해 친구와 역할극 진행',
      items: [
        {
          index: 0,
          label: '[이해] 할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
          standard: '[4영01-05] 쉽고 간단한 단어, 어구, 문장의 의미를 이해한다.',
          rawTopic: '할 수 있는 것을 묻는 문장을 읽고 의미 이해하기',
        },
        {
          index: 1,
          label: '[표현] 색깔 낱말 쓰기',
          standard: '[4영02-04]',
          rawTopic: '색깔 낱말 쓰기',
        },
      ],
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const [, userQuery, systemPrompt, , options] = spy.mock.calls[0];
    expect(userQuery).not.toContain('행복초등학교');
    expect(userQuery).toContain('동작 카드와 그림 자료');
    expect(systemPrompt).toContain('초등학교 3학년');
    expect(systemPrompt).toContain('영어');
    expect(options).toEqual({ includeGlobalEvalRules: false });

    expect(result.size).toBe(2);
    expect(result.get(0)?.matchedFromPlan).toBe(true);
    expect(result.get(0)?.unitName).toBe('3. 할 수 있는 것 묻고 답하기');
    expect(result.get(0)?.enrichedTopic).toContain('동작 카드와 그림 자료를 활용해');
    expect(result.get(1)?.matchedFromPlan).toBe(false);
    expect(result.has(99)).toBe(false);

    spy.mockRestore();
  });

  it('returns empty map without calling API when planContext or items are empty', async () => {
    const spy = vi.spyOn(geminiClient, 'callGeminiJson');

    const emptyPlan = await enrichEvalTopicsWithAi({
      config: mockConfig,
      gradeLevel: 4,
      planContext: '   ',
      items: [{ index: 0, label: '요소1', standard: '', rawTopic: '과제1' }],
    });
    expect(emptyPlan.size).toBe(0);
    expect(spy).not.toHaveBeenCalled();

    spy.mockRestore();
  });
});
