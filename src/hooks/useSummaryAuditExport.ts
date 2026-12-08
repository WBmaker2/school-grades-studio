import { useCallback } from 'react';
import { useAuditStore } from '../stores/useAuditStore';
import { useUiStore } from '../stores/useUiStore';
import {
  downloadAuditChecklistExcel,
  downloadCorrectedSummaryExcel,
  downloadCorrectedSummaryHwpx,
} from '../utils/exportAuditReport';
import { copyToClipboard } from '../utils/text';

export function useSummaryAuditExport() {
  const sheet = useAuditStore((s) => s.sheet);
  const records = useAuditStore((s) => s.records);
  const issues = useAuditStore((s) => s.issues);
  const markRecordCopied = useAuditStore((s) => s.markRecordCopied);
  const setToast = useUiStore((s) => s.setToast);

  const handleCopyText = useCallback(
    async (text: string, label: string, recordId?: string) => {
      if (!text.trim()) {
        setToast({ type: 'error', message: '복사할 내용이 없습니다.' });
        return;
      }
      const ok = await copyToClipboard(text);
      if (ok && recordId) {
        markRecordCopied(recordId);
      }
      setToast({
        type: ok ? 'success' : 'error',
        message: ok
          ? `${label} 수정본을 복사했습니다. NEIS 해당 칸에 붙여넣기(Ctrl+V)하세요.`
          : '복사에 실패했습니다.',
      });
    },
    [markRecordCopied, setToast],
  );

  const handleExportChecklist = useCallback(async () => {
    if (!sheet) return;
    const res = await downloadAuditChecklistExcel(sheet.fileName, records, issues);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  }, [issues, records, setToast, sheet]);

  const handleExportCorrectedExcel = useCallback(async () => {
    if (!sheet) return;
    const res = await downloadCorrectedSummaryExcel(sheet.fileName, records, issues);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  }, [issues, records, setToast, sheet]);

  const handleExportCorrectedHwpx = useCallback(async () => {
    if (!sheet) return;
    const res = await downloadCorrectedSummaryHwpx(sheet.fileName, records);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  }, [records, setToast, sheet]);

  return {
    handleCopyText,
    handleExportChecklist,
    handleExportCorrectedExcel,
    handleExportCorrectedHwpx,
  };
}
