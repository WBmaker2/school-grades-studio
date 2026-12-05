import { useState } from 'react';
import {
  generateAdditionalBehavior,
  generateBehaviorBatch,
  generateBehaviorList,
  refreshBehaviorSentence,
  regenerateBehaviorSummaryText,
} from '../services/behaviorGenerator';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import type { BehaviorSummaryLevels } from '../types/domain';
import { maskPromptPii } from '../utils/piiGuard';

export function useBehaviorActions(params: { config: GeminiRequestConfig }) {
  const { config } = params;

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const behaviorData = useWorkspaceStore((s) => s.behaviorData);
  const behaviorBatchRows = useWorkspaceStore((s) => s.behaviorBatchRows);
  const behaviorBatchResults = useWorkspaceStore((s) => s.behaviorBatchResults);
  const combinedBehaviorResult = useWorkspaceStore((s) => s.combinedBehaviorResult);
  const setBehaviorData = useWorkspaceStore((s) => s.setBehaviorData);
  const setBehaviorResults = useWorkspaceStore((s) => s.setBehaviorResults);
  const setCombinedBehaviorResult = useWorkspaceStore((s) => s.setCombinedBehaviorResult);
  const setBehaviorBatchResults = useWorkspaceStore((s) => s.setBehaviorBatchResults);
  const pushSentenceHistory = useWorkspaceStore((s) => s.pushSentenceHistory);

  const startAbortable = useUiStore((s) => s.startAbortable);
  const clearAbort = useUiStore((s) => s.clearAbort);
  const setProgress = useUiStore((s) => s.setProgress);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setToast = useUiStore((s) => s.setToast);
  const requestPiiDecision = useUiStore((s) => s.requestPiiDecision);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegeneratingSummary, setIsRegeneratingSummary] = useState(false);
  const [summaryLevels, setSummaryLevels] = useState<BehaviorSummaryLevels>({
    학습: '우수',
    인성: '우수',
    교우관계: '우수',
  });

  const toggleTag = (tag: string) => {
    setBehaviorData((prev) => {
      const curr = prev.selectedTags[tag];
      const nextTags = { ...prev.selectedTags };
      if (!curr) nextTags[tag] = 'positive';
      else if (curr === 'positive') nextTags[tag] = 'negative';
      else delete nextTags[tag];
      return { ...prev, selectedTags: nextTags };
    });
  };

  const generateBehavior = async () => {
    if (!gradeLevel) return;
    const decision = await requestPiiDecision(
      `${behaviorData.customText}\n${writingStyle.exampleText}`,
    );
    if (decision === 'cancel') return;

    const dataToSend =
      decision === 'mask'
        ? { ...behaviorData, customText: maskPromptPii(behaviorData.customText) }
        : behaviorData;
    const styleToSend =
      decision === 'mask'
        ? { ...writingStyle, exampleText: maskPromptPii(writingStyle.exampleText) }
        : writingStyle;

    setIsGenerating(true);
    setToast(null);
    try {
      const list = await generateBehaviorList(config, gradeLevel, dataToSend, styleToSend);
      setBehaviorResults(list);
      setCombinedBehaviorResult(list.map((s) => s.text).join(' '));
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
    if (!gradeLevel) return;
    if (behaviorBatchRows.length === 0) {
      setToast({ type: 'error', message: '학생 행을 1명 이상 입력해주세요.' });
      return;
    }

    const memoCombined = [
      writingStyle.exampleText,
      ...behaviorBatchRows.map((r) => r.memo),
    ].join('\n');
    const decision = await requestPiiDecision(memoCombined);
    if (decision === 'cancel') return;

    const rowsToSend =
      decision === 'mask'
        ? behaviorBatchRows.map((r) => ({ ...r, memo: maskPromptPii(r.memo) }))
        : behaviorBatchRows;
    const styleToSend =
      decision === 'mask'
        ? { ...writingStyle, exampleText: maskPromptPii(writingStyle.exampleText) }
        : writingStyle;

    const signal = startAbortable();
    setIsGenerating(true);
    setToast(null);
    if (!resume) setBehaviorBatchResults([]);

    try {
      const results = await generateBehaviorBatch({
        config: { ...config, signal },
        gradeLevel,
        writingStyle: styleToSend,
        rows: rowsToSend,
        existingResults: resume ? behaviorBatchResults : [],
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
        onPartialResults: (partial) => setBehaviorBatchResults(partial),
      });
      setBehaviorBatchResults(results);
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
    if (!gradeLevel) return;
    setIsGenerating(true);
    try {
      const list = await generateAdditionalBehavior(
        config,
        gradeLevel,
        behaviorData,
        count,
        writingStyle,
      );
      setBehaviorResults((prev) => {
        const updated = [...prev, ...list];
        setCombinedBehaviorResult(updated.map((s) => s.text).join(' '));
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
    if (!gradeLevel) return;
    setBehaviorResults((prev) => prev.map((s) => (s.id === id ? { ...s, isLoading: true } : s)));
    try {
      const fixed = await refreshBehaviorSentence(config, gradeLevel, oldText, writingStyle);
      pushSentenceHistory(`beh_${id}`, oldText, 'AI 변환');
      setBehaviorResults((prev) => {
        const updated = prev.map((s) => (s.id === id ? { ...s, text: fixed, isLoading: false } : s));
        setCombinedBehaviorResult(updated.map((s) => s.text).join(' '));
        return updated;
      });
      setToast({ type: 'success', message: '문장이 새롭게 변환되었습니다.' });
    } catch (err) {
      setBehaviorResults((prev) =>
        prev.map((s) => (s.id === id ? { ...s, isLoading: false } : s)),
      );
      setToast({ type: 'error', message: err instanceof Error ? err.message : '문장 변환 오류' });
    }
  };

  const regenerateSummary = async () => {
    if (!gradeLevel) return;
    setIsRegeneratingSummary(true);
    try {
      const prevText = combinedBehaviorResult;
      const text = await regenerateBehaviorSummaryText(
        config,
        gradeLevel,
        summaryLevels,
        writingStyle,
      );
      if (prevText.trim()) pushSentenceHistory('beh_combined', prevText, '종합의견 재작성');
      setCombinedBehaviorResult(text);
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
