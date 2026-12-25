import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  ChevronDown,
  ChevronUp,
  Columns,
  Download,
  FileDiff,
  FileSpreadsheet,
  FileText,
  PictureInPicture2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { AuditIssue, ParsedSummarySheet, SummarySheetRecord } from '../../../types/audit';

interface AuditDashboardHeaderProps {
  sheet: ParsedSummarySheet;
  baselineSheet: ParsedSummarySheet | null;
  records: SummarySheetRecord[];
  issues: AuditIssue[];
  filteredRecordIds: string[];
  isRunningAi: boolean;
  onFixAllMechanical: () => void;
  onRunAiAll: () => void;
  onRunAiFiltered: () => void;
  onRunStudentCrossAi: () => void;
  onUploadBaselineFile: (file: File) => void;
  onClearBaseline: () => void;
  onExportChecklist: () => void;
  onExportCorrectedExcel: () => void;
  onExportCorrectedHwpx: () => void;
  onOpenPipCopy: (onlyEdited: boolean) => void;
  onOpenCertificate: () => void;
  isPipOpen: boolean;
  onOpenMapper: () => void;
  onClearSession: () => void;
  lastSavedAt?: string;
  persistenceEnabled?: boolean;
  isPublicPcRestricted?: boolean;
  onTogglePersistence?: () => void;
}

export function AuditDashboardHeader({
  sheet,
  baselineSheet,
  records,
  issues,
  filteredRecordIds,
  isRunningAi,
  onFixAllMechanical,
  onRunAiAll,
  onRunAiFiltered,
  onRunStudentCrossAi,
  onUploadBaselineFile,
  onClearBaseline,
  onExportChecklist,
  onExportCorrectedExcel,
  onExportCorrectedHwpx,
  onOpenPipCopy,
  onOpenCertificate,
  isPipOpen,
  onOpenMapper,
  onClearSession,
  lastSavedAt = '',
  persistenceEnabled = true,
  isPublicPcRestricted = false,
  onTogglePersistence,
}: AuditDashboardHeaderProps) {
  const baselineInputRef = useRef<HTMLInputElement>(null);
  const [kpiCompact, setKpiCompact] = useState(false);
  const openIssues = issues.filter((i) => i.status === 'open');
  const errorCount = openIssues.filter((i) => i.severity === 'error').length;
  const warnCount = openIssues.filter((i) => i.severity === 'warn').length;
  const spacingIssues = openIssues.filter((i) => i.category === 'spacing' || i.category === 'format');
  const spacingCount = spacingIssues.length;
  const spacingAutoFixableCount = spacingIssues.filter((i) => i.autoFixable).length;
  const grammarContentCount = openIssues.filter(
    (i) => i.category === 'grammar' || i.category === 'content',
  ).length;
  const autoFixableCount = openIssues.filter((i) => i.autoFixable).length;
  const editedRecordCount = records.filter((r) => r.originalText !== r.currentText).length;
  const activeRecords = records.filter((r) => !r.isTransfer);
  const activeRecordsCount = activeRecords.length;
  const transferStudentCount = new Set(records.filter((r) => r.isTransfer).map((r) => r.studentNo)).size;
  const activeStudentCount = Math.max(0, sheet.studentCount - transferStudentCount);
  const aiAuditedCount = activeRecords.filter((r) => r.aiAudited).length;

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
                ? `${sheet.strippedPiiSummary.join(', ')} (학생 번호 기준 익명 검수)`
                : '학생 성명은 보관하지 않고 번호 기준으로만 검수합니다.'}
            </span>
            <span className="mx-1.5 opacity-40">·</span>
            {isPublicPcRestricted ? (
              <span className="font-bold text-amber-800 dark:text-amber-200">
                공용 PC 보안 모드 (메모리 전용 · 저장소 미보관)
              </span>
            ) : persistenceEnabled ? (
              <span className="font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
                {lastSavedAt ? `익명 임시저장 ${lastSavedAt}` : '익명 임시저장 켜짐'}
              </span>
            ) : (
              <span className="opacity-80">메모리 전용 (임시저장 꺼짐)</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {!isPublicPcRestricted && onTogglePersistence && (
            <button
              type="button"
              onClick={onTogglePersistence}
              className="px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-700 bg-white/80 dark:bg-slate-900/60 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 text-teal-800 dark:text-teal-200 font-bold inline-flex items-center gap-1 cursor-pointer"
              title="성명이 폐기된 익명 검수 진행 상태를 브라우저 IndexedDB에 자동 보관할지 설정합니다"
            >
              <span>{persistenceEnabled ? '임시저장 끄기' : '임시저장 켜기'}</span>
            </button>
          )}
          <input
            ref={baselineInputRef}
            type="file"
            accept=".xlsx,.xls,.pdf,.hwpx,.docx,.csv"
            aria-label="1학기 비교 기준 종합일람표 업로드"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadBaselineFile(f);
              e.target.value = '';
            }}
          />
          {baselineSheet ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 font-bold">
              <FileDiff size={12} />
              <span className="max-w-[140px] truncate" title={baselineSheet.fileName}>
                1학기 비교 중
              </span>
              <button
                type="button"
                onClick={onClearBaseline}
                aria-label="1학기 비교 해제"
                className="hover:text-rose-600 cursor-pointer"
              >
                <X size={12} />
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => baselineInputRef.current?.click()}
              className="px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white/80 dark:bg-slate-900/60 hover:bg-indigo-50 text-indigo-800 dark:text-indigo-200 font-bold inline-flex items-center gap-1 cursor-pointer"
              title="1학기 종합일람표를 올려 2학기 복붙 여부를 자동 대조합니다"
            >
              <FileDiff size={12} />
              <span>1학기 비교</span>
            </button>
          )}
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
            onClick={() => setKpiCompact((v) => !v)}
            aria-expanded={!kpiCompact}
            className="px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-700 bg-white/80 dark:bg-slate-900/60 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 text-teal-800 dark:text-teal-200 font-bold inline-flex items-center gap-1 cursor-pointer"
            title="상단 요약 카드를 접어 검수 목록을 더 넓게 봅니다"
          >
            {kpiCompact ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
            <span>{kpiCompact ? '요약 펼치기' : '요약 접기'}</span>
          </button>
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

      {/* KPI 요약 카드 (접기 가능) */}
      {kpiCompact ? (
        <div className="surface-subtle border rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            재적 {activeStudentCount}명
            {transferStudentCount > 0 ? `(전출 ${transferStudentCount}명 제외)` : ''} · {activeRecordsCount}건
          </span>
          <span className="font-extrabold text-rose-600 dark:text-rose-300">필수 수정 {errorCount}건</span>
          <span className="font-extrabold text-amber-700 dark:text-amber-300">확인 권장 {warnCount}건</span>
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            띄어쓰기·서식 {spacingCount}건
          </span>
          <span className="font-semibold text-indigo-600 dark:text-indigo-300">
            AI 심층 {aiAuditedCount}/{activeRecordsCount}
          </span>
          <span className="font-bold text-emerald-700 dark:text-emerald-300">
            수정 반영 {editedRecordCount}건
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="surface-subtle border rounded-2xl p-3">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">검수 대상</p>
            <p className="text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {activeStudentCount}명 · {activeRecordsCount}건
            </p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5" title={sheet.fileName}>
              {transferStudentCount > 0 ? `전출 ${transferStudentCount}명 제외 · ` : ''}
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
              {autoFixableCount > spacingAutoFixableCount
                ? `서식 ${spacingAutoFixableCount}건 · 전체 자동 ${autoFixableCount}건`
                : `자동 교정 가능 ${spacingAutoFixableCount}건`}
            </p>
          </div>

          <div className="surface-subtle border rounded-2xl p-3">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">문법·내용 오류</p>
            <p className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {grammarContentCount}건
            </p>
            <p className="text-[10px] text-indigo-600 dark:text-indigo-300 font-semibold">
              AI 심층 완료 {aiAuditedCount}/{activeRecordsCount}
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
      )}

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
            <span>2단계 AI 내용·문법 심층 검수</span>
          </button>

          {sheet.areas.length >= 2 && (
            <button
              type="button"
              onClick={onRunStudentCrossAi}
              disabled={isRunningAi}
              className="px-3 py-2 rounded-xl border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/50 text-violet-800 dark:text-violet-200 hover:bg-violet-100 disabled:opacity-45 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              title="학생 1명의 교과·창체·행발 전체를 묶어 영역 간 성향 모순·중복을 진단합니다"
            >
              <Sparkles size={13} />
              <span>학생 교차 일관성 AI 검수</span>
            </button>
          )}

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
            onClick={() => onOpenPipCopy(editedRecordCount > 0)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              isPipOpen
                ? 'bg-teal-700 text-white border-teal-700'
                : 'border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100 text-teal-800 dark:text-teal-200'
            }`}
            title="수정된 항목을 NEIS 창 위에 항상 띄워두고 1클릭으로 복사합니다"
          >
            <PictureInPicture2 size={13} />
            <span>
              미니 복사 창 {editedRecordCount > 0 ? `(수정본 ${editedRecordCount}건)` : `(전체 ${records.length}건)`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCertificate}
            className="px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            title="결재·동학년 교차검토용 익명 검수 완료 확인서를 출력하거나 PDF로 저장합니다"
          >
            <Award size={13} />
            <span>검수 확인서 출력</span>
          </button>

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
