import { useState } from 'react';
import { getNeisByteLimit } from '../data/neisRules';
import {
  generateAdditionalCreative,
  generateCreativeBatch,
  regenerateCreativeItem,
} from '../services/creativeGenerator';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import type { SubStepState, WorkspaceId } from '../types/domain';
import type { GenerationProgress, ToastMessage } from '../types/neis';
import type { useWorkspaceStorage } from './useWorkspaceStorage';

type StorageApi = ReturnType<typeof useWorkspaceStorage>;

export function useCreativeActions(params: {
  storage: StorageApi;
  config: GeminiRequestConfig;
  transferList: number[];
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
    transferList,
    startAbortable,
    clearAbort,
    setProgress,
    setWorkspace,
    setSubStep,
    setToast,
  } = params;
  const [isGenerating, setIsGenerating] = useState(false);
  const [wasInterrupted, setWasInterrupted] = useState(false);

  const byteLimit = getNeisByteLimit('creative', storage.creativeData.category);
  const remainingToResume = wasInterrupted
    ? Math.max(0, storage.creativeData.studentCount - storage.creativeResults.length)
    : 0;

  const runCreativeGeneration = async (resume: boolean) => {
    if (!storage.gradeLevel) return;
    const { category, creativeMode, selectedEvents, sentencesPerStudent, customInput } =
      storage.creativeData;

    if (category === '자율활동') {
      if (creativeMode === 'option1' && selectedEvents.length !== sentencesPerStudent) {
        setToast({
          type: 'error',
          message: `동일 활동 적용: 학생당 ${sentencesPerStudent}문장이므로 정확히 ${sentencesPerStudent}개 활동을 선택해주세요.`,
        });
        return;
      }
      if (creativeMode === 'option2' && selectedEvents.length === 0) {
        setToast({ type: 'error', message: '최소 1개 이상의 활동을 선택해주세요.' });
        return;
      }
    } else if (!customInput.trim()) {
      setToast({ type: 'error', message: '활동 내용을 입력해주세요.' });
      return;
    }

    const signal = startAbortable();
    setIsGenerating(true);
    setToast(null);
    if (!resume) {
      storage.setCreativeResults([]);
      setWasInterrupted(false);
    }

    try {
      const { results } = await generateCreativeBatch({
        config: { ...config, signal },
        gradeLevel: storage.gradeLevel,
        writingStyle: storage.writingStyle,
        data: storage.creativeData,
        transferList,
        existingResults: resume ? storage.creativeResults : [],
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
        onPartialResults: (partial) => {
          storage.setCreativeResults(partial);
          setWorkspace('creative');
          setSubStep((p) => ({ ...p, creative: 'result' }));
        },
      });
      storage.setCreativeResults(results);
      setWasInterrupted(false);
      setWorkspace('creative');
      setSubStep((p) => ({ ...p, creative: 'result' }));
      setToast({ type: 'success', message: `${category} ${results.length}명 문장이 생성되었습니다.` });
    } catch (err) {
      setWasInterrupted(true);
      setToast({
        type: isAbortError(err) ? 'info' : 'error',
        message: isAbortError(err)
          ? '생성이 중단되었습니다. 완료된 기록은 유지되며 이어서 생성할 수 있습니다.'
          : err instanceof Error
            ? err.message
            : '창의체험 문장 생성 오류',
      });
    } finally {
      clearAbort();
      setIsGenerating(false);
      setProgress({ active: false, label: '', current: 0, total: 0 });
    }
  };

  const addMoreCreative = async (count: number) => {
    if (!storage.gradeLevel) return;
    setIsGenerating(true);
    try {
      const list = await generateAdditionalCreative(
        config,
        storage.gradeLevel,
        storage.creativeData,
        count,
        storage.writingStyle,
      );
      storage.setCreativeResults((prev) => [...prev, ...list]);
      setToast({ type: 'success', message: `${list.length}개의 문장이 추가되었습니다.` });
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '추가 생성 오류' });
    } finally {
      setIsGenerating(false);
    }
  };

  const regenerateCreative = async (id: string | number) => {
    if (!storage.gradeLevel) return;
    const target = storage.creativeResults.find((item) => item.id === id);
    if (!target) return;
    storage.setCreativeResults((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isLoading: true } : item)),
    );
    try {
      const fixed = await regenerateCreativeItem(
        config,
        storage.gradeLevel,
        target.text,
        storage.writingStyle,
      );
      storage.setCreativeResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, text: fixed, isLoading: false } : item)),
      );
      setToast({ type: 'success', message: '문장이 새롭게 변환되었습니다.' });
    } catch (err) {
      storage.setCreativeResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isLoading: false } : item)),
      );
      setToast({ type: 'error', message: err instanceof Error ? err.message : '문장 재작성 실패' });
    }
  };

  const mergeCreativeToTemp = () => {
    if (storage.creativeResults.length === 0) {
      setToast({ type: 'error', message: '합칠 문장이 없습니다.' });
      return;
    }
    storage.setTempCreativeResults((prev) => {
      const next = [...prev];
      storage.creativeResults.forEach((item, idx) => {
        if (next[idx]) {
          next[idx] = {
            ...next[idx],
            text: `${next[idx].text.trim()} ${item.text.trim()}`.trim(),
            studentNo: next[idx].studentNo ?? item.studentNo,
          };
        } else {
          next[idx] = { ...item, id: `tc_${Date.now()}_${idx}` };
        }
      });
      return next;
    });
    setToast({ type: 'success', message: '통합 보관함에 활동 기록이 합쳐졌습니다.' });
  };

  return {
    byteLimit,
    isGenerating,
    remainingToResume,
    generateCreative: () => runCreativeGeneration(false),
    resumeCreative: () => runCreativeGeneration(true),
    addMoreCreative,
    regenerateCreative,
    mergeCreativeToTemp,
  };
}
