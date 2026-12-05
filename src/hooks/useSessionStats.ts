import { useCallback, useState } from 'react';
import type { SessionStats } from '../types/neis';

export function useSessionStats() {
  const [stats, setStats] = useState<SessionStats>({
    totalCalls: 0,
    byModel: {},
    fallbackCount: 0,
  });

  const recordUsage = useCallback((model: string, wasFallback: boolean) => {
    setStats((prev) => ({
      totalCalls: prev.totalCalls + 1,
      byModel: {
        ...prev.byModel,
        [model]: (prev.byModel[model] || 0) + 1,
      },
      fallbackCount: prev.fallbackCount + (wasFallback ? 1 : 0),
    }));
  }, []);

  return { stats, recordUsage };
}
