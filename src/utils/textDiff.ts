export interface DiffChunk {
  type: 'same' | 'del' | 'add';
  value: string;
}

/**
 * 어절(공백 구분 단어) 단위 LCS 기반 경량 인라인 Diff 계산
 */
export function computeWordDiff(before: string, after: string): DiffChunk[] {
  const a = String(before ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const b = String(after ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (a.length === 0 && b.length === 0) return [];
  if (a.length === 0) return [{ type: 'add', value: b.join(' ') }];
  if (b.length === 0) return [{ type: 'del', value: a.join(' ') }];

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const raw: DiffChunk[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: 'same', value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'del', value: a[i] });
      i++;
    } else {
      raw.push({ type: 'add', value: b[j] });
      j++;
    }
  }
  while (i < m) raw.push({ type: 'del', value: a[i++] });
  while (j < n) raw.push({ type: 'add', value: b[j++] });

  // 연속된 같은 타입 청크 병합
  const merged: DiffChunk[] = [];
  for (const chunk of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === chunk.type) {
      prev.value = `${prev.value} ${chunk.value}`;
    } else {
      merged.push({ ...chunk });
    }
  }
  return merged;
}
