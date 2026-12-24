import type { LevelDef, LevelMode } from '../types/domain';
import { LEVELS_3, LEVELS_4, LEVELS_5 } from './evalLevels';
import { findStudentNoCol, matchLevelId, type TableMatrix } from './fileParser';
import { normalizeCell } from './text';

export interface LevelCandidateSuggestion {
  mode: LevelMode;
  labels: string[];
  rawUniqueCount: number;
  sampleCount: number;
  matchedColumns: number;
  matchedHeaders: string[];
}

const KNOWN_SCALES: readonly (readonly string[])[] = [
  ['매우잘함', '잘함', '보통', '노력요함'],
  ['아주잘함', '잘함', '보통', '노력요함'],
  ['참잘함', '잘함', '보통', '노력요함'],
  ['매우우수', '우수', '보통', '미흡'],
  ['매우우수', '우수', '보통', '노력요함'],
  ['탁월', '우수', '보통', '노력요함'],
  ['탁월', '우수', '보통', '미흡'],
  ['수', '우', '미', '양', '가'],
  ['A', 'B', 'C', 'D', 'E'],
  ['상', '중', '하'],
  ['◎', '○', '△'],
  ['◎', '○', '△', '☆'],
  ['우수', '보통', '미흡'],
  ['우수', '보통', '노력'],
  ['우수', '보통', '노력요함'],
  ['잘함', '보통', '노력요함'],
  ['잘함', '보통', '미흡'],
  ['완벽', '우수', '보통', '부족'],
  ['최우수', '우수', '양호', '보통', '미흡'],
];

const IGNORED_HEADER_KEYWORDS = [
  '성별',
  '학년',
  '반',
  '번호',
  '번',
  '학번',
  '과목',
  '교과',
  '비고',
  '구분',
  '출결',
  '결석',
  '지각',
  '조퇴',
  '학기',
  '학년도',
  '날짜',
  '일자',
  '영역',
];

const IGNORED_TOKEN_SETS = new Set([
  '남,여',
  '여,남',
  '남자,여자',
  '여자,남자',
  '남학생,여학생',
  'o,x',
  'x,o',
  '예,아니오',
  '아니오,예',
  'y,n',
  'n,y',
  '참,거짓',
  '1학기,2학기',
  '2학기,1학기',
  '남',
  '여',
]);

const STANDARD_CODE_PATTERN = /[246][가-힣]{1,2}\d{2}-\d{2}/;
const NON_RATING_PATTERN = /^[\d.,/%+\-~·()[\]#:;!?_]+$/;
const DATE_PATTERN = /^\d{2,4}[-./]\d{1,2}(?:[-./]\d{1,2})?$/;

function isIgnoredHeader(header: string): boolean {
  const norm = normalizeCell(header);
  if (!norm) return false;
  return IGNORED_HEADER_KEYWORDS.some((kw) => norm === kw || norm.startsWith(`${kw}(`));
}

const REPEATED_HEADER_TOKENS = new Set([
  '단계',
  '평가단계',
  '성취수준',
  '수준',
  '등급',
  '결과단계',
  '평가결과',
  '영역',
  '평가요소',
  '성취기준',
  '반/번호',
  '번호',
]);

function isCandidateToken(raw: string): boolean {
  const trimmed = raw.trim();
  const norm = normalizeCell(trimmed);
  if (!norm || norm.length > 6) return false;
  if (REPEATED_HEADER_TOKENS.has(norm)) return false;
  if (STANDARD_CODE_PATTERN.test(norm)) return false;
  if (NON_RATING_PATTERN.test(norm)) return false;
  if (DATE_PATTERN.test(trimmed)) return false;
  // 순수 영문자는 A~E 성취도 등급만 허용
  if (/^[a-zA-Z]+$/.test(norm) && !/^[A-Ea-e]$/.test(norm)) return false;
  // 숫자+단위 (예: 1반, 5학년, 100점) 제외
  if (/^\d+(학년|반|번|점|명|월|일|학기|차|회|호)$/.test(norm)) return false;
  return true;
}

function findColumnHeader(table: TableMatrix, colIdx: number, firstDataRow: number): string {
  for (let r = Math.max(0, firstDataRow - 1); r >= 0; r--) {
    const val = (table[r]?.[colIdx] || '').trim();
    if (val) return val;
  }
  return `열 ${colIdx + 1}`;
}

function orderLabelsByKnownScale(tokens: string[], freq: Map<string, number>): {
  ordered: string[];
  preferredMode: LevelMode;
} {
  const normalizedTokens = tokens.map((t) => normalizeCell(t));
  const tokenByNorm = new Map<string, string>();
  tokens.forEach((t) => {
    const n = normalizeCell(t);
    tokenByNorm.set(n.toUpperCase(), t);
  });

  // 알려진 척도와 정확히 포함 관계인 후보 중 가장 밀착된(길이가 짧은) 척도를 우선 선택
  let bestScale: readonly string[] | null = null;
  for (const scale of KNOWN_SCALES) {
    const scaleUpper = scale.map((s) => normalizeCell(s).toUpperCase());
    const allInScale = normalizedTokens.every((tok) => scaleUpper.includes(tok.toUpperCase()));
    if (!allInScale) continue;
    if (!bestScale || scale.length < bestScale.length) {
      bestScale = scale;
    }
  }

  if (bestScale) {
    const mode: LevelMode = bestScale.length === 5 ? '5' : bestScale.length === 4 ? '4' : '3';
    // 파일에 실제 나타난 표기(대소문자 등)를 유지하되, 일부 누락된 단계는 척도 기본명으로 보충
    const labels = bestScale.map((s) => tokenByNorm.get(normalizeCell(s).toUpperCase()) ?? s);
    return { ordered: labels, preferredMode: mode };
  }

  const sortedByFreq = [...tokens].sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0));
  const mode: LevelMode = sortedByFreq.length >= 5 ? '5' : sortedByFreq.length === 4 ? '4' : '3';
  const targetIds = mode === '5' ? LEVELS_5 : mode === '4' ? LEVELS_4 : LEVELS_3;
  const padded = [...sortedByFreq.slice(0, targetIds.length)];
  const existing = new Set(padded.map((v) => normalizeCell(v)));
  for (const fallback of targetIds) {
    if (padded.length >= targetIds.length) break;
    if (!existing.has(normalizeCell(fallback))) {
      padded.push(fallback);
      existing.add(normalizeCell(fallback));
    }
  }
  return { ordered: padded, preferredMode: mode };
}

/**
 * 현재 levelDef로 인식되지 않은 평가표에서 실제 등급 표기명 후보를 감지합니다.
 * 오탐 방지를 위해 성별(남/여)·O/X·날짜·긴 문장·비평가 열을 제외합니다.
 */
export function detectRatingCandidates(
  tables: TableMatrix[],
  levelDef: LevelDef,
): LevelCandidateSuggestion | null {
  const aggregateFreq = new Map<string, number>();
  const matchedHeaders: string[] = [];
  let matchedColumns = 0;
  let totalSampleCount = 0;

  for (const table of tables) {
    if (table.length < 3) continue;
    const noCol = findStudentNoCol(table);
    const colCount = Math.max(0, ...table.map((row) => row.length));

    for (let c = 0; c < colCount; c++) {
      if (c === noCol) continue;

      const colFreq = new Map<string, number>();
      let nonEmptyCount = 0;
      let validCount = 0;
      let firstDataRow = -1;

      // 0행은 헤더일 가능성이 높으므로 1행부터 검사하되, 번호 열이 숫자인 행이 있으면 그 행부터 포함
      for (let r = 1; r < table.length; r++) {
        const raw = (table[r]?.[c] || '').trim();
        if (!raw) continue;
        nonEmptyCount += 1;
        if (!isCandidateToken(raw)) continue;
        if (firstDataRow === -1) firstDataRow = r;
        const label = raw.replace(/\s+/g, ' ').trim();
        colFreq.set(label, (colFreq.get(label) ?? 0) + 1);
        validCount += 1;
      }

      if (validCount < 3 || nonEmptyCount === 0) continue;
      if (validCount / nonEmptyCount < 0.8) continue;

      const uniqueTokens = [...colFreq.keys()];
      if (uniqueTokens.length < 2 || uniqueTokens.length > 5) continue;

      const header = findColumnHeader(table, c, firstDataRow === -1 ? 1 : firstDataRow);
      if (isIgnoredHeader(header)) continue;

      const tokenSignature = uniqueTokens
        .map((t) => normalizeCell(t).toLowerCase())
        .sort()
        .join(',');
      if (IGNORED_TOKEN_SETS.has(tokenSignature)) continue;

      // 이미 현재 levelDef와 100% 일치하는 열이면 미스매치 후보가 아님
      const alreadyMatchesAll = uniqueTokens.every((tok) => matchLevelId(tok, levelDef) !== null);
      if (alreadyMatchesAll) continue;

      matchedColumns += 1;
      totalSampleCount += validCount;
      if (matchedHeaders.length < 4 && !matchedHeaders.includes(header)) {
        matchedHeaders.push(header);
      }
      for (const [tok, count] of colFreq.entries()) {
        aggregateFreq.set(tok, (aggregateFreq.get(tok) ?? 0) + count);
      }
    }
  }

  if (matchedColumns === 0 || aggregateFreq.size < 2 || aggregateFreq.size > 5) {
    return null;
  }

  const allTokens = [...aggregateFreq.keys()];
  const { ordered, preferredMode } = orderLabelsByKnownScale(allTokens, aggregateFreq);

  return {
    mode: preferredMode,
    labels: ordered,
    rawUniqueCount: allTokens.length,
    sampleCount: totalSampleCount,
    matchedColumns,
    matchedHeaders,
  };
}

/**
 * 감지·수정된 라벨 배열을 useWorkspaceStore의 levelNames 패치로 변환합니다.
 */
export function buildLevelPatchFromSuggestion(
  mode: LevelMode,
  labels: string[],
  currentNames: Record<string, string>,
): Record<string, string> {
  const targetIds = mode === '5' ? LEVELS_5 : mode === '4' ? LEVELS_4 : LEVELS_3;
  const nextNames: Record<string, string> = { ...currentNames };
  targetIds.forEach((id, idx) => {
    const cleaned = (labels[idx] || id).trim();
    nextNames[id] = cleaned || id;
  });
  return nextNames;
}

export function getLevelIdsForMode(mode: LevelMode): string[] {
  return mode === '5' ? [...LEVELS_5] : mode === '4' ? [...LEVELS_4] : [...LEVELS_3];
}
