import { STANDARD_CODE_GLOBAL } from './planStandardMatcher';
import { normalizeCell } from './text';

export interface PlanTeachingBlock {
  unitName: string;
  teachingLearning: string;
  codes: string[];
  matchText: string;
  tokens: Set<string>;
  bigrams: Set<string>;
}

export interface EnrichedTopicResult {
  topic: string;
  enriched: boolean;
  unitName?: string;
}

const MAX_TEACHING_LEARNING_CHARS = 500;

const TEACHING_LABEL_RE =
  /교수\s*[·\-․•/]?\s*학습\s*(?:내용|활동|과정|방법)?|주요\s*학습\s*(?:내용|활동)|수업\s*(?:내용|활동)|학습\s*(?:내용|활동)|지도\s*내용/;
const UNIT_LABEL_RE =
  /^(?:단원명?|대단원|소단원|주제)\s*[:：]\s*(.+)$/;
const UNIT_HEADING_RE =
  /^(?:■|□|◆|▶|●|\*)?\s*(?:제?\s*\d+\s*단원|\d+\s*[.)]\s*.{2,34}(?:단원)?|[1-9]\.\s+[^|]{2,34})$/;
const STOP_LABEL_RE =
  /^(?:평가\s*(?:요소|내용|방법|기준|시기|도구|영역|계획|과제)|성취\s*기준|반영\s*비율|배점|차시|비고|유의사항)/;

const STOPWORDS = new Set([
  '평가',
  '수행',
  '수행평가',
  '교수학습',
  '학습',
  '수업',
  '내용',
  '활동',
  '단원',
  '요소',
  '과제',
  '영역',
  '기준',
  '성취기준',
  '한다',
  '하기',
  '있다',
  '하며',
  '하고',
  '통해',
  '위해',
  '대해',
  '대한',
  '관련',
  '활용',
]);

function normalizeHeaderKey(raw: string): string {
  return normalizeCell(raw).replace(/[·\-․•/()[\]]/g, '').toLowerCase();
}

function tokenizeKorean(raw: string): { tokens: Set<string>; bigrams: Set<string> } {
  const cleaned = raw
    .replace(STANDARD_CODE_GLOBAL, ' ')
    .replace(/[^가-힣a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = new Set<string>();
  const bigrams = new Set<string>();
  for (const part of cleaned.split(' ')) {
    if (part.length < 2) continue;
    const stem = part.replace(/(에서|으로|에게|까지|부터|은|는|이|가|을|를|의|에|와|과|로|도)$/, '');
    const word = (stem.length >= 2 ? stem : part).toLowerCase();
    if (!STOPWORDS.has(word) && word.length >= 2) tokens.add(word);
    for (let i = 0; i < word.length - 1; i++) {
      bigrams.add(word.slice(i, i + 2));
    }
  }
  return { tokens, bigrams };
}

function trimTeachingText(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= MAX_TEACHING_LEARNING_CHARS) return cleaned;
  return `${cleaned.slice(0, MAX_TEACHING_LEARNING_CHARS).trimEnd()}…`;
}

function makeBlock(
  unitName: string,
  teachingLearning: string,
  extraContext: string,
  codes: string[],
): PlanTeachingBlock {
  const cleanUnit = unitName.replace(/^(?:단원명?|주제)\s*[:：]\s*/, '').trim();
  const cleanTeaching = trimTeachingText(teachingLearning);
  const matchText = [cleanUnit, cleanTeaching, extraContext].filter(Boolean).join(' ');
  const { tokens, bigrams } = tokenizeKorean(matchText);
  return {
    unitName: cleanUnit,
    teachingLearning: cleanTeaching,
    codes: [...new Set(codes)],
    matchText,
    tokens,
    bigrams,
  };
}

interface TableColIndices {
  colCount: number;
  unitCol: number;
  teachingCol: number;
  standardCol: number;
  topicCol: number;
}

function detectPlanTableCols(cells: string[]): TableColIndices | null {
  let unitCol = -1;
  let teachingCol = -1;
  let standardCol = -1;
  let topicCol = -1;

  cells.forEach((cell, idx) => {
    const k = normalizeHeaderKey(cell);
    if (!k) return;
    if (
      teachingCol === -1 &&
      /교수학습|수업내용|수업활동|주요학습|학습내용|학습활동|활동내용|지도내용/.test(k)
    ) {
      teachingCol = idx;
      if (unitCol === -1 && /단원/.test(k)) {
        unitCol = idx;
      }
    } else if (unitCol === -1 && /^(단원|단원명|대단원|소단원|주제|단원주제)/.test(k)) {
      unitCol = idx;
    } else if (standardCol === -1 && /성취기준/.test(k)) {
      standardCol = idx;
    } else if (topicCol === -1 && /평가요소|평가내용|평가과제/.test(k)) {
      topicCol = idx;
    }
  });

  if (teachingCol !== -1 || unitCol !== -1) {
    return { colCount: cells.length, unitCol, teachingCol, standardCol, topicCol };
  }
  return null;
}

function resolveShiftedCell(cells: string[], colIdx: number, headerColCount: number): string {
  if (colIdx < 0) return '';
  if (cells.length >= headerColCount) {
    return (cells[colIdx] || '').trim();
  }
  // HWPX/DOCX 세로 병합(rowSpan)으로 앞쪽 셀이 생략된 행은 우측 정렬 오프셋으로 보정
  const shift = headerColCount - cells.length;
  const shiftedIdx = colIdx - shift;
  if (shiftedIdx >= 0 && shiftedIdx < cells.length) {
    return (cells[shiftedIdx] || '').trim();
  }
  return (cells[colIdx] || '').trim();
}

function splitUnitAndTeaching(cellText: string): { unitName: string; teachingLearning: string } {
  const parts = cellText
    .split(/\s+\/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0];
    const rest = parts.slice(1).join(' ');
    if (rest.length >= 10) {
      return { unitName: first, teachingLearning: rest };
    }
  }
  return { unitName: cellText.trim(), teachingLearning: '' };
}

/**
 * 수행평가 계획 발췌 텍스트에서 단원명과 자세한 '교수학습 내용' 블록을 추출합니다.
 * 표 형식(헤더 열 매칭)과 문단/세로 형식(단원명 아래 교수학습 내용)을 모두 지원합니다.
 */
export function extractPlanTeachingBlocks(planContext: string | undefined): PlanTeachingBlock[] {
  if (!planContext?.trim()) return [];
  const lines = planContext
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const blocks: PlanTeachingBlock[] = [];

  // 1) 표 형식(| 구분) 우선 추출
  let colMap: TableColIndices | null = null;
  let carryUnit = '';
  for (const line of lines) {
    if (!line.includes('|')) continue;
    const cells = line.split('|').map((c) => c.trim());
    const detected = detectPlanTableCols(cells);
    if (detected) {
      colMap = detected;
      carryUnit = '';
      continue;
    }
    if (!colMap) continue;
    const unitRaw = resolveShiftedCell(cells, colMap.unitCol, colMap.colCount);
    const stdRaw = resolveShiftedCell(cells, colMap.standardCol, colMap.colCount);
    const topicRaw = resolveShiftedCell(cells, colMap.topicCol, colMap.colCount);

    let teachingRaw = resolveShiftedCell(cells, colMap.teachingCol, colMap.colCount);
    let effectiveUnit = carryUnit;

    if (colMap.teachingCol === -1 || colMap.teachingCol === colMap.unitCol) {
      // 단원명 열 안에 "단원명 / 교수학습 내용..." 형태로 줄바꿈(/)되어 적힌 경우 분리 추출
      const split = splitUnitAndTeaching(unitRaw || teachingRaw);
      if (split.unitName) {
        effectiveUnit = split.unitName;
        carryUnit = split.unitName;
      }
      if (split.teachingLearning) {
        teachingRaw = split.teachingLearning;
      } else if (colMap.teachingCol === -1) {
        continue;
      }
    } else if (unitRaw) {
      effectiveUnit = unitRaw;
      carryUnit = unitRaw;
    }

    if (!teachingRaw || teachingRaw.length < 8) continue;
    const codes = [
      ...(stdRaw.match(STANDARD_CODE_GLOBAL) || []),
      ...(teachingRaw.match(STANDARD_CODE_GLOBAL) || []),
      ...(topicRaw.match(STANDARD_CODE_GLOBAL) || []),
      ...(unitRaw.match(STANDARD_CODE_GLOBAL) || []),
    ];
    blocks.push(makeBlock(effectiveUnit, teachingRaw, `${stdRaw} ${topicRaw}`, codes));
  }

  // 2) 문단/세로 형식 추출 (단원명 아래 '교수학습 내용' 라벨 및 이어지는 설명)
  let currentUnit = '';
  let recentCodes: string[] = [];
  let recentTopic = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('|') && colMap) continue;

    const unitLabelMatch = line.match(UNIT_LABEL_RE);
    if (unitLabelMatch) {
      currentUnit = unitLabelMatch[1].trim();
      recentCodes = [];
      recentTopic = '';
      continue;
    }
    if (
      !TEACHING_LABEL_RE.test(line) &&
      !STOP_LABEL_RE.test(line) &&
      UNIT_HEADING_RE.test(line) &&
      !line.match(STANDARD_CODE_GLOBAL)
    ) {
      currentUnit = line.replace(/^[■□◆▶●*\s]+/, '').trim();
      continue;
    }

    const lineCodes = line.match(STANDARD_CODE_GLOBAL) || [];
    if (lineCodes.length > 0 && !TEACHING_LABEL_RE.test(line)) {
      recentCodes = [...new Set([...recentCodes, ...lineCodes])];
    }
    if (/^평가\s*(?:요소|내용|과제)\s*[:：]/.test(line)) {
      recentTopic = line.replace(/^평가\s*(?:요소|내용|과제)\s*[:：]\s*/, '').trim();
    }

    if (TEACHING_LABEL_RE.test(line)) {
      const collected: string[] = [];
      const afterLabel = line
        .replace(/^.*?교수\s*[·\-․•/]?\s*학습\s*(?:내용|활동|과정)\s*[:：]?\s*/, '')
        .replace(/^.*?(?:주요\s*학습\s*내용|수업\s*내용|학습\s*내용)\s*[:：]?\s*/, '')
        .trim();
      if (afterLabel) collected.push(afterLabel);

      let j = i + 1;
      while (j < lines.length) {
        const next = lines[j];
        if (
          STOP_LABEL_RE.test(next) ||
          UNIT_LABEL_RE.test(next) ||
          TEACHING_LABEL_RE.test(next) ||
          (next.match(STANDARD_CODE_GLOBAL) || []).length > 0
        ) {
          break;
        }
        if (next.length <= 28 && UNIT_HEADING_RE.test(next)) break;
        collected.push(next);
        if (collected.join(' ').length >= MAX_TEACHING_LEARNING_CHARS) break;
        j += 1;
      }

      const teachingText = collected.join(' ').trim();
      if (teachingText.length >= 8) {
        blocks.push(
          makeBlock(
            currentUnit,
            teachingText,
            `${recentTopic} ${afterLabel}`,
            [...recentCodes, ...(teachingText.match(STANDARD_CODE_GLOBAL) || [])],
          ),
        );
      }
      i = j - 1;
    }
  }

  return blocks;
}

/**
 * NEIS 평가요소의 간략한 '평가 과제 · 수업 관찰 내용'을
 * 수행평가 계획의 '단원명 + 교수학습 내용'으로 구체화합니다.
 */
export function buildEnrichedTopicFromPlan(params: {
  baseTopic: string;
  domain?: string;
  standardText?: string;
  blocks: PlanTeachingBlock[];
}): EnrichedTopicResult {
  const baseTopic = params.baseTopic.trim();
  if (params.blocks.length === 0) {
    return { topic: baseTopic, enriched: false };
  }

  const query = [baseTopic, params.domain || ''].filter(Boolean).join(' ').trim();
  const queryCodes = new Set((params.standardText || '').match(STANDARD_CODE_GLOBAL) || []);
  const { tokens: qTokens, bigrams: qBigrams } = tokenizeKorean(query);
  const qNorm = normalizeCell(baseTopic).toLowerCase();

  let best: { block: PlanTeachingBlock; score: number } | null = null;
  for (const block of params.blocks) {
    let score = 0;
    const sharedCodes = block.codes.filter((c) => queryCodes.has(c)).length;
    if (sharedCodes > 0) {
      score += Math.min(0.65, 0.4 + (sharedCodes - 1) * 0.15);
    }

    const mNorm = normalizeCell(block.matchText).toLowerCase();
    if (qNorm.length >= 4 && mNorm.includes(qNorm)) {
      score += 0.45;
    }

    let tokenHits = 0;
    for (const tok of qTokens) {
      if (block.tokens.has(tok) || mNorm.includes(tok)) tokenHits += 1;
    }
    const tokenScore = qTokens.size > 0 ? tokenHits / qTokens.size : 0;

    let bigramHits = 0;
    for (const bg of qBigrams) {
      if (block.bigrams.has(bg)) bigramHits += 1;
    }
    const bigramScore = qBigrams.size > 0 ? bigramHits / qBigrams.size : 0;

    score += tokenScore * 0.45 + bigramScore * 0.35;

    if (score >= 0.42 && (!best || score > best.score)) {
      best = { block, score };
    }
  }

  if (!best) {
    return { topic: baseTopic, enriched: false };
  }

  const { unitName, teachingLearning } = best.block;
  const baseNorm = normalizeCell(baseTopic);
  const teachNorm = normalizeCell(teachingLearning);
  if (teachNorm.length < 10 || baseNorm.includes(teachNorm)) {
    return { topic: baseTopic, enriched: false };
  }

  const lines = [baseTopic];
  if (unitName && !baseNorm.includes(normalizeCell(unitName))) {
    lines.push(`[단원] ${unitName}`);
  }
  lines.push(`[교수·학습 내용] ${teachingLearning}`);

  return {
    topic: lines.filter(Boolean).join('\n'),
    enriched: true,
    unitName: unitName || undefined,
  };
}
