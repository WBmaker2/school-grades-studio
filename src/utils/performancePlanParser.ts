import { parseRawCsvText } from './summaryParser/textFormats';
import { normalizeCell } from './text';

export const MAX_PLAN_CONTEXT_CHARS = 6000;

export interface PlanLine {
  kind: 'text' | 'row';
  text: string;
  cells?: string[];
}

export interface ParsedPerformancePlanDocument {
  fileName: string;
  lines: PlanLine[];
  detectedSubjects: string[];
  strippedPersonalInfo: string[];
}

export interface SubjectPlanExtractResult {
  subject: string;
  extractedText: string;
  matchedLineCount: number;
  totalLineCount: number;
  method: 'table' | 'section' | 'code' | 'none';
  truncated: boolean;
}

interface SubjectSpec {
  name: string;
  aliases: string[];
  codeChars: string[];
}

const SUBJECT_SPECS: readonly SubjectSpec[] = [
  { name: '국어', aliases: ['국어', '국어과'], codeChars: ['국'] },
  { name: '도덕', aliases: ['도덕', '도덕과'], codeChars: ['도'] },
  { name: '사회', aliases: ['사회', '사회과'], codeChars: ['사'] },
  { name: '수학', aliases: ['수학', '수학과'], codeChars: ['수'] },
  { name: '과학', aliases: ['과학', '과학과'], codeChars: ['과'] },
  { name: '실과', aliases: ['실과', '실과과'], codeChars: ['실'] },
  { name: '체육', aliases: ['체육', '체육과'], codeChars: ['체'] },
  { name: '음악', aliases: ['음악', '음악과'], codeChars: ['음'] },
  { name: '미술', aliases: ['미술', '미술과'], codeChars: ['미'] },
  { name: '영어', aliases: ['영어', '영어과'], codeChars: ['영'] },
  { name: '바른생활', aliases: ['바른생활', '바생'], codeChars: ['바'] },
  { name: '슬기로운생활', aliases: ['슬기로운생활', '슬생'], codeChars: ['슬'] },
  { name: '즐거운생활', aliases: ['즐거운생활', '즐생'], codeChars: ['즐'] },
  { name: '통합교과', aliases: ['통합교과', '바슬즐'], codeChars: ['바', '슬', '즐'] },
];

const CODE_CHAR_TO_SUBJECT = new Map<string, string>(
  SUBJECT_SPECS.filter((s) => s.codeChars.length === 1).map((s) => [s.codeChars[0], s.name]),
);

const STANDARD_CODE_GLOBAL = /[246]([국도사수과실체음미영바슬즐])\d{2}-\d{2}/g;
const HEADING_PREFIX_PATTERN =
  /^(?:(?:[0-9]+(?:\s*[.)]|\s+)|[IVXivx]+\s*[.)]|[가-하]\s*[.)]|[①-⑮]|[■□◆◇●○▶◀▸※*\-·])\s*)?[([<【]?\s*/;
const GRADE_YEAR_PREFIX_PATTERN =
  /^(?:20\d{2}\s*학년도\s*)?(?:\d\s*학년\s*)?(?:\d\s*학기\s*)?/;

const PII_REGEXES: Array<{ label: string; regex: RegExp }> = [
  { label: '주민등록번호', regex: /\b\d{6}-?[1-4]\d{6}\b/g },
  { label: '연락처', regex: /01[016789]-?\d{3,4}-?\d{4}/g },
  { label: '학교명', regex: /[가-힣]{2,12}초등학교/g },
];

function sanitizeText(raw: string, stripped: Set<string>): string {
  let out = raw;
  for (const rule of PII_REGEXES) {
    if (rule.regex.test(out)) {
      stripped.add(rule.label);
      out = out.replace(rule.regex, '');
    }
    rule.regex.lastIndex = 0;
  }
  return out.replace(/[ \t]+/g, ' ').trim();
}

function matchCanonicalSubjectCell(cell: string): string | null {
  const norm = normalizeCell(cell).replace(/[()[\]<>【】·.,:]/g, '');
  if (!norm || norm.length > 8) return null;
  for (const spec of SUBJECT_SPECS) {
    if (spec.aliases.some((a) => norm === normalizeCell(a))) {
      return spec.name;
    }
  }
  return null;
}

function matchSubjectHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 60) return null;
  const body = trimmed.replace(HEADING_PREFIX_PATTERN, '').replace(GRADE_YEAR_PREFIX_PATTERN, '').trim();
  for (const spec of SUBJECT_SPECS) {
    for (const alias of spec.aliases) {
      const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`^${esc}(?:\\s|$|[\\])>】:\\-–—·/]|평가|계획|수행|교과|단원|교수)`);
      if (re.test(body)) {
        return spec.name;
      }
    }
  }
  return null;
}

function getSubjectsFromCodes(text: string): string[] {
  const found = new Set<string>();
  const matches = text.matchAll(STANDARD_CODE_GLOBAL);
  for (const m of matches) {
    const subj = CODE_CHAR_TO_SUBJECT.get(m[1]);
    if (subj) found.add(subj);
  }
  return [...found];
}

function isSubjectHeaderRow(cells: string[]): boolean {
  const joined = cells.map(normalizeCell).join('|');
  return /(교과|과목)/.test(joined) && /(영역|단원|평가|성취기준|과제|내용)/.test(joined);
}

function findSubjectColInHeader(cells: string[]): number {
  return cells.findIndex((c) => {
    const n = normalizeCell(c);
    return n === '교과' || n === '과목' || n === '교과명' || n === '과목명' || n.startsWith('교과(');
  });
}

function subjectsMatch(candidate: string, target: string): boolean {
  if (candidate === target) return true;
  if (
    target === '통합교과' &&
    (candidate === '바른생활' || candidate === '슬기로운생활' || candidate === '즐거운생활')
  ) {
    return true;
  }
  return false;
}

function formatPlanLine(line: PlanLine): string {
  if (line.kind === 'row' && line.cells?.length) {
    // 뒤쪽 빈 열만 제거하고 앞/중간 병합 빈칸은 유지해 헤더 열 인덱스가 밀리지 않도록 보존
    let lastNonEmpty = line.cells.length - 1;
    while (lastNonEmpty >= 0 && !line.cells[lastNonEmpty]?.trim()) {
      lastNonEmpty -= 1;
    }
    if (lastNonEmpty < 0) return '';
    return line.cells
      .slice(0, lastNonEmpty + 1)
      .map((c) => c.trim())
      .join(' | ');
  }
  return line.text;
}

function truncatePlanText(raw: string): { text: string; truncated: boolean } {
  if (raw.length <= MAX_PLAN_CONTEXT_CHARS) {
    return { text: raw, truncated: false };
  }
  return {
    text: `${raw.slice(0, MAX_PLAN_CONTEXT_CHARS).trimEnd()}\n…(이후 내용 생략)`,
    truncated: true,
  };
}

export function detectSubjectsInPlanLines(lines: PlanLine[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    if (line.kind === 'row' && line.cells) {
      for (const cell of line.cells.slice(0, 2)) {
        const subj = matchCanonicalSubjectCell(cell);
        if (subj) found.add(subj);
      }
      for (const s of getSubjectsFromCodes(line.cells.join(' '))) {
        found.add(s);
      }
    } else {
      const h = matchSubjectHeading(line.text);
      if (h) found.add(h);
      for (const s of getSubjectsFromCodes(line.text)) {
        found.add(s);
      }
    }
  }
  const order = SUBJECT_SPECS.map((s) => s.name);
  return [...found].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/**
 * 전체 수행평가 계획 줄 배열에서 지정한 과목(targetSubject) 관련 내용만 발췌합니다.
 * 우선순위: ① 표 교과 열 매칭 → ② 과목 제목 섹션 매칭 → ③ 성취기준 코드 매칭
 */
export function extractSubjectPlanSection(
  lines: PlanLine[],
  targetSubject: string,
): SubjectPlanExtractResult {
  const target = targetSubject.trim() || '국어';
  const totalLineCount = lines.length;

  // 1) 표(행) 기반 과목 열 필터링 (병합 셀 빈칸 carry-forward + 열 헤더 보존)
  const tableMatched: PlanLine[] = [];
  let currentSubjCol = 0;
  let currentRowSubj: string | null = null;
  let sawTableSubjColumn = false;
  let lastHeaderLine: PlanLine | null = null;
  let headerIncluded = false;
  let matchedDataRows = 0;

  for (const line of lines) {
    if (line.kind !== 'row' || !line.cells?.length) {
      currentRowSubj = null;
      continue;
    }
    const headerCol = findSubjectColInHeader(line.cells);
    if (headerCol !== -1) {
      currentSubjCol = headerCol;
      sawTableSubjColumn = true;
      currentRowSubj = null;
      lastHeaderLine = line;
      headerIncluded = false;
      continue;
    }
    const directCell = line.cells[currentSubjCol] ?? '';
    const directSubj = matchCanonicalSubjectCell(directCell);
    const altSubj =
      !directSubj && currentSubjCol === 0 && line.cells[1]
        ? matchCanonicalSubjectCell(line.cells[1])
        : null;

    if (directSubj) {
      currentRowSubj = directSubj;
      sawTableSubjColumn = true;
    } else if (altSubj) {
      currentRowSubj = altSubj;
      sawTableSubjColumn = true;
    } else if (directCell.trim() && sawTableSubjColumn && !isSubjectHeaderRow(line.cells)) {
      // 교과 열에 알 수 없는 새 텍스트가 들어오면 이전 과목 상속을 유지할지 보수적으로 판단
      const hasCodeForTarget = getSubjectsFromCodes(line.cells.join(' ')).some((s) =>
        subjectsMatch(s, target),
      );
      if (!hasCodeForTarget && directCell.trim().length <= 6) {
        currentRowSubj = null;
      }
    }

    if (currentRowSubj && subjectsMatch(currentRowSubj, target)) {
      if (!headerIncluded && lastHeaderLine) {
        tableMatched.push(lastHeaderLine);
        headerIncluded = true;
      }
      tableMatched.push(line);
      matchedDataRows += 1;
    }
  }

  // 2) 문서 제목/섹션 기반 발췌 (예: "[수학]", "2. 수학과 평가계획", "2026학년도 3학년 영어과 교수학습 및 평가 계획")
  const sectionMatched: PlanLine[] = [];
  let activeSectionSubj: string | null = null;
  for (const line of lines) {
    const headingSubj =
      line.kind === 'text'
        ? matchSubjectHeading(line.text)
        : line.cells?.length === 1
          ? matchSubjectHeading(line.cells[0])
          : null;
    if (headingSubj) {
      activeSectionSubj = headingSubj;
      if (subjectsMatch(headingSubj, target)) {
        sectionMatched.push(line);
      }
      continue;
    }
    if (activeSectionSubj && subjectsMatch(activeSectionSubj, target)) {
      sectionMatched.push(line);
    }
  }

  // 요약 표(교과 열)와 과목별 세부 섹션(단원명·교수학습 내용 표)이 문서에 함께 있는 경우 모두 보존
  if (matchedDataRows > 0 && sectionMatched.length > 0) {
    const seenLines = new Set<string>();
    const combined: string[] = [];
    for (const ln of [...tableMatched, ...sectionMatched]) {
      const formatted = formatPlanLine(ln);
      if (!formatted || seenLines.has(formatted)) continue;
      seenLines.add(formatted);
      combined.push(formatted);
    }
    const { text, truncated } = truncatePlanText(combined.join('\n'));
    return {
      subject: target,
      extractedText: text,
      matchedLineCount: Math.max(matchedDataRows, combined.length),
      totalLineCount,
      method: 'table',
      truncated,
    };
  }

  if (matchedDataRows > 0) {
    const joined = tableMatched.map(formatPlanLine).filter(Boolean).join('\n');
    const { text, truncated } = truncatePlanText(joined);
    return {
      subject: target,
      extractedText: text,
      matchedLineCount: matchedDataRows,
      totalLineCount,
      method: 'table',
      truncated,
    };
  }

  if (sectionMatched.length > 0) {
    const joined = sectionMatched.map(formatPlanLine).filter(Boolean).join('\n');
    const { text, truncated } = truncatePlanText(joined);
    return {
      subject: target,
      extractedText: text,
      matchedLineCount: sectionMatched.length,
      totalLineCount,
      method: 'section',
      truncated,
    };
  }

  // 3) 성취기준 코드 기반 폴백 발췌
  const codeMatched = lines.filter((line) => {
    const raw = formatPlanLine(line);
    return getSubjectsFromCodes(raw).some((s) => subjectsMatch(s, target));
  });
  if (codeMatched.length > 0) {
    const joined = codeMatched.map(formatPlanLine).filter(Boolean).join('\n');
    const { text, truncated } = truncatePlanText(joined);
    return {
      subject: target,
      extractedText: text,
      matchedLineCount: codeMatched.length,
      totalLineCount,
      method: 'code',
      truncated,
    };
  }

  return {
    subject: target,
    extractedText: '',
    matchedLineCount: 0,
    totalLineCount,
    method: 'none',
    truncated: false,
  };
}

function stringifyExcelCell(val: unknown): string {
  const flatten = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' / ');

  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return flatten(String(val));
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return flatten(
        obj.richText.map((r) => String((r as { text?: unknown }).text ?? '')).join(''),
      );
    }
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      return flatten(String(obj.result));
    }
    if ('text' in obj && typeof obj.text === 'string') return flatten(obj.text);
  }
  return flatten(String(val));
}

function extractXmlCellText(tc: Element, isDocx: boolean, stripped: Set<string>): string {
  const pTag = isDocx ? 'w:p' : 'hp:p';
  const paragraphs = Array.from(tc.getElementsByTagName(pTag))
    .map((p) => sanitizeText((p.textContent || '').replace(/\s+/g, ' '), stripped))
    .filter(Boolean);
  if (paragraphs.length > 0) {
    return paragraphs.join(' / ');
  }
  return sanitizeText((tc.textContent || '').replace(/\s+/g, ' '), stripped);
}

function collectXmlLines(
  container: Element,
  isDocx: boolean,
  stripped: Set<string>,
  out: PlanLine[],
): void {
  const tblTag = isDocx ? 'w:tbl' : 'hp:tbl';
  const rowTag = isDocx ? 'w:tr' : 'hp:tr';
  const cellTag = isDocx ? 'w:tc' : 'hp:tc';
  const pTag = isDocx ? 'w:p' : 'hp:p';

  for (const child of Array.from(container.children)) {
    const tag = child.tagName;
    if (tag === tblTag) {
      for (const tr of Array.from(child.children)) {
        if (tr.tagName !== rowTag) continue;
        const cells = Array.from(tr.children)
          .filter((c) => c.tagName === cellTag)
          .map((tc) => extractXmlCellText(tc, isDocx, stripped));
        if (cells.some(Boolean)) {
          out.push({ kind: 'row', text: cells.join(' | '), cells });
        }
      }
      continue;
    }
    if (tag === pTag) {
      // HWPX는 문단 내부에 표(hp:tbl)가 중첩될 수 있음
      if (!isDocx && child.getElementsByTagName(tblTag).length > 0) {
        collectXmlLines(child, isDocx, stripped, out);
        continue;
      }
      const txt = sanitizeText((child.textContent || '').replace(/\s+/g, ' '), stripped);
      if (txt) out.push({ kind: 'text', text: txt });
      continue;
    }
    collectXmlLines(child, isDocx, stripped, out);
  }
}

/**
 * 수행평가 계획 파일(.hwpx, .docx, .pdf, .xlsx, .csv, .txt)을 읽어
 * 개인정보를 제거한 줄 목록과 감지된 과목 목록을 반환합니다.
 */
export async function parsePerformancePlanFile(
  file: File,
): Promise<ParsedPerformancePlanDocument> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.hwp')) {
    throw new Error(
      '구형 한글(.hwp) 파일은 직접 읽을 수 없습니다. 한글에서 [다른 이름으로 저장 → .hwpx 또는 .pdf]로 저장한 뒤 업로드해주세요.',
    );
  }
  if (lower.endsWith('.xls')) {
    throw new Error(
      '구형 엑셀(.xls) 파일은 직접 읽을 수 없습니다. Excel에서 [다른 이름으로 저장 → .xlsx]로 저장한 뒤 업로드해주세요.',
    );
  }

  const stripped = new Set<string>();
  const lines: PlanLine[] = [];

  if (lower.endsWith('.txt')) {
    const raw = await file.text();
    for (const l of raw.replace(/\r\n/g, '\n').split('\n')) {
      const cleaned = sanitizeText(l, stripped);
      if (cleaned) lines.push({ kind: 'text', text: cleaned });
    }
  } else if (lower.endsWith('.csv')) {
    const matrix = parseRawCsvText(await file.text());
    for (const row of matrix) {
      const cells = row.map((c) => sanitizeText(c, stripped));
      if (cells.some(Boolean)) lines.push({ kind: 'row', text: cells.join(' | '), cells });
    }
  } else if (lower.endsWith('.xlsx')) {
    const excelMod = await import('exceljs');
    const WorkbookCtor =
      excelMod.Workbook ?? (excelMod.default as { Workbook?: typeof excelMod.Workbook })?.Workbook;
    if (!WorkbookCtor) throw new Error('엑셀 분석 모듈을 불러오지 못했습니다.');
    const wb = new WorkbookCtor();
    await wb.xlsx.load(await file.arrayBuffer());
    wb.eachSheet((ws) => {
      const sheetHeading = sanitizeText(ws.name, stripped);
      if (matchSubjectHeading(sheetHeading)) {
        lines.push({ kind: 'text', text: sheetHeading });
      }
      ws.eachRow({ includeEmpty: false }, (row) => {
        const values = Array.isArray(row.values) ? row.values.slice(1) : [];
        const cells = values.map((v) => sanitizeText(stringifyExcelCell(v), stripped));
        if (cells.some(Boolean)) lines.push({ kind: 'row', text: cells.join(' | '), cells });
      });
    });
  } else if (lower.endsWith('.hwpx') || lower.endsWith('.docx')) {
    const isDocx = lower.endsWith('.docx');
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xmlFiles = Object.keys(zip.files)
      .filter((path) => (isDocx ? path === 'word/document.xml' : /^Contents\/section\d+\.xml$/i.test(path)))
      .sort();
    const parser = new DOMParser();
    for (const xmlPath of xmlFiles) {
      const xmlText = await zip.files[xmlPath].async('string');
      const doc = parser.parseFromString(xmlText, 'application/xml');
      const root = isDocx ? doc.getElementsByTagName('w:body')[0] : doc.documentElement;
      if (root) collectXmlLines(root, isDocx, stripped, lines);
    }
  } else if (lower.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    const workerUrlMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    if (pdfjs.GlobalWorkerOptions && workerUrlMod?.default) {
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
    }
    const pdf = await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      useSystemFonts: true,
    }).promise;
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const rows = new Map<number, Array<{ x: number; str: string }>>();
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const ti = item as { str: string; transform: number[] };
        if (!ti.str.trim()) continue;
        const yKey = Math.round((ti.transform[5] ?? 0) / 4) * 4;
        const list = rows.get(yKey) || [];
        list.push({ x: ti.transform[4] ?? 0, str: ti.str.trim() });
        rows.set(yKey, list);
      }
      const sortedKeys = [...rows.keys()].sort((a, b) => b - a);
      for (const yKey of sortedKeys) {
        const toks = rows.get(yKey)!.sort((a, b) => a.x - b.x);
        const joined = sanitizeText(toks.map((t) => t.str).join(' '), stripped);
        if (joined) lines.push({ kind: 'text', text: joined });
      }
    }
  } else {
    throw new Error(
      '지원하지 않는 파일 형식입니다. (.hwpx, .docx, .pdf, .xlsx, .csv, .txt 파일을 업로드해주세요)',
    );
  }

  if (lines.length === 0) {
    throw new Error('파일에서 읽을 수 있는 텍스트가 없습니다. 스캔 이미지 PDF가 아닌지 확인해주세요.');
  }

  return {
    fileName: file.name,
    lines,
    detectedSubjects: detectSubjectsInPlanLines(lines),
    strippedPersonalInfo: [...stripped],
  };
}
