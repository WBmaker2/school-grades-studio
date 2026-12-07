import type {
  AchievementTier,
  AuditDomainSection,
  AuditFileFormat,
  ManualColumnMapping,
  ParsedSummarySheet,
  PeerNameLeakFinding,
  SummaryDetectedLayout,
  SummarySheetRecord,
} from '../types/audit';
import { detectPeerNameLeakOneShot } from './summaryNameCrossCheck';
import { normalizeCell } from './text';

export type RawTableMatrix = string[][];

const PII_COLUMN_KEYWORDS = new Map<string, string>([
  ['성명', '성명 열'],
  ['이름', '성명 열'],
  ['학생명', '성명 열'],
  ['학생이름', '성명 열'],
  ['주민번호', '주민등록번호 열'],
  ['주민등록번호', '주민등록번호 열'],
  ['생년월일', '생년월일 열'],
  ['주소', '주소 열'],
  ['연락처', '연락처 열'],
  ['전화번호', '연락처 열'],
  ['휴대폰', '연락처 열'],
  ['이메일', '이메일 열'],
  ['학부모', '보호자 정보 열'],
  ['보호자', '보호자 정보 열'],
  ['보호자성명', '보호자 정보 열'],
  ['보호자연락처', '보호자 정보 열'],
]);

const STUDENT_NO_HEADERS = new Set(['번호', '번', '출석번호', '학번', 'no', 'no.', '순번']);
const STATUS_HEADERS = new Set(['학적', '학적상태', '학적변동', '재학상태', '구분', '비고']);
const AREA_COL_HEADERS = new Set(['교과', '과목', '영역', '항목', '교과목', '활동영역', '영역명', '구분']);
const CONTENT_COL_HEADERS = new Set([
  '내용',
  '세부능력및특기사항',
  '특기사항',
  '교과학습발달상황',
  '발달상황',
  '서술내용',
  '입력내용',
  '종합의견',
  '행동특성및종합의견',
  '활동내용',
]);

const NON_NARRATIVE_KEYWORDS = [
  '학년',
  '반',
  '성별',
  '출결',
  '수업일수',
  '결석',
  '지각',
  '조퇴',
  '결과',
  '성취도',
  '성취수준',
  '평가결과',
  '단계',
  '등급',
  '시수',
  '이수시간',
  '시간',
  '봉사시간',
  '희망분야',
  '진로희망',
  '특기',
  '흥미',
  '학적',
  '학적상태',
  '학적변동',
  '비고',
  '번호',
];

const SUBJECT_KEYWORDS = [
  '국어',
  '도덕',
  '사회',
  '수학',
  '과학',
  '실과',
  '체육',
  '음악',
  '미술',
  '영어',
  '바른생활',
  '슬기로운생활',
  '즐거운생활',
  '안전한생활',
  '통합',
  '학교자율시간',
  '교과학습발달상황',
  '세부능력및특기사항',
  '교과발달상황',
  '교과종합의견',
];

const CREATIVE_KEYWORDS = [
  '자율활동',
  '자율자치활동',
  '자율·자치활동',
  '자율',
  '동아리활동',
  '동아리',
  '봉사활동',
  '봉사',
  '진로활동',
  '진로',
  '창의적체험활동',
  '창체',
];

const BEHAVIOR_KEYWORDS = [
  '행동특성및종합의견',
  '행동특성',
  '종합의견',
  '행발',
  '1학기종합의견',
  '2학기종합의견',
];

const TRANSFER_REGEX = /(전출|면제|유예|자퇴|전학|결번)/;
const ACHIEVEMENT_COL_KEYWORDS = ['성취도', '성취수준', '평가결과', '단계', '등급'];

export function parseAchievementTier(raw: string): {
  level: string;
  tier: AchievementTier;
} | null {
  const clean = String(raw ?? '').trim();
  const norm = normalizeCell(clean).toUpperCase();
  if (!norm) return null;
  if (norm === '매우잘함' || norm === '상' || norm === 'A' || norm === '수') {
    return { level: clean, tier: 'high' };
  }
  if (norm === '잘함' || norm === '보통' || norm === '중' || norm === 'B' || norm === 'C' || norm === '우' || norm === '미') {
    return { level: clean, tier: 'mid' };
  }
  if (norm === '노력요함' || norm === '하' || norm === 'D' || norm === 'E' || norm === '양' || norm === '가') {
    return { level: clean, tier: 'low' };
  }
  return null;
}

function isAchievementHeader(header: string): boolean {
  const parts = header
    .split(/[-–/|>]/)
    .map((p) => normalizeCell(p))
    .filter(Boolean);
  const leaf = parts[parts.length - 1] || normalizeCell(header);
  return ACHIEVEMENT_COL_KEYWORDS.some((k) => leaf === k || leaf.endsWith(k));
}

function extractSubjectPrefix(header: string): string {
  const first = header.split(/[-–/|>\s]/)[0] || header;
  return normalizeCell(first);
}

/**
 * PDF 페이지 경계에서 문장이 끊겨 다음 페이지로 이어진 조각을 자동 병합
 */
export function mergePdfPageBoundaryFragments(
  pageLineGroups: string[][],
): { lines: string[]; mergedCount: number } {
  const merged: string[] = [];
  let mergedCount = 0;

  for (let p = 0; p < pageLineGroups.length; p++) {
    const lines = pageLineGroups[p];
    for (let i = 0; i < lines.length; i++) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (!curTrim) continue;

      if (i === 0 && p > 0 && merged.length > 0) {
        const prev = merged[merged.length - 1];
        const prevTrim = prev.trimEnd();
        const prevIncomplete =
          prevTrim.length >= 12 &&
          !/[.!?]$/.test(prevTrim) &&
          !prev.includes('\t');
        const curLooksLikeContinuation =
          !cur.includes('\t') &&
          !/^(?:번호\s*[:.]?\s*)?\d{1,2}\s*(?:번|\s+[가-힣]{2,4})/.test(curTrim) &&
          !SUBJECT_KEYWORDS.some((k) => normalizeCell(curTrim) === k) &&
          !CREATIVE_KEYWORDS.some((k) => normalizeCell(curTrim) === k) &&
          !BEHAVIOR_KEYWORDS.some((k) => normalizeCell(curTrim) === k);

        if (prevIncomplete && curLooksLikeContinuation) {
          const sep = prev.endsWith(' ') || cur.startsWith(' ') ? '' : ' ';
          merged[merged.length - 1] = `${prev}${sep}${cur}`;
          mergedCount++;
          continue;
        }
      }
      merged.push(cur);
    }
  }
  return { lines: merged, mergedCount };
}

/**
 * PII 폐기 직전 파서 지역 메모리에서만 학급 번호->성명 매핑을 임시 추출 (외부 노출 금지)
 */
function extractTemporaryStudentNameMap(tables: RawTableMatrix[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const table of tables) {
    let nameCol = -1;
    let noCol = -1;
    const scanRows = Math.min(5, table.length);
    for (let r = 0; r < scanRows; r++) {
      table[r].forEach((cell, cIdx) => {
        const norm = normalizeCell(cell).toLowerCase();
        if (nameCol === -1 && (norm === '성명' || norm === '이름' || norm === '학생명' || norm === '학생이름')) {
          nameCol = cIdx;
        }
        if (noCol === -1 && STUDENT_NO_HEADERS.has(norm)) {
          noCol = cIdx;
        }
      });
    }
    if (nameCol === -1) continue;
    const effectiveNoCol = noCol >= 0 ? noCol : 0;
    let lastNo = 0;
    for (let r = 1; r < table.length; r++) {
      const row = table[r] || [];
      const parsedNo = parseStudentNo(row[effectiveNoCol] || '');
      if (parsedNo !== null) lastNo = parsedNo;
      if (lastNo === 0) continue;
      const candidate = (row[nameCol] || '').trim();
      if (/^[가-힣]{2,4}$/.test(candidate) && !map.has(lastNo)) {
        map.set(lastNo, candidate);
      }
    }
  }
  return map;
}
const SCHOOL_NAME_REGEX = /[가-힣]{2,12}(?:초등학교|초교)/g;

export function classifyAreaMeta(areaLabel: string): {
  section: AuditDomainSection;
  byteLimit: number;
} {
  const norm = normalizeCell(areaLabel);
  if (norm.includes('진로')) {
    return { section: 'creative', byteLimit: 2100 };
  }
  if (BEHAVIOR_KEYWORDS.some((k) => norm.includes(k))) {
    return { section: 'behavior', byteLimit: 1500 };
  }
  if (CREATIVE_KEYWORDS.some((k) => norm.includes(k))) {
    return { section: 'creative', byteLimit: 1500 };
  }
  if (SUBJECT_KEYWORDS.some((k) => norm.includes(k))) {
    return { section: 'subject', byteLimit: 1500 };
  }
  return { section: 'unknown', byteLimit: 1500 };
}

function isPiiHeader(cell: string): string | null {
  const norm = normalizeCell(cell).toLowerCase();
  if (!norm) return null;
  for (const [key, label] of PII_COLUMN_KEYWORDS.entries()) {
    if (norm === key || norm.endsWith(key) || (key.length >= 3 && norm.includes(key))) {
      return label;
    }
  }
  return null;
}

function isNonNarrativeHeader(header: string): boolean {
  const norm = normalizeCell(header);
  if (!norm) return true;
  if (
    norm.includes('특기사항') ||
    norm.includes('발달상황') ||
    norm.includes('종합의견') ||
    norm.includes('행동특성') ||
    norm.includes('세부능력')
  ) {
    return false;
  }
  // 예: '국어 - 성취도', '자율활동 - 시간' 등은 비서술
  const parts = header
    .split(/[-–/|>]/)
    .map((p) => normalizeCell(p))
    .filter(Boolean);
  const leaf = parts[parts.length - 1] || norm;
  if (NON_NARRATIVE_KEYWORDS.some((k) => leaf === k || leaf.endsWith(k))) {
    // 단, '학교자율시간'은 교과임
    if (norm.includes('학교자율시간')) return false;
    return true;
  }
  return false;
}

function parseStudentNo(raw: string): number | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  // 예: '1', '01', '1번', '5학년 1반 3번' -> 마지막 번호 우선
  const mExplicit = trimmed.match(/(\d{1,2})\s*번$/);
  if (mExplicit) {
    const n = parseInt(mExplicit[1], 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  if (/^\d{1,2}$/.test(trimmed)) {
    const n = parseInt(trimmed, 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  // 5자리 학번(예: 50103 -> 03)
  if (/^[1-6]\d{4}$/.test(trimmed)) {
    const n = parseInt(trimmed.slice(-2), 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  return null;
}

/**
 * 공백을 100% 보존하는 Excel 셀 문자열화 (trim / 공백 축약 절대 금지)
 */
function stringifyExcelCellRaw(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((r) => String((r as { text?: unknown }).text ?? '')).join('');
    }
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      return String(obj.result);
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text;
    }
  }
  return String(val);
}

/**
 * 공백을 100% 보존하는 CSV 파서 (RFC 4180)
 */
export function parseRawCsvText(csvText: string): RawTableMatrix {
  const rows: RawTableMatrix = [];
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
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

/**
 * 공백을 100% 보존하는 TSV 파서
 */
export function parseRawTsvText(tsvText: string): RawTableMatrix {
  const rows: RawTableMatrix = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = tsvText.replace(/^\uFEFF/, '');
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
    } else if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === '\t') {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

async function extractRawTablesFromXlsx(file: File): Promise<{
  tables: RawTableMatrix[];
  warnings: string[];
}> {
  const excelMod = await import('exceljs');
  const WorkbookCtor =
    excelMod.Workbook ?? (excelMod.default as { Workbook?: typeof excelMod.Workbook })?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('엑셀 분석 모듈을 불러오지 못했습니다.');
  }
  const wb = new WorkbookCtor();
  await wb.xlsx.load(await file.arrayBuffer());

  const tables: RawTableMatrix[] = [];
  const warnings: string[] = [];

  wb.eachSheet((ws) => {
    const colCount = ws.actualColumnCount || ws.columnCount || 0;
    const rowCount = ws.actualRowCount || ws.rowCount || 0;
    if (colCount === 0 || rowCount === 0) return;

    const matrix: RawTableMatrix = [];
    let mergedSeen = false;

    for (let r = 1; r <= rowCount; r++) {
      const rowObj = ws.getRow(r);
      const cells: string[] = [];
      let hasAnyContent = false;
      for (let c = 1; c <= colCount; c++) {
        const cell = rowObj.getCell(c);
        let rawVal = '';
        if (cell.isMerged && cell.master && cell.master !== cell) {
          mergedSeen = true;
          // 상단 헤더(1~4행) 또는 첫 2열(번호/영역 병합)만 마스터 값을 상속해 중복 문장 오염 방지
          if (r <= 4 || c <= 2) {
            rawVal = stringifyExcelCellRaw(cell.master.value);
          } else {
            rawVal = '';
          }
        } else {
          rawVal = stringifyExcelCellRaw(cell.value);
        }
        if (rawVal.trim().length > 0) hasAnyContent = true;
        cells.push(rawVal);
      }
      if (hasAnyContent) matrix.push(cells);
    }
    if (matrix.length > 0) tables.push(matrix);
    if (mergedSeen) {
      warnings.push(`'${ws.name}' 시트의 병합 셀 구조를 자동 보정했습니다.`);
    }
  });

  return { tables, warnings };
}

function extractRawTextFromXmlCell(tc: Element, isDocx: boolean): string {
  const pTag = isDocx ? 'w:p' : 'hp:p';
  const tTag = isDocx ? 'w:t' : 'hp:t';
  const paragraphs = Array.from(tc.getElementsByTagName(pTag));
  if (paragraphs.length === 0) {
    return tc.textContent ?? '';
  }
  return paragraphs
    .map((p) => {
      const runs = Array.from(p.getElementsByTagName(tTag));
      if (runs.length === 0) return p.textContent ?? '';
      return runs.map((t) => t.textContent ?? '').join('');
    })
    .join('\n');
}

function findClosestByTagName(el: Element, tagName: string): Element | null {
  let cur: Element | null = el.parentElement;
  while (cur) {
    if (cur.tagName === tagName) return cur;
    cur = cur.parentElement;
  }
  return null;
}

async function extractRawTablesFromXmlDoc(
  file: File,
  isDocx: boolean,
): Promise<{ tables: RawTableMatrix[]; warnings: string[] }> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xmlFiles = Object.keys(zip.files).filter((path) =>
    isDocx ? path === 'word/document.xml' : /^Contents\/section\d+\.xml$/i.test(path),
  );

  const tables: RawTableMatrix[] = [];
  const parser = new DOMParser();

  for (const xmlPath of xmlFiles) {
    const xmlText = await zip.files[xmlPath].async('string');
    const doc = parser.parseFromString(xmlText, 'application/xml');
    const tblTag = isDocx ? 'w:tbl' : 'hp:tbl';
    const rowTag = isDocx ? 'w:tr' : 'hp:tr';
    const cellTag = isDocx ? 'w:tc' : 'hp:tc';

    Array.from(doc.getElementsByTagName(tblTag)).forEach((tbl) => {
      // 중첩 표 제외: 가장 바깥쪽 행/셀 위주로 수집
      const matrix: RawTableMatrix = [];
      Array.from(tbl.getElementsByTagName(rowTag)).forEach((tr) => {
        if (findClosestByTagName(tr, tblTag) !== tbl) return;
        const cells = Array.from(tr.children)
          .filter((el) => el.tagName === cellTag)
          .map((tc) => extractRawTextFromXmlCell(tc, isDocx));
        if (cells.some((c) => c.trim().length > 0)) {
          matrix.push(cells);
        }
      });
      if (matrix.length > 0) tables.push(matrix);
    });
  }

  return { tables, warnings: [] };
}

interface PdfTextToken {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const PDF_META_LINE_REGEX =
  /(출력일시|출력일자|페이지|page\s*\d+|^\d+\s*\/\s*\d+$|학교생활기록부|생활통지표|종합일람표|교과학습발달상황\s*일람표|^\d{4}학년도)/i;

/**
 * PDF 텍스트 토큰에서 2칸 공백을 보존하며 학생별/영역별 레코드 추출
 */
async function extractFromPdfFile(file: File): Promise<{
  tables: RawTableMatrix[];
  records: SummarySheetRecord[];
  strippedPii: string[];
  warnings: string[];
}> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrlMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  if (pdfjs.GlobalWorkerOptions && workerUrlMod?.default) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true });
  const pdf = await loadingTask.promise;

  const pageLineGroups: string[][] = [];
  let totalCharCount = 0;
  const strippedSet = new Set<string>();
  const warnings: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const tokens: PdfTextToken[] = [];

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const textItem = item as {
        str: string;
        transform: number[];
        width: number;
        height: number;
      };
      if (!textItem.str) continue;
      totalCharCount += textItem.str.trim().length;
      tokens.push({
        str: textItem.str,
        x: textItem.transform[4] ?? 0,
        y: textItem.transform[5] ?? 0,
        width: textItem.width ?? 0,
        height: Math.abs(textItem.height || textItem.transform[3] || 10),
      });
    }

    // y 내림차순(위->아래), 같은 줄(y 차이 <= 3.5) 내 x 오름차순
    tokens.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 3.5) return b.y - a.y;
      return a.x - b.x;
    });

    const lines: PdfTextToken[][] = [];
    for (const tok of tokens) {
      const lastLine = lines[lines.length - 1];
      if (!lastLine || Math.abs(lastLine[0].y - tok.y) > 3.5) {
        lines.push([tok]);
      } else {
        lastLine.push(tok);
      }
    }

    const thisPageCleaned: string[] = [];
    for (const lineTokens of lines) {
      lineTokens.sort((a, b) => a.x - b.x);
      let lineStr = '';
      for (let i = 0; i < lineTokens.length; i++) {
        const cur = lineTokens[i];
        if (i > 0) {
          const prev = lineTokens[i - 1];
          const gap = cur.x - (prev.x + prev.width);
          const avgChar = Math.max(4, cur.height * 0.52);
          if (gap > avgChar * 3.2) {
            lineStr += '\t';
          } else if (gap > avgChar * 1.45) {
            lineStr += '  ';
          } else if (gap > avgChar * 0.35 && !lineStr.endsWith(' ') && !cur.str.startsWith(' ')) {
            lineStr += ' ';
          }
        }
        lineStr += cur.str;
      }
      if (lineStr.trim().length > 0) {
        let cleaned = lineStr;
        if (SCHOOL_NAME_REGEX.test(cleaned)) {
          strippedSet.add('학교명 제거');
          cleaned = cleaned.replace(SCHOOL_NAME_REGEX, '');
        }
        if (PDF_META_LINE_REGEX.test(cleaned.trim()) && cleaned.trim().length < 48) {
          continue;
        }
        thisPageCleaned.push(cleaned);
      }
    }
    pageLineGroups.push(thisPageCleaned);
  }

  if (totalCharCount < 15) {
    throw new Error(
      '이미지(스캔) PDF이거나 추출 가능한 텍스트가 없습니다. NEIS에서 엑셀(.xlsx) 또는 텍스트 PDF로 저장한 뒤 업로드해주세요.',
    );
  }

  // 페이지 경계에서 문장이 끊긴 조각 자동 병합
  const { lines: cleanedLines, mergedCount } = mergePdfPageBoundaryFragments(pageLineGroups);
  if (mergedCount > 0) {
    warnings.push(`PDF 페이지 경계에서 이어진 문장 ${mergedCount}건을 자동으로 병합했습니다.`);
  }

  // 탭으로 나뉜 표 형태가 다수라면 테이블 매트릭스로도 구성
  const tsvRows = cleanedLines.map((l) => l.split('\t'));
  const tabbedRowCount = tsvRows.filter((r) => r.length >= 3).length;
  if (tabbedRowCount >= 3) {
    return {
      tables: [tsvRows],
      records: [],
      strippedPii: [...strippedSet],
      warnings,
    };
  }

  // 학생별 블록 리포트 파싱 (예: '1번 홍길동' / '번호: 1 성명: 김철수' + 영역 키워드)
  const records: SummarySheetRecord[] = [];
  let currentStudentNo = 0;
  let currentArea = '종합의견';
  let buffer: string[] = [];

  const knownAreas = [...BEHAVIOR_KEYWORDS, ...CREATIVE_KEYWORDS, ...SUBJECT_KEYWORDS].sort(
    (a, b) => b.length - a.length,
  );

  const flush = () => {
    const joined = buffer.join(' ');
    if (currentStudentNo > 0 && joined.trim().length > 0) {
      const meta = classifyAreaMeta(currentArea);
      records.push({
        id: `s${String(currentStudentNo).padStart(2, '0')}_${currentArea}_${records.length}`,
        studentNo: currentStudentNo,
        section: meta.section,
        areaLabel: currentArea,
        byteLimit: meta.byteLimit,
        originalText: joined,
        currentText: joined,
        aiAudited: false,
      });
    }
    buffer = [];
  };

  for (const rawLine of cleanedLines) {
    const trimmed = rawLine.trim();
    // 학생 헤더 감지: '1번 김철수', '번호 1 성명 김철수', '1\t김철수'
    const studentHeaderMatch = trimmed.match(
      /^(?:번호\s*[:.]?\s*)?(\d{1,2})\s*(?:번)?(?:\s+(?:성명\s*[:.]?\s*)?([가-힣]{2,4}))?(?:\s*[-:|]\s*(.*))?$/,
    );
    if (
      studentHeaderMatch &&
      parseInt(studentHeaderMatch[1], 10) >= 1 &&
      parseInt(studentHeaderMatch[1], 10) <= 60 &&
      (studentHeaderMatch[2] || /번/.test(trimmed) || trimmed.length <= 14)
    ) {
      flush();
      currentStudentNo = parseInt(studentHeaderMatch[1], 10);
      if (studentHeaderMatch[2]) {
        strippedSet.add('성명 즉시 폐기');
      }
      if (studentHeaderMatch[3]?.trim()) {
        buffer.push(studentHeaderMatch[3]);
      }
      continue;
    }

    // 영역 헤더 감지: '[국어] ...' 또는 '국어: ...' 또는 '행동특성 및 종합의견'
    const normLine = normalizeCell(trimmed);
    const matchedArea = knownAreas.find(
      (k) =>
        normLine === k ||
        normLine.startsWith(`[${k}]`) ||
        normLine.startsWith(`${k}:`) ||
        normLine.startsWith(`${k}·`),
    );
    if (matchedArea) {
      flush();
      currentArea = matchedArea;
      const afterColon = rawLine.replace(/^[\s\[\]]*[가-힣·\s]{2,14}[\]\s:]+/, '');
      if (afterColon.trim().length > 0 && normalizeCell(afterColon) !== normLine) {
        buffer.push(afterColon);
      }
      continue;
    }

    if (currentStudentNo > 0) {
      buffer.push(rawLine);
    }
  }
  flush();

  if (records.length === 0 && cleanedLines.length > 0) {
    warnings.push(
      'PDF 표 구조를 자동 분리하지 못해 전체 텍스트를 1개 영역으로 불러왔습니다. 엑셀(.xlsx)로 저장해 업로드하면 학생·과목별 자동 분리가 더욱 정확합니다.',
    );
    const text = cleanedLines.join('\n');
    records.push({
      id: 's01_PDF본문_0',
      studentNo: 1,
      section: 'unknown',
      areaLabel: 'PDF 추출 본문',
      byteLimit: 1500,
      originalText: text,
      currentText: text,
      aiAudited: false,
    });
  }

  return {
    tables: [],
    records,
    strippedPii: [...strippedSet],
    warnings,
  };
}

/**
 * 로드 즉시 PII 열(성명·주민번호·연락처·주소·보호자 등)을 완전 삭제하고 학교명 제거
 */
export function stripPiiColumnsImmediately(tables: RawTableMatrix[]): {
  sanitizedTables: RawTableMatrix[];
  strippedSummary: string[];
} {
  const strippedSet = new Set<string>();

  const sanitizedTables = tables.map((table) => {
    const piiCols = new Set<number>();
    const scanRows = Math.min(5, table.length);
    for (let r = 0; r < scanRows; r++) {
      table[r].forEach((cell, cIdx) => {
        const hit = isPiiHeader(cell);
        if (hit) {
          piiCols.add(cIdx);
          strippedSet.add(`${hit} 완전 폐기`);
        }
      });
    }

    return table.map((row, rIdx) =>
      row
        .filter((_, cIdx) => !piiCols.has(cIdx))
        .map((cell) => {
          // 상단 메타 행(0~2행)의 학교명만 제거 (본문 내 학교명은 로컬 PII 검사에서 교사에게 경고해야 함!)
          if (rIdx <= 2 && SCHOOL_NAME_REGEX.test(cell)) {
            strippedSet.add('표지 학교명 제거');
            return cell.replace(SCHOOL_NAME_REGEX, '');
          }
          return cell;
        }),
    );
  });

  return {
    sanitizedTables,
    strippedSummary: [...strippedSet],
  };
}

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

  // 직전 행이 대분류 병합 헤더(인적사항/국어/창의적 체험활동상황 등)인 경우 상위 행으로 결합
  if (isGroupHeaderRow(prevRow)) {
    const colCount = Math.max(prevRow!.length, baseRow.length);
    const headers: string[] = [];
    for (let c = 0; c < colCount; c++) {
      const top = (prevRow![c] || '').trim();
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

  // 다음 행이 하위 헤더인지 판별 (학생 번호가 없고 성취도/세부능력/자율활동 등 키워드 포함)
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

function buildRecordsFromTable(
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

  // 1) Long-table 판별: (번호 | 영역/교과 | 내용/세부능력)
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
    manual?.layout === 'long-table' ||
    (!manual && detectedAreaCol >= 0 && detectedContentCol >= 0);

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
      const isTransfer =
        statusCol >= 0 && TRANSFER_REGEX.test(String(row[statusCol] || ''));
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

  // 2) Wide-matrix: 행=학생, 열=각 과목/영역 (+ 동일 과목 성취도 열 페어링)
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
        // 해당 열의 데이터 중 서술형 텍스트(또는 공란 포함 가능)가 있는지 확인
        const sampleValues = table
          .slice(dataStartRow, dataStartRow + 10)
          .map((row) => (row[idx] || '').trim())
          .filter(Boolean);
        // 숫자/1~2글자 등급('상','중','하','A','B','남','여')만 있으면 비서술 열로 제외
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
    const isTransfer =
      statusCol >= 0 && TRANSFER_REGEX.test(String(row[statusCol] || ''));

    if (parsedNo === null && !rowHasText && !isTransfer) continue;
    // 합계/평균/통계 요약 행 제외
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

function finalizeParsedSheet(params: {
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

function decodeXlsTextBuffer(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const head = utf8.slice(0, 1024).toLowerCase();
  const hasEucKrMeta = /charset\s*=\s*(?:euc-kr|ks_c_5601|cp949|ms949)/i.test(head);
  const replacementCount = (utf8.match(/\uFFFD/g) || []).length;
  if (hasEucKrMeta || replacementCount >= 3) {
    try {
      return new TextDecoder('euc-kr').decode(bytes);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

function extractRawTextFromHtmlCell(cell: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      parts.push(node.textContent ?? '');
    } else if (node.nodeType === 1) {
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === 'br') {
        parts.push('\n');
        return;
      }
      if (tag === 'p' || tag === 'div') {
        if (parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
          parts.push('\n');
        }
      }
      el.childNodes.forEach(walk);
    }
  };
  cell.childNodes.forEach(walk);
  // HTML 줄바꿈 들여쓰기는 제거하되, 셀 내부의 실제 2칸 이상 공백은 보존
  return parts
    .join('')
    .replace(/\r\n/g, '\n')
    .replace(/^\n+|\n+$/g, '');
}

function parseHtmlTablesFromXls(htmlText: string): {
  tables: RawTableMatrix[];
  warnings: string[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'text/html');
  const tables: RawTableMatrix[] = [];
  const warnings: string[] = [];
  let mergedSeen = false;

  Array.from(doc.getElementsByTagName('table')).forEach((tbl) => {
    // 중첩 표 제외
    if (tbl.parentElement?.closest('table')) return;
    const rows = Array.from(tbl.querySelectorAll('tr')).filter((tr) => tr.closest('table') === tbl);
    if (rows.length === 0) return;

    const grid: string[][] = [];
    const occupied = new Map<string, string>();

    rows.forEach((tr, rIdx) => {
      const cells = Array.from(tr.children).filter(
        (el) => el.tagName === 'TD' || el.tagName === 'TH',
      );
      const rowOut: string[] = [];
      let cIdx = 0;

      const fillOccupied = () => {
        while (occupied.has(`${rIdx}:${cIdx}`)) {
          rowOut[cIdx] = occupied.get(`${rIdx}:${cIdx}`) ?? '';
          cIdx++;
        }
      };

      fillOccupied();
      for (const td of cells) {
        fillOccupied();
        const rawText = extractRawTextFromHtmlCell(td);
        const colspan = Math.max(1, parseInt(td.getAttribute('colspan') || '1', 10) || 1);
        const rowspan = Math.max(1, parseInt(td.getAttribute('rowspan') || '1', 10) || 1);
        if (colspan > 1 || rowspan > 1) mergedSeen = true;

        for (let dr = 0; dr < rowspan; dr++) {
          for (let dc = 0; dc < colspan; dc++) {
            const targetR = rIdx + dr;
            const targetC = cIdx + dc;
            // 헤더(0~3행) 또는 번호/영역 열(0~1열)은 병합 마스터 값을 상속, 본문 셀은 중복 방지
            const inheritedVal =
              (dr === 0 && dc === 0) || targetR <= 3 || targetC <= 1 ? rawText : '';
            if (dr === 0) {
              rowOut[targetC] = inheritedVal;
            } else {
              occupied.set(`${targetR}:${targetC}`, inheritedVal);
            }
          }
        }
        cIdx += colspan;
      }
      fillOccupied();

      if (rowOut.some((c) => (c || '').trim().length > 0)) {
        grid.push(rowOut.map((c) => c ?? ''));
      }
    });

    if (grid.length >= 2) {
      tables.push(grid);
    }
  });

  if (mergedSeen) {
    warnings.push('NEIS HTML 엑셀(.xls)의 병합 셀 구조를 자동 보정했습니다.');
  }
  return { tables, warnings };
}

function parseSpreadsheetMlFromXls(xmlText: string): {
  tables: RawTableMatrix[];
  warnings: string[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const tables: RawTableMatrix[] = [];
  const warnings: string[] = [];
  let mergedSeen = false;

  const worksheets = Array.from(doc.getElementsByTagName('Worksheet'));
  const targetNodes = worksheets.length > 0 ? worksheets : [doc.documentElement];

  for (const ws of targetNodes) {
    const rows = Array.from(ws.getElementsByTagName('Row'));
    const grid: string[][] = [];
    const occupied = new Map<string, string>();

    rows.forEach((rowEl, rIdx) => {
      const rowOut: string[] = [];
      let cIdx = 0;
      const cells = Array.from(rowEl.getElementsByTagName('Cell'));

      for (const cellEl of cells) {
        const explicitIndex =
          cellEl.getAttribute('ss:Index') || cellEl.getAttribute('Index');
        if (explicitIndex) {
          const targetIdx = Math.max(0, parseInt(explicitIndex, 10) - 1);
          while (cIdx < targetIdx) {
            rowOut[cIdx] = occupied.get(`${rIdx}:${cIdx}`) ?? '';
            cIdx++;
          }
        }
        while (occupied.has(`${rIdx}:${cIdx}`)) {
          rowOut[cIdx] = occupied.get(`${rIdx}:${cIdx}`) ?? '';
          cIdx++;
        }

        const dataEl = cellEl.getElementsByTagName('Data')[0];
        const rawText = (dataEl?.textContent ?? cellEl.textContent ?? '').replace(/\r\n/g, '\n');
        const mergeAcross = Math.max(
          0,
          parseInt(cellEl.getAttribute('ss:MergeAcross') || cellEl.getAttribute('MergeAcross') || '0', 10) || 0,
        );
        const mergeDown = Math.max(
          0,
          parseInt(cellEl.getAttribute('ss:MergeDown') || cellEl.getAttribute('MergeDown') || '0', 10) || 0,
        );
        if (mergeAcross > 0 || mergeDown > 0) mergedSeen = true;

        for (let dr = 0; dr <= mergeDown; dr++) {
          for (let dc = 0; dc <= mergeAcross; dc++) {
            const targetR = rIdx + dr;
            const targetC = cIdx + dc;
            const val = (dr === 0 && dc === 0) || targetR <= 3 || targetC <= 1 ? rawText : '';
            if (dr === 0) {
              rowOut[targetC] = val;
            } else {
              occupied.set(`${targetR}:${targetC}`, val);
            }
          }
        }
        cIdx += mergeAcross + 1;
      }

      if (rowOut.some((c) => (c || '').trim().length > 0)) {
        grid.push(rowOut.map((c) => c ?? ''));
      }
    });

    if (grid.length >= 2) tables.push(grid);
  }

  if (mergedSeen) {
    warnings.push('NEIS XML 엑셀(.xls)의 병합 셀 구조를 자동 보정했습니다.');
  }
  return { tables, warnings };
}

/**
 * NEIS .xls 파일 스니핑: HTML Table / Excel 2003 XML은 브라우저에서 직접 파싱하고,
 * 순수 OLE2 BIFF8 바이너리만 .xlsx 변환 안내
 */
async function extractRawTablesFromXls(file: File): Promise<{
  tables: RawTableMatrix[];
  warnings: string[];
}> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isOle2Binary =
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;

  if (isOle2Binary) {
    throw new Error(
      '구형 바이너리 엑셀(.xls BIFF) 형식은 브라우저에서 직접 읽을 수 없습니다. Excel에서 [다른 이름으로 저장 → Excel 통합 문서(.xlsx)]로 저장한 뒤 업로드해주세요.',
    );
  }

  const decoded = decodeXlsTextBuffer(bytes);
  const head = decoded.slice(0, 2048).toLowerCase();

  if (head.includes('<workbook') || head.includes('schemas-microsoft-com:office:spreadsheet')) {
    const res = parseSpreadsheetMlFromXls(decoded);
    if (res.tables.length > 0) return res;
  }

  if (head.includes('<table') || head.includes('<html') || head.includes('<!doctype') || head.includes('<tr')) {
    const res = parseHtmlTablesFromXls(decoded);
    if (res.tables.length > 0) return res;
  }

  // 탭 구분 텍스트가 .xls 확장자로 저장된 경우 폴백
  if (decoded.includes('\t')) {
    const tsv = parseRawTsvText(decoded);
    if (tsv.length >= 2) {
      return {
        tables: [tsv],
        warnings: ['탭 구분 형식의 .xls 파일을 자동으로 해석했습니다.'],
      };
    }
  }

  throw new Error(
    '이 .xls 파일의 표 구조를 해석하지 못했습니다. Excel에서 .xlsx 형식으로 다시 저장한 뒤 업로드해주세요.',
  );
}

/**
 * 업로드된 NEIS 종합일람표 파일(.xlsx, .xls(HTML/XML), .pdf, .hwpx, .docx, .csv)을 원문 공백 보존 + PII 즉시 폐기 방식으로 파싱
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

  // 1회성 로컬 타 학생 이름 혼입 대조용 임시 맵 추출 (대조 직후 finally에서 즉시 파기)
  const tempStudentNames = extractTemporaryStudentNameMap(rawTables);

  // 모든 테이블에서 PII 열(성명/주민번호/연락처 등) 로드 즉시 완전 폐기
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

  // 1회성 로컬 대조 후 성명 원문 즉시 파기 (마스킹 결과만 유지)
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
export function parseSummaryPaste(rawText: string, defaultArea = '붙여넣기 검수'): ParsedSummarySheet {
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

  // 탭이 없는 자유 텍스트: 줄 단위 또는 번호(1. / 1번) 단위로 분리 (원문 공백 보존)
  const lines = rawText.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim().length > 0);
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
    throw new Error('지정한 열 매핑으로 추출된 항목이 없습니다. 헤더 행과 번호·내용 열을 다시 확인해주세요.');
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

/**
 * API 키 없이 즉시 체험 가능한 초등 5학년 NEIS 종합일람표 샘플 데이터
 * (2칸 띄어쓰기, 마침표 앞 공백, 금지어, 과목 오붙여넣기, 종결어미 혼용, 오탈자, 중복, 공란, 전출생 등 포함)
 */
export function buildDemoSummarySheet(): ParsedSummarySheet {
  const records: SummarySheetRecord[] = [
    {
      id: 'demo_s01_국어',
      studentNo: 1,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText:
        '글의 중심 내용을  정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함 .토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      currentText:
        '글의 중심 내용을  정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함 .토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      aiAudited: false,
    },
    {
      id: 'demo_s01_수학',
      studentNo: 1,
      section: 'subject',
      areaLabel: '수학',
      byteLimit: 1500,
      originalText:
        '리코더로 제재곡의 가락을 정확하게 연주하고 수채화 물감의 농담을 살려 풍경을 아름답게 표현함.',
      currentText:
        '리코더로 제재곡의 가락을 정확하게 연주하고 수채화 물감의 농담을 살려 풍경을 아름답게 표현함.',
      aiAudited: false,
    },
    {
      id: 'demo_s01_행발',
      studentNo: 1,
      section: 'behavior',
      areaLabel: '행동특성 및 종합의견',
      byteLimit: 1500,
      originalText:
        '1학기 학급자치회 회장(2024.03.01.~2024.08.31.)으로서 학급 회의에서 역활을 충실히 수행하며 친구들을 잘 이끌어 줍니다. 유튜브 영상을 참고해 발표 자료를 정성껏 준비함',
      currentText:
        '1학기 학급자치회 회장(2024.03.01.~2024.08.31.)으로서 학급 회의에서 역활을 충실히 수행하며 친구들을 잘 이끌어 줍니다. 유튜브 영상을 참고해 발표 자료를 정성껏 준비함',
      aiAudited: false,
    },
    {
      id: 'demo_s02_국어',
      studentNo: 2,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText:
        ' 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함. 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함.',
      currentText:
        ' 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함. 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함.',
      aiAudited: false,
    },
    {
      id: 'demo_s02_수학',
      studentNo: 2,
      section: 'subject',
      areaLabel: '수학',
      byteLimit: 1500,
      originalText:
        '분수의 덧셈과 뺄셈 원리를 구체물을 활용해 스스로 이해하고,다양한 풀이 방법을 친구들에게 차분하게 설명함.',
      currentText:
        '분수의 덧셈과 뺄셈 원리를 구체물을 활용해 스스로 이해하고,다양한 풀이 방법을 친구들에게 차분하게 설명함.',
      aiAudited: false,
    },
    {
      id: 'demo_s02_행발',
      studentNo: 2,
      section: 'behavior',
      areaLabel: '행동특성 및 종합의견',
      byteLimit: 1500,
      originalText:
        '평소 김민준 학생과 함께 모둠 활동을 성실하게 수행하며 어학원에서 배운 영어 실력을 바탕으로 적극적인 태도를 보임.',
      currentText:
        '평소 김민준 학생과 함께 모둠 활동을 성실하게 수행하며 어학원에서 배운 영어 실력을 바탕으로 적극적인 태도를 보임.',
      aiAudited: false,
    },
    {
      id: 'demo_s03_국어',
      studentNo: 3,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText:
        '글의 중심 내용을 정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함. 토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      currentText:
        '글의 중심 내용을 정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함. 토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      aiAudited: false,
    },
    {
      id: 'demo_s03_수학',
      studentNo: 3,
      section: 'subject',
      areaLabel: '수학',
      byteLimit: 1500,
      originalText: '',
      currentText: '',
      aiAudited: false,
    },
    {
      id: 'demo_s03_행발',
      studentNo: 3,
      section: 'behavior',
      areaLabel: '행동특성 및 종합의견',
      byteLimit: 1500,
      originalText:
        '차분하고 성실한 태도로 수업에 참여하며 4학년 학습 과제도 빠짐없이 정리하는 습관이 잘 형성되어 있음. 친구의 어려움을 먼저 살피고 돕는 따뜻한 마음을 지님.',
      currentText:
        '차분하고 성실한 태도로 수업에 참여하며 4학년 학습 과제도 빠짐없이 정리하는 습관이 잘 형성되어 있음. 친구의 어려움을 먼저 살피고 돕는 따뜻한 마음을 지님.',
      aiAudited: false,
    },
    {
      id: 'demo_s04_국어',
      studentNo: 4,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText: '',
      currentText: '',
      aiAudited: false,
      isTransfer: true,
    },
  ];

  return finalizeParsedSheet({
    fileName: '샘플_5학년_NEIS_종합일람표.xlsx',
    format: 'xlsx',
    detectedLayout: 'wide-matrix',
    records,
    strippedPiiSummary: ['성명 열 완전 폐기', '주민등록번호 열 완전 폐기', '표지 학교명 제거'],
    sanitizedRawTables: [],
    parseWarnings: [],
  });
}
