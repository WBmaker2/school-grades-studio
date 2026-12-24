import type { GradeCurriculumMap } from '../types/domain';
import { normalizeCell } from './text';

export const STANDARD_CODE_GLOBAL = /[246][가-힣]{1,2}\d{2}-\d{2}(?:-\d{2})?/g;

export type StandardMatchSource = 'code' | 'plan' | 'curriculum' | 'none';

export interface PlanStandardEntry {
  code: string;
  text: string;
  contextText: string;
  tokens: Set<string>;
  bigrams: Set<string>;
}

export interface MatchedStandardResult {
  standard: string;
  source: StandardMatchSource;
}

const STOPWORDS = new Set([
  '평가',
  '수행',
  '수행평가',
  '관찰',
  '활동',
  '내용',
  '요소',
  '과제',
  '영역',
  '단원',
  '학습',
  '이해',
  '하기',
  '한다',
  '할수',
  '있다',
  '하며',
  '하고',
  '통해',
  '바탕으로',
  '대해',
  '대한',
  '자신',
  '것을',
  '관련',
  '활용',
  '정리',
  '표현',
  '계획',
  '기준',
  '성취기준',
]);

function extractTokensAndBigrams(raw: string): {
  tokens: Set<string>;
  bigrams: Set<string>;
} {
  const cleaned = raw
    .replace(STANDARD_CODE_GLOBAL, ' ')
    .replace(/[^가-힣a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = new Set<string>();
  const bigrams = new Set<string>();

  for (const part of cleaned.split(' ')) {
    if (part.length < 2) continue;
    // 간단한 한국어 조사 제거(보수적)
    const stem = part.replace(/(에서|으로|에게|까지|부터|은|는|이|가|을|를|의|에|와|과|로|도)$/, '');
    const candidate = stem.length >= 2 ? stem : part;
    if (!STOPWORDS.has(candidate) && candidate.length >= 2) {
      tokens.add(candidate.toLowerCase());
    }
    const compact = candidate.toLowerCase();
    for (let i = 0; i < compact.length - 1; i++) {
      bigrams.add(compact.slice(i, i + 2));
    }
  }

  return { tokens, bigrams };
}

function cleanLineForText(line: string, code: string): string {
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return line
    .replace(new RegExp(`\\[?${escaped}\\]?`, 'g'), '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

/**
 * 수행평가 계획 발췌 텍스트에서 성취기준 코드와 관련 맥락 키워드를 구조화해 추출합니다.
 * 코드 다음/이전 줄에 평가 요소 설명이 이어지는 PDF·HWPX 구조도 함께 반영합니다.
 */
export function extractPlanStandardEntries(
  planContext: string | undefined,
  curriculum?: GradeCurriculumMap,
): PlanStandardEntry[] {
  if (!planContext?.trim()) return [];
  const allCurr = curriculum ? Object.values(curriculum).flat() : [];
  const lines = planContext
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const byCode = new Map<string, { text: string; contextParts: string[] }>();

  lines.forEach((line, idx) => {
    const matches = [...new Set(line.match(STANDARD_CODE_GLOBAL) || [])];
    if (matches.length === 0) return;

    const neighborParts: string[] = [line];
    if (idx > 0 && !(lines[idx - 1].match(STANDARD_CODE_GLOBAL) || []).length) {
      neighborParts.push(lines[idx - 1]);
    }
    if (idx + 1 < lines.length && !(lines[idx + 1].match(STANDARD_CODE_GLOBAL) || []).length) {
      neighborParts.push(lines[idx + 1]);
    }

    for (const code of matches) {
      const currHit = allCurr.find((s) => s.code === code);
      const inlineText = cleanLineForText(line, code);
      const preferredText = currHit?.text || inlineText;
      const existing = byCode.get(code);
      if (existing) {
        existing.contextParts.push(...neighborParts);
        if (!existing.text && preferredText) existing.text = preferredText;
      } else {
        byCode.set(code, {
          text: preferredText,
          contextParts: [...neighborParts],
        });
      }
    }
  });

  const entries: PlanStandardEntry[] = [];
  for (const [code, data] of byCode.entries()) {
    const contextText = [data.text, ...data.contextParts].filter(Boolean).join(' ');
    const { tokens, bigrams } = extractTokensAndBigrams(contextText);
    entries.push({ code, text: data.text, contextText, tokens, bigrams });
  }
  return entries;
}

export function formatStandardEntry(
  code: string,
  planEntries: PlanStandardEntry[],
  curriculum?: GradeCurriculumMap,
): string {
  const planHit = planEntries.find((e) => e.code === code);
  if (planHit?.text) return `[${code}] ${planHit.text}`;
  const allCurr = curriculum ? Object.values(curriculum).flat() : [];
  const currHit = allCurr.find((s) => s.code === code);
  if (currHit?.text) return `[${code}] ${currHit.text}`;
  return `[${code}]`;
}

function scoreOverlap(query: string, entry: PlanStandardEntry): number {
  const qNorm = normalizeCell(query).toLowerCase();
  const cNorm = normalizeCell(entry.contextText).toLowerCase();
  if (!qNorm || qNorm.length < 2 || !cNorm) return 0;

  // 짧은 핵심 구절이 그대로 포함되면 가중치 부여
  let bonus = 0;
  if (qNorm.length >= 3 && cNorm.includes(qNorm)) {
    bonus = 0.45;
  }

  const { tokens: qTokens, bigrams: qBigrams } = extractTokensAndBigrams(query);
  if (qTokens.size === 0 && qBigrams.size === 0) return bonus;

  let tokenHits = 0;
  for (const tok of qTokens) {
    if (entry.tokens.has(tok) || cNorm.includes(tok)) tokenHits += 1;
  }
  const tokenScore = qTokens.size > 0 ? tokenHits / qTokens.size : 0;

  let bigramHits = 0;
  for (const bg of qBigrams) {
    if (entry.bigrams.has(bg)) bigramHits += 1;
  }
  const bigramScore = qBigrams.size > 0 ? bigramHits / qBigrams.size : 0;

  return Math.min(1, bonus + tokenScore * 0.5 + bigramScore * 0.4);
}

/**
 * 평가표 열 제목(또는 2단 헤더 문맥)을 성취기준과 매칭합니다.
 * 우선순위: ① 열 안의 성취기준 코드 직접 추출(계획·교육과정 텍스트 보강)
 *          ② 수행평가 계획에서 추출한 성취기준 후보와 유사도 매칭
 *          ③ (보수적) 교육과정 전체 DB와 높은 일치도 매칭
 */
export function matchHeaderToStandards(
  headerText: string,
  planEntries: PlanStandardEntry[],
  curriculum?: GradeCurriculumMap,
): MatchedStandardResult {
  const directCodes = [...new Set(headerText.match(STANDARD_CODE_GLOBAL) || [])];
  if (directCodes.length > 0) {
    const formatted = directCodes
      .map((code) => formatStandardEntry(code, planEntries, curriculum))
      .join('\n');
    return { standard: formatted, source: 'code' };
  }

  if (planEntries.length > 0) {
    const scored = planEntries
      .map((entry) => ({ entry, score: scoreOverlap(headerText, entry) }))
      .filter((x) => x.score >= 0.28)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      const top = scored[0];
      const picks = [top];
      if (scored[1] && scored[1].score >= 0.35 && scored[1].score >= top.score * 0.85) {
        picks.push(scored[1]);
      }
      const formatted = picks
        .map((p) => (p.entry.text ? `[${p.entry.code}] ${p.entry.text}` : `[${p.entry.code}]`))
        .join('\n');
      return { standard: formatted, source: 'plan' };
    }
  }

  if (curriculum) {
    const allCurr = Object.values(curriculum).flat();
    let best: { code: string; text: string; score: number } | null = null;
    for (const s of allCurr) {
      const { tokens, bigrams } = extractTokensAndBigrams(`${s.domain || ''} ${s.text}`);
      const score = scoreOverlap(headerText, {
        code: s.code,
        text: s.text,
        contextText: `${s.domain || ''} ${s.text}`,
        tokens,
        bigrams,
      });
      if (score >= 0.58 && (!best || score > best.score)) {
        best = { code: s.code, text: s.text, score };
      }
    }
    if (best) {
      return { standard: `[${best.code}] ${best.text}`, source: 'curriculum' };
    }
  }

  return { standard: '', source: 'none' };
}
