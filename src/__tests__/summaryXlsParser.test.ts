// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseSummaryFile } from '../utils/summaryParser';

function makeFileFromBytes(bytes: Uint8Array, name: string): File {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file = new File([copy.buffer], name);
  if (typeof file.arrayBuffer !== 'function') {
    Object.defineProperty(file, 'arrayBuffer', {
      value: async () => copy.buffer.slice(0),
    });
  }
  return file;
}

function makeTextFile(text: string, name: string): File {
  return makeFileFromBytes(new TextEncoder().encode(text), name);
}

describe('NEIS .xls (HTML Table / Excel 2003 XML) 직접 파싱', () => {
  it('NEIS HTML 테이블 형식 .xls에서 colspan 2단 헤더, 2칸 공백, 성명 열 즉시 폐기를 정확히 처리한다', async () => {
    const html = `<!doctype html>
      <html>
        <head><meta charset="utf-8"></head>
        <body>
          <table>
            <tr>
              <th colspan="2">인적사항</th>
              <th colspan="2">국어</th>
              <th>행동특성 및 종합의견</th>
            </tr>
            <tr>
              <th>번호</th>
              <th>성명</th>
              <th>성취도</th>
              <th>세부능력 및 특기사항</th>
              <th>종합의견</th>
            </tr>
            <tr>
              <td>1</td>
              <td>김철수</td>
              <td>매우잘함</td>
              <td>글의 중심 내용을  정확히 파악함 .</td>
              <td>친구들을 배려하며  성실하게 참여함.</td>
            </tr>
          </table>
        </body>
      </html>`;

    const parsed = await parseSummaryFile(makeTextFile(html, 'neis_export.xls'));
    expect(parsed.format).toBe('xls');
    expect(parsed.strippedPiiSummary).toContain('성명 열 완전 폐기');
    expect(JSON.stringify(parsed)).not.toContain('김철수');

    const kor = parsed.records.find((r) => r.areaLabel.includes('국어'));
    expect(kor?.originalText).toBe('글의 중심 내용을  정확히 파악함 .');
    expect(parsed.areas.some((a) => a.includes('성취도'))).toBe(false);
  });

  it('Excel 2003 SpreadsheetML XML 형식 .xls에서 2칸 공백을 보존하고 성명 열을 폐기한다', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
        <Worksheet ss:Name="Sheet1">
          <Table>
            <Row>
              <Cell><Data ss:Type="String">번호</Data></Cell>
              <Cell><Data ss:Type="String">성명</Data></Cell>
              <Cell><Data ss:Type="String">수학</Data></Cell>
            </Row>
            <Row>
              <Cell><Data ss:Type="Number">1</Data></Cell>
              <Cell><Data ss:Type="String">이영희</Data></Cell>
              <Cell><Data ss:Type="String">분수의 덧셈을  스스로 해결함.</Data></Cell>
            </Row>
          </Table>
        </Worksheet>
      </Workbook>`;

    const parsed = await parseSummaryFile(makeTextFile(xml, 'neis_xml.xls'));
    expect(parsed.format).toBe('xls');
    expect(JSON.stringify(parsed)).not.toContain('이영희');
    expect(parsed.records[0].originalText).toBe('분수의 덧셈을  스스로 해결함.');
  });

  it('순수 바이너리 OLE2 BIFF8 .xls 파일은 .xlsx 변환 안내 에러를 반환한다', async () => {
    const ole2Header = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    await expect(parseSummaryFile(makeFileFromBytes(ole2Header, 'legacy.xls'))).rejects.toThrow(
      '.xlsx',
    );
  });
});
