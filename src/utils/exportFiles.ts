import { buildHwpxBlob, type HwpxRow } from './exportHwpx';
import { checkNeisWarnings, getNeisByteLength } from './neis';

export interface ExportableRow {
  text: string;
  level?: string;
  studentNo?: number;
  position?: number;
}

/**
 * SheetJS(XLSX) 기반 서식 유지 엑셀(.xlsx) 내보내기 (필요 시점 동적 로드)
 */
export async function downloadAsExcel(
  title: string,
  data: Array<string | ExportableRow>,
  byteLimit = 1500,
): Promise<{ ok: boolean; message: string }> {
  if (!data || data.length === 0) {
    return { ok: false, message: '저장할 데이터가 없습니다.' };
  }

  const XLSX = await import('xlsx');

  const rows = data.map((row, index) => {
    const text = typeof row === 'string' ? row : row.text || '';
    const level = typeof row === 'string' ? '일반' : row.level || '일반';
    const no =
      typeof row === 'string'
        ? index + 1
        : (row.studentNo ?? (row.position !== undefined ? row.position + 1 : index + 1));
    const bytes = getNeisByteLength(text);
    const warns = checkNeisWarnings(text);
    const warnLabel =
      [bytes > byteLimit ? `바이트초과(${bytes}B)` : '', ...warns.map((w) => w.category)]
        .filter(Boolean)
        .join(', ') || '정상';

    return {
      번호: no,
      '수준/영역': level,
      글자수: text.length,
      '나이스 바이트': `${bytes} / ${byteLimit}B`,
      '검수 상태': warnLabel,
      '생기부 내용': text,
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 8 },
    { wch: 14 },
    { wch: 9 },
    { wch: 16 },
    { wch: 24 },
    { wch: 88 },
  ];
  ws['!rows'] = [
    { hpt: 24 },
    ...rows.map((r) => {
      const lines = Math.max(1, Math.ceil(r['생기부 내용'].length / 44));
      return { hpt: Math.min(180, Math.max(22, lines * 18)) };
    }),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '생기부');
  XLSX.writeFile(wb, `${title}.xlsx`);

  return {
    ok: true,
    message: `${title}.xlsx 엑셀 파일이 저장되었습니다. (바이트·검수 상태 열 포함)`,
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
