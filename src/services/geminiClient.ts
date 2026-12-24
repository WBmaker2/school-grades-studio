import { GoogleGenAI } from '@google/genai';
import { FALLBACK_MODEL_ID, FIXED_MODEL_ID } from '../data/models';
import { GLOBAL_EVAL_RULES } from '../data/prompts';
import { isMalformedSentenceArtifact } from '../utils/aiHelpers';
import {
  extractRetryAfterMs,
  globalGeminiRateLimiter,
  isDailyQuotaExhaustedError,
  type RateLimitWaitCallback,
  sleepAbortable,
  waitWithCountdown,
} from './rateLimiter';

export interface GeminiStructuredResponse {
  result?: string;
  list?: string[];
}

export type StructuredResponseMode = 'auto' | 'list' | 'result';

export interface GeminiRequestConfig {
  apiKey: string;
  model: string;
  fallbackModel?: string;
  enableAutoFallback?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
  onStreamDelta?: (previewText: string) => void;
  onFallback?: (fromModel: string, toModel: string) => void;
  onModelUsage?: (model: string, wasFallback: boolean) => void;
  onRateLimitWait?: RateLimitWaitCallback;
}

const STRUCTURED_SCHEMA = {
  type: 'object',
  properties: {
    result: { type: 'string' },
    list: { type: 'array', items: { type: 'string' } },
  },
};

const LIST_SCHEMA = {
  type: 'object',
  properties: {
    list: { type: 'array', items: { type: 'string' } },
  },
  required: ['list'],
};

const RESULT_SCHEMA = {
  type: 'object',
  properties: {
    result: { type: 'string' },
  },
  required: ['result'],
};

const FAILED_OR_INCOMPLETE_STATUSES = new Set([
  'failed',
  'cancelled',
  'incomplete',
  'budget_exceeded',
]);

function createMalformedResponseError(message: string): Error {
  const err = new Error(message);
  err.name = 'MalformedAiResponseError';
  return err;
}

function getSchemaForMode(mode: StructuredResponseMode): Record<string, unknown> {
  if (mode === 'list') return LIST_SCHEMA;
  if (mode === 'result') return RESULT_SCHEMA;
  return STRUCTURED_SCHEMA;
}

const COOLDOWN_BACKOFF_MS = [12_000, 25_000];

function getFastThinkingLevel(model: string): 'minimal' | 'low' {
  if (model.includes('flash-lite')) return 'minimal';
  return 'low';
}

export function isAbortError(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name || '';
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return name === 'AbortError' || name === 'RequestAbortedError' || msg.includes('aborted');
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number } | null)?.status ??
    (err as { statusCode?: number } | null)?.statusCode;
  if (status === 429) return true;
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('resource exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('rate_limit') ||
    msg.includes('too many requests')
  );
}

function isAuthError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number } | null)?.status ??
    (err as { statusCode?: number } | null)?.statusCode;
  if (status === 401 || status === 403) return true;
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('api key') ||
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('unauthenticated')
  );
}

function isTimeoutError(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name || '';
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    name === 'TimeoutError' ||
    name === 'RequestTimeoutError' ||
    msg.includes('timed out') ||
    msg.includes('timeout')
  );
}

function formatApiError(err: unknown, activeModel: string): Error {
  if (isAbortError(err)) {
    const abortErr = new Error('사용자가 생성을 중단했습니다.');
    abortErr.name = 'AbortError';
    return abortErr;
  }
  const msg = err instanceof Error ? err.message : String(err || '알 수 없는 오류');
  if (isTimeoutError(err)) {
    return new Error('응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.');
  }
  if (isQuotaOrRateLimitError(err)) {
    return new Error(
      `API 사용량 한도 초과(429)입니다. ${activeModel} 한도(무료 기준 분당 15회 · 일일 500회)를 초과했으니 잠시 후 다시 시도해주세요.`,
    );
  }
  if (isAuthError(err)) {
    return new Error(
      'API 키가 올바르지 않거나 권한이 없습니다. 상단 API 설정에서 연결 테스트를 진행해주세요.',
    );
  }
  if ((err as { name?: string } | null)?.name === 'MalformedAiResponseError') {
    return new Error(msg);
  }
  return new Error(`AI API 오류: ${msg}`);
}

function stripMarkdownFence(rawText: string): string {
  let jsonText = rawText.trim();
  if (jsonText.startsWith('```json')) jsonText = jsonText.slice(7);
  else if (jsonText.startsWith('```')) jsonText = jsonText.slice(3);
  if (jsonText.endsWith('```')) jsonText = jsonText.slice(0, -3);
  return jsonText.trim();
}

function isLikelyJsonText(rawText: string, strippedText: string): boolean {
  if (strippedText.startsWith('{') || strippedText.startsWith('[')) return true;
  if (/```(?:json)?\s*[\[{]/i.test(rawText)) return true;
  if (/^\s*["']?(?:list|result)["']?\s*:/m.test(strippedText)) return true;
  return false;
}

function tryParseJsonContainer(jsonText: string): unknown | undefined {
  try {
    return JSON.parse(jsonText);
  } catch {
    const objStart = jsonText.indexOf('{');
    const objEnd = jsonText.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      try {
        return JSON.parse(jsonText.slice(objStart, objEnd + 1));
      } catch {
        // fall through to array slice
      }
    }
    const arrStart = jsonText.indexOf('[');
    const arrEnd = jsonText.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      try {
        return JSON.parse(jsonText.slice(arrStart, arrEnd + 1));
      } catch {
        // fall through
      }
    }
    return undefined;
  }
}

function cleanParsedList(items: unknown[]): string[] {
  return items
    .map((item) => (typeof item === 'string' ? item : String(item ?? '')).trim())
    .filter((s) => s.length > 0 && !isMalformedSentenceArtifact(s));
}

export function parseJsonResponse(
  rawText: string,
  mode: StructuredResponseMode = 'auto',
): GeminiStructuredResponse {
  const jsonText = stripMarkdownFence(rawText);
  const parsed = tryParseJsonContainer(jsonText);

  if (parsed !== undefined) {
    if (Array.isArray(parsed)) {
      const list = cleanParsedList(parsed);
      if (list.length === 0) {
        throw createMalformedResponseError('AI 응답에 유효한 문장이 없습니다. 다시 시도해주세요.');
      }
      return mode === 'result' ? { result: list[0], list } : { list };
    }

    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      const list = Array.isArray(record.list) ? cleanParsedList(record.list) : undefined;
      const rawResult = typeof record.result === 'string' ? record.result.trim() : undefined;
      const result = rawResult && !isMalformedSentenceArtifact(rawResult) ? rawResult : undefined;

      if (mode === 'list') {
        if (list && list.length > 0) return { list };
        throw createMalformedResponseError(
          'AI 응답의 문장 목록(list)이 비어 있거나 형식이 올바르지 않습니다. 다시 시도해주세요.',
        );
      }

      if (mode === 'result') {
        if (result) return { result, ...(list?.length ? { list } : {}) };
        if (list && list.length > 0) return { result: list[0], list };
        throw createMalformedResponseError(
          'AI 응답 문장이 비어 있거나 형식이 올바르지 않습니다. 다시 시도해주세요.',
        );
      }

      if ((list && list.length > 0) || result) {
        return {
          ...(result ? { result } : {}),
          ...(list && list.length > 0 ? { list } : {}),
        };
      }
      throw createMalformedResponseError('AI 응답에 유효한 문장이 없습니다. 다시 시도해주세요.');
    }
  }

  // JSON 형태였으나 중간에 잘렸거나 깨진 경우, 줄 단위 분할로 JSON 구문을 문장으로 유입시키지 않고 에러 처리(재시도 유도)
  if (isLikelyJsonText(rawText, jsonText)) {
    throw createMalformedResponseError(
      'AI 응답이 중간에 끊기거나 JSON 형식이 올바르지 않습니다. 다시 시도해주세요.',
    );
  }

  const lines = jsonText
    .split('\n')
    .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((l) => l.length > 5 && !isMalformedSentenceArtifact(l));
  if (lines.length > 0) {
    return mode === 'result' ? { result: lines.join(' '), list: lines } : { list: lines };
  }
  throw createMalformedResponseError('AI 응답을 해석하지 못했습니다. 다시 시도해주세요.');
}

function extractReadablePreview(rawJsonSoFar: string): string {
  const cleaned = rawJsonSoFar
    .replace(/[{}\[\]"]/g, ' ')
    .replace(/\b(list|result)\s*:/g, '')
    .replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 88 ? `…${cleaned.slice(-88)}` : cleaned;
}

export function createLinkedTimeoutSignal(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timerId = setTimeout(() => {
    timedOut = true;
    const timeoutErr = new Error(`Request timed out after ${timeoutMs}ms`);
    timeoutErr.name = 'TimeoutError';
    controller.abort(timeoutErr);
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timerId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function runWithResilience<T>(
  fn: (transientAttempt: number) => Promise<T>,
  options: {
    signal?: AbortSignal;
    onRateLimitWait?: RateLimitWaitCallback;
    maxCooldownRetries?: number;
  },
): Promise<T> {
  const { signal, onRateLimitWait, maxCooldownRetries = COOLDOWN_BACKOFF_MS.length } = options;
  let transientRetries = 2;
  let transientAttempt = 0;
  let cooldownAttempt = 0;

  while (true) {
    if (signal?.aborted) {
      const e = new Error('Aborted');
      e.name = 'AbortError';
      throw e;
    }
    await globalGeminiRateLimiter.acquire(signal, onRateLimitWait);
    try {
      return await fn(transientAttempt);
    } catch (err) {
      if (isAbortError(err) || isAuthError(err) || isTimeoutError(err)) {
        throw err;
      }
      if (isQuotaOrRateLimitError(err)) {
        if (isDailyQuotaExhaustedError(err) || cooldownAttempt >= maxCooldownRetries) {
          throw err;
        }
        const waitMs = extractRetryAfterMs(err, COOLDOWN_BACKOFF_MS[cooldownAttempt] ?? 20_000);
        cooldownAttempt++;
        await waitWithCountdown(waitMs, 'cooldown', signal, onRateLimitWait);
        continue;
      }
      if (transientRetries <= 0) {
        throw err;
      }
      transientRetries--;
      transientAttempt++;
      await sleepAbortable(800, signal);
    }
  }
}

async function executeStructuredInteraction<T>(
  ai: GoogleGenAI,
  model: string,
  userQuery: string,
  finalSystemPrompt: string,
  parseResponse: (rawText: string) => T,
  signal?: AbortSignal,
  onStreamDelta?: (preview: string) => void,
  onRateLimitWait?: RateLimitWaitCallback,
  timeoutMs = 45000,
  schema: Record<string, unknown> = STRUCTURED_SCHEMA,
): Promise<T> {
  return runWithResilience(
    async (transientAttempt) => {
      const linked = createLinkedTimeoutSignal(signal, timeoutMs);
      try {
        let rawText = '';
        // 첫 시도는 스트리밍, 중간 끊김/파싱 실패 재시도는 비스트리밍 단건 응답으로 안정성 확보
        if (onStreamDelta && transientAttempt === 0) {
          const stream = await ai.interactions.create(
            {
              model,
              input: userQuery,
              system_instruction: finalSystemPrompt,
              store: false,
              stream: true,
              generation_config: { thinking_level: getFastThinkingLevel(model) },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema,
              },
            },
            {
              retries: { strategy: 'none' },
              timeout_ms: timeoutMs,
              fetch_options: { signal: linked.signal },
            },
          );
          let acc = '';
          for await (const event of stream) {
            if (linked.didTimeout()) {
              const tErr = new Error(`Request timed out after ${timeoutMs}ms`);
              tErr.name = 'TimeoutError';
              throw tErr;
            }
            if (signal?.aborted) {
              const e = new Error('Aborted');
              e.name = 'AbortError';
              throw e;
            }
            if (event.event_type === 'error') {
              const errMsg = event.error?.message || '스트리밍 중 오류가 발생했습니다.';
              throw createMalformedResponseError(`AI 응답 스트림이 중단되었습니다: ${errMsg}`);
            }
            if (
              event.event_type === 'interaction.status_update' &&
              FAILED_OR_INCOMPLETE_STATUSES.has(event.status)
            ) {
              throw createMalformedResponseError(
                `AI 응답이 정상 완료되지 않았습니다 (${event.status}). 다시 시도해주세요.`,
              );
            }
            if (
              event.event_type === 'interaction.completed' &&
              event.interaction?.status &&
              event.interaction.status !== 'completed'
            ) {
              throw createMalformedResponseError(
                `AI 응답이 중간에 종료되었습니다 (${event.interaction.status}). 다시 시도해주세요.`,
              );
            }
            if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
              acc += event.delta.text ?? '';
              onStreamDelta(extractReadablePreview(acc));
            }
          }
          rawText = acc.trim();
        } else {
          const interaction = await ai.interactions.create(
            {
              model,
              input: userQuery,
              system_instruction: finalSystemPrompt,
              store: false,
              generation_config: { thinking_level: getFastThinkingLevel(model) },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema,
              },
            },
            {
              retries: { strategy: 'none' },
              timeout_ms: timeoutMs,
              fetch_options: { signal: linked.signal },
            },
          );
          if (interaction.status && FAILED_OR_INCOMPLETE_STATUSES.has(interaction.status)) {
            throw createMalformedResponseError(
              `AI 응답이 정상 완료되지 않았습니다 (${interaction.status}). 다시 시도해주세요.`,
            );
          }
          rawText = interaction.output_text?.trim() || '';
        }

        if (!rawText) {
          throw createMalformedResponseError('AI 응답이 비어 있습니다. 다시 시도해주세요.');
        }
        return parseResponse(rawText);
      } catch (err) {
        if (linked.didTimeout()) {
          const tErr = new Error(`Request timed out after ${timeoutMs}ms`);
          tErr.name = 'TimeoutError';
          throw tErr;
        }
        throw err;
      } finally {
        linked.cleanup();
      }
    },
    { signal, onRateLimitWait },
  );
}

function parseRawJsonObject<T>(rawText: string): T {
  const jsonText = stripMarkdownFence(rawText);
  const parsed = tryParseJsonContainer(jsonText);
  if (parsed !== undefined && parsed !== null && typeof parsed === 'object') {
    return parsed as T;
  }
  throw createMalformedResponseError('AI JSON 응답을 해석하지 못했습니다. 다시 시도해주세요.');
}

async function executeWithOptionalFallback<T>(
  config: GeminiRequestConfig,
  userQuery: string,
  finalSystemPrompt: string,
  schema: Record<string, unknown>,
  parseResponse: (rawText: string) => T,
): Promise<T> {
  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    throw new Error(
      'Gemini API 키가 설정되지 않았습니다. 우측 상단 [API 설정] 버튼에서 키를 입력해주세요.',
    );
  }

  const ai = new GoogleGenAI({ apiKey: trimmedKey });
  const activeModel = config.model?.trim() || FIXED_MODEL_ID;
  const timeoutMs = config.timeoutMs ?? 45000;
  const fallbackModel =
    config.fallbackModel?.trim() ||
    (activeModel === FIXED_MODEL_ID ? FALLBACK_MODEL_ID : FIXED_MODEL_ID);

  try {
    const parsed = await executeStructuredInteraction(
      ai,
      activeModel,
      userQuery,
      finalSystemPrompt,
      parseResponse,
      config.signal,
      config.onStreamDelta,
      config.onRateLimitWait,
      timeoutMs,
      schema,
    );
    config.onModelUsage?.(activeModel, false);
    return parsed;
  } catch (err) {
    if (
      config.enableAutoFallback &&
      isQuotaOrRateLimitError(err) &&
      !isAbortError(err) &&
      fallbackModel &&
      fallbackModel !== activeModel
    ) {
      config.onFallback?.(activeModel, fallbackModel);
      try {
        const parsedFallback = await executeStructuredInteraction(
          ai,
          fallbackModel,
          userQuery,
          finalSystemPrompt,
          parseResponse,
          config.signal,
          config.onStreamDelta,
          config.onRateLimitWait,
          timeoutMs,
          schema,
        );
        config.onModelUsage?.(fallbackModel, true);
        return parsedFallback;
      } catch (fbErr) {
        throw formatApiError(fbErr, fallbackModel);
      }
    }
    throw formatApiError(err, activeModel);
  }
}

export async function callGeminiJson<T>(
  config: GeminiRequestConfig,
  userQuery: string,
  systemPrompt: string,
  schema: Record<string, unknown>,
  options?: { includeGlobalEvalRules?: boolean },
): Promise<T> {
  const includeGlobal = options?.includeGlobalEvalRules ?? true;
  const finalSystemPrompt = includeGlobal ? `${systemPrompt}\n${GLOBAL_EVAL_RULES}` : systemPrompt;
  return executeWithOptionalFallback(
    config,
    userQuery,
    finalSystemPrompt,
    schema,
    parseRawJsonObject<T>,
  );
}

export async function callGeminiStructured(
  config: GeminiRequestConfig,
  userQuery: string,
  systemPrompt: string,
  options?: { mode?: StructuredResponseMode },
): Promise<GeminiStructuredResponse> {
  const mode = options?.mode ?? 'auto';
  const finalSystemPrompt = `${systemPrompt}\n${GLOBAL_EVAL_RULES}`;
  return executeWithOptionalFallback(
    config,
    userQuery,
    finalSystemPrompt,
    getSchemaForMode(mode),
    (rawText) => parseJsonResponse(rawText, mode),
  );
}

async function pingModel(ai: GoogleGenAI, model: string): Promise<void> {
  await ai.interactions.create(
    {
      model,
      input: 'Reply with OK only.',
      store: false,
      generation_config: {
        thinking_level: getFastThinkingLevel(model),
        max_output_tokens: 128,
      },
    },
    {
      retries: { strategy: 'none' },
      timeout_ms: 25000,
    },
  );
}

export async function testGeminiConnection(
  config: GeminiRequestConfig,
): Promise<{ ok: boolean; elapsedMs: number; message: string; usedFallback?: boolean }> {
  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, elapsedMs: 0, message: '테스트할 API 키를 먼저 입력해주세요.' };
  }

  const activeModel = config.model?.trim() || FIXED_MODEL_ID;
  const started = performance.now();
  try {
    const ai = new GoogleGenAI({ apiKey: trimmedKey });
    await pingModel(ai, activeModel);
    const elapsedMs = Math.round(performance.now() - started);
    return {
      ok: true,
      elapsedMs,
      message: `연결 성공! (${activeModel} · ${elapsedMs}ms)`,
    };
  } catch (err) {
    const formatted = formatApiError(err, activeModel);
    return {
      ok: false,
      elapsedMs: Math.round(performance.now() - started),
      message: `연결 실패: ${formatted.message}`,
    };
  }
}
