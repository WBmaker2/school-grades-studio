import { checkNeisWarnings, getNeisByteLength } from './neis';

export interface ExportableRow {
  text: string;
  level?: string;
  studentNo?: number;
  position?: number;
}

/**
 * SheetJS(XLSX) 기반 서식 유지 엑셀(.xlsx) 내보내기 (필요 시점 동적 로드)
 * 번호 · 수준/영역 · 글자수 · 나이스 바이트 · 검수 상태 · 생기부 내용 열 너비/행 높이 정리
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
  // 행 높이 자동 추정(줄바꿈 고려)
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

export function downloadTextAsHWP(
  title: string,
  content: string | Array<string | { text: string }>,
): { ok: boolean; message: string } {
  const finalContent = Array.isArray(content)
    ? content.map((item) => (typeof item === 'string' ? item : item.text)).join('\n\n\n\n')
    : content;

  if (!finalContent.trim()) {
    return { ok: false, message: '저장할 내용이 없습니다.' };
  }

  const blob = new Blob([finalContent], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${title}.hwp`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { ok: true, message: `${title}.hwp 파일 다운로드를 시작했습니다.` };
}
