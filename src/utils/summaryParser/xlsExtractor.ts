import type { RawTableMatrix } from './constants';
import { parseRawTsvText } from './textFormats';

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
        const explicitIndex = cellEl.getAttribute('ss:Index') || cellEl.getAttribute('Index');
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
          parseInt(
            cellEl.getAttribute('ss:MergeAcross') || cellEl.getAttribute('MergeAcross') || '0',
            10,
          ) || 0,
        );
        const mergeDown = Math.max(
          0,
          parseInt(
            cellEl.getAttribute('ss:MergeDown') || cellEl.getAttribute('MergeDown') || '0',
            10,
          ) || 0,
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
export async function extractRawTablesFromXls(file: File): Promise<{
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

  if (
    head.includes('<table') ||
    head.includes('<html') ||
    head.includes('<!doctype') ||
    head.includes('<tr')
  ) {
    const res = parseHtmlTablesFromXls(decoded);
    if (res.tables.length > 0) return res;
  }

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
