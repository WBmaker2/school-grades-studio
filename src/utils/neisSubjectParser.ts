import type { GradeCurriculumMap, LevelDef } from '../types/domain';
import type { MultiItemPreview, RatingColumnPreview } from '../types/neis';
import { matchLevelId, type TableMatrix } from './fileParser';
import {
  extractPlanStandardEntries,
  formatStandardEntry,
  matchHeaderToStandards,
  STANDARD_CODE_GLOBAL,
} from './planStandardMatcher';
import { buildEnrichedTopicFromPlan, extractPlanTeachingBlocks } from './planTopicEnricher';
import { normalizeCell } from './text';

export interface NeisSubjectParseResult {
  items: MultiItemPreview[];
  ratingCols: RatingColumnPreview[];
  standards: string[];
  topics: string[];
  missingNumbers: number[];
  planStandardCount: number;
  levelMappingNotice?: string;
}

interface BlockColMap {
  noCol: number;
  domainCol: number;
  standardCol: number;
  topicCol: number;
  levelCol: number;
}

const NEIS_3_SYMBOL_RANKS = new Map<string, number>([
  ['◎', 0],
  ['●', 0],
  ['★', 0],
  ['○', 1],
  ['◯', 1],
  ['△', 2],
  ['▲', 2],
]);

const FOOTER_OR_TITLE_RE =
  /(학년도|초등학교|교과평가\s*\(교과별\)|출력일시|^\d{4}\.\d{2}\.\d{2}\.?$)/;

function detectBlockHeaderCols(row: string[]): BlockColMap | null {
  let noCol = -1;
  let domainCol = -1;
  let standardCol = -1;
  let topicCol = -1;
  let levelCol = -1;

  for (let c = 0; c < row.length; c++) {
    const n = normalizeCell(row[c]);
    if (!n) continue;
    if (noCol === -1 && (n === '반/번호' || n === '번호' || n === '반번호' || n === '학번' || n === '번')) {
      noCol = c;
    } else if (domainCol === -1 && (n === '영역' || n === '평가영역')) {
      domainCol = c;
    } else if (standardCol === -1 && (n === '성취기준' || n.includes('성취기준'))) {
      standardCol = c;
    } else if (
      topicCol === -1 &&
      (n === '평가요소' || n === '평가내용' || n === '평가과제' || n.includes('평가요소'))
    ) {
      topicCol = c;
    } else if (
      levelCol === -1 &&
      (n === '단계' || n === '평가단계' || n === '성취수준' || n === '수준' || n === '등급' || n === '결과단계')
    ) {
      levelCol = c;
    }
  }

  // 평가결과/성취기준/평가요소 중 최소 1개 + 반/번호 + 단계(수준)가 있어야 NEIS 교과별 블록 표로 판정
  if (noCol !== -1 && levelCol !== -1 && (topicCol !== -1 || standardCol !== -1)) {
    return { noCol, domainCol, standardCol, topicCol, levelCol };
  }
  return null;
}

function parseStudentNo(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // 예: "1반 5번", "3-1/5", "1/5" -> 마지막 번호를 학생 번호로 추출
  const slashMatch = trimmed.match(/\d+\s*[-/반]\s*(\d{1,2})\s*번?\s*$/);
  if (slashMatch) {
    const n = parseInt(slashMatch[1], 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  if (/^\d{1,2}\s*번?$/.test(trimmed)) {
    const n = parseInt(trimmed.replace(/[^0-9]/g, ''), 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  return null;
}

function isPaginationRow(row: string[]): boolean {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return true;
  const joined = nonEmpty.join(' ');
  if (FOOTER_OR_TITLE_RE.test(joined) && joined.length <= 60) return true;
  if (nonEmpty.includes('/') && nonEmpty.every((c) => c === '/' || /^\d+$/.test(c))) return true;
  return false;
}

function dedupePreservingOrder(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = normalizeCell(v);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(v.trim());
  }
  return out;
}

interface RawBlockRecord {
  studentNo: number;
  domain: string;
  standard: string;
  topic: string;
  levelRaw: string;
}

/**
 * NEIS [교과평가 - 교과별 평가] 세로 학생 블록 형식 엑셀/표 자동 감지 및 파싱
 * (반/번호 | [성명 자동제외됨] | 영역 | 성취기준 | 평가요소 | 단계 | 평가결과)
 */
export function parseNeisSubjectBlockTables(
  tables: TableMatrix[],
  curriculum: GradeCurriculumMap | undefined,
  levelDef: LevelDef,
  planContext?: string,
): NeisSubjectParseResult | null {
  let detectedAnyHeader = false;
  const records: RawBlockRecord[] = [];
  const presentStudents = new Set<number>();

  for (const table of tables) {
    let colMap: BlockColMap | null = null;
    let currentStudentNo: number | null = null;
    let currentDomain = '';

    for (const row of table) {
      const header = detectBlockHeaderCols(row);
      if (header) {
        detectedAnyHeader = true;
        colMap = header;
        currentStudentNo = null;
        currentDomain = '';
        continue;
      }

      if (!colMap) continue;
      if (isPaginationRow(row)) {
        // 페이지 푸터(예: 1 / 5, ○○초등학교)를 만나면 학생 블록 경계를 초기화
        currentStudentNo = null;
        currentDomain = '';
        continue;
      }

      const rawNoCell = row[colMap.noCol] || '';
      const parsedNo = parseStudentNo(rawNoCell);
      if (parsedNo !== null) {
        currentStudentNo = parsedNo;
      }
      if (currentStudentNo === null) continue;

      if (colMap.domainCol !== -1) {
        const dCell = (row[colMap.domainCol] || '').trim();
        if (dCell) currentDomain = dCell;
      }

      const rawStandard = colMap.standardCol !== -1 ? (row[colMap.standardCol] || '').trim() : '';
      const rawTopic = colMap.topicCol !== -1 ? (row[colMap.topicCol] || '').trim() : '';
      const rawLevel = (row[colMap.levelCol] || '').trim();

      if (!rawLevel && !rawTopic && !rawStandard) continue;
      if (!rawLevel || rawLevel.length > 8) continue;

      presentStudents.add(currentStudentNo);
      records.push({
        studentNo: currentStudentNo,
        domain: currentDomain,
        standard: rawStandard,
        topic: rawTopic,
        levelRaw: rawLevel,
      });
    }
  }

  if (!detectedAnyHeader || records.length === 0) {
    return null;
  }

  // 파일에 등장한 단계 값 확인 → ◎/○/△ 3단계 기호 자동 매핑 지원
  const distinctLevels = [...new Set(records.map((r) => normalizeCell(r.levelRaw)))].filter(Boolean);
  const exactMatchesAll = distinctLevels.every((lv) => matchLevelId(lv, levelDef) !== null);
  const allAre3Symbols =
    distinctLevels.length > 0 &&
    distinctLevels.every((lv) => NEIS_3_SYMBOL_RANKS.has(lv)) &&
    distinctLevels.some((lv) => ['◎', '○', '△', '●', '◯', '▲', '★'].includes(lv));

  let resolveLevel: (raw: string) => string | null = (raw) => matchLevelId(raw, levelDef);
  let levelMappingNotice: string | undefined;

  if (!exactMatchesAll && allAre3Symbols && levelDef.mode === '3') {
    resolveLevel = (raw) => {
      const rank = NEIS_3_SYMBOL_RANKS.get(normalizeCell(raw));
      return rank !== undefined ? (levelDef.ids[rank] ?? null) : null;
    };
    const previewMap = distinctLevels
      .sort((a, b) => (NEIS_3_SYMBOL_RANKS.get(a) ?? 9) - (NEIS_3_SYMBOL_RANKS.get(b) ?? 9))
      .map((sym) => {
        const rank = NEIS_3_SYMBOL_RANKS.get(sym)!;
        return `${sym}→${levelDef.labels[levelDef.ids[rank]]}`;
      })
      .join(' · ');
    levelMappingNotice = `NEIS 단계 기호(${previewMap})를 현재 3단계 기준에 맞춰 자동 인식했습니다.`;
  }

  // 평가요소별 그룹핑 (같은 학생의 중복 행 방지)
  const planEntries = extractPlanStandardEntries(planContext, curriculum);
  const teachingBlocks = extractPlanTeachingBlocks(planContext);
  interface GroupedItem {
    domain: string;
    topic: string;
    standards: string[];
    studentLevels: Map<number, string>;
  }
  const groups = new Map<string, GroupedItem>();
  let matchedAnyLevel = false;

  for (const rec of records) {
    const levelId = resolveLevel(rec.levelRaw);
    if (!levelId) continue;
    matchedAnyLevel = true;

    const topicText = rec.topic || rec.standard.split('\n')[0] || '평가요소';
    const key = `${normalizeCell(rec.domain)}::${normalizeCell(topicText)}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        domain: rec.domain,
        topic: topicText,
        standards: [],
        studentLevels: new Map<number, string>(),
      };
      groups.set(key, g);
    }
    if (rec.standard) {
      for (const ln of rec.standard.split('\n')) {
        const trimmed = ln.trim();
        if (trimmed) g.standards.push(trimmed);
      }
    }
    if (!g.studentLevels.has(rec.studentNo)) {
      g.studentLevels.set(rec.studentNo, levelId);
    }
  }

  if (!matchedAnyLevel || groups.size === 0) {
    // 헤더는 NEIS 교과별 표가 맞지만 현재 단계 표기명과 불일치 -> null 반환해 level-mismatch 모달로 연결
    return null;
  }

  const items: MultiItemPreview[] = [];
  const ratingCols: RatingColumnPreview[] = [];
  const allStandards: string[] = [];
  const allTopics: string[] = [];

  for (const g of groups.values()) {
    const counts: Record<string, number> = {};
    const posList: Record<string, number[]> = {};
    levelDef.ids.forEach((id) => {
      counts[id] = 0;
      posList[id] = [];
    });

    const sortedStudents = [...g.studentLevels.entries()].sort((a, b) => a[0] - b[0]);
    for (const [stuNo, lvlId] of sortedStudents) {
      counts[lvlId] = (counts[lvlId] || 0) + 1;
      posList[lvlId].push(stuNo);
    }

    const positions: Record<string, string> = {};
    levelDef.ids.forEach((id) => {
      positions[id] = posList[id].join(', ');
    });

    // 성취기준 정리 (파일 내 원문 우선 + 코드 보강 + 없으면 수행평가 계획 도움자료 매칭)
    const uniqueStdLines = dedupePreservingOrder(g.standards);
    let standardText = '';
    let standardSource: MultiItemPreview['standardSource'] = 'none';

    if (uniqueStdLines.length > 0) {
      const codesInStd = [...new Set(uniqueStdLines.join('\n').match(STANDARD_CODE_GLOBAL) || [])];
      if (codesInStd.length > 0 && uniqueStdLines.every((l) => /^\[?[246][가-힣]{1,2}\d{2}-\d{2}(?:-\d{2})?\]?$/.test(normalizeCell(l)))) {
        standardText = codesInStd
          .map((c) => formatStandardEntry(c, planEntries, curriculum))
          .join('\n');
      } else {
        standardText = uniqueStdLines.join('\n');
      }
      standardSource = 'code';
    } else {
      const matched = matchHeaderToStandards(`${g.domain} ${g.topic}`.trim(), planEntries, curriculum);
      standardText = matched.standard;
      standardSource = matched.source;
    }

    const enrichedTopic = buildEnrichedTopicFromPlan({
      baseTopic: g.topic,
      domain: g.domain,
      standardText,
      blocks: teachingBlocks,
    });

    const label = g.domain ? `[${g.domain}] ${g.topic}` : g.topic;
    if (standardText) {
      for (const ln of standardText.split('\n')) {
        if (ln.trim()) allStandards.push(ln.trim());
      }
    }
    allTopics.push(enrichedTopic.topic);

    items.push({
      label,
      standard: standardText,
      standardSource,
      topic: enrichedTopic.topic,
      rawTopic: g.topic,
      topicEnrichedFromPlan: enrichedTopic.enriched,
      topicEnrichedSource: enrichedTopic.enriched ? 'plan' : undefined,
      counts,
      positions,
    });
    ratingCols.push({
      label,
      headerContext: `${g.domain} ${g.topic}`.trim(),
      studentCount: sortedStudents.length,
      counts,
      positions,
    });
  }

  const missingNumbers: number[] = [];
  if (presentStudents.size >= 3) {
    const maxNo = Math.max(...presentStudents);
    for (let i = 1; i <= maxNo; i++) {
      if (!presentStudents.has(i)) missingNumbers.push(i);
    }
  }

  return {
    items,
    ratingCols,
    standards: dedupePreservingOrder(allStandards),
    topics: dedupePreservingOrder(allTopics),
    missingNumbers,
    planStandardCount: planEntries.length,
    levelMappingNotice,
  };
}
