import { useState } from 'react';
import {
  generateAdditionalBehavior,
  generateBehaviorBatch,
  generateBehaviorList,
  refreshBehaviorSentence,
  regenerateBehaviorSummaryText,
} from '../services/behaviorGenerator';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import type { BehaviorSummaryLevels, SubStepState, WorkspaceId } from '../types/domain';
import type { GenerationProgress, ToastMessage } from '../types/neis';
import type { useWorkspaceStorage } from './useWorkspaceStorage';

type StorageApi = ReturnType<typeof useWorkspaceStorage>;

export function useBehaviorActions(params: {
  storage: StorageApi;
  config: GeminiRequestConfig;
  startAbortable: () => AbortSignal;
  clearAbort: () => void;
  setProgress: (p: GenerationProgress) => void;
  setWorkspace: (w: WorkspaceId) => void;
  setSubStep: React.Dispatch<React.SetStateAction<SubStepState>>;
  setToast: (msg: ToastMessage | null) => void;
}) {
  const {
    storage,
    config,
    startAbortable,
    clearAbort,
    setProgress,
    setWorkspace,
    setSubStep,
    setToast,
  } = params;

  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegeneratingSummary, setIsRegeneratingSummary] = useState(false);
  const [summaryLevels, setSummaryLevels] = useState<BehaviorSummaryLevels>({
    학습: '우수',
    인성: '우수',
    교우관계: '우수',
  });

  const toggleTag = (tag: string) => {
    storage.setBehaviorData((prev) => {
      const curr = prev.selectedTags[tag];
      const nextTags = { ...prev.selectedTags };
      if (!curr) nextTags[tag] = 'positive';
      else if (curr === 'positive') nextTags[tag] = 'negative';
      else delete nextTags[tag];
      return { ...prev, selectedTags: nextTags };
    });
  };

  const generateBehavior = async () => {
    if (!storage.gradeLevel) return;
    setIsGenerating(true);
    setToast(null);
    try {
      const list = await generateBehaviorList(
        config,
        storage.gradeLevel,
        storage.behaviorData,
        storage.writingStyle,
      );
      storage.setBehaviorResults(list);
      storage.setCombinedBehaviorResult(list.map((s) => s.text).join(' '));
      setWorkspace('behavior');
      setSubStep((p) => ({ ...p, behavior: 'result' }));
      setToast({ type: 'success', message: `행동발달 문장 ${list.length}건을 생성했습니다.` });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : '행동발달 문장 생성 오류',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const generateBatch = async (resume: boolean) => {
    if (!storage.gradeLevel) return;
    if (storage.behaviorBatchRows.length === 0) {
      setToast({ type: 'error', message: '학생 행을 1명 이상 입력해주세요.' });
      return;
    }
    const signal = startAbortable();
    setIsGenerating(true);
    setToast(null);
    if (!resume) storage.setBehaviorBatchResults([]);

    try {
      const results = await generateBehaviorBatch({
        config: { ...config, signal },
        gradeLevel: storage.gradeLevel,
        writingStyle: storage.writingStyle,
        rows: storage.behaviorBatchRows,
        existingResults: resume ? storage.behaviorBatchResults : [],
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
        onPartialResults: (partial) => storage.setBehaviorBatchResults(partial),
      });
      storage.setBehaviorBatchResults(results);
      setToast({ type: 'success', message: `학급 행동발달 ${results.length}명 종합의견을 생성했습니다.` });
    } catch (err) {
      setToast({
        type: isAbortError(err) ? 'info' : 'error',
        message: isAbortError(err)
          ? '일괄 생성이 중단되었습니다. 완료된 학생 기록은 유지됩니다.'
          : err instanceof Error
            ? err.message
            : '행동발달 일괄 생성 오류',
      });
    } finally {
      clearAbort();
      setIsGenerating(false);
      setProgress({ active: false, label: '', current: 0, total: 0 });
    }
  };

  const addMoreBehavior = async (count: number) => {
    if (!storage.gradeLevel) return;
    setIsGenerating(true);
    try {
      const list = await generateAdditionalBehavior(
        config,
        storage.gradeLevel,
        storage.behaviorData,
        count,
        storage.writingStyle,
      );
      storage.setBehaviorResults((prev) => {
        const updated = [...prev, ...list];
        storage.setCombinedBehaviorResult(updated.map((s) => s.text).join(' '));
        return updated;
      });
      setToast({ type: 'success', message: `${list.length}개의 문장이 추가되었습니다.` });
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '추가 생성 오류' });
    } finally {
      setIsGenerating(false);
    }
  };

  const refreshBehavior = async (id: string | number, oldText: string) => {
    if (!storage.gradeLevel) return;
    storage.setBehaviorResults((prev) =>
      prev.map((s) => (s.id === id ? { ...s, isLoading: true } : s)),
    );
    try {
      const fixed = await refreshBehaviorSentence(
        config,
        storage.gradeLevel,
        oldText,
        storage.writingStyle,
      );
      storage.setBehaviorResults((prev) => {
        const updated = prev.map((s) => (s.id === id ? { ...s, text: fixed, isLoading: false } : s));
        storage.setCombinedBehaviorResult(updated.map((s) => s.text).join(' '));
        return updated;
      });
      setToast({ type: 'success', message: '문장이 새롭게 변환되었습니다.' });
    } catch (err) {
      storage.setBehaviorResults((prev) =>
        prev.map((s) => (s.id === id ? { ...s, isLoading: false } : s)),
      );
      setToast({ type: 'error', message: err instanceof Error ? err.message : '문장 변환 오류' });
    }
  };

  const regenerateSummary = async () => {
    if (!storage.gradeLevel) return;
    setIsRegeneratingSummary(true);
    try {
      const text = await regenerateBehaviorSummaryText(
        config,
        storage.gradeLevel,
        summaryLevels,
        storage.writingStyle,
      );
      storage.setCombinedBehaviorResult(text);
      setToast({ type: 'success', message: '종합의견이 새로 생성되었습니다.' });
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '종합의견 생성 오류' });
    } finally {
      setIsRegeneratingSummary(false);
    }
  };

  return {
    isGenerating,
    isRegeneratingSummary,
    summaryLevels,
    setSummaryLevels,
    toggleTag,
    generateBehavior,
    generateBatch,
    addMoreBehavior,
    refreshBehavior,
    regenerateSummary,
  };
}
