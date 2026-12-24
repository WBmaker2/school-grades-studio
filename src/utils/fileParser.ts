import type { GradeCurriculumMap, LevelDef } from '../types/domain';
import type { MultiItemPreview, RatingColumnPreview } from '../types/neis';
import {
  extractPlanStandardEntries,
  formatStandardEntry,
  matchHeaderToStandards,
  STANDARD_CODE_GLOBAL,
} from './planStandardMatcher';
import { buildEnrichedTopicFromPlan, extractPlanTeachingBlocks } from './planTopicEnricher';
import { normalizeCell } from './text';

export type TableMatrix = string[][];

function parseCsvText(csvText: string): TableMatrix {
  const rows: TableMatrix = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function stringifyExcelCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((r) => String((r as { text?: unknown }).text ?? ''))
        .join('')
        .trim();
    }
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      return String(obj.result).trim();
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text.trim();
    }
  }
  return String(val).trim();
}

/**
 * 업로드된 평가표 파일(.xlsx, .csv, .docx, .hwpx)에서 표 배열 추출
 */
export async function extractTablesFromFile(file: File): Promise<TableMatrix[]> {
  const name = file.name.toLowerCase();

  if (name.endsWith('.xls')) {
    throw new Error(
      '구형 엑셀(.xls) 형식은 지원하지 않습니다. Excel에서 .xlsx 형식으로 다시 저장한 뒤 업로드해주세요.',
    );
  }

  if (name.endsWith('.csv')) {
    const text = await file.text();
    const matrix = parseCsvText(text);
    return matrix.length > 0 ? [matrix] : [];
  }

  if (name.endsWith('.xlsx')) {
    const excelMod = await import('exceljs');
    const WorkbookCtor =
      excelMod.Workbook ?? (excelMod.default as { Workbook?: typeof excelMod.Workbook })?.Workbook;
    if (!WorkbookCtor) {
      throw new Error('엑셀 분석 모듈을 불러오지 못했습니다.');
    }
    const wb = new WorkbookCtor();
    await wb.xlsx.load(await file.arrayBuffer());
    const tables: TableMatrix[] = [];
    wb.eachSheet((ws) => {
      const matrix: TableMatrix = [];
      let maxCol = ws.columnCount || 0;
      if (maxCol <= 0) {
        ws.eachRow({ includeEmpty: false }, (row) => {
          if (row.cellCount > maxCol) maxCol = row.cellCount;
        });
      }
      const cappedCol = Math.min(Math.max(maxCol, 0), 60);
      ws.eachRow({ includeEmpty: false }, (row) => {
        const cells = Array.from({ length: cappedCol }, (_, i) =>
          stringifyExcelCellValue(row.getCell(i + 1).value),
        );
        if (cells.some(Boolean)) matrix.push(cells);
      });
      if (matrix.length > 0) tables.push(matrix);
    });
    return tables;
  }

  if (name.endsWith('.docx') || name.endsWith('.hwpx')) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xmlFiles = Object.keys(zip.files).filter((path) =>
      name.endsWith('.docx')
        ? path === 'word/document.xml'
        : /^Contents\/section\d+\.xml$/i.test(path),
    );
    const tables: TableMatrix[] = [];
    const parser = new DOMParser();

    for (const xmlPath of xmlFiles) {
      const xmlText = await zip.files[xmlPath].async('string');
      const doc = parser.parseFromString(xmlText, 'application/xml');
      const tblTag = name.endsWith('.docx') ? 'w:tbl' : 'hp:tbl';
      const rowTag = name.endsWith('.docx') ? 'w:tr' : 'hp:tr';
      const cellTag = name.endsWith('.docx') ? 'w:tc' : 'hp:tc';

      Array.from(doc.getElementsByTagName(tblTag)).forEach((tbl) => {
        const matrix: TableMatrix = [];
        Array.from(tbl.getElementsByTagName(rowTag)).forEach((tr) => {
          const cells = Array.from(tr.getElementsByTagName(cellTag)).map((tc) =>
            (tc.textContent || '').replace(/\s+/g, ' ').trim(),
          );
          if (cells.some(Boolean)) matrix.push(cells);
        });
        if (matrix.length > 0) tables.push(matrix);
      });
    }
    return tables;
  }

  throw new Error('지원하지 않는 파일 형식입니다. (.xlsx, .csv, .docx, .hwpx만 지원)');
}

const PII_HEADER_LABELS = new Map<string, string>([
  ['성명', '학생 이름 열'],
  ['이름', '학생 이름 열'],
  ['학생명', '학생 이름 열'],
  ['학생이름', '학생 이름 열'],
  ['연락처', '연락처 열'],
  ['전화번호', '연락처 열'],
  ['휴대폰', '연락처 열'],
  ['주민번호', '주민등록번호 열'],
  ['주민등록번호', '주민등록번호 열'],
  ['생년월일', '생년월일 열'],
  ['주소', '주소 열'],
  ['학부모', '학부모 정보 열'],
  ['보호자', '학부모 정보 열'],
]);

/**
 * 개인정보(성명/이름 열, 학교명, 주민번호/전화번호) 포함 여부 검사
 */
export function detectPersonalInfo(tables: TableMatrix[]): string[] {
  const found = new Set<string>();
  const flatText = tables.flat(2).join(' ');

  if (/\b\d{6}-?[1-4]\d{6}\b/.test(flatText)) found.add('주민등록번호');
  if (/01[016789]-?\d{3,4}-?\d{4}/.test(flatText)) found.add('연락처');
  if (/[가-힣]{2,10}초등학교/.test(flatText)) found.add('학교명');

  for (const table of tables) {
    for (let r = 0; r < Math.min(12, table.length); r++) {
      for (const cell of table[r]) {
        const label = PII_HEADER_LABELS.get(normalizeCell(cell));
        if (label) found.add(label);
      }
    }
  }

  return [...found];
}

/**
 * 브라우저 로컬 메모리에서 개인정보 열(성명/연락처 등) 및 민감 패턴을 즉시 제거
 */
export function sanitizePersonalInfoFromTables(tables: TableMatrix[]): {
  sanitizedTables: TableMatrix[];
  strippedItems: string[];
} {
  const strippedSet = new Set<string>();

  const sanitizedTables = tables.map((table) => {
    const piiCols = new Set<number>();
    for (let r = 0; r < Math.min(12, table.length); r++) {
      table[r].forEach((cell, cIdx) => {
        const label = PII_HEADER_LABELS.get(normalizeCell(cell));
        if (label) {
          piiCols.add(cIdx);
          strippedSet.add(label);
        }
      });
    }

    return table.map((row) =>
      row
        .filter((_, cIdx) => !piiCols.has(cIdx))
        .map((cell) => {
          let cleaned = cell;
          if (/\b\d{6}-?[1-4]\d{6}\b/.test(cleaned)) {
            strippedSet.add('주민등록번호');
            cleaned = cleaned.replace(/\b\d{6}-?[1-4]\d{6}\b/g, '');
          }
          if (/01[016789]-?\d{3,4}-?\d{4}/.test(cleaned)) {
            strippedSet.add('연락처');
            cleaned = cleaned.replace(/01[016789]-?\d{3,4}-?\d{4}/g, '');
          }
          if (/[가-힣]{2,10}초등학교/.test(cleaned)) {
            strippedSet.add('학교명');
            cleaned = cleaned.replace(/[가-힣]{2,10}초등학교/g, '');
          }
          return cleaned.trim();
        }),
    );
  });

  return { sanitizedTables, strippedItems: [...strippedSet] };
}

export function matchLevelId(rawCell: string, levelDef: LevelDef): string | null {
  const norm = normalizeCell(rawCell).toLowerCase();
  if (!norm) return null;
  for (const id of levelDef.ids) {
    if (normalizeCell(id).toLowerCase() === norm) return id;
    if (normalizeCell(levelDef.labels[id]).toLowerCase() === norm) return id;
  }
  return null;
}

export function findStudentNoCol(table: TableMatrix): number {
  for (let r = 0; r < Math.min(4, table.length); r++) {
    for (let c = 0; c < table[r].length; c++) {
      const norm = normalizeCell(table[r][c]);
      if (norm === '번호' || norm === '번' || norm === '학번' || norm === 'no' || norm === 'no.') {
        return c;
      }
    }
  }
  return 0;
}

const TITLE_NOISE_REGEX = /(교과별\s*평가|평가결과|학년도|학기\s*교과|출력일시|초등학교)/;

function isUsefulHeaderCell(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (/^\d+$/.test(trimmed)) return false;
  if (TITLE_NOISE_REGEX.test(trimmed) && trimmed.length <= 24) return false;
  return true;
}

function buildColumnStats(
  table: TableMatrix,
  colIdx: number,
  noCol: number,
  levelDef: LevelDef,
): RatingColumnPreview | null {
  const counts: Record<string, number> = {};
  const posList: Record<string, number[]> = {};
  levelDef.ids.forEach((id) => {
    counts[id] = 0;
    posList[id] = [];
  });

  let studentCount = 0;
  let firstRatingRow = -1;
  let seq = 1;
  for (let r = 0; r < table.length; r++) {
    const cell = table[r]?.[colIdx] || '';
    const lvl = matchLevelId(cell, levelDef);
    if (!lvl) continue;
    if (firstRatingRow === -1) firstRatingRow = r;
    const rawNo = parseInt(String(table[r]?.[noCol] || '').replace(/[^0-9]/g, ''), 10);
    const no = !Number.isNaN(rawNo) && rawNo >= 1 && rawNo <= 60 ? rawNo : seq;
    counts[lvl] += 1;
    posList[lvl].push(no);
    studentCount += 1;
    seq += 1;
  }

  if (studentCount < 2) return null;

  const positions: Record<string, string> = {};
  levelDef.ids.forEach((id) => {
    positions[id] = posList[id].join(', ');
  });

  const headerParts: string[] = [];
  for (let r = Math.max(0, firstRatingRow - 1); r >= 0 && headerParts.length < 2; r--) {
    const candidate = (table[r]?.[colIdx] || '').trim();
    if (!isUsefulHeaderCell(candidate)) continue;
    if (!headerParts.includes(candidate)) {
      headerParts.push(candidate);
    }
  }
  const headerLabel = headerParts[0] || `열 ${colIdx + 1}`;
  const headerContext = [...headerParts].reverse().join(' ');
  return { label: headerLabel, headerContext, studentCount, counts, positions };
}

export function analyzeEvalTables(
  tables: TableMatrix[],
  curriculum: GradeCurriculumMap | undefined,
  levelDef: LevelDef,
  planContext?: string,
): {
  standards: string[];
  topics: string[];
  ratingCols: RatingColumnPreview[];
  planStandardCount: number;
} {
  const flatText = tables.flat(2).join('\n');
  const planEntries = extractPlanStandardEntries(planContext, curriculum);
  const codes = [...new Set(flatText.match(STANDARD_CODE_GLOBAL) || [])];
  const standards = codes.map((code) => formatStandardEntry(code, planEntries, curriculum));

  const topics: string[] = [];
  const ratingCols: RatingColumnPreview[] = [];

  for (const table of tables) {
    const noCol = findStudentNoCol(table);
    const colCount = Math.max(0, ...table.map((row) => row.length));
    for (let c = 0; c < colCount; c++) {
      if (c === noCol) continue;
      const stats = buildColumnStats(table, c, noCol, levelDef);
      if (stats) ratingCols.push(stats);
    }

    for (let r = 0; r < Math.min(6, table.length); r++) {
      for (let c = 0; c < table[r].length - 1; c++) {
        const key = normalizeCell(table[r][c]);
        if (key.includes('평가요소') || key.includes('평가내용') || key.includes('평가주제')) {
          const val = (table[r][c + 1] || '').trim();
          if (val && val.length >= 4 && !topics.includes(val)) topics.push(val);
        }
      }
    }
  }

  // 표 안에 직접 성취기준 코드가 없으면, 수행평가 계획 도움자료로 열 제목·평가요소를 매칭 보완
  if (standards.length === 0) {
    const matched = new Set<string>();
    for (const col of ratingCols) {
      const res = matchHeaderToStandards(col.headerContext || col.label, planEntries, curriculum);
      if (res.standard) {
        for (const line of res.standard.split('\n')) {
          if (line.trim()) matched.add(line.trim());
        }
      }
    }
    for (const t of topics) {
      const res = matchHeaderToStandards(t, planEntries, curriculum);
      if (res.standard) {
        for (const line of res.standard.split('\n')) {
          if (line.trim()) matched.add(line.trim());
        }
      }
    }
    standards.push(...matched);
  }

  return { standards, topics, ratingCols, planStandardCount: planEntries.length };
}

export function extractEvalItems(
  tables: TableMatrix[],
  levelDef: LevelDef,
  curriculum?: GradeCurriculumMap,
  planContext?: string,
): MultiItemPreview[] {
  const planEntries = extractPlanStandardEntries(planContext, curriculum);
  const teachingBlocks = extractPlanTeachingBlocks(planContext);
  const items: MultiItemPreview[] = [];
  for (const table of tables) {
    const noCol = findStudentNoCol(table);
    const colCount = Math.max(0, ...table.map((row) => row.length));
    for (let c = 0; c < colCount; c++) {
      if (c === noCol) continue;
      const stats = buildColumnStats(table, c, noCol, levelDef);
      if (!stats) continue;
      const queryText = stats.headerContext || stats.label;
      const matched = matchHeaderToStandards(queryText, planEntries, curriculum);
      const cleanedTopic =
        stats.label
          .replace(/\[?[246][가-힣]{1,2}\d{2}-\d{2}(?:-\d{2})?\]?/g, '')
          .trim() || stats.label;
      const enriched = buildEnrichedTopicFromPlan({
        baseTopic: cleanedTopic,
        standardText: matched.standard,
        blocks: teachingBlocks,
      });
      items.push({
        label: stats.label,
        standard: matched.standard,
        standardSource: matched.source,
        topic: enriched.topic,
        rawTopic: cleanedTopic,
        topicEnrichedFromPlan: enriched.enriched,
        topicEnrichedSource: enriched.enriched ? 'plan' : undefined,
        counts: stats.counts,
        positions: stats.positions,
      });
    }
  }
  return items;
}

export function findMissingStudentNumbers(tables: TableMatrix[], levelDef: LevelDef): number[] {
  const present = new Set<number>();
  for (const table of tables) {
    const noCol = findStudentNoCol(table);
    for (const row of table) {
      const hasRating = row.some(
        (cell, idx) => idx !== noCol && matchLevelId(cell, levelDef) !== null,
      );
      if (!hasRating) continue;
      const num = parseInt(String(row[noCol] || '').replace(/[^0-9]/g, ''), 10);
      if (!Number.isNaN(num) && num >= 1 && num <= 60) present.add(num);
    }
  }
  if (present.size < 3) return [];
  const maxNo = Math.max(...present);
  const missing: number[] = [];
  for (let i = 1; i <= maxNo; i++) {
    if (!present.has(i)) missing.push(i);
  }
  return missing;
}
