// @vitest-environment jsdom
import { Workbook } from 'exceljs';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  classifyAreaMeta,
  parseSummaryFile,
  parseSummaryPaste,
  remapSummaryTables,
} from '../utils/summaryParser';

function makeFileFromBuffer(buffer: ArrayBuffer | Uint8Array, name: string, type = ''): File {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file = new File([copy.buffer], name, { type });
  // jsdom 구버전 호환: arrayBuffer() 보장
  if (typeof file.arrayBuffer !== 'function') {
    Object.defineProperty(file, 'arrayBuffer', {
      value: async () => copy.buffer.slice(0),
    });
  }
  return file;
}

describe('NEIS 종합일람표 원문 공백 보존 파서 & PII 즉시 완전 폐기', () => {
  it('엑셀(.xlsx) 2단 병합 헤더에서 성명/주민번호 열을 즉시 폐기하고 2칸 공백을 손실 없이 보존한다', async () => {
    const wb = new Workbook();
    const ws = wb.addWorksheet('종합일람표');
    ws.addRow(['인적사항', '인적사항', '인적사항', '학적상태', '국어', '국어', '창의적 체험활동상황']);
    ws.mergeCells('A1:C1');
    ws.mergeCells('E1:F1');
    ws.addRow(['번호', '성명', '주민등록번호', '학적상태', '성취도', '세부능력 및 특기사항', '진로활동']);
    ws.addRow([
      1,
      '김철수',
      '150304-3123456',
      '재학',
      '매우잘함',
      '글의 중심 내용을  정확히 파악하고 발표함 .',
      '다양한 직업 세계를  탐구함.',
    ]);
    ws.addRow([2, '이영희', '150811-4123456', '전출', '', '', '']);

    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const file = makeFileFromBuffer(buf, '5학년1반_종합일람표.xlsx');
    const parsed = await parseSummaryFile(file);

    // 1) 성명·주민번호 열은 로드 즉시 완전 폐기
    expect(parsed.strippedPiiSummary).toEqual(
      expect.arrayContaining(['성명 열 완전 폐기', '주민등록번호 열 완전 폐기']),
    );
    const serialized = JSON.stringify(parsed);
    expect(serialized).not.toContain('김철수');
    expect(serialized).not.toContain('이영희');
    expect(serialized).not.toContain('150304-3123456');

    // 2) 비서술 열(성취도)은 자동 제외, 서술 열(국어 세특, 진로활동)만 추출
    expect(parsed.areas).toEqual(expect.arrayContaining(['국어 - 세부능력 및 특기사항', '창의적 체험활동상황 - 진로활동']));
    expect(parsed.areas.some((a) => a.includes('성취도'))).toBe(false);

    // 3) 2칸 공백 및 마침표 앞 공백 100% 보존
    const kor1 = parsed.records.find((r) => r.studentNo === 1 && r.areaLabel.includes('국어'));
    expect(kor1?.originalText).toBe('글의 중심 내용을  정확히 파악하고 발표함 .');

    // 4) 진로활동은 2100바이트 한도 자동 매핑
    const career1 = parsed.records.find((r) => r.studentNo === 1 && r.areaLabel.includes('진로'));
    expect(career1?.byteLimit).toBe(2100);
    expect(career1?.originalText).toBe('다양한 직업 세계를  탐구함.');

    // 5) 전출 학생 인식
    const transferRecs = parsed.records.filter((r) => r.studentNo === 2);
    expect(transferRecs.every((r) => r.isTransfer)).toBe(true);
  });

  it('한글(.hwpx) 표 셀에서 2칸 공백과 문단 줄바꿈을 보존하고 성명 열을 폐기한다', async () => {
    const zip = new JSZip();
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">
        <hp:tbl>
          <hp:tr>
            <hp:tc><hp:p><hp:t>번호</hp:t></hp:p></hp:tc>
            <hp:tc><hp:p><hp:t>성명</hp:t></hp:p></hp:tc>
            <hp:tc><hp:p><hp:t>행동특성 및 종합의견</hp:t></hp:p></hp:tc>
          </hp:tr>
          <hp:tr>
            <hp:tc><hp:p><hp:t>1</hp:t></hp:p></hp:tc>
            <hp:tc><hp:p><hp:t>박민수</hp:t></hp:p></hp:tc>
            <hp:tc>
              <hp:p><hp:t>친구들을  배려하며</hp:t></hp:p>
              <hp:p><hp:t>성실하게 참여함.</hp:t></hp:p>
            </hp:tc>
          </hp:tr>
        </hp:tbl>
      </hs:sec>`;
    zip.file('Contents/section0.xml', xml);
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const file = makeFileFromBuffer(bytes, '행발_종합일람표.hwpx');

    const parsed = await parseSummaryFile(file);
    expect(parsed.strippedPiiSummary).toContain('성명 열 완전 폐기');
    expect(JSON.stringify(parsed)).not.toContain('박민수');
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0].originalText).toBe('친구들을  배려하며\n성실하게 참여함.');
  });

  it('TSV 붙여넣기에서 성명 열을 폐기하고 세로형 장표(long-table)와 수동 재매핑을 지원한다', () => {
    const tsv = [
      '번호\t성명\t교과\t세부능력 및 특기사항',
      '1\t홍길동\t국어\t발표 태도가  바름.',
      '\t\t수학\t분수의 덧셈을 잘 이해함.',
    ].join('\n');

    const parsed = parseSummaryPaste(tsv);
    expect(parsed.detectedLayout).toBe('long-table');
    expect(JSON.stringify(parsed)).not.toContain('홍길동');
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[1].studentNo).toBe(1);
    expect(parsed.records[0].originalText).toBe('발표 태도가  바름.');

    // 수동 재매핑 테스트 (성명 열 제거 후: 0=번호, 1=교과, 2=세부능력)
    const remapped = remapSummaryTables(parsed, {
      tableIndex: 0,
      headerRowIndex: 0,
      layout: 'long-table',
      studentNoCol: 0,
      areaCol: 1,
      contentCol: 2,
    });
    expect(remapped.detectedLayout).toBe('manual');
    expect(remapped.records).toHaveLength(2);
  });

  it('구형 바이너리 .xls 및 .hwp 업로드 시 변환 안내 오류를 반환한다', async () => {
    const xlsFile = makeFileFromBuffer(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]), 'old.xls');
    await expect(parseSummaryFile(xlsFile)).rejects.toThrow('.xlsx');

    const hwpFile = makeFileFromBuffer(new Uint8Array([1, 2]), 'old.hwp');
    await expect(parseSummaryFile(hwpFile)).rejects.toThrow('.hwpx');
  });

  it('영역별 분류와 바이트 한도를 정확히 매핑한다', () => {
    expect(classifyAreaMeta('진로활동')).toEqual({ section: 'creative', byteLimit: 2100 });
    expect(classifyAreaMeta('자율·자치활동')).toEqual({ section: 'creative', byteLimit: 1500 });
    expect(classifyAreaMeta('행동특성 및 종합의견')).toEqual({ section: 'behavior', byteLimit: 1500 });
    expect(classifyAreaMeta('수학')).toEqual({ section: 'subject', byteLimit: 1500 });
  });
});
