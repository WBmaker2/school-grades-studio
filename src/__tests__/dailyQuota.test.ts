import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  estimateBatchCalls,
  incrementDailyQuotaCount,
  loadDailyQuotaCount,
} from '../hooks/useSessionStats';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Daily free API quota tracker (RPD 500)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('tracks calls per date and resets automatically on a new day', () => {
    const day1 = new Date(2026, 11, 6);
    const day2 = new Date(2026, 11, 7);

    expect(loadDailyQuotaCount(day1).count).toBe(0);
    incrementDailyQuotaCount(day1);
    incrementDailyQuotaCount(day1);
    expect(loadDailyQuotaCount(day1).count).toBe(2);

    // 날짜가 바뀌면 자동 0 초기화
    expect(loadDailyQuotaCount(day2).count).toBe(0);
  });

  it('estimates chunked API call counts accurately', () => {
    expect(estimateBatchCalls(0)).toBe(0);
    expect(estimateBatchCalls(10)).toBe(1);
    expect(estimateBatchCalls(24)).toBe(2);
    expect(estimateBatchCalls(25)).toBe(3);
  });
});
