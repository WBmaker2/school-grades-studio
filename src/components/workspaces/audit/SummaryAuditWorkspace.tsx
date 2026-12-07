import { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useSummaryAudit } from '../../../hooks/useSummaryAudit';
import type { GeminiRequestConfig } from '../../../services/geminiClient';
import { useAuditStore } from '../../../stores/useAuditStore';
import type { AuditIssue } from '../../../types/audit';
import { AuditColumnMapperModal } from './AuditColumnMapperModal';
import { AuditDashboardHeader } from './AuditDashboardHeader';
import { AuditFilterBar } from './AuditFilterBar';
import { AuditRecordCard } from './AuditRecordCard';
import { AuditUploadPanel } from './AuditUploadPanel';

interface SummaryAuditWorkspaceProps {
  config: GeminiRequestConfig;
}

export function SummaryAuditWorkspace({ config }: SummaryAuditWorkspaceProps) {
  const sheet = useAuditStore((s) => s.sheet);
  const records = useAuditStore((s) => s.records);
  const issues = useAuditStore((s) => s.issues);
  const filters = useAuditStore((s) => s.filters);
  const showWhitespaceMarkers = useAuditStore((s) => s.showWhitespaceMarkers);
  const undoStack = useAuditStore((s) => s.undoStack);
  const setFilters = useAuditStore((s) => s.setFilters);
  const resetFilters = useAuditStore((s) => s.resetFilters);
  const toggleWhitespaceMarkers = useAuditStore((s) => s.toggleWhitespaceMarkers);

  const audit = useSummaryAudit({ config });
  const [mapperOpen, setMapperOpen] = useState(false);

  const issuesByRecord = useMemo(() => {
    const map = new Map<string, AuditIssue[]>();
    for (const iss of issues) {
      const list = map.get(iss.recordId) ?? [];
      list.push(iss);
      map.set(iss.recordId, list);
    }
    return map;
  }, [issues]);

  const filteredRecords = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return records.filter((rec) => {
      if (filters.area !== 'all' && rec.areaLabel !== filters.area) return false;

      if (query) {
        const noMatch = `${rec.studentNo}번`.includes(query) || String(rec.studentNo) === query;
        const areaMatch = rec.areaLabel.toLowerCase().includes(query);
        const textMatch = rec.currentText.toLowerCase().includes(query);
        if (!noMatch && !areaMatch && !textMatch) return false;
      }

      const recIssues = (issuesByRecord.get(rec.id) ?? []).filter((i) => i.status === 'open');
      if (filters.onlyWithIssues && recIssues.length === 0) return false;

      if (filters.severity !== 'all') {
        if (!recIssues.some((i) => i.severity === filters.severity)) return false;
      }
      if (filters.category !== 'all') {
        if (!recIssues.some((i) => i.category === filters.category)) return false;
      }

      return true;
    });
  }, [filters, issuesByRecord, records]);

  const filteredRecordIds = useMemo(() => filteredRecords.map((r) => r.id), [filteredRecords]);

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div className="workspace-accent-audit">
          <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400 uppercase tracking-wider">
            NEIS Summary Proofreader
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            NEIS 종합일람표 오류·문법·띄어쓰기 검수
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            2칸 띄어쓰기·문장부호·NEIS 금지어·중복·오탈자를 즉시 탐지하고 AI로 내용·문법 오류까지 정밀 점검합니다.
          </p>
        </div>
      </div>

      {!sheet ? (
        <AuditUploadPanel
          isParsing={audit.isParsing}
          onUploadFile={audit.handleFileUpload}
          onPasteImport={audit.handlePasteImport}
          onLoadDemo={audit.handleLoadDemo}
        />
      ) : (
        <div className="space-y-4">
          <AuditDashboardHeader
            sheet={sheet}
            records={records}
            issues={issues}
            filteredRecordIds={filteredRecordIds}
            isRunningAi={audit.isRunningAi}
            onFixAllMechanical={() => audit.handleFixAllMechanical(null)}
            onRunAiAll={() => audit.handleRunAiAudit()}
            onRunAiFiltered={() => audit.handleRunAiAudit(filteredRecordIds)}
            onExportChecklist={audit.handleExportChecklist}
            onExportCorrectedExcel={audit.handleExportCorrectedExcel}
            onExportCorrectedHwpx={audit.handleExportCorrectedHwpx}
            onOpenMapper={() => setMapperOpen(true)}
            onClearSession={audit.handleClearSession}
          />

          <AuditFilterBar
            filters={filters}
            areas={sheet.areas}
            showWhitespaceMarkers={showWhitespaceMarkers}
            totalCount={records.length}
            visibleCount={filteredRecords.length}
            onChangeFilters={setFilters}
            onResetFilters={resetFilters}
            onToggleWhitespaceMarkers={toggleWhitespaceMarkers}
          />

          {filteredRecords.length === 0 ? (
            <div className="surface-subtle border rounded-2xl py-12 text-center space-y-2">
              <CheckCircle2 size={28} className="text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                현재 필터 조건에 해당하는 항목이 없습니다.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                전체 항목 보기
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((rec) => (
                <AuditRecordCard
                  key={rec.id}
                  record={rec}
                  issues={issuesByRecord.get(rec.id) ?? []}
                  showWhitespaceMarkers={showWhitespaceMarkers}
                  canUndo={(undoStack[rec.id]?.length ?? 0) > 0}
                  isRunningAi={audit.isRunningAi}
                  onUpdateText={(next) => audit.handleUpdateText(rec.id, next)}
                  onUndo={() => audit.handleUndoText(rec.id)}
                  onRestoreOriginal={() => audit.handleRestoreOriginal(rec.id)}
                  onApplySuggestion={audit.handleApplySuggestion}
                  onIgnoreIssue={audit.handleIgnoreIssue}
                  onReopenIssue={audit.handleReopenIssue}
                  onFixRecordMechanical={() => audit.handleFixAllMechanical([rec.id])}
                  onRunAiSingle={() => audit.handleRunAiAudit([rec.id])}
                  onCopy={() => audit.handleCopyText(rec.currentText, `${rec.studentNo}번 ${rec.areaLabel}`)}
                />
              ))}
            </div>
          )}

          <AuditColumnMapperModal
            open={mapperOpen}
            sheet={sheet}
            onClose={() => setMapperOpen(false)}
            onApply={audit.handleRemapColumns}
          />
        </div>
      )}
    </div>
  );
}

export default SummaryAuditWorkspace;
