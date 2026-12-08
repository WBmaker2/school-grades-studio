import type { RawTableMatrix } from './constants';

/**
 * 공백을 100% 보존하는 Excel 셀 문자열화 (trim / 공백 축약 절대 금지)
 */
export function stringifyExcelCellRaw(val: unknown): string {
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

export async function extractRawTablesFromXlsx(file: File): Promise<{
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
