/**
 * 이전 청크에서 생성된 문장들의 도입부(첫 2~3어절)를 추출해
 * 다음 청크에서 중복 시작을 차단하기 위한 프롬프트 블록 생성
 */
export function extractForbiddenOpenings(texts: string[], maxCount = 15): string[] {
  const seen = new Set<string>();
  for (const raw of texts) {
    const clean = String(raw ?? '')
      .replace(/^\[[^\]]*\]\s*/, '')
      .trim();
    if (!clean) continue;
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length < 2) continue;
    const opening = words.slice(0, Math.min(3, words.length)).join(' ');
    if (opening.length >= 4) {
      seen.add(opening);
    }
    if (seen.size >= maxCount) break;
  }
  return [...seen];
}

export function buildForbiddenOpeningHint(texts: string[], maxCount = 15): string {
  const openings = extractForbiddenOpenings(texts, maxCount);
  if (openings.length === 0) return '';
  const bullets = openings.map((o) => `- "${o}"`).join('\n');
  return `\n[사용 금지 도입부 — 이전 학생 문장에서 이미 사용됨]\n${bullets}\n위 표현과 같거나 비슷한 첫 어절로 시작하지 말고 전혀 다른 도입 구조로 작성하세요.`;
}

/**
 * 제한 동시성 + 최소 시작 간격(RPM 한도 보호)을 지원하는 비동기 풀 실행기
 */
export async function runWithConcurrency<T, R>(
  items: T[],
  worker: (item: T, index: number) => Promise<R>,
  options: {
    concurrency?: number;
    minIntervalMs?: number;
    signal?: AbortSignal;
    onItemSettled?: (index: number, result?: R, error?: unknown) => void;
  } = {},
): Promise<Array<{ ok: boolean; value?: R; error?: unknown }>> {
  const { concurrency = 2, minIntervalMs = 350, signal, onItemSettled } = options;
  const results: Array<{ ok: boolean; value?: R; error?: unknown }> = new Array(items.length);
  let cursor = 0;
  let lastLaunchAt = 0;

  const waitPacing = async () => {
    const now = Date.now();
    const wait = Math.max(0, lastLaunchAt + minIntervalMs - now);
    lastLaunchAt = Math.max(now, lastLaunchAt + minIntervalMs);
    if (wait > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        }, wait);
        const onAbort = () => {
          clearTimeout(timer);
          const e = new Error('Aborted');
          e.name = 'AbortError';
          reject(e);
        };
        if (signal?.aborted) {
          onAbort();
        } else {
          signal?.addEventListener('abort', onAbort, { once: true });
        }
      });
    }
  };

  const runSlot = async () => {
    while (true) {
      if (signal?.aborted) {
        const e = new Error('Aborted');
        e.name = 'AbortError';
        throw e;
      }
      const idx = cursor++;
      if (idx >= items.length) return;
      await waitPacing();
      try {
        const val = await worker(items[idx], idx);
        results[idx] = { ok: true, value: val };
        onItemSettled?.(idx, val);
      } catch (err) {
        results[idx] = { ok: false, error: err };
        onItemSettled?.(idx, undefined, err);
        const name = (err as { name?: string } | null)?.name || '';
        const msg = err instanceof Error ? err.message : '';
        if (name === 'AbortError' || msg.includes('API 키')) {
          throw err;
        }
      }
    }
  };

  const workerCount = Math.min(Math.max(1, concurrency), Math.max(1, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => runSlot()));
  return results;
}
