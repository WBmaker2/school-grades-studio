import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import { useDocumentPip } from '../../../hooks/useDocumentPip';
import { useSummaryAudit } from '../../../hooks/useSummaryAudit';
import type { GeminiRequestConfig } from '../../../services/geminiClient';
import { useAuditStore } from '../../../stores/useAuditStore';
import { useUiStore } from '../../../stores/useUiStore';
import { useWorkspaceStore } from '../../../stores/useWorkspaceStore';
import type { AuditIssue } from '../../../types/audit';
import { PipQuickCopyPortal } from '../../common/PipQuickCopyPortal';
import type { QuickCopyItem } from '../../common/QuickCopyList';
import { AuditCertificateModal } from './AuditCertificateModal';
import { AuditColumnMapperModal } from './AuditColumnMapperModal';
import { AuditDashboardHeader } from './AuditDashboardHeader';
import { AuditFilterBar } from './AuditFilterBar';
import { AuditMatrixView } from './AuditMatrixView';
import { AuditRecordCard } from './AuditRecordCard';
import { AuditUploadPanel } from './AuditUploadPanel';

const AUDIT_PAGE_SIZE = 25;

interface SummaryAuditWorkspaceProps {
  config: GeminiRequestConfig;
}

export function SummaryAuditWorkspace({ config }: SummaryAuditWorkspaceProps) {
  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const sheet = useAuditStore((s) => s.sheet);
  const baselineSheet = useAuditStore((s) => s.baselineSheet);
  const baselineTextByRecordId = useAuditStore((s) => s.baselineTextByRecordId);
  const records = useAuditStore((s) => s.records);
  const issues = useAuditStore((s) => s.issues);
  const filters = useAuditStore((s) => s.filters);
  const showWhitespaceMarkers = useAuditStore((s) => s.showWhitespaceMarkers);
  const undoStack = useAuditStore((s) => s.undoStack);
  const copiedRecordIds = useAuditStore((s) => s.copiedRecordIds);
  const lastSavedAt = useAuditStore((s) => s.lastSavedAt);
  const persistenceEnabled = useAuditStore((s) => s.persistenceEnabled);
  const isPublicPcRestricted = useAuditStore((s) => s.isPublicPcRestricted);
  const setFilters = useAuditStore((s) => s.setFilters);
  const resetFilters = useAuditStore((s) => s.resetFilters);
  const toggleWhitespaceMarkers = useAuditStore((s) => s.toggleWhitespaceMarkers);
  const markRecordCopied = useAuditStore((s) => s.markRecordCopied);
  const setPersistenceEnabled = useAuditStore((s) => s.setPersistenceEnabled);
  const setToast = useUiStore((s) => s.setToast);

  const audit = useSummaryAudit({ config });
  const pip = useDocumentPip();
  const [mapperOpen, setMapperOpen] = useState(false);
  const [certificateOpen, setCertificateOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'matrix'>('list');
  const [focusedRecordId, setFocusedRecordId] = useState<string | null>(null);
  const [pipOnlyEdited, setPipOnlyEdited] = useState(true);
  const windowScopeKey = `${sheet?.fileName ?? ''}|${filters.area}|${filters.category}|${filters.severity}|${filters.search}|${filters.onlyWithIssues}|${filters.hideResolved}`;
  const [windowState, setWindowState] = useState({ key: windowScopeKey, limit: AUDIT_PAGE_SIZE });
  const visibleLimit = windowState.key === windowScopeKey ? windowState.limit : AUDIT_PAGE_SIZE;
  const setVisibleLimit = (next: number | ((prev: number) => number)) => {
    setWindowState((cur) => {
      const base = cur.key === windowScopeKey ? cur.limit : AUDIT_PAGE_SIZE;
      return {
        key: windowScopeKey,
        limit: typeof next === 'function' ? next(base) : next,
      };
    });
  };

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
  const visibleRecords = useMemo(
    () => filteredRecords.slice(0, visibleLimit),
    [filteredRecords, visibleLimit],
  );
  const remainingRecordCount = Math.max(0, filteredRecords.length - visibleRecords.length);

  const pipItems: QuickCopyItem[] = useMemo(() => {
    const source = pipOnlyEdited
      ? records.filter((r) => r.originalText !== r.currentText && r.currentText.trim().length > 0)
      : records.filter((r) => !r.isTransfer && r.currentText.trim().length > 0);
    return source.map((r) => ({
      key: r.id,
      copyKey: r.id,
      studentNo: r.studentNo,
      areaLabel: r.areaLabel,
      text: r.currentText,
    }));
  }, [pipOnlyEdited, records]);

  const handleOpenPipCopy = async (onlyEdited: boolean) => {
    setPipOnlyEdited(onlyEdited);
    const ok = await pip.openPip('종합일람표 수정본 미니 복사 창');
    if (!ok) {
      setToast({
        type: 'error',
        message: '미니 복사 창을 열지 못했습니다. 브라우저 팝업 차단을 허용해주세요.',
      });
    }
  };

  const handleJumpToRecord = (recordId: string) => {
    resetFilters();
    setViewMode('list');
    const targetIdx = records.findIndex((r) => r.id === recordId);
    if (targetIdx >= AUDIT_PAGE_SIZE) {
      const resetKey = `${sheet?.fileName ?? ''}|all|all|all||false|true`;
      setWindowState({ key: resetKey, limit: targetIdx + 10 });
    }
    setFocusedRecordId(recordId);
    window.setTimeout(() => {
      document.getElementById(`audit-card-${recordId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
    window.setTimeout(() => {
      setFocusedRecordId((cur) => (cur === recordId ? null : cur));
    }, 2400);
  };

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
            baselineSheet={baselineSheet}
            records={records}
            issues={issues}
            filteredRecordIds={filteredRecordIds}
            isRunningAi={audit.isRunningAi}
            onFixAllMechanical={() => audit.handleFixAllMechanical(null)}
            onRunAiAll={() => audit.handleRunAiAudit()}
            onRunAiFiltered={() => audit.handleRunAiAudit(filteredRecordIds)}
            onRunStudentCrossAi={() => void audit.handleRunStudentCrossAudit()}
            onUploadBaselineFile={(file) => void audit.handleUploadBaselineFile(file)}
            onClearBaseline={audit.handleClearBaseline}
            onExportChecklist={audit.handleExportChecklist}
            onExportCorrectedExcel={audit.handleExportCorrectedExcel}
            onExportCorrectedHwpx={audit.handleExportCorrectedHwpx}
            onOpenPipCopy={(onlyEdited) => void handleOpenPipCopy(onlyEdited)}
            onOpenCertificate={() => setCertificateOpen(true)}
            isPipOpen={pip.isOpen}
            onOpenMapper={() => setMapperOpen(true)}
            onClearSession={() => {
              pip.closePip();
              audit.handleClearSession();
            }}
            lastSavedAt={lastSavedAt}
            persistenceEnabled={persistenceEnabled}
            isPublicPcRestricted={isPublicPcRestricted}
            onTogglePersistence={() => {
              const next = !persistenceEnabled;
              setPersistenceEnabled(next);
              setToast({
                type: 'info',
                message: next
                  ? '익명 검수 임시저장을 켰습니다. 새로고침해도 작업이 유지됩니다.'
                  : '임시저장을 끄고 브라우저 저장소의 검수 데이터를 즉시 삭제했습니다.',
              });
            }}
          />

          <AuditFilterBar
            filters={filters}
            areas={sheet.areas}
            showWhitespaceMarkers={showWhitespaceMarkers}
            viewMode={viewMode}
            totalCount={records.length}
            visibleCount={filteredRecords.length}
            onChangeFilters={setFilters}
            onResetFilters={resetFilters}
            onToggleWhitespaceMarkers={toggleWhitespaceMarkers}
            onChangeViewMode={setViewMode}
          />

          {viewMode === 'matrix' ? (
            <AuditMatrixView
              records={records}
              areas={sheet.areas}
              issuesByRecord={issuesByRecord}
              copiedRecordIds={copiedRecordIds}
              onSelectRecord={handleJumpToRecord}
            />
          ) : filteredRecords.length === 0 ? (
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
              {visibleRecords.map((rec) => (
                <AuditRecordCard
                  key={rec.id}
                  record={rec}
                  issues={issuesByRecord.get(rec.id) ?? []}
                  showWhitespaceMarkers={showWhitespaceMarkers}
                  canUndo={(undoStack[rec.id]?.length ?? 0) > 0}
                  isRunningAi={audit.isRunningAi}
                  isBusyAiFix={audit.busyAiFixRecordId === rec.id}
                  isCopied={Boolean(copiedRecordIds[rec.id])}
                  isFocused={focusedRecordId === rec.id}
                  baselineText={baselineTextByRecordId[rec.id]}
                  onUpdateText={(next) => audit.handleUpdateText(rec.id, next)}
                  onUndo={() => audit.handleUndoText(rec.id)}
                  onRestoreOriginal={() => audit.handleRestoreOriginal(rec.id)}
                  onApplySuggestion={audit.handleApplySuggestion}
                  onIgnoreIssue={audit.handleIgnoreIssue}
                  onReopenIssue={audit.handleReopenIssue}
                  onFixRecordMechanical={() => audit.handleFixAllMechanical([rec.id])}
                  onRunAiSingle={() => audit.handleRunAiAudit([rec.id])}
                  onAiFixRecord={(mode) => void audit.handleAiFixRecord(rec.id, mode)}
                  onCopy={() =>
                    audit.handleCopyText(rec.currentText, `${rec.studentNo}번 ${rec.areaLabel}`, rec.id)
                  }
                />
              ))}

              {remainingRecordCount > 0 && (
                <div className="surface-subtle border rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                    빠른 화면 응답을 위해 {visibleRecords.length} / {filteredRecords.length}건을 표시 중입니다.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((cur) => cur + AUDIT_PAGE_SIZE)}
                      className="px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronDown size={13} />
                      <span>
                        {Math.min(AUDIT_PAGE_SIZE, remainingRecordCount)}건 더 보기 (남은{' '}
                        {remainingRecordCount}건)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleLimit(filteredRecords.length)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold cursor-pointer"
                    >
                      전체 {filteredRecords.length}건 펼치기
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <PipQuickCopyPortal
            mountNode={pip.mountNode}
            pipWindow={pip.pipWindow}
            isFallbackPopup={pip.isFallbackPopup}
            items={pipItems}
            byteLimit={1500}
            copiedIds={copiedRecordIds}
            accentTone="teal"
            title={pipOnlyEdited ? '수정본 미니 복사 창' : '종합일람표 미니 복사 창'}
            onMarkCopied={markRecordCopied}
            onClose={pip.closePip}
          />

          <AuditColumnMapperModal
            open={mapperOpen}
            sheet={sheet}
            onClose={() => setMapperOpen(false)}
            onApply={audit.handleRemapColumns}
          />

          <AuditCertificateModal
            open={certificateOpen}
            sheet={sheet}
            baselineSheet={baselineSheet}
            records={records}
            issues={issues}
            gradeLevel={gradeLevel}
            onClose={() => setCertificateOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export default SummaryAuditWorkspace;
