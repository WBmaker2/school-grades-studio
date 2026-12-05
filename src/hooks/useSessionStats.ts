import { useCallback, useState } from 'react';
import { AI_CHUNK_SIZE } from '../data/models';
import type { SessionStats } from '../types/neis';

export const DAILY_QUOTA_STORAGE_KEY = 'vibehong_daily_quota_v1';
export const DAILY_FREE_LIMIT = 500;

export function getTodayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadDailyQuotaCount(now: Date = new Date()): { date: string; count: number } {
  const today = getTodayKey(now);
  try {
    const raw = localStorage.getItem(DAILY_QUOTA_STORAGE_KEY);
    if (!raw) return { date: today, count: 0 };
    const parsed = JSON.parse(raw) as { date?: string; count?: number };
    if (parsed.date === today && typeof parsed.count === 'number' && parsed.count >= 0) {
      return { date: today, count: parsed.count };
    }
  } catch {
    // ignore
  }
  return { date: today, count: 0 };
}

export function incrementDailyQuotaCount(now: Date = new Date()): { date: string; count: number } {
  const cur = loadDailyQuotaCount(now);
  const next = { date: cur.date, count: cur.count + 1 };
  try {
    localStorage.setItem(DAILY_QUOTA_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function estimateBatchCalls(totalCount: number, chunkSize = AI_CHUNK_SIZE): number {
  if (totalCount <= 0) return 0;
  return Math.max(1, Math.ceil(totalCount / Math.max(1, chunkSize)));
}

export function useSessionStats() {
  const [stats, setStats] = useState<SessionStats>(() => {
    const daily = loadDailyQuotaCount();
    return {
      totalCalls: 0,
      byModel: {},
      fallbackCount: 0,
      dailyDate: daily.date,
      dailyCalls: daily.count,
      dailyLimit: DAILY_FREE_LIMIT,
    };
  });

  const recordUsage = useCallback((model: string, wasFallback: boolean) => {
    const updatedDaily = incrementDailyQuotaCount();
    setStats((prev) => ({
      totalCalls: prev.totalCalls + 1,
      byModel: {
        ...prev.byModel,
        [model]: (prev.byModel[model] || 0) + 1,
      },
      fallbackCount: prev.fallbackCount + (wasFallback ? 1 : 0),
      dailyDate: updatedDaily.date,
      dailyCalls: updatedDaily.count,
      dailyLimit: DAILY_FREE_LIMIT,
    }));
  }, []);

  return { stats, recordUsage };
}
