import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extractRetryAfterMs,
  isDailyQuotaExhaustedError,
  RpmRateLimiter,
  waitWithCountdown,
} from '../services/rateLimiter';

describe('RPM sliding-window rate limiter & cooldown helpers', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces sliding-window request cap and emits countdown ticks until slot reopens', async () => {
    vi.useFakeTimers();
    const limiter = new RpmRateLimiter(2, 5_000);
    const ticks: number[] = [];

    await limiter.acquire();
    await limiter.acquire();
    expect(limiter.getActiveCount()).toBe(2);

    const thirdPromise = limiter.acquire(undefined, (sec) => ticks.push(sec));
    await vi.advanceTimersByTimeAsync(5_500);
    await thirdPromise;

    expect(ticks.some((s) => s > 0)).toBe(true);
    expect(ticks[ticks.length - 1]).toBe(0);
  });

  it('aborts immediately when AbortSignal fires and keeps queue healthy for next caller', async () => {
    vi.useFakeTimers();
    const limiter = new RpmRateLimiter(1, 5_000);
    await limiter.acquire();

    const ctrl = new AbortController();
    const blocked = limiter.acquire(ctrl.signal);
    const rejection = expect(blocked).rejects.toMatchObject({ name: 'AbortError' });
    ctrl.abort();
    await rejection;

    // 다음 요청은 윈도우 만료 후 정상 통과
    const next = limiter.acquire();
    await vi.advanceTimersByTimeAsync(5_500);
    await expect(next).resolves.toBeUndefined();
  });

  it('extracts Retry-After seconds from headers or message and detects daily quota errors', () => {
    expect(extractRetryAfterMs({ headers: { 'retry-after': '7' } }, 12_000)).toBe(7_000);
    expect(extractRetryAfterMs(new Error('Please retry in 4.2s.'), 12_000)).toBe(4_200);
    expect(extractRetryAfterMs(new Error('Generic 429'), 12_000)).toBe(12_000);

    expect(isDailyQuotaExhaustedError(new Error('Quota exceeded for RequestsPerDay'))).toBe(true);
    expect(isDailyQuotaExhaustedError(new Error('429 rate limit exceeded'))).toBe(false);
  });

  it('runs cooldown countdown and resets notice to 0 on completion', async () => {
    vi.useFakeTimers();
    const events: Array<[number, string]> = [];
    const p = waitWithCountdown(2_100, 'cooldown', undefined, (s, r) => events.push([s, r]));
    await vi.advanceTimersByTimeAsync(2_500);
    await p;
    expect(events[0]).toEqual([3, 'cooldown']);
    expect(events[events.length - 1]).toEqual([0, 'cooldown']);
  });
});
