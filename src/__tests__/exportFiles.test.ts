import { Workbook } from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildExcelBuffer } from '../utils/exportFiles';
import { sanitizePersonalInfoFromTables, type TableMatrix } from '../utils/fileParser';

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
});
