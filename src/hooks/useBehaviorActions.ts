import { useState } from 'react';
import {
  generateAdditionalBehavior,
  generateBehaviorList,
  refreshBehaviorSentence,
  regenerateBehaviorSummaryText,
} from '../services/behaviorGenerator';
import type { GeminiRequestConfig } from '../services/geminiClient';
import type { BehaviorSummaryLevels, SubStepState, WorkspaceId } from '../types/domain';
import type { ToastMessage } from '../types/neis';
import type { useWorkspaceStorage } from './useWorkspaceStorage';

type StorageApi = ReturnType<typeof useWorkspaceStorage>;

export function useBehaviorActions(params: {
  storage: StorageApi;
  config: GeminiRequestConfig;
  setWorkspace: (w: WorkspaceId) => void;
  setSubStep: React.Dispatch<React.SetStateAction<SubStepState>>;
  setToast: (msg: ToastMessage | null) => void;
}) {
  const { storage, config, setWorkspace, setSubStep, setToast } = params;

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
      const list = await generateBehaviorList(config, storage.gradeLevel, storage.behaviorData);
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

  const addMoreBehavior = async (count: number) => {
    if (!storage.gradeLevel) return;
    setIsGenerating(true);
    try {
      const list = await generateAdditionalBehavior(
        config,
        storage.gradeLevel,
        storage.behaviorData,
        count,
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
      const fixed = await refreshBehaviorSentence(config, storage.gradeLevel, oldText);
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
      const text = await regenerateBehaviorSummaryText(config, storage.gradeLevel, summaryLevels);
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
    addMoreBehavior,
    refreshBehavior,
    regenerateSummary,
  };
}
