import type { SummarySheetRecord } from '../../types/audit';
import { normalizeCell } from '../text';
import {
  BEHAVIOR_KEYWORDS,
  CREATIVE_KEYWORDS,
  classifyAreaMeta,
  type RawTableMatrix,
  SCHOOL_NAME_REGEX,
  SUBJECT_KEYWORDS,
} from './constants';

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
 * PDF 페이지 경계에서 문장이 끊겨 다음 페이지로 이어진 조각을 자동 병합
 */
export function mergePdfPageBoundaryFragments(pageLineGroups: string[][]): {
  lines: string[];
  mergedCount: number;
} {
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
          prevTrim.length >= 12 && !/[.!?]$/.test(prevTrim) && !prev.includes('\t');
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
 * PDF 텍스트 토큰에서 2칸 공백을 보존하며 학생별/영역별 레코드 추출
 */
export async function extractFromPdfFile(file: File): Promise<{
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

  const { lines: cleanedLines, mergedCount } = mergePdfPageBoundaryFragments(pageLineGroups);
  if (mergedCount > 0) {
    warnings.push(`PDF 페이지 경계에서 이어진 문장 ${mergedCount}건을 자동으로 병합했습니다.`);
  }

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
