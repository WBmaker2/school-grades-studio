import type {
  AuditFileFormat,
  ManualColumnMapping,
  ParsedSummarySheet,
  PeerNameLeakFinding,
  SummaryDetectedLayout,
  SummarySheetRecord,
} from '../../types/audit';
import { normalizeCell } from '../text';
import {
  ACHIEVEMENT_COL_KEYWORDS,
  AREA_COL_HEADERS,
  BEHAVIOR_KEYWORDS,
  CONTENT_COL_HEADERS,
  CREATIVE_KEYWORDS,
  classifyAreaMeta,
  extractSubjectPrefix,
  isAchievementHeader,
  isNonNarrativeHeader,
  parseAchievementTier,
  parseStudentNo,
  type RawTableMatrix,
  STATUS_HEADERS,
  STUDENT_NO_HEADERS,
  SUBJECT_KEYWORDS,
  TRANSFER_REGEX,
} from './constants';

function findHeaderRowIndex(table: RawTableMatrix): number {
  let bestIdx = 0;
  let bestScore = -1;
  const maxScan = Math.min(6, table.length);

  for (let r = 0; r < maxScan; r++) {
    let score = 0;
    for (const cell of table[r]) {
      const norm = normalizeCell(cell).toLowerCase();
      if (!norm) continue;
      if (STUDENT_NO_HEADERS.has(norm)) score += 6;
      if (AREA_COL_HEADERS.has(norm)) score += 4;
      if (CONTENT_COL_HEADERS.has(norm)) score += 5;
      if (SUBJECT_KEYWORDS.some((k) => norm.includes(k))) score += 3;
      if (CREATIVE_KEYWORDS.some((k) => norm.includes(k))) score += 3;
      if (BEHAVIOR_KEYWORDS.some((k) => norm.includes(k))) score += 4;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = r;
    }
  }
  return bestIdx;
}

function isGroupHeaderRow(row: string[] | undefined): boolean {
  if (!row || row.length === 0) return false;
  if (row.some((c) => parseStudentNo(c) !== null)) return false;
  const nonEmpty = row.map((c) => normalizeCell(c)).filter(Boolean);
  if (nonEmpty.length < 2) return false;
  const hits = nonEmpty.filter(
    (n) =>
      n.includes('인적') ||
      n.includes('학적') ||
      n.includes('교과') ||
      n.includes('창의') ||
      n.includes('행동') ||
      SUBJECT_KEYWORDS.some((k) => n.includes(k)) ||
      CREATIVE_KEYWORDS.some((k) => n.includes(k)) ||
      BEHAVIOR_KEYWORDS.some((k) => n.includes(k)),
  ).length;
  return hits >= 1;
}

/**
 * NEIS 2단 병합 헤더 결합 (예: 1행 '국어', 2행 '세부능력 및 특기사항' -> '국어 - 세부능력 및 특기사항')
 */
function buildEffectiveHeaders(
  table: RawTableMatrix,
  headerRowIdx: number,
): { headers: string[]; dataStartRow: number } {
  const prevRow = headerRowIdx > 0 ? table[headerRowIdx - 1] : undefined;
  const baseRow = table[headerRowIdx] || [];
  const nextRow = table[headerRowIdx + 1];

  if (prevRow && isGroupHeaderRow(prevRow)) {
    const colCount = Math.max(prevRow.length, baseRow.length);
    const headers: string[] = [];
    for (let c = 0; c < colCount; c++) {
      const top = (prevRow[c] || '').trim();
      const sub = (baseRow[c] || '').trim();
      if (
        top &&
        sub &&
        normalizeCell(top) !== normalizeCell(sub) &&
        !STUDENT_NO_HEADERS.has(normalizeCell(sub).toLowerCase()) &&
        !STATUS_HEADERS.has(normalizeCell(sub))
      ) {
        headers.push(`${top} - ${sub}`);
      } else {
        headers.push(sub || top || `열 ${c + 1}`);
      }
    }
    return { headers, dataStartRow: headerRowIdx + 1 };
  }

  let hasSubHeader = false;
  if (nextRow) {
    const hasStudentNumberInNext = nextRow.some((c) => parseStudentNo(c) !== null);
    const subHeaderHits = nextRow.filter((c) => {
      const n = normalizeCell(c);
      return (
        n === '성취도' ||
        n === '성취수준' ||
        n.includes('세부능력') ||
        n.includes('특기사항') ||
        n.includes('자율') ||
        n.includes('동아리') ||
        n.includes('봉사') ||
        n.includes('진로') ||
        n === '시간' ||
        n === '이수시간' ||
        n === '내용'
      );
    }).length;
    if (!hasStudentNumberInNext && subHeaderHits >= 1) {
      hasSubHeader = true;
    }
  }

  const colCount = Math.max(baseRow.length, hasSubHeader && nextRow ? nextRow.length : 0);
  const headers: string[] = [];

  for (let c = 0; c < colCount; c++) {
    const top = (baseRow[c] || '').trim();
    const sub = hasSubHeader && nextRow ? (nextRow[c] || '').trim() : '';
    if (top && sub && normalizeCell(top) !== normalizeCell(sub)) {
      headers.push(`${top} - ${sub}`);
    } else {
      headers.push(sub || top || `열 ${c + 1}`);
    }
  }

  return {
    headers,
    dataStartRow: headerRowIdx + (hasSubHeader ? 2 : 1),
  };
}

export function buildRecordsFromTable(
  table: RawTableMatrix,
  tableIdx: number,
  manual?: ManualColumnMapping,
): {
  records: SummarySheetRecord[];
  layout: SummaryDetectedLayout;
} {
  const headerRowIdx = manual ? manual.headerRowIndex : findHeaderRowIndex(table);
  const { headers, dataStartRow } = manual
    ? {
        headers: (table[headerRowIdx] || []).map((h, i) => h.trim() || `열 ${i + 1}`),
        dataStartRow: headerRowIdx + 1,
      }
    : buildEffectiveHeaders(table, headerRowIdx);

  const studentNoCol =
    manual?.studentNoCol ??
    (() => {
      const idx = headers.findIndex((h) => STUDENT_NO_HEADERS.has(normalizeCell(h).toLowerCase()));
      return idx >= 0 ? idx : 0;
    })();

  const statusCol = headers.findIndex((h) => STATUS_HEADERS.has(normalizeCell(h)));

  const detectedAreaCol =
    manual?.areaCol ??
    headers.findIndex(
      (h, idx) => idx !== studentNoCol && AREA_COL_HEADERS.has(normalizeCell(h)),
    );
  const detectedContentCol =
    manual?.contentCol ??
    headers.findIndex(
      (h, idx) =>
        idx !== studentNoCol &&
        idx !== detectedAreaCol &&
        CONTENT_COL_HEADERS.has(normalizeCell(h)),
    );

  const isLongTable =
    manual?.layout === 'long-table' || (!manual && detectedAreaCol >= 0 && detectedContentCol >= 0);

  const longAchievementCol = headers.findIndex(
    (h, idx) =>
      idx !== studentNoCol &&
      idx !== detectedAreaCol &&
      idx !== detectedContentCol &&
      isAchievementHeader(h),
  );

  const records: SummarySheetRecord[] = [];

  if (isLongTable && detectedAreaCol >= 0 && detectedContentCol >= 0) {
    let lastNo = 0;
    for (let r = dataStartRow; r < table.length; r++) {
      const row = table[r] || [];
      const parsedNo = parseStudentNo(row[studentNoCol] || '');
      if (parsedNo !== null) lastNo = parsedNo;
      if (lastNo === 0) continue;

      const areaRaw = (row[detectedAreaCol] || '').trim() || '영역 미지정';
      if (isNonNarrativeHeader(areaRaw)) continue;

      const text = row[detectedContentCol] ?? '';
      const isTransfer = statusCol >= 0 && TRANSFER_REGEX.test(String(row[statusCol] || ''));
      const ach =
        longAchievementCol >= 0 ? parseAchievementTier(row[longAchievementCol] || '') : null;
      const meta = classifyAreaMeta(areaRaw);
      records.push({
        id: `t${tableIdx}_s${String(lastNo).padStart(2, '0')}_${r}`,
        studentNo: lastNo,
        section: meta.section,
        areaLabel: areaRaw,
        byteLimit: meta.byteLimit,
        originalText: text,
        currentText: text,
        aiAudited: false,
        isTransfer,
        achievementLevel: ach?.level,
        achievementTier: ach?.tier,
      });
    }
    return { records, layout: manual ? 'manual' : 'long-table' };
  }

  const achievementColBySubject = new Map<string, number>();
  headers.forEach((h, idx) => {
    if (isAchievementHeader(h)) {
      const prefix = extractSubjectPrefix(h);
      if (prefix && !ACHIEVEMENT_COL_KEYWORDS.includes(prefix)) {
        achievementColBySubject.set(prefix, idx);
      }
    }
  });

  const areaCols: number[] =
    manual?.selectedAreaCols ??
    headers
      .map((h, idx) => ({ h, idx }))
      .filter(({ h, idx }) => {
        if (idx === studentNoCol || idx === statusCol) return false;
        if (isNonNarrativeHeader(h)) return false;
        const sampleValues = table
          .slice(dataStartRow, dataStartRow + 10)
          .map((row) => (row[idx] || '').trim())
          .filter(Boolean);
        if (
          sampleValues.length > 0 &&
          sampleValues.every((v) => v.length <= 4 && !/[.!?함임음]/.test(v))
        ) {
          return false;
        }
        return true;
      })
      .map(({ idx }) => idx);

  let seqNo = 1;
  for (let r = dataStartRow; r < table.length; r++) {
    const row = table[r] || [];
    const parsedNo = parseStudentNo(row[studentNoCol] || '');
    const rowHasText = areaCols.some((c) => (row[c] || '').trim().length > 0);
    const isTransfer = statusCol >= 0 && TRANSFER_REGEX.test(String(row[statusCol] || ''));

    if (parsedNo === null && !rowHasText && !isTransfer) continue;
    const firstCellNorm = normalizeCell(row[studentNoCol] || '');
    if (/^(합계|평균|계|총계|인원|비율)$/.test(firstCellNorm)) continue;

    const studentNo = parsedNo ?? seqNo;
    seqNo = Math.max(seqNo + 1, studentNo + 1);

    for (const colIdx of areaCols) {
      const areaLabel = headers[colIdx] || `영역 ${colIdx + 1}`;
      const text = row[colIdx] ?? '';
      const meta = classifyAreaMeta(areaLabel);
      const prefix = extractSubjectPrefix(areaLabel);
      const pairedAchCol = achievementColBySubject.get(prefix);
      const ach = pairedAchCol !== undefined ? parseAchievementTier(row[pairedAchCol] || '') : null;

      records.push({
        id: `t${tableIdx}_s${String(studentNo).padStart(2, '0')}_c${colIdx}`,
        studentNo,
        section: meta.section,
        areaLabel,
        byteLimit: meta.byteLimit,
        originalText: text,
        currentText: text,
        aiAudited: false,
        isTransfer,
        achievementLevel: ach?.level,
        achievementTier: ach?.tier,
      });
    }
  }

  return { records, layout: manual ? 'manual' : 'wide-matrix' };
}

export function finalizeParsedSheet(params: {
  fileName: string;
  format: AuditFileFormat;
  detectedLayout: SummaryDetectedLayout;
  records: SummarySheetRecord[];
  strippedPiiSummary: string[];
  sanitizedRawTables: RawTableMatrix[];
  parseWarnings: string[];
  oneShotNameLeaks?: PeerNameLeakFinding[];
}): ParsedSummarySheet {
  const areas = [...new Set(params.records.map((r) => r.areaLabel))];
  const studentSet = new Set(params.records.map((r) => r.studentNo));
  return {
    fileName: params.fileName,
    format: params.format,
    detectedLayout: params.detectedLayout,
    records: params.records,
    areas,
    studentCount: studentSet.size,
    strippedPiiSummary: params.strippedPiiSummary,
    sanitizedRawTables: params.sanitizedRawTables,
    parseWarnings: params.parseWarnings,
    oneShotNameLeaks: params.oneShotNameLeaks ?? [],
  };
}
