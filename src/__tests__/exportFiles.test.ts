import { Workbook } from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildLevelDef, createDefaultLevelNames } from '../utils/evalLevels';
import { buildExcelBuffer, buildSampleEvalExcelBuffer } from '../utils/exportFiles';
import {
  extractEvalItems,
  findMissingStudentNumbers,
  sanitizePersonalInfoFromTables,
  type TableMatrix,
} from '../utils/fileParser';

describe('ExcelJS export & PII table sanitization', () => {
  it('generates formatted .xlsx buffer with frozen header, wrapText, and audit column', async () => {
    const buf = await buildExcelBuffer([
      { studentNo: 1, level: '매우잘함', text: '분수의 덧셈 원리를 정확하게 이해하고 설명함.' },
      { studentNo: 2, level: '잘함', text: '수학 경시대회에서 우수한 성과를 거둠.' },
    ]);

    const wb = new Workbook();
    await wb.xlsx.load(buf);
    const ws = wb.getWorksheet('생기부');
    expect(ws).toBeDefined();
    expect(ws?.rowCount).toBe(3);
    expect(ws?.getRow(1).getCell(6).value).toBe('생기부 내용');
    expect(ws?.getRow(2).getCell(5).value).toBe('정상');
    expect(String(ws?.getRow(3).getCell(5).value)).toContain('교외 대회·수상');
    expect(ws?.getRow(2).getCell(6).alignment?.wrapText).toBe(true);
  });

  it('strips student name column and sensitive patterns from uploaded tables automatically', () => {
    const raw: TableMatrix[] = [
      [
        ['번호', '성명', '국어 수행평가', '비고'],
        ['1', '홍길동', '매우잘함', '행복초등학교 010-1111-2222'],
        ['2', '김철수', '잘함', '120304-3123456'],
      ],
    ];
    const { sanitizedTables, strippedItems } = sanitizePersonalInfoFromTables(raw);
    expect(strippedItems).toEqual(
      expect.arrayContaining(['학생 이름 열', '학교명', '연락처', '주민등록번호']),
    );
    expect(sanitizedTables[0][0]).toEqual(['번호', '국어 수행평가', '비고']);
    expect(sanitizedTables[0][1][1]).toBe('매우잘함');
    expect(sanitizedTables[0][1][2]).toBe('');
  });

  it('generates sample evaluation .xlsx matching 3/4/5-level mode that round-trips cleanly', async () => {
    const def5 = buildLevelDef('5', createDefaultLevelNames());
    const buf = await buildSampleEvalExcelBuffer(def5);
    const wb = new Workbook();
    await wb.xlsx.load(buf);
    const ws = wb.getWorksheet('교과평가표_예시');
    expect(ws).toBeDefined();

    const matrix: TableMatrix = [];
    ws?.eachRow((row) => {
      const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
      matrix.push(vals.map((v) => String(v ?? '').trim()));
    });

    const { sanitizedTables, strippedItems } = sanitizePersonalInfoFromTables([matrix]);
    expect(strippedItems).toContain('학생 이름 열');

    const items = extractEvalItems(sanitizedTables, def5);
    expect(items).toHaveLength(2);
    expect(items[0].standard).toBe('[6국01-03]');
    expect(findMissingStudentNumbers(sanitizedTables, def5)).toEqual([5]);
  });
});
