import {
  AlertCircle,
  AlertTriangle,
  Columns,
  Download,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { AuditIssue, ParsedSummarySheet, SummarySheetRecord } from '../../../types/audit';

interface AuditDashboardHeaderProps {
  sheet: ParsedSummarySheet;
  records: SummarySheetRecord[];
  issues: AuditIssue[];
  filteredRecordIds: string[];
  isRunningAi: boolean;
  onFixAllMechanical: () => void;
  onRunAiAll: () => void;
  onRunAiFiltered: () => void;
  onExportChecklist: () => void;
  onExportCorrectedExcel: () => void;
  onExportCorrectedHwpx: () => void;
  onOpenMapper: () => void;
  onClearSession: () => void;
}

export function AuditDashboardHeader({
  sheet,
  records,
  issues,
  filteredRecordIds,
  isRunningAi,
  onFixAllMechanical,
  onRunAiAll,
  onRunAiFiltered,
  onExportChecklist,
  onExportCorrectedExcel,
  onExportCorrectedHwpx,
  onOpenMapper,
  onClearSession,
}: AuditDashboardHeaderProps) {
  const openIssues = issues.filter((i) => i.status === 'open');
  const errorCount = openIssues.filter((i) => i.severity === 'error').length;
  const warnCount = openIssues.filter((i) => i.severity === 'warn').length;
  const spacingCount = openIssues.filter((i) => i.category === 'spacing' || i.category === 'format').length;
  const grammarContentCount = openIssues.filter(
    (i) => i.category === 'grammar' || i.category === 'content',
  ).length;
  const autoFixableCount = openIssues.filter((i) => i.autoFixable).length;
  const editedRecordCount = records.filter((r) => r.originalText !== r.currentText).length;
  const aiAuditedCount = records.filter((r) => r.aiAudited).length;

  return (
    <div className="space-y-3.5">
      {/* 개인정보 즉시 폐기 안내 배너 */}
      <div className="rounded-2xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/75 dark:bg-teal-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-950 dark:text-teal-100">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck size={16} className="text-teal-700 dark:text-teal-300 flex-shrink-0" />
          <div className="min-w-0">
            <span className="font-extrabold">개인정보 보호 적용됨</span>
            <span className="mx-1.5 opacity-40">·</span>
            <span className="opacity-90">
              {sheet.strippedPiiSummary.length > 0
                ? `${sheet.strippedPiiSummary.join(', ')} (학생 번호 기준으로만 검수 · 저장소 미보관)`
                : '학생 성명은 보관하지 않고 번호 기준으로만 검수합니다 (현재 탭 메모리 전용 · 저장소 미보관).'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {sheet.sanitizedRawTables.length > 0 && (
            <button
              type="button"
              onClick={onOpenMapper}
              className="px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-700 bg-white/80 dark:bg-slate-900/60 hover:bg-white text-teal-800 dark:text-teal-200 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Columns size={12} />
              <span>열 매핑 보정</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClearSession}
            className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
            title="메모리에서 일람표를 완전히 비우고 새 파일을 올립니다"
          >
            <RotateCcw size={12} />
            <span>새 파일 올리기</span>
          </button>
        </div>
      </div>

      {sheet.parseWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2 text-[11px] text-amber-900 dark:text-amber-100 space-y-0.5">
          {sheet.parseWarnings.map((w, idx) => (
            <p key={idx}>• {w}</p>
          ))}
        </div>
      )}

      {/* KPI 요약 카드 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="surface-subtle border rounded-2xl p-3">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">검수 대상</p>
          <p className="text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
            {sheet.studentCount}명 · {records.length}건
          </p>
          <p className="text-[10px] text-slate-400 truncate mt-0.5" title={sheet.fileName}>
            {sheet.fileName}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/25 p-3">
          <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1">
            <AlertCircle size={12} />
            <span>필수 수정</span>
          </p>
          <p className="text-xl font-black text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
            {errorCount}건
          </p>
          <p className="text-[10px] text-rose-600/80 dark:text-rose-400">2칸 공백·금지어·공란·중복</p>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25 p-3">
          <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
            <AlertTriangle size={12} />
            <span>확인 권장</span>
          </p>
          <p className="text-xl font-black text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
            {warnCount}건
          </p>
          <p className="text-[10px] text-amber-700/80 dark:text-amber-400">어미·오탈자·유사·연도</p>
        </div>

        <div className="surface-subtle border rounded-2xl p-3">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">띄어쓰기·서식</p>
          <p className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
            {spacingCount}건
          </p>
          <p className="text-[10px] text-teal-700 dark:text-teal-300 font-semibold">
            자동 교정 가능 {autoFixableCount}건
          </p>
        </div>

        <div className="surface-subtle border rounded-2xl p-3">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">문법·내용 오류</p>
          <p className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
            {grammarContentCount}건
          </p>
          <p className="text-[10px] text-indigo-600 dark:text-indigo-300 font-semibold">
            AI 심층 완료 {aiAuditedCount}/{records.length}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 p-3">
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">수정 반영</p>
          <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
            {editedRecordCount}건
          </p>
          <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400">NEIS 붙여넣기 준비됨</p>
        </div>
      </div>

      {/* 주요 액션 바 */}
      <div className="surface-subtle border rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onFixAllMechanical}
            disabled={autoFixableCount === 0}
            className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Wand2 size={14} />
            <span>공백·서식 오류 일괄 수정 ({autoFixableCount}건)</span>
          </button>

          <button
            type="button"
            onClick={onRunAiAll}
            disabled={isRunningAi}
            className="px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Sparkles size={14} />
            <span>2단계 AI 내용·문법 심층 검수 (전체)</span>
          </button>

          {filteredRecordIds.length > 0 && filteredRecordIds.length < records.length && (
            <button
              type="button"
              onClick={onRunAiFiltered}
              disabled={isRunningAi}
              className="px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Sparkles size={13} />
              <span>필터된 {filteredRecordIds.length}건만 AI 검수</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onExportChecklist}
            disabled={openIssues.length === 0}
            className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-45 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            title="NEIS 화면 옆에 띄워놓고 수정할 오류 항목만 엑셀로 저장합니다"
          >
            <Download size={13} />
            <span>오류 체크리스트 (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={onExportCorrectedExcel}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <FileSpreadsheet size={13} className="text-emerald-600" />
            <span>수정본 (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={onExportCorrectedHwpx}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <FileText size={13} className="text-sky-600" />
            <span>수정본 (.hwpx)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
