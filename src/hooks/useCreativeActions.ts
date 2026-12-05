import { useState } from 'react';
import { getNeisByteLimit } from '../data/neisRules';
import {
  generateAdditionalCreative,
  generateCreativeBatch,
  regenerateCreativeItem,
} from '../services/creativeGenerator';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import { maskPromptPii } from '../utils/piiGuard';

export function useCreativeActions(params: {
  config: GeminiRequestConfig;
  transferList: number[];
}) {
  const { config, transferList } = params;

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const creativeData = useWorkspaceStore((s) => s.creativeData);
  const creativeResults = useWorkspaceStore((s) => s.creativeResults);
  const setCreativeResults = useWorkspaceStore((s) => s.setCreativeResults);
  const setTempCreativeResults = useWorkspaceStore((s) => s.setTempCreativeResults);
  const pushSentenceHistory = useWorkspaceStore((s) => s.pushSentenceHistory);

  const startAbortable = useUiStore((s) => s.startAbortable);
  const clearAbort = useUiStore((s) => s.clearAbort);
  const setProgress = useUiStore((s) => s.setProgress);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setToast = useUiStore((s) => s.setToast);
  const requestPiiDecision = useUiStore((s) => s.requestPiiDecision);

  const [isGenerating, setIsGenerating] = useState(false);
  const [wasInterrupted, setWasInterrupted] = useState(false);

  const byteLimit = getNeisByteLimit('creative', creativeData.category);
  const remainingToResume = wasInterrupted
    ? Math.max(0, creativeData.studentCount - creativeResults.length)
    : 0;

  const runCreativeGeneration = async (resume: boolean) => {
    if (!gradeLevel) return;
    const { category, creativeMode, selectedEvents, sentencesPerStudent, customInput } = creativeData;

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

    const decision = await requestPiiDecision(`${customInput}\n${writingStyle.exampleText}`);
    if (decision === 'cancel') return;

    const dataToSend =
      decision === 'mask'
        ? { ...creativeData, customInput: maskPromptPii(creativeData.customInput) }
        : creativeData;
    const styleToSend =
      decision === 'mask'
        ? { ...writingStyle, exampleText: maskPromptPii(writingStyle.exampleText) }
        : writingStyle;

    const signal = startAbortable();
    setIsGenerating(true);
    setToast(null);
    if (!resume) {
      setCreativeResults([]);
      setWasInterrupted(false);
    }

    try {
      const { results } = await generateCreativeBatch({
        config: { ...config, signal },
        gradeLevel,
        writingStyle: styleToSend,
        data: dataToSend,
        transferList,
        existingResults: resume ? creativeResults : [],
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
        onPartialResults: (partial) => {
          setCreativeResults(partial);
          setWorkspace('creative');
          setSubStep((p) => ({ ...p, creative: 'result' }));
        },
      });
      setCreativeResults(results);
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
    if (!gradeLevel) return;
    setIsGenerating(true);
    try {
      const list = await generateAdditionalCreative(
        config,
        gradeLevel,
        creativeData,
        count,
        writingStyle,
      );
      setCreativeResults((prev) => [...prev, ...list]);
      setToast({ type: 'success', message: `${list.length}개의 문장이 추가되었습니다.` });
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '추가 생성 오류' });
    } finally {
      setIsGenerating(false);
    }
  };

  const regenerateCreative = async (id: string | number) => {
    if (!gradeLevel) return;
    const target = creativeResults.find((item) => item.id === id);
    if (!target) return;
    setCreativeResults((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isLoading: true } : item)),
    );
    try {
      const fixed = await regenerateCreativeItem(config, gradeLevel, target.text, writingStyle);
      pushSentenceHistory(`cre_${id}`, target.text, 'AI 재작성');
      setCreativeResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, text: fixed, isLoading: false } : item)),
      );
      setToast({ type: 'success', message: '문장이 새롭게 변환되었습니다.' });
    } catch (err) {
      setCreativeResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isLoading: false } : item)),
      );
      setToast({ type: 'error', message: err instanceof Error ? err.message : '문장 재작성 실패' });
    }
  };

  const mergeCreativeToTemp = () => {
    if (creativeResults.length === 0) {
      setToast({ type: 'error', message: '합칠 문장이 없습니다.' });
      return;
    }
    setTempCreativeResults((prev) => {
      const next = [...prev];
      creativeResults.forEach((item, idx) => {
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
