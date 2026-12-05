import type { GradeCurriculumMap, LevelDef } from '../types/domain';
import type { MultiItemPreview, RatingColumnPreview } from '../types/neis';
import { normalizeCell } from './text';

export type TableMatrix = string[][];

/**
 * 업로드된 평가표 파일(.xlsx, .xls, .csv, .docx, .hwpx)에서 표 배열 추출
 */
export async function extractTablesFromFile(file: File): Promise<TableMatrix[]> {
  const name = file.name.toLowerCase();

  if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
    const XLSX = await import('xlsx');
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    return wb.SheetNames.map((sheetName) => {
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      return rows.map((row) => row.map((cell) => String(cell ?? '').trim()));
    }).filter((t) => t.length > 0);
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

/**
 * 개인정보(성명/이름 열, 학교명, 학년반, 주민번호/전화번호) 포함 여부 검사
 */
export function detectPersonalInfo(tables: TableMatrix[]): string[] {
  const found = new Set<string>();
  const flatText = tables.flat(2).join(' ');

  if (/\b\d{6}-?[1-4]\d{6}\b/.test(flatText)) found.add('주민등록번호');
  if (/01[016789]-?\d{3,4}-?\d{4}/.test(flatText)) found.add('연락처');
  if (/[가-힣]{2,10}초등학교/.test(flatText)) found.add('학교명');

  for (const table of tables) {
    for (let r = 0; r < Math.min(5, table.length); r++) {
      for (const cell of table[r]) {
        const norm = normalizeCell(cell);
        if (norm === '성명' || norm === '이름' || norm === '학생명') {
          found.add('학생 이름 열');
        }
      }
    }
  }

  return [...found];
}

function matchLevelId(rawCell: string, levelDef: LevelDef): string | null {
  const norm = normalizeCell(rawCell).toLowerCase();
  if (!norm) return null;
  for (const id of levelDef.ids) {
    if (normalizeCell(id).toLowerCase() === norm) return id;
    if (normalizeCell(levelDef.labels[id]).toLowerCase() === norm) return id;
  }
  return null;
}

function findStudentNoCol(table: TableMatrix): number {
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

  // 등급 행 직전까지의 헤더 행 중 가장 가까운 비어있지 않은 라벨 사용
  let headerLabel = '';
  for (let r = Math.max(0, firstRatingRow - 1); r >= 0; r--) {
    const candidate = (table[r]?.[colIdx] || '').trim();
    if (candidate) {
      headerLabel = candidate;
      break;
    }
  }
  if (!headerLabel) headerLabel = `열 ${colIdx + 1}`;
  return { label: headerLabel, studentCount, counts, positions };
}

export function analyzeEvalTables(
  tables: TableMatrix[],
  curriculum: GradeCurriculumMap | undefined,
  levelDef: LevelDef,
): { standards: string[]; topics: string[]; ratingCols: RatingColumnPreview[] } {
  const flatText = tables.flat(2).join('\n');
  const codeRegex = /\b[246][가-힣]{1,2}\d{2}-\d{2}\b/g;
  const codes = [...new Set(flatText.match(codeRegex) || [])];

  const allStandards = curriculum ? Object.values(curriculum).flat() : [];
  const standards = codes.map((code) => {
    const hit = allStandards.find((s) => s.code === code);
    return hit ? `[${hit.code}] ${hit.text}` : `[${code}]`;
  });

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

    // 평가요소/평가내용 셀 탐색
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

  return { standards, topics, ratingCols };
}

export function extractEvalItems(tables: TableMatrix[], levelDef: LevelDef): MultiItemPreview[] {
  const items: MultiItemPreview[] = [];
  for (const table of tables) {
    const noCol = findStudentNoCol(table);
    const colCount = Math.max(0, ...table.map((row) => row.length));
    for (let c = 0; c < colCount; c++) {
      if (c === noCol) continue;
      const stats = buildColumnStats(table, c, noCol, levelDef);
      if (!stats) continue;
      const codeMatch = stats.label.match(/[246][가-힣]{1,2}\d{2}-\d{2}/);
      items.push({
        label: stats.label,
        standard: codeMatch ? `[${codeMatch[0]}]` : '',
        topic: stats.label.replace(/\[?[246][가-힣]{1,2}\d{2}-\d{2}\]?/, '').trim(),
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
      const hasRating = row.some((cell, idx) => idx !== noCol && matchLevelId(cell, levelDef) !== null);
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
