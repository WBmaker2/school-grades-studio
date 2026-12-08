import type {
  AuditFileFormat,
  ManualColumnMapping,
  ParsedSummarySheet,
  SummaryDetectedLayout,
  SummarySheetRecord,
} from '../types/audit';
import { detectPeerNameLeakOneShot } from './summaryNameCrossCheck';
import {
  classifyAreaMeta,
  parseAchievementTier,
  type RawTableMatrix,
} from './summaryParser/constants';
import { buildDemoSummarySheet } from './summaryParser/demoSheet';
import { extractFromPdfFile, mergePdfPageBoundaryFragments } from './summaryParser/pdfExtractor';
import {
  extractTemporaryStudentNameMap,
  stripPiiColumnsImmediately,
} from './summaryParser/piiStripper';
import { buildRecordsFromTable, finalizeParsedSheet } from './summaryParser/tableBuilder';
import { parseRawCsvText, parseRawTsvText } from './summaryParser/textFormats';
import { extractRawTablesFromXls } from './summaryParser/xlsExtractor';
import { extractRawTablesFromXlsx } from './summaryParser/xlsxExtractor';
import { extractRawTablesFromXmlDoc } from './summaryParser/xmlDocExtractor';

export type { RawTableMatrix };
export {
  buildDemoSummarySheet,
  classifyAreaMeta,
  mergePdfPageBoundaryFragments,
  parseAchievementTier,
  parseRawCsvText,
  parseRawTsvText,
  stripPiiColumnsImmediately,
};

/**
 * 업로드된 NEIS 종합일람표 파일(.xlsx, .xls(HTML/XML), .pdf, .hwpx, .docx, .csv)을
 * 원문 공백 보존 + PII 즉시 폐기 방식으로 파싱
 */
export async function parseSummaryFile(file: File): Promise<ParsedSummarySheet> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.hwp')) {
    throw new Error(
      '구형 한글(.hwp) 바이너리 형식은 직접 읽을 수 없습니다. 한글에서 [다른 이름으로 저장 → 한글 문서(.hwpx) 또는 PDF(.pdf)]로 저장한 뒤 업로드해주세요.',
    );
  }

  let format: AuditFileFormat;
  let rawTables: RawTableMatrix[] = [];
  let directRecords: SummarySheetRecord[] = [];
  let extraStripped: string[] = [];
  let warnings: string[] = [];

  if (lower.endsWith('.xlsx')) {
    format = 'xlsx';
    const res = await extractRawTablesFromXlsx(file);
    rawTables = res.tables;
    warnings = res.warnings;
  } else if (lower.endsWith('.xls')) {
    format = 'xls';
    const res = await extractRawTablesFromXls(file);
    rawTables = res.tables;
    warnings = res.warnings;
  } else if (lower.endsWith('.csv')) {
    format = 'csv';
    const matrix = parseRawCsvText(await file.text());
    rawTables = matrix.length > 0 ? [matrix] : [];
  } else if (lower.endsWith('.hwpx')) {
    format = 'hwpx';
    const res = await extractRawTablesFromXmlDoc(file, false);
    rawTables = res.tables;
    warnings = res.warnings;
  } else if (lower.endsWith('.docx')) {
    format = 'docx';
    const res = await extractRawTablesFromXmlDoc(file, true);
    rawTables = res.tables;
    warnings = res.warnings;
  } else if (lower.endsWith('.pdf')) {
    format = 'pdf';
    const res = await extractFromPdfFile(file);
    rawTables = res.tables;
    directRecords = res.records;
    extraStripped = res.strippedPii;
    warnings = res.warnings;
  } else {
    throw new Error(
      '지원하지 않는 파일 형식입니다. (.xlsx, .xls, .pdf, .hwpx, .docx, .csv 파일을 업로드해주세요)',
    );
  }

  const tempStudentNames = extractTemporaryStudentNameMap(rawTables);
  const { sanitizedTables, strippedSummary } = stripPiiColumnsImmediately(rawTables);
  const allStripped = [...new Set([...strippedSummary, ...extraStripped])];

  if (directRecords.length > 0 && sanitizedTables.length === 0) {
    tempStudentNames.clear();
    return finalizeParsedSheet({
      fileName: file.name,
      format,
      detectedLayout: 'student-blocks',
      records: directRecords,
      strippedPiiSummary: allStripped,
      sanitizedRawTables: [],
      parseWarnings: warnings,
    });
  }

  const allRecords: SummarySheetRecord[] = [];
  let detectedLayout: SummaryDetectedLayout = 'wide-matrix';

  sanitizedTables.forEach((table, idx) => {
    const built = buildRecordsFromTable(table, idx);
    if (built.records.length > 0) {
      allRecords.push(...built.records);
      detectedLayout = built.layout;
    }
  });

  const oneShotNameLeaks = detectPeerNameLeakOneShot(allRecords, tempStudentNames);

  if (allRecords.length === 0) {
    throw new Error(
      '파일에서 검수할 종합일람표 항목을 찾지 못했습니다. 표 헤더(번호·교과/영역)가 포함된 파일인지 확인하거나 [열 매핑 보정] 또는 직접 붙여넣기를 이용해주세요.',
    );
  }

  return finalizeParsedSheet({
    fileName: file.name,
    format,
    detectedLayout,
    records: allRecords,
    strippedPiiSummary: allStripped,
    sanitizedRawTables: sanitizedTables,
    parseWarnings: warnings,
    oneShotNameLeaks,
  });
}

/**
 * NEIS/엑셀/한글에서 복사해 붙여넣은 TSV 또는 줄 단위 텍스트 파싱 (원문 공백 보존 + PII 즉시 폐기)
 */
export function parseSummaryPaste(
  rawText: string,
  defaultArea = '붙여넣기 검수',
): ParsedSummarySheet {
  if (!rawText || !rawText.trim()) {
    throw new Error('검수할 내용을 입력해주세요.');
  }

  if (rawText.includes('\t')) {
    const matrix = parseRawTsvText(rawText);
    const tempStudentNames = extractTemporaryStudentNameMap([matrix]);
    const { sanitizedTables, strippedSummary } = stripPiiColumnsImmediately([matrix]);
    const built = buildRecordsFromTable(sanitizedTables[0] || [], 0);
    const oneShotNameLeaks = detectPeerNameLeakOneShot(built.records, tempStudentNames);
    if (built.records.length > 0) {
      return finalizeParsedSheet({
        fileName: '직접 붙여넣기(표)',
        format: 'paste',
        detectedLayout: built.layout,
        records: built.records,
        strippedPiiSummary: strippedSummary,
        sanitizedRawTables: sanitizedTables,
        parseWarnings: [],
        oneShotNameLeaks,
      });
    }
  }

  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  const meta = classifyAreaMeta(defaultArea);
  const records: SummarySheetRecord[] = lines.map((line, idx) => {
    const mNo = line.match(/^\s*(\d{1,2})\s*(?:번|[.)])\s(.*)$/);
    const studentNo = mNo ? parseInt(mNo[1], 10) : idx + 1;
    const body = mNo ? mNo[2] : line;
    return {
      id: `paste_s${String(studentNo).padStart(2, '0')}_${idx}`,
      studentNo,
      section: meta.section,
      areaLabel: defaultArea,
      byteLimit: meta.byteLimit,
      originalText: body,
      currentText: body,
      aiAudited: false,
    };
  });

  return finalizeParsedSheet({
    fileName: '직접 붙여넣기(텍스트)',
    format: 'paste',
    detectedLayout: 'student-blocks',
    records,
    strippedPiiSummary: [],
    sanitizedRawTables: [],
    parseWarnings: [],
  });
}

/**
 * 수동 열 매핑 보정으로 이미 익명화된 테이블을 재파싱
 */
export function remapSummaryTables(
  current: ParsedSummarySheet,
  mapping: ManualColumnMapping,
): ParsedSummarySheet {
  const table = current.sanitizedRawTables[mapping.tableIndex];
  if (!table) {
    throw new Error('선택한 표를 찾을 수 없습니다.');
  }
  const built = buildRecordsFromTable(table, mapping.tableIndex, mapping);
  if (built.records.length === 0) {
    throw new Error(
      '지정한 열 매핑으로 추출된 항목이 없습니다. 헤더 행과 번호·내용 열을 다시 확인해주세요.',
    );
  }
  return finalizeParsedSheet({
    fileName: current.fileName,
    format: current.format,
    detectedLayout: 'manual',
    records: built.records,
    strippedPiiSummary: current.strippedPiiSummary,
    sanitizedRawTables: current.sanitizedRawTables,
    parseWarnings: current.parseWarnings,
  });
}
