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
 * [수준] 태그와 공백·문장부호를 제거해 완전 중복 문장 판별 키를 생성합니다.
 */
export function normalizeSentenceKey(raw: string): string {
  return String(raw ?? '')
    .replace(/^\[[^\]]*\]\s*/, '')
    .replace(/[\s.,!?·"'‘’“”()[\]]+/g, '')
    .toLowerCase()
    .trim();
}

/**
 * 평가요소 1개당 반드시 1문장만 남기도록 보정합니다.
 * (소수점 예: 3.14나 날짜 표기에서는 분리하지 않음)
 */
export function enforceSingleSentence(text: string): string {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return '';

  const parts = trimmed
    .split(/(?<=[가-힣a-zA-Z0-9)][.!?])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length <= 1) return trimmed;
  // 첫 문장이 충분히 구체적(18자 이상)이면 첫 문장만 채택, 아니면 가장 긴 핵심 문장 채택
  if (parts[0].length >= 18) return parts[0];
  return parts.reduce((best, cur) => (cur.length > best.length ? cur : best), parts[0]);
}

/**
 * AI 응답에서 JSON 구문 파편·잘린 따옴표·상태 토큰 등이 문장으로 잘못 유입되었는지 판별합니다.
 */
export function isMalformedSentenceArtifact(raw: string): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return true;
  // JSON 구분자·기호만으로 이루어진 문자열
  if (/^[\s{}\[\],:."'`]+$/.test(s)) return true;
  // JSON 키-값 라인 (예: `"result": "success",`, `"list": [`)
  if (/^["']?(?:result|list|items|status|error|message|data)["']?\s*:/i.test(s)) return true;
  // 단순 영문 상태/리터럴 토큰 (예: `success`, `ok`, `null`, `true`)
  if (/^["']?(?:success|ok|done|error|null|undefined|true|false)["']?[,.\s]*$/i.test(s)) return true;
  // JSON 배열 원소 끝 쉼표 파편 (예: `" ... 함.",` 또는 `" ... 함.",.`)
  if (/["']\s*,\s*\.?$/.test(s)) return true;
  // 닫히지 않은 선행 큰따옴표로 시작하는 잘린 JSON 문자열 (예: `" 일상생활`, `" 일상생활.`)
  if (s.startsWith('"') && s.indexOf('"', 1) === -1) return true;
  // 구조 시작 기호 파편
  if (/^\s*[\[{]\s*\.?$/.test(s) || /:\s*[\[{]\s*\.?$/.test(s)) return true;
  return false;
}

/**
 * 기존 문장 집합과 완전히 똑같은 문장 및 비정상 JSON 파편을 제거하고,
 * 새로 채택된 문장 목록을 반환합니다.
 */
export function dedupeExactSentences(
  candidates: string[],
  existingKeys: Set<string>,
): string[] {
  const accepted: string[] = [];
  for (const raw of candidates) {
    const cleaned = String(raw ?? '').trim();
    if (!cleaned || isMalformedSentenceArtifact(cleaned)) continue;
    const key = normalizeSentenceKey(cleaned);
    if (!key || existingKeys.has(key)) continue;
    existingKeys.add(key);
    accepted.push(cleaned);
  }
  return accepted;
}

/**
 * 이전 생성 문장 원문 중 최근 N개를 제시해 완전 복제/재탕을 차단하는 프롬프트 블록 생성
 */
export function buildForbiddenExactHint(texts: string[], maxCount = 12): string {
  const seen = new Set<string>();
  const uniq: string[] = [];
  for (let i = texts.length - 1; i >= 0 && uniq.length < maxCount; i--) {
    const clean = String(texts[i] ?? '')
      .replace(/^\[[^\]]*\]\s*/, '')
      .trim();
    const key = normalizeSentenceKey(clean);
    if (!clean || !key || seen.has(key)) continue;
    seen.add(key);
    uniq.push(clean);
  }
  if (uniq.length === 0) return '';
  const bullets = uniq.reverse().map((s) => `- "${s}"`).join('\n');
  return `\n[완전 중복 금지 — 이미 사용된 문장]\n${bullets}\n위 문장과 똑같거나 어순·조사만 바꾼 문장은 절대 생성하지 마세요.`;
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
