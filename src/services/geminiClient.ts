import { GoogleGenAI } from '@google/genai';
import { FALLBACK_MODEL_ID, PRIMARY_FREE_MODEL_ID } from '../data/models';
import { GLOBAL_EVAL_RULES } from '../data/prompts';

export interface GeminiStructuredResponse {
  result?: string;
  list?: string[];
}

export interface GeminiRequestConfig {
  apiKey: string;
  model: string;
  onFallback?: (fromModel: string, toModel: string) => void;
}

const STRUCTURED_SCHEMA = {
  type: 'object',
  properties: {
    result: { type: 'string' },
    list: { type: 'array', items: { type: 'string' } },
  },
};

/**
 * 모델별 최저 지연 thinking_level 반환
 * - gemini-4-hydrogen / gemini-4-neon은 기본값이 high이므로 low로 낮춰 응답 속도를 대폭 단축
 * - gemini-3.5-flash-lite는 minimal 지원 (Gemini 4 및 3.8 Flash는 minimal 미지원 -> low 사용)
 */
function getFastThinkingLevel(model: string): 'minimal' | 'low' {
  if (model.includes('flash-lite')) return 'minimal';
  return 'low';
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
  return name === 'TimeoutError' || name === 'RequestTimeoutError' || msg.includes('timed out') || msg.includes('timeout');
}

function formatApiError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err || '알 수 없는 오류');
  if (isTimeoutError(err)) {
    return new Error('응답 시간이 초과되었습니다. 잠시 후 다시 시도하거나 더 빠른 모델을 선택해주세요.');
  }
  if (isQuotaOrRateLimitError(err)) {
    return new Error(
      `API 사용량 한도 초과(429)입니다. 잠시 후 다시 시도하거나 대체 모델(${FALLBACK_MODEL_ID})을 선택해주세요.`,
    );
  }
  if (isAuthError(err)) {
    return new Error(
      'API 키가 올바르지 않거나 권한이 없습니다. 상단 API 키 설정에서 연결 테스트를 진행해주세요.',
    );
  }
  return new Error(`AI API 오류: ${msg}`);
}

function parseJsonResponse(rawText: string): GeminiStructuredResponse {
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

async function withRetry<T>(
  fn: () => Promise<T>,
  options: { retries?: number; delayMs?: number; bailOnQuota?: boolean } = {},
): Promise<T> {
  const { retries = 1, delayMs = 800, bailOnQuota = false } = options;
  try {
    return await fn();
  } catch (err) {
    if (
      retries <= 0 ||
      isAuthError(err) ||
      isTimeoutError(err) ||
      (bailOnQuota && isQuotaOrRateLimitError(err))
    ) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return withRetry(fn, { retries: retries - 1, delayMs: delayMs * 2, bailOnQuota });
  }
}

async function executeStructuredInteraction(
  ai: GoogleGenAI,
  model: string,
  userQuery: string,
  finalSystemPrompt: string,
  bailOnQuota: boolean,
): Promise<GeminiStructuredResponse> {
  const interaction = await withRetry(
    () =>
      ai.interactions.create(
        {
          model,
          input: userQuery,
          system_instruction: finalSystemPrompt,
          store: false,
          generation_config: {
            thinking_level: getFastThinkingLevel(model),
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: STRUCTURED_SCHEMA,
          },
        },
        {
          // SDK 내부 장기 재시도(4회/30초) 대신 빠른 폴백과 명시적 타임아웃 적용
          retries: { strategy: 'none' },
          timeout_ms: 45000,
        },
      ),
    { bailOnQuota },
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('AI 응답이 비어 있습니다. 다시 시도해주세요.');
  }
  return parseJsonResponse(rawText);
}

export async function callGeminiStructured(
  config: GeminiRequestConfig,
  userQuery: string,
  systemPrompt: string,
): Promise<GeminiStructuredResponse> {
  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Gemini API 키가 설정되지 않았습니다. 우측 상단 [API 키] 버튼에서 키를 입력해주세요.');
  }

  const ai = new GoogleGenAI({ apiKey: trimmedKey });
  const finalSystemPrompt = `${systemPrompt}\n${GLOBAL_EVAL_RULES}`;
  const canFallback = config.model === PRIMARY_FREE_MODEL_ID;

  try {
    return await executeStructuredInteraction(
      ai,
      config.model,
      userQuery,
      finalSystemPrompt,
      canFallback,
    );
  } catch (err) {
    // gemini-4-hydrogen 한도 초과(429/RESOURCE_EXHAUSTED) 시 gemini-3.8-flash로 즉시 자동 대체
    if (canFallback && isQuotaOrRateLimitError(err)) {
      config.onFallback?.(PRIMARY_FREE_MODEL_ID, FALLBACK_MODEL_ID);
      try {
        return await executeStructuredInteraction(
          ai,
          FALLBACK_MODEL_ID,
          userQuery,
          finalSystemPrompt,
          false,
        );
      } catch (fallbackErr) {
        throw formatApiError(fallbackErr);
      }
    }
    throw formatApiError(err);
  }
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
      timeout_ms: 15000,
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

  const started = performance.now();
  try {
    const ai = new GoogleGenAI({ apiKey: trimmedKey });
    try {
      await pingModel(ai, config.model);
      const elapsedMs = Math.round(performance.now() - started);
      return {
        ok: true,
        elapsedMs,
        message: `연결 성공! (${config.model} · ${elapsedMs}ms)`,
      };
    } catch (err) {
      if (config.model === PRIMARY_FREE_MODEL_ID && isQuotaOrRateLimitError(err)) {
        await pingModel(ai, FALLBACK_MODEL_ID);
        const elapsedMs = Math.round(performance.now() - started);
        return {
          ok: true,
          elapsedMs,
          usedFallback: true,
          message: `${PRIMARY_FREE_MODEL_ID} 한도 초과 감지 → 대체 모델(${FALLBACK_MODEL_ID}) 연결 정상! (${elapsedMs}ms)`,
        };
      }
      throw err;
    }
  } catch (err) {
    const formatted = formatApiError(err);
    return {
      ok: false,
      elapsedMs: Math.round(performance.now() - started),
      message: `연결 실패: ${formatted.message}`,
    };
  }
}
