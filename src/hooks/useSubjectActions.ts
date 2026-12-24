import { useMemo, useState } from 'react';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import {
  generateAdditionalSubject,
  generateSubjectBatch,
  regenerateStudentSubject,
  regenerateSubjectItem,
  replaceStudentResults,
  type SubjectResumeCursor,
} from '../services/subjectGenerator';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import { buildLevelDef, evalItemHasContent, sumLevelCounts } from '../utils/evalLevels';
import { maskPromptPii } from '../utils/piiGuard';
import { normalizeCell } from '../utils/text';
import { useEvalFileUpload } from './useEvalFileUpload';

export function useSubjectActions(params: {
  config: GeminiRequestConfig;
  transferList: number[];
}) {
  const { config, transferList } = params;

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const levelMode = useWorkspaceStore((s) => s.levelMode);
  const levelNames = useWorkspaceStore((s) => s.levelNames);
  const subjectData = useWorkspaceStore((s) => s.subjectData);
  const subjectResults = useWorkspaceStore((s) => s.subjectResults);
  const setSubjectResults = useWorkspaceStore((s) => s.setSubjectResults);
  const setTempSubjectResults = useWorkspaceStore((s) => s.setTempSubjectResults);
  const pushSentenceHistory = useWorkspaceStore((s) => s.pushSentenceHistory);

  const startAbortable = useUiStore((s) => s.startAbortable);
  const clearAbort = useUiStore((s) => s.clearAbort);
  const setProgress = useUiStore((s) => s.setProgress);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setToast = useUiStore((s) => s.setToast);
  const requestPiiDecision = useUiStore((s) => s.requestPiiDecision);

  const [isGenerating, setIsGenerating] = useState(false);
  const [regeneratingPosition, setRegeneratingPosition] = useState<number | null>(null);
  const [regeneratingStudentStep, setRegeneratingStudentStep] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [randomItemCount, setRandomItemCount] = useState(0);
  const [resumeCursor, setResumeCursor] = useState<SubjectResumeCursor | null>(null);

  const levelDef = useMemo(() => buildLevelDef(levelMode, levelNames), [levelMode, levelNames]);
  const levelDuplicated = useMemo(
    () =>
      new Set(levelDef.ids.map((id) => normalizeCell(levelDef.labels[id]))).size !==
      levelDef.ids.length,
    [levelDef],
  );
  const randomPick =
    subjectData.items.length >= 3 ? Math.min(randomItemCount, subjectData.items.length - 1) : 0;

  const evalUpload = useEvalFileUpload(levelDef, config);

  const runSubjectGeneration = async (useResume: boolean) => {
    if (!gradeLevel) return;
    const activeItems = subjectData.items.filter(evalItemHasContent);
    if (activeItems.length === 0) {
      setToast({ type: 'error', message: '평가 내용 또는 성취기준 중 최소 하나는 입력·선택해주세요.' });
      return;
    }
    if (levelDuplicated) {
      setToast({ type: 'error', message: '수준 이름이 서로 겹칩니다. 중복 없이 수정해주세요.' });
      return;
    }
    const grandTotal = activeItems.reduce((s, it) => s + sumLevelCounts(it.counts, levelDef), 0);
    if (grandTotal === 0) {
      setToast({ type: 'error', message: '하나 이상의 평가 인원 수를 지정해주세요.' });
      return;
    }

    const piiSample = [
      writingStyle.exampleText,
      ...activeItems.flatMap((it) => [it.topic, it.manualStandard, it.performancePlanContext || '']),
    ].join('\n');
    const decision = await requestPiiDecision(piiSample);
    if (decision === 'cancel') return;

    const itemsToSend =
      decision === 'mask'
        ? subjectData.items.map((it) => ({
            ...it,
            topic: maskPromptPii(it.topic),
            manualStandard: maskPromptPii(it.manualStandard),
            performancePlanContext: it.performancePlanContext
              ? maskPromptPii(it.performancePlanContext)
              : it.performancePlanContext,
          }))
        : subjectData.items;
    const styleToSend =
      decision === 'mask'
        ? { ...writingStyle, exampleText: maskPromptPii(writingStyle.exampleText) }
        : writingStyle;

    const signal = startAbortable();
    setIsGenerating(true);
    setToast(null);
    if (!useResume) {
      setSubjectResults([]);
      setResumeCursor(null);
    }

    let latestCursor: SubjectResumeCursor | null = useResume ? resumeCursor : null;
    try {
      const combined = await generateSubjectBatch({
        config: { ...config, signal },
        gradeLevel,
        writingStyle: styleToSend,
        items: itemsToSend,
        levelDef,
        transferList,
        randomPick,
        resumeCursor: useResume ? resumeCursor : null,
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
        onPartialResults: (partial, cursor) => {
          setSubjectResults(partial);
          latestCursor = cursor;
          setWorkspace('subject');
          setSubStep((p) => ({ ...p, subject: 'result' }));
        },
      });
      setSubjectResults(combined);
      setResumeCursor(null);
      setWorkspace('subject');
      setSubStep((p) => ({ ...p, subject: 'result' }));
      setToast({ type: 'success', message: `교과평가 문장 ${combined.length}건을 학생별로 정리했습니다.` });
    } catch (err) {
      if (latestCursor) setResumeCursor(latestCursor);
      setToast({
        type: isAbortError(err) ? 'info' : 'error',
        message: isAbortError(err)
          ? '생성이 중단되었습니다. 완료된 문장은 유지되며 이어서 생성할 수 있습니다.'
          : err instanceof Error
            ? err.message
            : '교과평가 문장 생성에 실패했습니다.',
      });
    } finally {
      clearAbort();
      setIsGenerating(false);
      setProgress({ active: false, label: '', current: 0, total: 0 });
    }
  };

  const addMoreSubject = async (count: number) => {
    if (!gradeLevel) return;
    setIsGenerating(true);
    try {
      const list = await generateAdditionalSubject(
        config,
        gradeLevel,
        subjectData.items,
        count,
        writingStyle,
      );
      setSubjectResults((prev) => [...prev, ...list]);
      setToast({ type: 'success', message: `${list.length}개의 문장이 추가되었습니다.` });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : '추가 생성 중 오류가 발생했습니다.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const regenerateSubject = async (id: string | number) => {
    if (!gradeLevel) return;
    const target = subjectResults.find((item) => item.id === id);
    if (!target) return;
    setSubjectResults((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isLoading: true } : item)),
    );
    try {
      const fixed = await regenerateSubjectItem(config, gradeLevel, target.text, writingStyle);
      pushSentenceHistory(`subj_${id}`, target.text, 'AI 재작성');
      setSubjectResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, text: fixed, isLoading: false } : item)),
      );
    } catch (err) {
      setSubjectResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isLoading: false } : item)),
      );
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : '문장 재작성에 실패했습니다.',
      });
    }
  };

  const regenerateStudent = async (position: number) => {
    if (!gradeLevel) return;
    const activeItems = subjectData.items.filter(evalItemHasContent);
    if (activeItems.length === 0) {
      setToast({
        type: 'error',
        message: '1단계 기준 입력에 평가 내용 또는 성취기준이 없어 새로 생성할 수 없습니다.',
      });
      return;
    }
    if (levelDuplicated) {
      setToast({ type: 'error', message: '수준 이름이 서로 겹칩니다. 중복 없이 수정해주세요.' });
      return;
    }

    const piiSample = [
      writingStyle.exampleText,
      ...activeItems.flatMap((it) => [it.topic, it.manualStandard, it.performancePlanContext || '']),
    ].join('\n');
    const decision = await requestPiiDecision(piiSample);
    if (decision === 'cancel') return;

    const itemsToSend =
      decision === 'mask'
        ? subjectData.items.map((it) => ({
            ...it,
            topic: maskPromptPii(it.topic),
            manualStandard: maskPromptPii(it.manualStandard),
            performancePlanContext: it.performancePlanContext
              ? maskPromptPii(it.performancePlanContext)
              : it.performancePlanContext,
          }))
        : subjectData.items;
    const styleToSend =
      decision === 'mask'
        ? { ...writingStyle, exampleText: maskPromptPii(writingStyle.exampleText) }
        : writingStyle;

    const prevForStudent = subjectResults.filter((r) => r.position === position && !r.isBlank);
    setRegeneratingPosition(position);
    setRegeneratingStudentStep({ current: 0, total: activeItems.length });
    setToast(null);

    try {
      const nextItems = await regenerateStudentSubject({
        config,
        gradeLevel,
        writingStyle: styleToSend,
        items: itemsToSend,
        levelDef,
        transferList,
        position,
        existingResults: subjectResults,
        onProgress: (current, total) => setRegeneratingStudentStep({ current, total }),
      });

      for (const prev of prevForStudent) {
        if (nextItems.some((n) => n.id === prev.id) && prev.text.trim()) {
          pushSentenceHistory(`subj_${prev.id}`, prev.text, '번호별 새로 생성');
        }
      }

      setSubjectResults((prev) => replaceStudentResults(prev, position, nextItems));
      const filledMissing = nextItems.length > prevForStudent.length;
      setToast({
        type: 'success',
        message: filledMissing
          ? `${position + 1}번 학생의 누락된 평가요소를 포함해 총 ${nextItems.length}개 평어를 새로 생성했습니다.`
          : `${position + 1}번 학생의 교과 평어 ${nextItems.length}개를 새로 생성했습니다.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : `${position + 1}번 학생의 평어 새로 생성에 실패했습니다.`,
      });
    } finally {
      setRegeneratingPosition(null);
      setRegeneratingStudentStep(null);
    }
  };

  const mergeSubjectToTemp = () => {
    const groups: Record<number, typeof subjectResults> = {};
    const noPos: typeof subjectResults = [];
    subjectResults.forEach((s) => {
      if (s.position === undefined || s.position === null) noPos.push(s);
      else {
        if (!groups[s.position]) groups[s.position] = [];
        groups[s.position].push(s);
      }
    });
    const positions = Object.keys(groups)
      .map(Number)
      .sort((a, b) => a - b);
    const units = positions.map((p) => {
      const sorted = [...groups[p]].sort((a, b) => (a.itemIndex ?? 0) - (b.itemIndex ?? 0));
      return { text: sorted.map((s) => s.text.trim()).join(' '), studentNo: p + 1 };
    });
    noPos.forEach((s) => units.push({ text: s.text.trim(), studentNo: undefined as unknown as number }));
    if (units.length === 0) {
      setToast({ type: 'error', message: '합칠 문장이 없습니다.' });
      return;
    }
    setTempSubjectResults((prev) => {
      const next = [...prev];
      units.forEach(({ text, studentNo }, idx) => {
        if (next[idx]) {
          next[idx] = {
            ...next[idx],
            text: `${next[idx].text.trim()} ${text}`.trim(),
            studentNo: next[idx].studentNo ?? studentNo,
          };
        } else {
          next[idx] = {
            id: `ts_${Date.now()}_${idx}`,
            level: '통합',
            text,
            studentNo,
            isEditing: false,
          };
        }
      });
      return next;
    });
    setToast({ type: 'success', message: '학생별 문장이 통합 보관함에 하나로 합쳐졌습니다.' });
  };

  return {
    levelDef,
    levelDuplicated,
    randomPick,
    setRandomItemCount,
    isGenerating,
    regeneratingPosition,
    regeneratingStudentStep,
    canResume: Boolean(resumeCursor),
    ...evalUpload,
    generateSubject: () => runSubjectGeneration(false),
    resumeSubject: () => runSubjectGeneration(true),
    addMoreSubject,
    regenerateSubject,
    regenerateStudent,
    mergeSubjectToTemp,
  };
}
