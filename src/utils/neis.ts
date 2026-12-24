import { buildCustomNeisRules, NEIS_WARNING_RULES } from '../data/neisRules';
import type { CustomNeisRule, DuplicateInfo, NeisWarning, NeisWarningRule } from '../types/neis';

/**
 * 나이스(NEIS) UTF-8 기준 바이트 계산
 * 한글/한자 등 비ASCII: 3바이트, 줄바꿈(\n): 2바이트, 영문·숫자·공백·기호: 1바이트
 */
export function getNeisByteLength(text: string | null | undefined): number {
  const str = String(text ?? '');
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code === 10) bytes += 2;
    else if (code <= 0x7f) bytes += 1;
    else bytes += 3;
  }
  return bytes;
}

export function getMergedNeisRules(customRules: CustomNeisRule[] = []): NeisWarningRule[] {
  if (!customRules.length) return NEIS_WARNING_RULES;
  return [...NEIS_WARNING_RULES, ...buildCustomNeisRules(customRules)];
}

function findNonNominalSentences(str: string): string[] {
  const sentences = str
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  const bad: string[] = [];
  for (const sentence of sentences) {
    const cleanedEnd = sentence.replace(/[.!?'"”’)\]]+$/g, '').trim();
    const lastChar = cleanedEnd.slice(-1);
    const code = lastChar ? lastChar.charCodeAt(0) : 0;
    const jong = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : -1;
    // 종성 16 = ㅁ 받침 (~함, ~임, ~음, ~보임, ~우수함 등)
    if (jong !== 16) {
      bad.push(sentence.slice(-8));
    }
  }
  return bad.slice(0, 3);
}

/**
 * 나이스 기재 금지어·유의어 및 문장별 명사형 종결어미 실시간 검사
 */
export function checkNeisWarnings(
  text: string | null | undefined,
  customRules: CustomNeisRule[] = [],
): NeisWarning[] {
  const str = String(text ?? '').trim();
  if (!str) return [];

  const rules = getMergedNeisRules(customRules);
  const findings: NeisWarning[] = [];
  for (const rule of rules) {
    const matches = str.match(rule.regex);
    if (matches && matches.length > 0) {
      findings.push({
        category: rule.category,
        level: rule.level,
        matched: [...new Set(matches.map((m) => m.trim()))].slice(0, 3),
        tip: rule.tip,
      });
    }
  }

  // 문장 단위 명사형 종결어미 확인 (~함., ~임., ~음., ~보임.)
  if (str.length > 10) {
    const badEndings = findNonNominalSentences(str);
    if (badEndings.length > 0) {
      findings.push({
        category: '종결어미 점검',
        level: 'warn',
        matched: badEndings,
        tip: '모든 문장을 명사형 종결어미(~함., ~임., ~보임.)로 끝맺는 것을 권장합니다.',
      });
    }
  }

  return findings;
}

function extractBigrams(str: string): Set<string> {
  const clean = String(str ?? '').replace(/[^가-힣0-9]/g, '');
  const set = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

export function computeTextSimilarity(a: string, b: string): number {
  const sA = extractBigrams(a);
  const sB = extractBigrams(b);
  if (sA.size === 0 || sB.size === 0) return 0;

  let inter = 0;
  sA.forEach((g) => {
    if (sB.has(g)) inter++;
  });
  const union = sA.size + sB.size - inter;
  return union === 0 ? 0 : inter / union;
}

export interface DuplicateCheckable {
  id?: string | number;
  text?: string;
  isBlank?: boolean;
}

export function getPairDuplicateScore(textA: string, textB: string): {
  score: number;
  sameOpening: boolean;
} {
  const cleanA = String(textA ?? '').trim();
  const cleanB = String(textB ?? '').trim();
  if (!cleanA || !cleanB) return { score: 0, sameOpening: false };
  const sim = computeTextSimilarity(cleanA, cleanB);
  const headA = cleanA.replace(/\s+/g, '').slice(0, 12);
  const headB = cleanB.replace(/\s+/g, '').slice(0, 12);
  const sameOpening = headA.length >= 10 && headA === headB;
  return {
    score: sameOpening ? Math.max(sim, 0.55) : sim,
    sameOpening,
  };
}

export const DUPLICATE_SIMILARITY_THRESHOLD = 0.46;

/**
 * 중복 쌍(유사도 >= 0.46 또는 동일 도입부)을 모두 해소하기 위해
 * 첫 번째 기준 문장은 유지하고 겹치는 후속 문장만 최소 집합으로 선별합니다.
 */
export function selectDedupTargets<T extends DuplicateCheckable>(
  items: T[],
): Array<{ item: T; peerText: string }> {
  const kept: string[] = [];
  const targets: Array<{ item: T; peerText: string }> = [];

  for (const item of items) {
    const clean = String(item?.text ?? '').trim();
    if (!clean || item?.isBlank) continue;

    const matchedPeer = kept.find(
      (anchor) => getPairDuplicateScore(clean, anchor).score >= DUPLICATE_SIMILARITY_THRESHOLD,
    );
    if (matchedPeer) {
      targets.push({ item, peerText: matchedPeer });
    } else {
      kept.push(clean);
    }
  }

  return targets;
}

/**
 * 학급 전체 문장 간 2-gram Jaccard 유사도 + 도입부(12자) 중복 검사
 */
export function analyzeDuplicates<T extends DuplicateCheckable>(
  items: T[],
  getLabel: (item: T, index: number) => string,
): Record<string | number, DuplicateInfo> {
  const map: Record<string | number, DuplicateInfo> = {};
  if (!Array.isArray(items) || items.length < 2) return map;

  const cleanTexts = items.map((it) => String(it?.text ?? '').trim());
  for (let i = 0; i < items.length; i++) {
    if (!cleanTexts[i] || items[i]?.isBlank) continue;
    let bestScore = 0;
    let bestPeer = '';
    let sameOpening = false;

    for (let j = 0; j < items.length; j++) {
      if (i === j || !cleanTexts[j] || items[j]?.isBlank) continue;
      const { score: effectiveScore, sameOpening: openingMatch } = getPairDuplicateScore(
        cleanTexts[i],
        cleanTexts[j],
      );

      if (effectiveScore > bestScore) {
        bestScore = effectiveScore;
        bestPeer = getLabel(items[j], j);
        sameOpening = openingMatch;
      }
    }

    if (bestScore >= DUPLICATE_SIMILARITY_THRESHOLD) {
      map[items[i].id ?? i] = {
        score: Math.round(bestScore * 100),
        peer: bestPeer,
        sameOpening,
      };
    }
  }

  return map;
}
