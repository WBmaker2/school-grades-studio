import type { LevelDef } from '../types/domain';
import type { CustomNeisRule } from '../types/neis';
import { buildHwpxBlob, type HwpxRow } from './exportHwpx';
import { checkNeisWarnings, getNeisByteLength } from './neis';

export interface ExportableRow {
  text: string;
  level?: string;
  studentNo?: number;
  position?: number;
}

const THIN_BORDER = {
  top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
};

/**
 * ExcelJS 기반 서식(헤더 음영·틀 고정·줄바꿈·경고 행 강조) 포함 엑셀(.xlsx) Buffer 생성
 */
export async function buildExcelBuffer(
  data: Array<string | ExportableRow>,
  byteLimit = 1500,
  customRules: CustomNeisRule[] = [],
): Promise<ArrayBuffer> {
  const excelMod = await import('exceljs');
  const WorkbookCtor =
    excelMod.Workbook ?? (excelMod.default as { Workbook?: typeof excelMod.Workbook })?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('엑셀 생성 모듈을 불러오지 못했습니다.');
  }

  const wb = new WorkbookCtor();
  wb.creator = 'vibehong 생기부 스튜디오';
  wb.created = new Date();

  const ws = wb.addWorksheet('생기부', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { header: '번호', key: 'no', width: 8 },
    { header: '수준/영역', key: 'level', width: 15 },
    { header: '글자수', key: 'chars', width: 9 },
    { header: '나이스 바이트', key: 'bytes', width: 16 },
    { header: '검수 상태', key: 'audit', width: 24 },
    { header: '생기부 내용', key: 'text', width: 86 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10.5, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });

  data.forEach((row, index) => {
    const text = typeof row === 'string' ? row : row.text || '';
    const level = typeof row === 'string' ? '일반' : row.level || '일반';
    const no =
      typeof row === 'string'
        ? index + 1
        : (row.studentNo ?? (row.position !== undefined ? row.position + 1 : index + 1));
    const bytes = getNeisByteLength(text);
    const warns = checkNeisWarnings(text, customRules);
    const isOver = bytes > byteLimit;
    const hasError = isOver || warns.some((w) => w.level === 'error');
    const hasWarn = warns.length > 0;
    const warnLabel =
      [isOver ? `바이트초과(${bytes}B)` : '', ...warns.map((w) => w.category)]
        .filter(Boolean)
        .join(', ') || '정상';

    const excelRow = ws.addRow({
      no,
      level,
      chars: text.length,
      bytes: `${bytes} / ${byteLimit}B`,
      audit: warnLabel,
      text,
    });

    const lines = Math.max(1, Math.ceil(text.length / 44));
    excelRow.height = Math.min(180, Math.max(24, lines * 18));

    excelRow.eachCell((cell, colNumber) => {
      cell.font = { size: 10, color: { argb: 'FF0F172A' } };
      cell.border = THIN_BORDER;
      if (colNumber === 6) {
        cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: colNumber === 5 };
      }
      if (hasError) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE4E6' } };
      } else if (hasWarn) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      }
    });
  });

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

/**
 * ExcelJS 기반 서식 유지 엑셀(.xlsx) 다운로드 (필요 시점 동적 로드)
 */
export async function downloadAsExcel(
  title: string,
  data: Array<string | ExportableRow>,
  byteLimit = 1500,
  customRules: CustomNeisRule[] = [],
): Promise<{ ok: boolean; message: string }> {
  if (!data || data.length === 0) {
    return { ok: false, message: '저장할 데이터가 없습니다.' };
  }

  const buffer = await buildExcelBuffer(data, byteLimit, customRules);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${title}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    ok: true,
    message: `${title}.xlsx 엑셀 파일이 저장되었습니다. (헤더 서식 · 줄바꿈 · 검수 강조 포함)`,
  };
}

/**
 * 표준 OWPML 기반 정식 한글(.hwpx) 표 문서 내보내기
 */
export async function downloadTextAsHWP(
  title: string,
  content: string | Array<string | ExportableRow>,
  byteLimit = 1500,
): Promise<{ ok: boolean; message: string }> {
  let rows: HwpxRow[];
  if (typeof content === 'string') {
    if (!content.trim()) return { ok: false, message: '저장할 내용이 없습니다.' };
    rows = [{ no: 1, level: '종합', text: content.trim() }];
  } else {
    rows = content
      .map((item, idx) => {
        if (typeof item === 'string') {
          return { no: idx + 1, level: '일반', text: item.trim() };
        }
        return {
          no: item.studentNo ?? (item.position !== undefined ? item.position + 1 : idx + 1),
          level: item.level || '일반',
          text: (item.text || '').trim(),
        };
      })
      .filter((r) => Boolean(r.text));
  }

  if (rows.length === 0) {
    return { ok: false, message: '저장할 내용이 없습니다.' };
  }

  const blob = await buildHwpxBlob(title, rows, byteLimit);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${title}.hwpx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { ok: true, message: `${title}.hwpx 정식 한글 표 문서를 저장했습니다.` };
}

/**
 * 현재 성취 수준 단계(3/4/5단계)와 표기명에 맞춘 평가표 불러오기용 샘플 엑셀(.xlsx) Buffer 생성
 */
export async function buildSampleEvalExcelBuffer(levelDef: LevelDef): Promise<ArrayBuffer> {
  const excelMod = await import('exceljs');
  const WorkbookCtor =
    excelMod.Workbook ?? (excelMod.default as { Workbook?: typeof excelMod.Workbook })?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('엑셀 생성 모듈을 불러오지 못했습니다.');
  }

  const wb = new WorkbookCtor();
  wb.creator = 'vibehong 생기부 스튜디오';
  wb.created = new Date();

  const ws = wb.addWorksheet('교과평가표_예시', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { header: '번호', key: 'no', width: 8 },
    { header: '성명', key: 'name', width: 12 },
    { header: '[6국01-03] 주장과 근거 토론하기', key: 'eval1', width: 30 },
    { header: '[6국03-04] 주장하는 글 쓰기', key: 'eval2', width: 28 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10.5, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const labels = levelDef.ids.map((id) => levelDef.labels[id]);
  const sampleNumbers = [1, 2, 3, 4, 6, 7, 8]; // 5번 결번(전학생 자동 인식 예시)
  sampleNumbers.forEach((studentNo, idx) => {
    const eval1 = labels[idx % labels.length];
    const eval2 = labels[(idx + 1) % labels.length];
    const row = ws.addRow({
      no: studentNo,
      name: `학생${studentNo}`,
      eval1,
      eval2,
    });
    row.height = 22;
    row.eachCell((cell) => {
      cell.font = { size: 10, color: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = THIN_BORDER;
    });
  });

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function downloadSampleEvalExcel(
  levelDef: LevelDef,
): Promise<{ ok: boolean; message: string }> {
  const buffer = await buildSampleEvalExcelBuffer(levelDef);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `평가표_샘플_${levelDef.mode}단계.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    ok: true,
    message: `평가표_샘플_${levelDef.mode}단계.xlsx 파일을 저장했습니다.`,
  };
}
