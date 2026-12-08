export type RateLimitWaitReason = 'rpm' | 'cooldown';

export type RateLimitWaitCallback = (secondsLeft: number, reason: RateLimitWaitReason) => void;

function createAbortError(): Error {
  const err = new Error('Aborted');
  err.name = 'AbortError';
  return err;
}

export function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.reject(createAbortError());

  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * 카운트다운 콜백과 함께 지정 시간만큼 대기 (AbortSignal 즉시 중단 지원)
 */
export async function waitWithCountdown(
  totalMs: number,
  reason: RateLimitWaitReason,
  signal?: AbortSignal,
  onWaitStatus?: RateLimitWaitCallback,
): Promise<void> {
  if (totalMs <= 0) return;
  const deadline = Date.now() + totalMs;

  try {
    while (true) {
      if (signal?.aborted) throw createAbortError();
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) break;
      const secs = Math.max(1, Math.ceil(remainingMs / 1000));
      onWaitStatus?.(secs, reason);
      await sleepAbortable(Math.min(1000, remainingMs), signal);
    }
  } finally {
    onWaitStatus?.(0, reason);
  }
}

/**
 * 에러 객체/메시지에서 Retry-After 대기 시간(ms) 추출
 */
export function extractRetryAfterMs(err: unknown, fallbackMs: number): number {
  const headers = (err as { headers?: Record<string, string> | Headers } | null)?.headers;
  let retryHeader: string | null = null;
  if (headers && typeof (headers as Headers).get === 'function') {
    retryHeader = (headers as Headers).get('retry-after');
  } else if (headers && typeof headers === 'object') {
    const rec = headers as Record<string, string>;
    retryHeader = rec['retry-after'] ?? rec['Retry-After'] ?? null;
  }

  if (retryHeader) {
    const asNum = Number(retryHeader);
    if (Number.isFinite(asNum) && asNum > 0) {
      return Math.min(60_000, Math.max(1000, Math.ceil(asNum * 1000)));
    }
  }

  const msg = err instanceof Error ? err.message : String(err ?? '');
  const secMatch = msg.match(/retry\s*(?:in|after)\s*(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(60_000, Math.max(1000, Math.ceil(secs * 1000)));
    }
  }

  return fallbackMs;
}

/**
 * 일일 한도(RPD) 완전 소진 여부 휴리스틱 판별
 */
export function isDailyQuotaExhaustedError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('per_day') ||
    msg.includes('per day') ||
    msg.includes('daily') ||
    msg.includes('requestsperday') ||
    msg.includes('rpd')
  );
}

/**
 * 슬라이딩 윈도우 기반 클라이언트 RPM 레이트 리미터 (기본 안전 마진: 14 req / 60s)
 */
export class RpmRateLimiter {
  private timestamps: number[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly maxRequests: number = 14,
    private readonly windowMs: number = 60_000,
  ) {}

  async acquire(signal?: AbortSignal, onWaitStatus?: RateLimitWaitCallback): Promise<void> {
    const run = async () => {
      while (true) {
        if (signal?.aborted) throw createAbortError();
        const now = Date.now();
        this.timestamps = this.timestamps.filter((t) => now - t < this.windowMs);

        if (this.timestamps.length < this.maxRequests) {
          this.timestamps.push(now);
          return;
        }

        const oldest = this.timestamps[0];
        const waitMs = Math.max(250, oldest + this.windowMs - now + 150);
        await waitWithCountdown(waitMs, 'rpm', signal, onWaitStatus);
      }
    };

    const ticket = this.queue.then(run, run);
    this.queue = ticket.catch(() => {
      // 큐가 중단된 요청 때문에 영구 reject 상태로 굳지 않도록 회복
    });
    return ticket;
  }

  getActiveCount(now = Date.now()): number {
    this.timestamps = this.timestamps.filter((t) => now - t < this.windowMs);
    return this.timestamps.length;
  }

  reset(): void {
    this.timestamps = [];
    this.queue = Promise.resolve();
  }
}

export const globalGeminiRateLimiter = new RpmRateLimiter(14, 60_000);
