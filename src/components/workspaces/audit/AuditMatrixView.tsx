import { useMemo } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { AuditIssue, SummarySheetRecord } from '../../../types/audit';

interface AuditMatrixViewProps {
  records: SummarySheetRecord[];
  areas: string[];
  issuesByRecord: Map<string, AuditIssue[]>;
  copiedRecordIds: Record<string, boolean>;
  onSelectRecord: (recordId: string) => void;
}

export function AuditMatrixView({
  records,
  areas,
  issuesByRecord,
  copiedRecordIds,
  onSelectRecord,
}: AuditMatrixViewProps) {
  const { studentNumbers, gridMap } = useMemo(() => {
    const nums = [...new Set(records.map((r) => r.studentNo))].sort((a, b) => a - b);
    const map = new Map<string, SummarySheetRecord>();
    for (const r of records) {
      map.set(`${r.studentNo}::${r.areaLabel}`, r);
    }
    return { studentNumbers: nums, gridMap: map };
  }, [records]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 px-1">
        <span className="font-semibold">
          셀을 클릭하면 해당 학생·영역 카드로 바로 이동해 상세 오류를 수정할 수 있습니다.
        </span>
        <div className="flex flex-wrap items-center gap-2.5 font-bold">
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-rose-500 inline-block" /> 필수 수정
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-amber-400 inline-block" /> 확인 권장
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> 정상/수정완료
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-slate-300 dark:bg-slate-700 inline-block" /> 전출/해당없음
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/80">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200">
              <th className="sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-center font-extrabold border-b border-r border-slate-200 dark:border-slate-700 w-16">
                번호
              </th>
              {areas.map((area) => (
                <th
                  key={area}
                  className="px-2.5 py-2.5 text-center font-extrabold border-b border-r border-slate-200 dark:border-slate-700 last:border-r-0 min-w-[92px] max-w-[140px] truncate"
                  title={area}
                >
                  {area}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {studentNumbers.map((no) => (
              <tr
                key={no}
                className="border-b border-slate-200/70 dark:border-slate-800 last:border-b-0 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2 text-center font-black tabular-nums border-r border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
                  {no}번
                </td>
                {areas.map((area) => {
                  const rec = gridMap.get(`${no}::${area}`);
                  if (!rec) {
                    return (
                      <td
                        key={area}
                        className="px-2 py-2 text-center text-slate-300 dark:text-slate-700 border-r border-slate-200/70 dark:border-slate-800 last:border-r-0"
                      >
                        -
                      </td>
                    );
                  }
                  if (rec.isTransfer) {
                    return (
                      <td
                        key={area}
                        className="px-2 py-1.5 text-center border-r border-slate-200/70 dark:border-slate-800 last:border-r-0"
                      >
                        <span className="inline-block px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold">
                          전출
                        </span>
                      </td>
                    );
                  }

                  const openIssues = (issuesByRecord.get(rec.id) ?? []).filter((i) => i.status === 'open');
                  const errorCnt = openIssues.filter((i) => i.severity === 'error').length;
                  const warnCnt = openIssues.filter((i) => i.severity === 'warn').length;
                  const isEdited = rec.originalText !== rec.currentText;
                  const isCopied = Boolean(copiedRecordIds[rec.id]);

                  const cellCls =
                    errorCnt > 0
                      ? 'bg-rose-100 hover:bg-rose-200 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:hover:bg-rose-900/70 dark:text-rose-200 dark:border-rose-800'
                      : warnCnt > 0
                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:hover:bg-amber-900/70 dark:text-amber-200 dark:border-amber-800'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 dark:text-emerald-200 dark:border-emerald-800';

                  return (
                    <td
                      key={area}
                      className="px-1.5 py-1.5 text-center border-r border-slate-200/70 dark:border-slate-800 last:border-r-0"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectRecord(rec.id)}
                        title={`${no}번 ${area}: ${
                          openIssues.length > 0
                            ? openIssues.map((i) => i.title).join(', ')
                            : isEdited
                              ? '수정 완료'
                              : '정상'
                        }`}
                        className={`w-full px-2 py-1.5 rounded-lg border text-[11px] font-extrabold tabular-nums inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${cellCls}`}
                      >
                        {errorCnt > 0 ? (
                          <span>오류 {errorCnt}</span>
                        ) : warnCnt > 0 ? (
                          <span>권장 {warnCnt}</span>
                        ) : (
                          <>
                            <CheckCircle2 size={12} />
                            <span>{isCopied ? '복사됨' : isEdited ? '수정됨' : '정상'}</span>
                          </>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
