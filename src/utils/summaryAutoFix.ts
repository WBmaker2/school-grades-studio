import type { AuditIssue, MechanicalFixSummary } from '../types/audit';

export interface CharDiffChunk {
  type: 'same' | 'del' | 'add';
  value: string;
}

/**
 * 의미를 훼손하지 않는 100% 안전한 기계적 공백·서식·중복 문장 일괄 교정
 */
export function applyMechanicalAutoFixes(rawText: string): MechanicalFixSummary {
  let text = String(rawText ?? '');
  let invisibleChars = 0;
  let specialSpaces = 0;
  let linebreaks = 0;
  let doublePunct = 0;
  let punctSpaces = 0;
  let doubleSpaces = 0;
  let edgeSpaces = 0;
  let missingEndPeriod = 0;
  let duplicateSentences = 0;

  // 1. 보이지 않는 제어문자 제거
  text = text.replace(/(?:\u200B|\u200C|\u200D|\uFEFF|\r)+/g, () => {
    invisibleChars++;
    return '';
  });

  // 2. 특수 공백(전각 공백, NBSP, 탭) -> 일반 공백
  text = text.replace(/[\u3000\u00A0\t]+/g, () => {
    specialSpaces++;
    return ' ';
  });

  // 3. 문장 중간 불필요한 줄바꿈 -> 공백 1칸
  text = text.replace(/([^.!?\n])\n([^\n])/g, (_m, a: string, b: string) => {
    linebreaks++;
    return `${a} ${b}`;
  });

  // 4. 중복 문장부호 ('..', ',,')
  text = text.replace(/(\.{2,}|,{2,})/g, (m) => {
    doublePunct++;
    return m[0];
  });

  // 5. 문장부호 앞 불필요한 공백 ('함 .' -> '함.')
  text = text.replace(/ +([.,!?])/g, (_m, p: string) => {
    punctSpaces++;
    return p;
  });

  // 6. 괄호/따옴표 안쪽 공백 제거
  text = text.replace(/([(\[‘“]) +/g, (_m, ch: string) => {
    punctSpaces++;
    return ch;
  });
  text = text.replace(/ +([)\]’”])/g, (_m, ch: string) => {
    punctSpaces++;
    return ch;
  });

  // 7. 마침표 뒤 공백 누락 (소수점/날짜 제외)
  text = text.replace(/(?<![0-9.])\.([가-힣A-Za-z])/g, (_m, next: string) => {
    punctSpaces++;
    return `. ${next}`;
  });

  // 8. 쉼표 뒤 공백 누락 (천단위 숫자 제외)
  text = text.replace(/(?<![0-9]),([가-힣A-Za-z])/g, (_m, next: string) => {
    punctSpaces++;
    return `, ${next}`;
  });

  // 9. 2칸 이상 연속 공백 -> 1칸 공백
  text = text.replace(/ {2,}/g, () => {
    doubleSpaces++;
    return ' ';
  });

  // 10. 앞/뒤 불필요한 공백 제거
  const trimmed = text.trim();
  if (trimmed !== text) {
    edgeSpaces++;
    text = trimmed;
  }

  // 11. 셀 내 완전 동일 문장 중복 제거 (12자 이상)
  const sentenceParts = text.match(/[^.!?\n]+[.!?]?/g);
  if (sentenceParts && sentenceParts.length > 1) {
    const seen = new Set<string>();
    const kept: string[] = [];
    for (const part of sentenceParts) {
      const cleanPart = part.trim();
      if (!cleanPart) continue;
      const key = cleanPart.replace(/\s+/g, '');
      if (key.length >= 12 && seen.has(key)) {
        duplicateSentences++;
        continue;
      }
      seen.add(key);
      kept.push(cleanPart);
    }
    if (duplicateSentences > 0) {
      text = kept.join(' ');
    }
  }

  // 12. 끝 마침표 누락 보완 (8자 이상)
  if (text.length >= 8 && !/[.!?]$/.test(text.replace(/['"”’)\]]+$/g, ''))) {
    text = `${text}.`;
    missingEndPeriod++;
  }

  const totalFixed =
    invisibleChars +
    specialSpaces +
    linebreaks +
    doublePunct +
    punctSpaces +
    doubleSpaces +
    edgeSpaces +
    duplicateSentences +
    missingEndPeriod;

  return {
    fixedText: text,
    totalFixed,
    doubleSpaces,
    specialSpaces,
    edgeSpaces,
    punctSpaces,
    invisibleChars,
    doublePunct,
    linebreaks,
    missingEndPeriod,
    duplicateSentences,
  };
}

/**
 * 개별 이슈의 수정 제안을 원문에 안전하게 적용
 */
export function applyIssueSuggestion(text: string, issue: AuditIssue): string {
  if (issue.suggestion === undefined) return text;

  // 1) start..end 위치가 현재 snippet과 정확히 일치할 때
  if (
    issue.start !== undefined &&
    issue.end !== undefined &&
    issue.start >= 0 &&
    issue.end <= text.length &&
    (!issue.snippet || text.slice(issue.start, issue.end) === issue.snippet)
  ) {
    const replaced = `${text.slice(0, issue.start)}${issue.suggestion}${text.slice(issue.end)}`;
    return issue.ruleCode === 'IN_CELL_DUPLICATE'
      ? replaced.replace(/ {2,}/g, ' ').trim()
      : replaced;
  }

  // 2) 앞선 수정으로 인덱스가 밀렸다면 snippet 첫 매치로 폴백
  if (issue.snippet && issue.snippet.length > 0) {
    const idx = text.indexOf(issue.snippet);
    if (idx >= 0) {
      const replaced = `${text.slice(0, idx)}${issue.suggestion}${text.slice(idx + issue.snippet.length)}`;
      return issue.ruleCode === 'IN_CELL_DUPLICATE'
        ? replaced.replace(/ {2,}/g, ' ').trim()
        : replaced;
    }
  }

  return text;
}

/**
 * 공백 토큰까지 보존하는 Diff (2칸 공백 -> 1칸 공백 차이도 시각적으로 비교 가능)
 */
export function computeCharAwareDiff(before: string, after: string): CharDiffChunk[] {
  const tokenize = (s: string): string[] => {
    // 단어, 공백 시퀀스(1칸씩 분리하여 2칸 vs 1칸 차이 표시), 문장부호를 별도 토큰으로 분리
    const raw = s.match(/[가-힣A-Za-z0-9]+|[ ]|[\t\n\u3000\u00A0]|[^\s가-힣A-Za-z0-9]/g);
    return raw ?? [];
  };

  const a = tokenize(String(before ?? ''));
  const b = tokenize(String(after ?? ''));

  if (a.length === 0 && b.length === 0) return [];
  if (a.length === 0) return [{ type: 'add', value: b.join('') }];
  if (b.length === 0) return [{ type: 'del', value: a.join('') }];

  const m = a.length;
  const n = b.length;
  // 매우 긴 문장 방어 (DP 메모리 보호)
  if (m * n > 250000) {
    if (before === after) return [{ type: 'same', value: before }];
    return [
      { type: 'del', value: before },
      { type: 'add', value: after },
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const raw: CharDiffChunk[] = [];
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

  const merged: CharDiffChunk[] = [];
  for (const chunk of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === chunk.type) {
      prev.value += chunk.value;
    } else {
      merged.push({ ...chunk });
    }
  }
  return merged;
}
