import { Fragment, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, FileSpreadsheet, RefreshCw, Sparkles, Upload } from 'lucide-react';
import type { LevelDef, LevelMode } from '../../../types/domain';
import type { LevelCandidateSuggestion } from '../../../utils/evalLevelDetect';
import { getLevelIdsForMode } from '../../../utils/evalLevelDetect';
import { normalizeCell } from '../../../utils/text';
import { ModalDialog } from '../../common/ModalDialog';

export type EvalUploadIssueState =
  | {
      kind: 'xls-unsupported';
      itemId: string;
      fileName: string;
    }
  | {
      kind: 'level-mismatch';
      itemId: string;
      fileName: string;
      suggestion: LevelCandidateSuggestion;
      hasPartialMeta: boolean;
    };

interface EvalUploadIssueModalProps {
  issue: EvalUploadIssueState | null;
  levelDef: LevelDef;
  onClose: () => void;
  onRetryPickFile: (itemId: string) => void;
  onApplyLevelsAndReparse: (mode: LevelMode, labels: string[]) => void;
  onContinueWithPartialMeta: () => void;
}

export function EvalUploadIssueModal({
  issue,
  levelDef,
  onClose,
  onRetryPickFile,
  onApplyLevelsAndReparse,
  onContinueWithPartialMeta,
}: EvalUploadIssueModalProps) {
  const [editMode, setEditMode] = useState<LevelMode>('4');
  const [editLabels, setEditLabels] = useState<string[]>([]);

  useEffect(() => {
    if (issue?.kind === 'level-mismatch') {
      setEditMode(issue.suggestion.mode);
      setEditLabels([...issue.suggestion.labels]);
    }
  }, [issue]);

  const targetIds = useMemo(() => getLevelIdsForMode(editMode), [editMode]);
  const normalizedLabels = useMemo(
    () => targetIds.map((id, idx) => normalizeCell(editLabels[idx] || id)),
    [targetIds, editLabels],
  );
  const hasDuplicates = useMemo(
    () => new Set(normalizedLabels).size !== normalizedLabels.length,
    [normalizedLabels],
  );
  const hasEmpty = useMemo(
    () => targetIds.some((_, idx) => !(editLabels[idx] ?? '').trim()),
    [targetIds, editLabels],
  );

  if (!issue) return null;

  if (issue.kind === 'xls-unsupported') {
    return (
      <ModalDialog
        open
        onClose={onClose}
        titleId="eval-upload-issue-xls-title"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex-shrink-0">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h2
                id="eval-upload-issue-xls-title"
                className="text-lg font-extrabold text-slate-900 dark:text-white"
              >
                구형 엑셀(.xls) 파일 변환 안내
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                선택한 파일: <strong className="text-slate-700 dark:text-slate-200">{issue.fileName}</strong>
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            NEIS에서 내려받은 구형 <strong>.xls</strong> 파일은 브라우저에서 바로 읽을 수 없습니다. 아래 순서대로{' '}
            <strong>.xlsx</strong>로 다시 저장한 뒤 올려주세요.
          </p>

          <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
            <li className="surface-subtle border rounded-xl p-3 flex gap-2.5">
              <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0">
                1
              </span>
              <span>
                내려받은 <strong>{issue.fileName}</strong> 파일을 <strong>Microsoft Excel</strong>로 엽니다.
              </span>
            </li>
            <li className="surface-subtle border rounded-xl p-3 flex gap-2.5">
              <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0">
                2
              </span>
              <span>
                상단 메뉴에서 <strong>[파일] → [다른 이름으로 저장]</strong>을 선택합니다.
              </span>
            </li>
            <li className="surface-subtle border rounded-xl p-3 flex gap-2.5">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0">
                3
              </span>
              <span>
                파일 형식을 <strong>Excel 통합 문서(.xlsx)</strong>로 바꿔 저장한 뒤 아래 버튼으로 다시 선택합니다.
              </span>
            </li>
          </ol>

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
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
                const targetId = issue.itemId;
                onClose();
                onRetryPickFile(targetId);
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload size={14} />
              <span>변환한 파일 다시 선택</span>
            </button>
          </div>
        </div>
      </ModalDialog>
    );
  }

  const currentLabels = levelDef.ids.map((id) => levelDef.labels[id]);

  return (
    <ModalDialog
      open
      onClose={onClose}
      titleId="eval-upload-issue-mismatch-title"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex-shrink-0">
            <Sparkles size={18} />
          </div>
          <div>
            <h2
              id="eval-upload-issue-mismatch-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white"
            >
              파일의 성취 수준 표기명이 다릅니다
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">
              {issue.fileName} · 평가 열 {issue.suggestion.matchedColumns}개에서 결과값 {issue.suggestion.sampleCount}개를 찾았습니다.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="surface-subtle border rounded-xl p-3 space-y-1">
            <p className="font-bold text-slate-500 dark:text-slate-400">
              현재 앱 설정 ({levelDef.mode}단계)
            </p>
            <p className="font-bold text-slate-800 dark:text-slate-100">
              {currentLabels.join(' · ')}
            </p>
          </div>
          <div className="rounded-xl p-3 space-y-1 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50">
            <p className="font-bold text-indigo-700 dark:text-indigo-300">
              파일에서 감지 ({issue.suggestion.mode}단계 제안)
            </p>
            <p className="font-bold text-indigo-900 dark:text-indigo-100">
              {issue.suggestion.labels.join(' · ')}
            </p>
          </div>
        </div>

        {issue.suggestion.matchedHeaders.length > 0 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            감지된 열 예: {issue.suggestion.matchedHeaders.join(', ')}
          </p>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              적용할 수준 표기명 확인 · 수정 (상위 → 하위)
            </span>
            <div className="inline-flex rounded-xl bg-slate-200/80 dark:bg-slate-800 p-0.5">
              {(['3', '4', '5'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    const nextIds = getLevelIdsForMode(m);
                    setEditMode(m);
                    setEditLabels((prev) =>
                      nextIds.map((id, idx) => prev[idx] || id),
                    );
                  }}
                  aria-pressed={editMode === m}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    editMode === m
                      ? 'bg-white dark:bg-indigo-600 text-indigo-700 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m}단계
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {targetIds.map((id, idx) => (
              <Fragment key={id}>
                {idx > 0 && <span className="text-slate-300 dark:text-slate-600 text-xs">›</span>}
                <input
                  type="text"
                  maxLength={6}
                  value={editLabels[idx] ?? ''}
                  placeholder={id}
                  onChange={(e) => {
                    const next = [...editLabels];
                    next[idx] = e.target.value;
                    setEditLabels(next);
                  }}
                  aria-label={`적용할 ${idx + 1}번째 수준 이름`}
                  className="surface-input flex-1 min-w-0 px-2 py-1.5 text-center font-bold border rounded-lg text-xs"
                />
              </Fragment>
            ))}
          </div>

          {(hasDuplicates || hasEmpty) && (
            <p className="text-[11px] font-bold text-rose-500 flex items-center gap-1">
              <AlertTriangle size={12} />
              <span>
                {hasEmpty
                  ? '빈 수준 이름이 있습니다. 모든 칸을 입력해주세요.'
                  : '수준 이름이 중복되지 않도록 수정해주세요.'}
              </span>
            </p>
          )}
        </div>

        <p className="text-[11px] text-slate-400 dark:text-slate-500">
          ※ 파일을 다시 고를 필요 없이, 변경 즉시 개인정보가 제외된 표 데이터로 바로 다시 읽습니다.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
          {issue.hasPartialMeta ? (
            <button
              type="button"
              onClick={onContinueWithPartialMeta}
              className="nav-utility-btn px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              성취기준·평가 내용만 불러오기
            </button>
          ) : (
            <span />
          )}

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
              disabled={hasDuplicates || hasEmpty}
              onClick={() =>
                onApplyLevelsAndReparse(
                  editMode,
                  targetIds.map((_, idx) => (editLabels[idx] || '').trim()),
                )
              }
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} />
              <span>이 표기명으로 변경하고 다시 읽기</span>
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
