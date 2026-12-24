import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Loader2, ShieldCheck, Upload } from 'lucide-react';
import { useUiStore } from '../../../stores/useUiStore';
import type { LevelDef } from '../../../types/domain';
import { downloadSampleEvalExcel } from '../../../utils/exportFiles';
import { ModalDialog } from '../../common/ModalDialog';

export const EVAL_UPLOAD_GUIDE_SEEN_KEY = 'vibehong_eval_upload_guide_seen_v1';

export function isEvalUploadGuideSeen(): boolean {
  try {
    return localStorage.getItem(EVAL_UPLOAD_GUIDE_SEEN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setEvalUploadGuideSeen(seen: boolean): void {
  try {
    if (seen) {
      localStorage.setItem(EVAL_UPLOAD_GUIDE_SEEN_KEY, 'true');
    } else {
      localStorage.removeItem(EVAL_UPLOAD_GUIDE_SEEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface EvalUploadGuideModalProps {
  open: boolean;
  levelDef: LevelDef;
  mode?: 'onboarding' | 'manual';
  onClose: () => void;
  onPickFile: () => void;
}

export function EvalUploadGuideModal({
  open,
  levelDef,
  mode = 'manual',
  onClose,
  onPickFile,
}: EvalUploadGuideModalProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(true);
  const setToast = useUiStore((s) => s.setToast);

  useEffect(() => {
    if (open) {
      setDontShowAgain(mode === 'onboarding' ? true : isEvalUploadGuideSeen());
    }
  }, [open, mode]);

  const labels = levelDef.ids.map((id) => levelDef.labels[id]);
  const sampleRows = [
    { no: 1, name: '홍길동', c1: labels[0] || '상', c2: labels[Math.min(1, labels.length - 1)] || '중' },
    { no: 2, name: '김민수', c1: labels[Math.min(1, labels.length - 1)] || '중', c2: labels[0] || '상' },
    { no: 4, name: '이서연', c1: labels[labels.length - 1] || '하', c2: labels[Math.min(2, labels.length - 1)] || '하' },
  ];

  const handleDownloadSample = async () => {
    setIsDownloading(true);
    try {
      const res = await downloadSampleEvalExcel(levelDef);
      setToast({ type: res.ok ? 'success' : 'error', message: res.message });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : '샘플 평가표 생성에 실패했습니다.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="eval-upload-guide-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex-shrink-0">
            <FileSpreadsheet size={18} />
          </div>
          <div>
            <h2
              id="eval-upload-guide-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white"
            >
              평가표 불러오기 사용 방법
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              <strong className="text-indigo-700 dark:text-indigo-300">
                NEIS - 교과평가 - 교과별 평가
              </strong>
              (학생별로 각 영역의 결과가 정리된 파일) 또는 일반 학급 평가표를 올리면 성취기준·평가 내용·번호별 수준을 자동으로 채워줍니다.
            </p>
          </div>
        </div>

        {/* 지원 형식 */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span className="text-slate-500 dark:text-slate-400 mr-1">지원 형식</span>
          {['.xlsx (엑셀)', '.csv', '.hwpx (한글)', '.docx (워드)'].map((fmt) => (
            <span
              key={fmt}
              className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
            >
              {fmt}
            </span>
          ))}
          <span className="text-slate-400 dark:text-slate-500 font-medium">
            · 구형 .xls 선택 시 변환 방법을 바로 안내해 드립니다.
          </span>
        </div>

        {/* 3단계 사용 순서 */}
        <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
          <li className="surface-subtle border rounded-xl p-3 flex gap-2.5">
            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0">
              1
            </span>
            <div>
              <p className="font-bold">상단 성취 수준 표기명을 평가표와 맞추기</p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                현재 설정된{' '}
                <strong className="text-indigo-700 dark:text-indigo-300">
                  {levelDef.mode}단계 ({labels.join(' · ')})
                </strong>{' '}
                표기명과 표 안의 등급 글자가 같아야 자동 인식됩니다. 다른 표현(예: 우수/보통/미흡)을 쓰시면 상단에서 먼저 수정하세요.
              </p>
            </div>
          </li>
          <li className="surface-subtle border rounded-xl p-3 flex gap-2.5">
            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0">
              2
            </span>
            <div>
              <p className="font-bold">열 머리글에 성취기준 코드나 평가 내용을 적어두면 자동 분리</p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                평가 열이 2개 이상이면 <strong className="text-slate-700 dark:text-slate-200">평가요소 카드가 자동으로 여러 개 생성</strong>됩니다. 빠진 번호(예: 3번)는 전학생 번호로 자동 등록됩니다.
              </p>
            </div>
          </li>
          <li className="surface-subtle border rounded-xl p-3 flex gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0">
              3
            </span>
            <div>
              <p className="font-bold flex items-center gap-1">
                <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span>개인정보 열 자동 제외 (브라우저 로컬 처리)</span>
              </p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                <strong>성명·이름·연락처·학교명</strong> 열이 그대로 들어 있어도 괜찮습니다. 파일을 읽는 즉시 브라우저 안에서 제외하고 번호와 수준만 불러옵니다.
              </p>
            </div>
          </li>
        </ol>

        {/* 표 구조 미리보기 */}
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            자동 인식되는 평가표 예시 ({levelDef.mode}단계 기준)
          </p>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-[11px] border-collapse">
              <thead className="bg-indigo-50/80 dark:bg-indigo-950/50 text-slate-700 dark:text-slate-200">
                <tr>
                  <th className="py-1.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-700 text-center">
                    번호
                  </th>
                  <th className="py-1.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-700 text-center text-emerald-700 dark:text-emerald-300">
                    성명 <span className="font-normal">(자동제외)</span>
                  </th>
                  <th className="py-1.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-700 text-left">
                    [6국01-03] 주장과 근거 토론하기
                  </th>
                  <th className="py-1.5 px-2.5 border-b border-slate-200 dark:border-slate-700 text-left">
                    [6국03-04] 주장하는 글 쓰기
                  </th>
                </tr>
              </thead>
              <tbody className="bg-[var(--bg-card)] divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {sampleRows.map((row) => (
                  <tr key={row.no}>
                    <td className="py-1.5 px-2.5 border-r border-slate-200/70 dark:border-slate-700/70 text-center font-bold tabular-nums">
                      {row.no}
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-slate-200/70 dark:border-slate-700/70 text-center text-slate-400 line-through">
                      {row.name}
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-slate-200/70 dark:border-slate-700/70 font-semibold text-indigo-700 dark:text-indigo-300">
                      {row.c1}
                    </td>
                    <td className="py-1.5 px-2.5 font-semibold text-indigo-700 dark:text-indigo-300">
                      {row.c2}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            ※ 위 예시처럼 3번이 비어 있으면 전학생(결번)으로 자동 표시되며, 적용 전 미리보기 창에서 수정할 수 있습니다.
          </p>
        </div>

        {/* 최초 1회 자동 노출 옵션 */}
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none pt-1">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => {
              const next = e.target.checked;
              setDontShowAgain(next);
              if (mode === 'manual') {
                setEvalUploadGuideSeen(next);
              }
            }}
            className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
          />
          <span>업로드 버튼 클릭 시 이 안내를 다시 보지 않고 바로 파일 선택하기</span>
        </label>

        {/* 하단 액션 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
          <button
            type="button"
            onClick={handleDownloadSample}
            disabled={isDownloading}
            className="nav-utility-btn px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            <span>샘플 평가표(.xlsx) 내려받기</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode === 'onboarding') {
                  setEvalUploadGuideSeen(dontShowAgain);
                }
                onClose();
                onPickFile();
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload size={14} />
              <span>파일 선택하여 불러오기</span>
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
