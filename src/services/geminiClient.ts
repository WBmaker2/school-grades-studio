import { GoogleGenAI } from '@google/genai';
import { FALLBACK_MODEL_ID, FIXED_MODEL_ID } from '../data/models';
import { GLOBAL_EVAL_RULES } from '../data/prompts';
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
  return new Error(`AI API 오류: ${msg}`);
}

export function parseJsonResponse(rawText: string): GeminiStructuredResponse {
  let jsonText = rawText.trim();
  if (jsonText.startsWith('```json')) jsonText = jsonText.slice(7);
  else if (jsonText.startsWith('```')) jsonText = jsonText.slice(3);
  if (jsonText.endsWith('```')) jsonText = jsonText.slice(0, -3);
  jsonText = jsonText.trim();

  try {
    const parsed = JSON.parse(jsonText);
    if (Array.isArray(parsed)) return { list: parsed.map(String) };
    if (parsed && typeof parsed === 'object') return parsed as GeminiStructuredResponse;
  } catch {
    const start = jsonText.indexOf('{');
    const end = jsonText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(jsonText.slice(start, end + 1)) as GeminiStructuredResponse;
      } catch {
        // fall through
      }
    }
  }

  const lines = jsonText
    .split('\n')
    .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((l) => l.length > 5);
  if (lines.length > 0) return { list: lines };
  throw new Error('AI 응답을 해석하지 못했습니다. 다시 시도해주세요.');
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
  fn: () => Promise<T>,
  options: {
    signal?: AbortSignal;
    onRateLimitWait?: RateLimitWaitCallback;
    maxCooldownRetries?: number;
  },
): Promise<T> {
  const { signal, onRateLimitWait, maxCooldownRetries = COOLDOWN_BACKOFF_MS.length } = options;
  let transientRetries = 1;
  let cooldownAttempt = 0;

  while (true) {
    if (signal?.aborted) {
      const e = new Error('Aborted');
      e.name = 'AbortError';
      throw e;
    }
    await globalGeminiRateLimiter.acquire(signal, onRateLimitWait);
    try {
      return await fn();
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
      await sleepAbortable(800, signal);
    }
  }
}

async function executeStructuredInteraction(
  ai: GoogleGenAI,
  model: string,
  userQuery: string,
  finalSystemPrompt: string,
  signal?: AbortSignal,
  onStreamDelta?: (preview: string) => void,
  onRateLimitWait?: RateLimitWaitCallback,
  timeoutMs = 45000,
  schema: Record<string, unknown> = STRUCTURED_SCHEMA,
): Promise<string> {
  const rawText = await runWithResilience(
    async () => {
      const linked = createLinkedTimeoutSignal(signal, timeoutMs);
      try {
        if (onStreamDelta) {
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
            if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
              acc += event.delta.text ?? '';
              onStreamDelta(extractReadablePreview(acc));
            }
          }
          return acc.trim();
        }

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
        return interaction.output_text?.trim() || '';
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

  if (!rawText) {
    throw new Error('AI 응답이 비어 있습니다. 다시 시도해주세요.');
  }
  return rawText;
}

function parseRawJsonObject<T>(rawText: string): T {
  let jsonText = rawText.trim();
  if (jsonText.startsWith('```json')) jsonText = jsonText.slice(7);
  else if (jsonText.startsWith('```')) jsonText = jsonText.slice(3);
  if (jsonText.endsWith('```')) jsonText = jsonText.slice(0, -3);
  jsonText = jsonText.trim();

  try {
    return JSON.parse(jsonText) as T;
  } catch {
    const start = jsonText.indexOf('{');
    const end = jsonText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(jsonText.slice(start, end + 1)) as T;
    }
    throw new Error('AI JSON 응답을 해석하지 못했습니다. 다시 시도해주세요.');
  }
}

async function executeWithOptionalFallback(
  config: GeminiRequestConfig,
  userQuery: string,
  finalSystemPrompt: string,
  schema: Record<string, unknown>,
): Promise<string> {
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
    const rawText = await executeStructuredInteraction(
      ai,
      activeModel,
      userQuery,
      finalSystemPrompt,
      config.signal,
      config.onStreamDelta,
      config.onRateLimitWait,
      timeoutMs,
      schema,
    );
    config.onModelUsage?.(activeModel, false);
    return rawText;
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
        const rawFallback = await executeStructuredInteraction(
          ai,
          fallbackModel,
          userQuery,
          finalSystemPrompt,
          config.signal,
          config.onStreamDelta,
          config.onRateLimitWait,
          timeoutMs,
          schema,
        );
        config.onModelUsage?.(fallbackModel, true);
        return rawFallback;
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
  const rawText = await executeWithOptionalFallback(config, userQuery, finalSystemPrompt, schema);
  return parseRawJsonObject<T>(rawText);
}

export async function callGeminiStructured(
  config: GeminiRequestConfig,
  userQuery: string,
  systemPrompt: string,
): Promise<GeminiStructuredResponse> {
  const finalSystemPrompt = `${systemPrompt}\n${GLOBAL_EVAL_RULES}`;
  const rawText = await executeWithOptionalFallback(
    config,
    userQuery,
    finalSystemPrompt,
    STRUCTURED_SCHEMA,
  );
  return parseJsonResponse(rawText);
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
