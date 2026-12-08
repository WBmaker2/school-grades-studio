import type { RawTableMatrix } from './constants';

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

export async function extractRawTablesFromXmlDoc(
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
