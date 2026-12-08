import type { AuditIssue, AuditIssueCategory, SummarySheetRecord } from '../types/audit';
import { buildHwpxBlob, type HwpxRow } from './exportHwpx';
import { getNeisByteLength } from './neis';

const THIN_BORDER = {
  top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
};

const CATEGORY_LABEL: Record<AuditIssueCategory, string> = {
  spacing: '띄어쓰기·공백',
  format: '서식·부호',
  neis: 'NEIS 기재요령',
  grammar: '문법·맞춤법',
  content: '내용 오류',
  consistency: '중복·누락',
};

const SEVERITY_LABEL: Record<AuditIssue['severity'], string> = {
  error: '필수 수정',
  warn: '확인 권장',
  info: '참고',
};

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * NEIS 화면 옆에 띄워두고 수정하기 좋은 '오류 수정 체크리스트' 엑셀(.xlsx) Buffer 생성 (익명/번호 기준)
 */
export async function buildAuditChecklistBuffer(
  records: SummarySheetRecord[],
  issues: AuditIssue[],
): Promise<ArrayBuffer> {
  const excelMod = await import('exceljs');
  const WorkbookCtor =
    excelMod.Workbook ?? (excelMod.default as { Workbook?: typeof excelMod.Workbook })?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('엑셀 생성 모듈을 불러오지 못했습니다.');
  }

  const recordMap = new Map(records.map((r) => [r.id, r]));
  const openIssues = issues.filter((i) => i.status === 'open');

  const wb = new WorkbookCtor();
  wb.creator = 'vibehong 생기부 스튜디오';
  wb.created = new Date();

  const ws = wb.addWorksheet('오류 수정 체크리스트', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { header: '번호', key: 'studentNo', width: 8 },
    { header: '영역(과목)', key: 'area', width: 18 },
    { header: '심각도', key: 'severity', width: 11 },
    { header: '분류', key: 'category', width: 14 },
    { header: '검수 출처', key: 'source', width: 10 },
    { header: '오류 항목', key: 'title', width: 26 },
    { header: '문제 구간', key: 'snippet', width: 22 },
    { header: '수정 안내', key: 'message', width: 38 },
    { header: '수정 제안', key: 'suggestion', width: 24 },
    { header: '현재 원문', key: 'text', width: 64 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10.5, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });

  for (const issue of openIssues) {
    const rec = recordMap.get(issue.recordId);
    if (!rec) continue;
    const readableSnippet = issue.snippet
      ? issue.snippet.replace(/ /g, '·').replace(/\n/g, '↵')
      : '-';
    const row = ws.addRow({
      studentNo: `${rec.studentNo}번`,
      area: rec.areaLabel,
      severity: SEVERITY_LABEL[issue.severity],
      category: CATEGORY_LABEL[issue.category],
      source: issue.source === 'ai' ? 'AI 심층' : '로컬 규칙',
      title: issue.title,
      snippet: readableSnippet,
      message: issue.message,
      suggestion: issue.suggestion ?? '-',
      text: rec.currentText,
    });
    const lines = Math.max(1, Math.ceil(Math.max(rec.currentText.length, issue.message.length) / 42));
    row.height = Math.min(180, Math.max(24, lines * 18));

    row.eachCell((cell, colNumber) => {
      cell.font = { size: 10, color: { argb: 'FF0F172A' } };
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: colNumber >= 8 ? 'top' : 'middle',
        horizontal: colNumber <= 5 ? 'center' : 'left',
        wrapText: true,
      };
      if (issue.severity === 'error') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE4E6' } };
      } else if (issue.severity === 'warn') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      }
    });
  }

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function downloadAuditChecklistExcel(
  baseTitle: string,
  records: SummarySheetRecord[],
  issues: AuditIssue[],
): Promise<{ ok: boolean; message: string }> {
  const openCount = issues.filter((i) => i.status === 'open').length;
  if (openCount === 0) {
    return { ok: false, message: '내보낼 미해결 오류 항목이 없습니다.' };
  }
  const buffer = await buildAuditChecklistBuffer(records, issues);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeName = baseTitle.replace(/\.[^.]+$/, '');
  triggerDownload(blob, `${safeName}_오류체크리스트.xlsx`);
  return {
    ok: true,
    message: `오류 수정 체크리스트(${openCount}건) 엑셀 파일을 저장했습니다. (개인정보 미포함)`,
  };
}

/**
 * 수정 반영 완료된 전체 일람표 엑셀(.xlsx) 내보내기 (익명/번호 기준)
 */
export async function downloadCorrectedSummaryExcel(
  baseTitle: string,
  records: SummarySheetRecord[],
  issues: AuditIssue[],
): Promise<{ ok: boolean; message: string }> {
  if (records.length === 0) {
    return { ok: false, message: '저장할 데이터가 없습니다.' };
  }
  const excelMod = await import('exceljs');
  const WorkbookCtor =
    excelMod.Workbook ?? (excelMod.default as { Workbook?: typeof excelMod.Workbook })?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('엑셀 생성 모듈을 불러오지 못했습니다.');
  }

  const openByRecord = new Map<string, AuditIssue[]>();
  for (const iss of issues) {
    if (iss.status !== 'open') continue;
    const list = openByRecord.get(iss.recordId) ?? [];
    list.push(iss);
    openByRecord.set(iss.recordId, list);
  }

  const wb = new WorkbookCtor();
  wb.creator = 'vibehong 생기부 스튜디오';
  wb.created = new Date();
  const ws = wb.addWorksheet('수정 반영 일람표', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { header: '번호', key: 'no', width: 8 },
    { header: '영역(과목)', key: 'area', width: 20 },
    { header: '변경 여부', key: 'changed', width: 11 },
    { header: '나이스 바이트', key: 'bytes', width: 16 },
    { header: '잔여 이슈', key: 'remain', width: 24 },
    { header: '수정 반영 내용', key: 'text', width: 84 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10.5, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });

  for (const rec of records) {
    const remain = openByRecord.get(rec.id) ?? [];
    const bytes = getNeisByteLength(rec.currentText);
    const changed = rec.originalText !== rec.currentText;
    const row = ws.addRow({
      no: rec.studentNo,
      area: rec.areaLabel,
      changed: changed ? '수정됨' : '-',
      bytes: `${bytes} / ${rec.byteLimit}B`,
      remain: remain.length > 0 ? `${remain.length}건 (${remain[0].title})` : '정상',
      text: rec.currentText,
    });
    const lines = Math.max(1, Math.ceil(rec.currentText.length / 44));
    row.height = Math.min(180, Math.max(24, lines * 18));

    row.eachCell((cell, colNumber) => {
      cell.font = { size: 10, color: { argb: 'FF0F172A' } };
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: colNumber === 6 ? 'top' : 'middle',
        horizontal: colNumber === 6 ? 'left' : 'center',
        wrapText: true,
      };
      if (remain.some((r) => r.severity === 'error')) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE4E6' } };
      } else if (changed) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
      }
    });
  }

  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeName = baseTitle.replace(/\.[^.]+$/, '');
  triggerDownload(blob, `${safeName}_수정반영본.xlsx`);
  return {
    ok: true,
    message: `수정 반영 일람표(${records.length}건) 엑셀 파일을 저장했습니다.`,
  };
}

/**
 * 수정 반영 완료된 전체 일람표 한글(.hwpx) 내보내기
 */
export async function downloadCorrectedSummaryHwpx(
  baseTitle: string,
  records: SummarySheetRecord[],
): Promise<{ ok: boolean; message: string }> {
  const rows: HwpxRow[] = records
    .filter((r) => r.currentText.trim().length > 0)
    .map((r) => ({
      no: r.studentNo,
      level: r.areaLabel,
      text: r.currentText,
      byteLimit: r.byteLimit,
    }));

  if (rows.length === 0) {
    return { ok: false, message: '저장할 내용이 없습니다.' };
  }

  const safeName = baseTitle.replace(/\.[^.]+$/, '');
  const blob = await buildHwpxBlob(`${safeName}_수정반영본`, rows, 1500);
  triggerDownload(blob, `${safeName}_수정반영본.hwpx`);
  return {
    ok: true,
    message: `수정 반영 일람표(${rows.length}건) 정식 한글(.hwpx) 파일을 저장했습니다.`,
  };
}
