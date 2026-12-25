import { AlertTriangle, CheckCircle2, Printer, ShieldCheck, X } from 'lucide-react';
import type { AuditIssue, ParsedSummarySheet, SummarySheetRecord } from '../../../types/audit';
import type { GradeLevel } from '../../../types/domain';
import { ModalDialog } from '../../common/ModalDialog';

interface AuditCertificateModalProps {
  open: boolean;
  sheet: ParsedSummarySheet | null;
  baselineSheet: ParsedSummarySheet | null;
  records: SummarySheetRecord[];
  issues: AuditIssue[];
  gradeLevel: GradeLevel | null;
  onClose: () => void;
}

export function AuditCertificateModal({
  open,
  sheet,
  baselineSheet,
  records,
  issues,
  gradeLevel,
  onClose,
}: AuditCertificateModalProps) {
  if (!sheet) return null;

  const openIssues = issues.filter((i) => i.status === 'open');
  const errorIssues = openIssues.filter((i) => i.severity === 'error');
  const warnIssues = openIssues.filter((i) => i.severity === 'warn');

  const spacingErrors = openIssues.filter((i) => i.category === 'spacing' || i.category === 'format').length;
  const neisErrors = openIssues.filter((i) => i.category === 'neis').length;
  const byteErrors = openIssues.filter((i) => i.ruleCode === 'BYTE_OVERFLOW').length;
  const emptyErrors = openIssues.filter((i) => i.ruleCode === 'EMPTY_ENTRY').length;
  const dupContentErrors = openIssues.filter(
    (i) => i.category === 'content' || i.category === 'consistency',
  ).length;
  const aiAuditedCount = records.filter((r) => !r.isTransfer && r.aiAudited).length;
  const activeRecordsCount = records.filter((r) => !r.isTransfer).length;
  const transferStudentCount = new Set(records.filter((r) => r.isTransfer).map((r) => r.studentNo)).size;
  const activeStudentCount = Math.max(0, sheet.studentCount - transferStudentCount);

  const isCleanPass = errorIssues.length === 0;
  const nowStr = new Date().toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const checks = [
    { label: '2칸 띄어쓰기 · 문장부호 · 서식 점검', remain: spacingErrors },
    { label: 'NEIS 기재 금지어 · 본문 실명 혼입 점검', remain: neisErrors },
    { label: '영역별 바이트 한도(1500B / 진로 2100B) 준수', remain: byteErrors },
    { label: '미입력(공란) 누락 점검 (전출생 제외)', remain: emptyErrors },
    { label: '과목 불일치 · 성취도 모순 · 중복 기재 점검', remain: dupContentErrors },
  ];

  const recordMap = new Map(records.map((r) => [r.id, r]));

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="audit-cert-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="audit-print-sheet space-y-5">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700 print:border-slate-400">
          <div>
            <p className="text-[11px] font-bold text-teal-700 dark:text-teal-300 uppercase tracking-wider">
              NEIS Summary Verification Report
            </p>
            <h2
              id="audit-cert-title"
              className="text-lg font-black text-slate-900 dark:text-white mt-0.5"
            >
              NEIS 종합일람표 검수 완료 요약 확인서
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              검수 일시: {nowStr} · 대상: 초등학교 {gradeLevel ?? '-'}학년 · 파일: {sheet.fileName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer print:hidden"
          >
            <X size={18} />
          </button>
        </div>

        {/* 종합 판정 배지 */}
        <div
          className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
            isCleanPass
              ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
              : 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
          }`}
        >
          <div className="flex items-center gap-3">
            {isCleanPass ? (
              <CheckCircle2 size={24} className="text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertTriangle size={24} className="text-amber-600 flex-shrink-0" />
            )}
            <div>
              <p className="text-sm font-black">
                {isCleanPass
                  ? '최종 검수 통과 — 필수 수정 오류 0건'
                  : `검수 진행 중 — 필수 수정 ${errorIssues.length}건 · 확인 권장 ${warnIssues.length}건 남음`}
              </p>
              <p className="text-[11px] opacity-85 mt-0.5">
                재적 {activeStudentCount}명
                {transferStudentCount > 0 ? `(전출 ${transferStudentCount}명 제외)` : ''} · 검수 대상{' '}
                {activeRecordsCount}건 · AI 심층 검수 {aiAuditedCount}/{activeRecordsCount}건
                {baselineSheet ? ` · 1학기(${baselineSheet.fileName}) 비교 완료` : ''}
              </p>
            </div>
          </div>
        </div>

        {/* 5대 핵심 체크리스트 */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                <th className="text-left px-3.5 py-2 font-extrabold">핵심 점검 항목</th>
                <th className="text-center px-3 py-2 font-extrabold w-28">결과</th>
              </tr>
            </thead>
            <tbody>
              {checks.map((row) => (
                <tr
                  key={row.label}
                  className="border-t border-slate-200/80 dark:border-slate-700/80"
                >
                  <td className="px-3.5 py-2 font-semibold text-slate-800 dark:text-slate-200">
                    {row.label}
                  </td>
                  <td className="px-3 py-2 text-center font-extrabold tabular-nums">
                    {row.remain === 0 ? (
                      <span className="text-emerald-700 dark:text-emerald-300">통과 (0건)</span>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-300">잔여 {row.remain}건</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 잔여 필수 오류 요약 (있을 경우 상위 12건 표시) */}
        {errorIssues.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
              잔여 필수 수정 항목 요약 ({errorIssues.length}건)
            </h3>
            <div className="max-h-40 overflow-y-auto print:max-h-none rounded-xl border border-rose-200 dark:border-rose-900/70 divide-y divide-rose-100 dark:divide-rose-900/40 text-[11px]">
              {errorIssues.slice(0, 12).map((iss) => {
                const rec = recordMap.get(iss.recordId);
                return (
                  <div key={iss.id} className="px-3 py-1.5 flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {rec ? `${rec.studentNo}번 ${rec.areaLabel}` : iss.recordId}
                    </span>
                    <span className="text-rose-700 dark:text-rose-300 truncate">{iss.title}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 개인정보 비식별 확인 문구 */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <ShieldCheck size={14} className="text-teal-600 flex-shrink-0" />
          <span>
            본 확인서는 학생 성명·주민번호 등 개인정보 열을 로드 즉시 완전 폐기한 비식별(번호 기준) 검수 요약서입니다.
          </span>
        </div>

        {/* 액션 버튼 (인쇄 시 숨김) */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={14} />
            <span>인쇄 / PDF 저장</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
