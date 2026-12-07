import { useMemo, useState } from 'react';
import { Columns, X } from 'lucide-react';
import type { ManualColumnMapping, ParsedSummarySheet } from '../../../types/audit';
import { ModalDialog } from '../../common/ModalDialog';

interface AuditColumnMapperModalProps {
  open: boolean;
  sheet: ParsedSummarySheet | null;
  onClose: () => void;
  onApply: (mapping: ManualColumnMapping) => boolean;
}

export function AuditColumnMapperModal({
  open,
  sheet,
  onClose,
  onApply,
}: AuditColumnMapperModalProps) {
  const tables = sheet?.sanitizedRawTables ?? [];
  const [tableIndex, setTableIndex] = useState(0);
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [layout, setLayout] = useState<'wide-matrix' | 'long-table'>('wide-matrix');
  const [studentNoCol, setStudentNoCol] = useState(0);
  const [areaCol, setAreaCol] = useState(1);
  const [contentCol, setContentCol] = useState(2);
  const [selectedAreaCols, setSelectedAreaCols] = useState<number[]>([]);

  const activeTable = tables[tableIndex] ?? [];
  const headerRow = activeTable[headerRowIndex] ?? [];
  const colOptions = useMemo(
    () =>
      headerRow.map((h, idx) => ({
        idx,
        label: h.trim() ? `${idx + 1}열: ${h.trim().slice(0, 24)}` : `${idx + 1}열 (빈 헤더)`,
      })),
    [headerRow],
  );

  const toggleAreaCol = (idx: number) => {
    setSelectedAreaCols((prev) =>
      prev.includes(idx) ? prev.filter((c) => c !== idx) : [...prev, idx].sort((a, b) => a - b),
    );
  };

  if (!sheet || tables.length === 0) return null;

  return (
    <ModalDialog open={open} onClose={onClose} titleId="audit-col-mapper-title" maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <Columns size={17} className="text-teal-600" />
            <h3 id="audit-col-mapper-title" className="text-sm font-extrabold text-slate-900 dark:text-white">
              종합일람표 열 매핑 수동 보정 (개인정보 열 이미 제거됨)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {tables.length > 1 && (
            <label className="space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-200">시트 / 표 선택</span>
              <select
                value={tableIndex}
                onChange={(e) => {
                  setTableIndex(Number(e.target.value));
                  setHeaderRowIndex(0);
                  setSelectedAreaCols([]);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {tables.map((_, idx) => (
                  <option key={idx} value={idx}>
                    표 {idx + 1} ({tables[idx].length}행)
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-200">헤더(제목) 행 번호</span>
            <select
              value={headerRowIndex}
              onChange={(e) => {
                setHeaderRowIndex(Number(e.target.value));
                setSelectedAreaCols([]);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {activeTable.slice(0, 6).map((row, idx) => (
                <option key={idx} value={idx}>
                  {idx + 1}행: {row.filter(Boolean).slice(0, 3).join(' | ').slice(0, 28)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-200">표 구조 형태</span>
            <select
              value={layout}
              onChange={(e) => setLayout(e.target.value as 'wide-matrix' | 'long-table')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="wide-matrix">가로형 (행=학생, 열=과목/영역)</option>
              <option value="long-table">세로형 (번호 | 교과/영역 | 내용)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-200">학생 번호 열</span>
            <select
              value={studentNoCol}
              onChange={(e) => setStudentNoCol(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {colOptions.map((c) => (
                <option key={c.idx} value={c.idx}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          {layout === 'long-table' && (
            <>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">교과·영역명 열</span>
                <select
                  value={areaCol}
                  onChange={(e) => setAreaCol(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {colOptions.map((c) => (
                    <option key={c.idx} value={c.idx}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-200">세부 내용 열</span>
                <select
                  value={contentCol}
                  onChange={(e) => setContentCol(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {colOptions.map((c) => (
                    <option key={c.idx} value={c.idx}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>

        {layout === 'wide-matrix' && (
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              검수할 서술 영역 열 선택 (비워두면 번호 열 외 서술 열 자동 선택)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {colOptions
                .filter((c) => c.idx !== studentNoCol)
                .map((c) => {
                  const checked = selectedAreaCols.includes(c.idx);
                  return (
                    <button
                      key={c.idx}
                      type="button"
                      onClick={() => toggleAreaCol(c.idx)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* 익명 미리보기 테이블 (상위 4행) */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-[11px] border-collapse">
            <tbody>
              {activeTable.slice(headerRowIndex, headerRowIndex + 4).map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={
                    rIdx === 0
                      ? 'bg-slate-100 dark:bg-slate-800 font-bold'
                      : 'border-t border-slate-200 dark:border-slate-700'
                  }
                >
                  {row.slice(0, 8).map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-2 py-1.5 max-w-[140px] truncate border-r border-slate-200 dark:border-slate-700 last:border-r-0"
                    >
                      {cell.trim() || '-'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => {
              const ok = onApply({
                tableIndex,
                headerRowIndex,
                layout,
                studentNoCol,
                areaCol: layout === 'long-table' ? areaCol : undefined,
                contentCol: layout === 'long-table' ? contentCol : undefined,
                selectedAreaCols:
                  layout === 'wide-matrix' && selectedAreaCols.length > 0
                    ? selectedAreaCols
                    : undefined,
              });
              if (ok) onClose();
            }}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
          >
            매핑 적용 및 다시 검수
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
