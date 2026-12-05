import { useCallback, useState } from 'react';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import {
  generateCumulativeList,
  generateSimilarBatch,
  runNeisAuditFix,
} from '../services/toolsGenerator';
import type {
  AuditFixMode,
  DuplicateInfo,
  GenerationProgress,
  NeisWarning,
  ToastMessage,
} from '../types/neis';
import { downloadAsExcel, downloadTextAsHWP, type ExportableRow } from '../utils/exportFiles';
import { checkNeisWarnings, getNeisByteLength } from '../utils/neis';
import { copyToClipboard } from '../utils/text';
import type { useWorkspaceStorage } from './useWorkspaceStorage';

type StorageApi = ReturnType<typeof useWorkspaceStorage>;

export function useToolsActions(params: {
  storage: StorageApi;
  config: GeminiRequestConfig;
  startAbortable: () => AbortSignal;
  clearAbort: () => void;
  setProgress: (p: GenerationProgress) => void;
  setToast: (msg: ToastMessage | null) => void;
}) {
  const { storage, config, startAbortable, clearAbort, setProgress, setToast } = params;

  const [busyAuditId, setBusyAuditId] = useState<string | null>(null);
  const [isFixingBatch, setIsFixingBatch] = useState(false);
  const [isGeneratingSimilar, setIsGeneratingSimilar] = useState(false);
  const [isGeneratingCumulative, setIsGeneratingCumulative] = useState(false);

  const handleCopy = useCallback(
    async (text: string, trackId?: string) => {
      if (!text.trim()) {
        setToast({ type: 'error', message: '복사할 내용이 없습니다.' });
        return;
      }
      const ok = await copyToClipboard(text);
      if (ok) {
        if (trackId) storage.setCopiedIds((prev) => ({ ...prev, [trackId]: true }));
        setToast({
          type: 'success',
          message: '클립보드에 복사되었습니다. 나이스(NEIS)에 붙여넣기(Ctrl+V)하세요.',
        });
      } else {
        setToast({ type: 'error', message: '복사에 실패했습니다. 직접 선택해 복사해주세요.' });
      }
    },
    [storage, setToast],
  );

  const handleExportExcel = useCallback(
    async (title: string, data: Array<string | ExportableRow>, byteLimit = 1500) => {
      const res = await downloadAsExcel(title, data, byteLimit);
      setToast({ type: res.ok ? 'success' : 'error', message: res.message });
    },
    [setToast],
  );

  const handleExportHwp = useCallback(
    async (title: string, content: string | Array<string | ExportableRow>, byteLimit = 1500) => {
      const res = await downloadTextAsHWP(title, content, byteLimit);
      setToast({ type: res.ok ? 'success' : 'error', message: res.message });
    },
    [setToast],
  );

  const handleAuditFix = useCallback(
    async (
      auditKey: string,
      text: string,
      mode: AuditFixMode,
      apply: (fixed: string) => void,
      extra?: { byteLimit?: number; warnings?: NeisWarning[] },
    ) => {
      if (!storage.gradeLevel) return;
      setBusyAuditId(auditKey);
      try {
        const fixed = await runNeisAuditFix({
          config,
          gradeLevel: storage.gradeLevel,
          text,
          mode,
          byteLimit: extra?.byteLimit,
          warnings: extra?.warnings,
        });
        apply(fixed);
        const msgMap: Record<AuditFixMode, string> = {
          shorten: '나이스 바이트 기준에 맞춰 문장을 축약했습니다.',
          sanitize: '기재 유의 표현을 안전한 생기부 문체로 순화했습니다.',
          dedup: '다른 학생과 겹치지 않도록 표현을 재작성했습니다.',
        };
        setToast({ type: 'success', message: msgMap[mode] });
      } catch (err) {
        setToast({
          type: 'error',
          message: `문장 보정 실패: ${err instanceof Error ? err.message : '알 수 없는 오류'}`,
        });
      } finally {
        setBusyAuditId(null);
      }
    },
    [config, storage.gradeLevel, setToast],
  );

  /**
   * 경고가 있는 문장만 추려 순차 일괄 보정(바이트 초과 -> 유의어 -> 중복 순)
   */
  const handleBatchAuditFix = useCallback(
    async <T extends { id: string | number; text: string; isBlank?: boolean }>(
      items: T[],
      byteLimit: number,
      duplicates: Record<string | number, DuplicateInfo>,
      onApplyOne: (id: string | number, fixed: string) => void,
    ) => {
      if (!storage.gradeLevel) return;
      const targets = items.filter((it) => {
        if (it.isBlank || !it.text.trim()) return false;
        return (
          getNeisByteLength(it.text) > byteLimit ||
          checkNeisWarnings(it.text).length > 0 ||
          Boolean(duplicates[it.id])
        );
      });
      if (targets.length === 0) {
        setToast({ type: 'info', message: '보정이 필요한 문장이 없습니다.' });
        return;
      }

      const signal = startAbortable();
      setIsFixingBatch(true);
      setProgress({ active: true, label: '검수 문장 일괄 보정 중...', current: 0, total: targets.length });
      let fixedCount = 0;
      let failedCount = 0;

      try {
        for (let i = 0; i < targets.length; i++) {
          const item = targets[i];
          const isOver = getNeisByteLength(item.text) > byteLimit;
          const warns = checkNeisWarnings(item.text);
          const mode: AuditFixMode = isOver ? 'shorten' : warns.length > 0 ? 'sanitize' : 'dedup';
          try {
            const fixed = await runNeisAuditFix({
              config: { ...config, signal, timeoutMs: 25000 },
              gradeLevel: storage.gradeLevel,
              text: item.text,
              mode,
              byteLimit,
              warnings: warns,
              onStreamDelta: (preview) =>
                setProgress({
                  active: true,
                  label: `검수 문장 일괄 보정 중... (${i + 1}/${targets.length})`,
                  current: fixedCount,
                  total: targets.length,
                  streamPreview: preview,
                }),
            });
            onApplyOne(item.id, fixed);
            fixedCount++;
          } catch (itemErr) {
            if (isAbortError(itemErr)) throw itemErr;
            const msg = itemErr instanceof Error ? itemErr.message : '';
            if (msg.includes('API 키')) throw itemErr;
            failedCount++;
          }
          setProgress({
            active: true,
            label: `검수 문장 일괄 보정 중... (${i + 1}/${targets.length})`,
            current: fixedCount + failedCount,
            total: targets.length,
          });
        }
        if (failedCount > 0) {
          setToast({
            type: fixedCount > 0 ? 'info' : 'error',
            message:
              fixedCount > 0
                ? `문제 문장 ${fixedCount}건 보정 완료 (${failedCount}건은 시간 초과 등으로 건너뜀)`
                : `일괄 보정에 실패했습니다. (${failedCount}건 시간 초과 또는 오류)`,
          });
        } else {
          setToast({ type: 'success', message: `문제 문장 ${fixedCount}건을 일괄 보정했습니다.` });
        }
      } catch (err) {
        setToast({
          type: isAbortError(err) ? 'info' : 'error',
          message: isAbortError(err)
            ? `일괄 보정이 중단되었습니다. (${fixedCount}건 반영 완료)`
            : err instanceof Error
              ? err.message
              : '일괄 보정 중 오류가 발생했습니다.',
        });
      } finally {
        clearAbort();
        setIsFixingBatch(false);
        setProgress({ active: false, label: '', current: 0, total: 0 });
      }
    },
    [config, storage.gradeLevel, startAbortable, clearAbort, setProgress, setToast],
  );

  const generateSimilar = async () => {
    if (!storage.gradeLevel) return;
    if (!storage.similarSentenceData.inputSentence.trim()) {
      setToast({ type: 'error', message: '변환할 기준 문장을 입력해주세요.' });
      return;
    }
    const signal = startAbortable();
    setIsGeneratingSimilar(true);
    storage.setSimilarSentenceResults([]);
    try {
      const results = await generateSimilarBatch({
        config: { ...config, signal },
        gradeLevel: storage.gradeLevel,
        writingStyle: storage.writingStyle,
        inputSentence: storage.similarSentenceData.inputSentence,
        count: storage.similarSentenceData.count,
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
      });
      storage.setSimilarSentenceResults(results);
    } catch (err) {
      setToast({
        type: isAbortError(err) ? 'info' : 'error',
        message: err instanceof Error ? err.message : '유사 문장 생성 실패',
      });
    } finally {
      clearAbort();
      setIsGeneratingSimilar(false);
      setProgress({ active: false, label: '', current: 0, total: 0 });
    }
  };

  const generateCumulative = async () => {
    if (!storage.cumulativeData.inputRecords.trim()) {
      setToast({ type: 'error', message: '분해할 원본 기록 문장을 입력해주세요.' });
      return;
    }
    setIsGeneratingCumulative(true);
    storage.setCumulativeResults([]);
    try {
      const results = await generateCumulativeList(
        config,
        storage.cumulativeData.inputRecords,
        storage.cumulativeData.countPerSentence,
        storage.writingStyle,
      );
      storage.setCumulativeResults(results);
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '누가기록 생성 실패' });
    } finally {
      setIsGeneratingCumulative(false);
    }
  };

  return {
    busyAuditId,
    isFixingBatch,
    isGeneratingSimilar,
    isGeneratingCumulative,
    handleCopy,
    handleExportExcel,
    handleExportHwp,
    handleAuditFix,
    handleBatchAuditFix,
    generateSimilar,
    generateCumulative,
  };
}
