import { describe, expect, it } from 'vitest';
import { AVAILABLE_MODELS, DEFAULT_MODEL_ID, FIXED_MODEL_ID } from '../data/models';
import {
  createLinkedTimeoutSignal,
  isAbortError,
  isQuotaOrRateLimitError,
  parseJsonResponse,
} from '../services/geminiClient';
import { buildStyleInstruction } from '../data/stylePresets';
import { loadCurriculumForGrade } from '../data/curriculum/loader';

describe('Gemini client helpers, style presets & lazy curriculum loader', () => {
  it('locks the app model to gemini-3.5-flash-lite', () => {
    expect(FIXED_MODEL_ID).toBe('gemini-3.5-flash-lite');
    expect(DEFAULT_MODEL_ID).toBe('gemini-3.5-flash-lite');
    expect(AVAILABLE_MODELS.map((m) => m.id)).toEqual(['gemini-3.5-flash-lite']);
  });

  it('detects 429 / quota exhaustion errors reliably', () => {
    expect(isQuotaOrRateLimitError({ status: 429 })).toBe(true);
    expect(isQuotaOrRateLimitError(new Error('RESOURCE_EXHAUSTED: quota exceeded'))).toBe(true);
    expect(isQuotaOrRateLimitError(new Error('rate_limit_exceeded'))).toBe(true);
    expect(isQuotaOrRateLimitError(new Error('401 Unauthorized'))).toBe(false);
  });

  it('detects abort errors reliably', () => {
    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';
    expect(isAbortError(abortErr)).toBe(true);
    expect(isAbortError(new Error('Network timeout'))).toBe(false);
  });

  it('parses fenced JSON, raw JSON objects, arrays, and numbered fallback lines', () => {
    expect(parseJsonResponse('```json\n{"result":"완료함."}\n```')).toEqual({
      result: '완료함.',
    });
    expect(parseJsonResponse('["첫 번째 문장임.", "두 번째 문장임."]')).toEqual({
      list: ['첫 번째 문장임.', '두 번째 문장임.'],
    });
    expect(parseJsonResponse('1. 수업에 적극적으로 참여함.\n2. 친구와 협력하여 해결함.')).toEqual({
      list: ['수업에 적극적으로 참여함.', '친구와 협력하여 해결함.'],
    });
  });

  it('rejects truncated/malformed JSON instead of splitting raw JSON syntax into sentences', () => {
    const truncatedPayload = `{
  "result": "success",
  "list": [
    " 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 대화의 세부 정보를 완벽하게 파악함.",
    " 일상생활`;
    expect(() => parseJsonResponse(truncatedPayload, 'list')).toThrow();
    expect(() => parseJsonResponse(truncatedPayload)).toThrow();

    const truncatedFenced = '```json\n{\n  "list": [\n    "[매우잘함] 수업에 참여함.",\n    "[잘함] 일상생활';
    expect(() => parseJsonResponse(truncatedFenced, 'list')).toThrow();
  });

  it('ignores dummy status result fields and rejects empty/artifact-only lists in list mode', () => {
    expect(
      parseJsonResponse(
        JSON.stringify({
          result: 'success',
          list: [
            ' [매우잘함] 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 이해함. ',
            '"result": "success",',
            '"list": [',
            '" 일상생활',
          ],
        }),
        'list',
      ),
    ).toEqual({
      list: ['[매우잘함] 빈도를 묻고 답하는 다양한 표현을 정확하게 듣고 이해함.'],
    });

    expect(() => parseJsonResponse(JSON.stringify({ result: 'success' }), 'list')).toThrow();
    expect(() =>
      parseJsonResponse(JSON.stringify({ result: 'success', list: [] }), 'list'),
    ).toThrow();
  });

  it('builds teacher style instruction including few-shot example', () => {
    const instruction = buildStyleInstruction({
      tone: 'warm',
      length: 'concise',
      exampleText: '친구의 말에 귀를 기울이며 협력하는 모습이 돋보임.',
    });
    expect(instruction).toContain('따뜻·격려형');
    expect(instruction).toContain('간결 (1~2문장)');
    expect(instruction).toContain('친구의 말에 귀를 기울이며');
  });

  it('combines external abort signal and timeout independently', async () => {
    const ext = new AbortController();
    const linkedByExt = createLinkedTimeoutSignal(ext.signal, 5000);
    ext.abort();
    expect(linkedByExt.signal.aborted).toBe(true);
    expect(linkedByExt.didTimeout()).toBe(false);
    linkedByExt.cleanup();

    const linkedByTimeout = createLinkedTimeoutSignal(undefined, 20);
    await new Promise((r) => setTimeout(r, 45));
    expect(linkedByTimeout.signal.aborted).toBe(true);
    expect(linkedByTimeout.didTimeout()).toBe(true);
    linkedByTimeout.cleanup();
  });

  it('lazy-loads curriculum standards per grade bucket', async () => {
    const g1 = await loadCurriculumForGrade(1);
    const g3 = await loadCurriculumForGrade(3);
    const g5 = await loadCurriculumForGrade(5);
    expect(Object.keys(g1)).toContain('국어');
    expect(Object.keys(g3)).toContain('과학');
    expect(Object.keys(g5)).toContain('실과');
  });
});
