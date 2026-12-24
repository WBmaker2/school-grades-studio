import { useMemo, useRef, useState } from 'react';
import type { EvalUploadIssueState } from '../components/workspaces/subject/EvalUploadIssueModal';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import {
  generateAdditionalSubject,
  generateSubjectBatch,
  regenerateSubjectItem,
  type SubjectResumeCursor,
} from '../services/subjectGenerator';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import type { GradeCurriculumMap, LevelMode } from '../types/domain';
import type { UploadPreviewState } from '../types/neis';
import {
  buildLevelPatchFromSuggestion,
  detectRatingCandidates,
} from '../utils/evalLevelDetect';
import {
  buildLevelDef,
  DEFAULT_LEVEL_COUNTS,
  DEFAULT_LEVEL_POSITIONS,
  evalItemHasContent,
  makeEvalItem,
  MAX_EVAL_ITEMS,
  sumLevelCounts,
} from '../utils/evalLevels';
import {
  analyzeEvalTables,
  extractEvalItems,
  extractTablesFromFile,
  findMissingStudentNumbers,
  sanitizePersonalInfoFromTables,
  type TableMatrix,
} from '../utils/fileParser';
import { maskPromptPii } from '../utils/piiGuard';
import { normalizeCell, parseTransferNumbers } from '../utils/text';

export function useSubjectActions(params: {
  config: GeminiRequestConfig;
  transferList: number[];
}) {
  const { config, transferList } = params;

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const levelMode = useWorkspaceStore((s) => s.levelMode);
  const levelNames = useWorkspaceStore((s) => s.levelNames);
  const transferNumbers = useWorkspaceStore((s) => s.transferNumbers);
  const subjectData = useWorkspaceStore((s) => s.subjectData);
  const subjectResults = useWorkspaceStore((s) => s.subjectResults);
  const setLevelMode = useWorkspaceStore((s) => s.setLevelMode);
  const setLevelNames = useWorkspaceStore((s) => s.setLevelNames);
  const setTransferNumbers = useWorkspaceStore((s) => s.setTransferNumbers);
  const setSubjectData = useWorkspaceStore((s) => s.setSubjectData);
  const setSubjectResults = useWorkspaceStore((s) => s.setSubjectResults);
  const setTempSubjectResults = useWorkspaceStore((s) => s.setTempSubjectResults);
  const pushSentenceHistory = useWorkspaceStore((s) => s.pushSentenceHistory);

  const customStandards = useSettingsStore((s) => s.customStandards);

  const startAbortable = useUiStore((s) => s.startAbortable);
  const clearAbort = useUiStore((s) => s.clearAbort);
  const setProgress = useUiStore((s) => s.setProgress);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setToast = useUiStore((s) => s.setToast);
  const requestPiiDecision = useUiStore((s) => s.requestPiiDecision);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<UploadPreviewState | null>(null);
  const [uploadIssue, setUploadIssue] = useState<EvalUploadIssueState | null>(null);
  const [randomItemCount, setRandomItemCount] = useState(0);
  const [resumeCursor, setResumeCursor] = useState<SubjectResumeCursor | null>(null);
  const pendingUploadRef = useRef<{
    itemId: string;
    fileName: string;
    sanitizedTables: TableMatrix[];
    curriculum: GradeCurriculumMap;
    strippedItems: string[];
    standards: string[];
    topicText: string;
    missingNumbers: number[];
  } | null>(null);

  const levelDef = useMemo(() => buildLevelDef(levelMode, levelNames), [levelMode, levelNames]);
  const levelDuplicated = useMemo(
    () =>
      new Set(levelDef.ids.map((id) => normalizeCell(levelDef.labels[id]))).size !==
      levelDef.ids.length,
    [levelDef],
  );
  const randomPick =
    subjectData.items.length >= 3 ? Math.min(randomItemCount, subjectData.items.length - 1) : 0;

  const handleUploadEvalFile = async (file: File, itemId: string) => {
    if (!gradeLevel) return;
    if (file.name.toLowerCase().endsWith('.xls')) {
      pendingUploadRef.current = null;
      setUploadIssue({
        kind: 'xls-unsupported',
        itemId,
        fileName: file.name,
      });
      return;
    }

    setIsParsingFile(true);
    try {
      const rawTables = await extractTablesFromFile(file);
      const { sanitizedTables, strippedItems } = sanitizePersonalInfoFromTables(rawTables);
      const curriculum = await loadCurriculumForGrade(gradeLevel, customStandards);
      const analysis = analyzeEvalTables(sanitizedTables, curriculum, levelDef);
      const missingNumbers = findMissingStudentNumbers(sanitizedTables, levelDef);

      if (analysis.ratingCols.length === 0) {
        const suggestion = detectRatingCandidates(sanitizedTables, levelDef);
        if (suggestion) {
          pendingUploadRef.current = {
            itemId,
            fileName: file.name,
            sanitizedTables,
            curriculum,
            strippedItems,
            standards: analysis.standards,
            topicText: analysis.topics.join('\n'),
            missingNumbers,
          };
          setUploadIssue({
            kind: 'level-mismatch',
            itemId,
            fileName: file.name,
            suggestion,
            hasPartialMeta: analysis.standards.length > 0 || analysis.topics.length > 0,
          });
          return;
        }
      }

      if (!analysis.ratingCols.length && !analysis.standards.length && !analysis.topics.length) {
        throw new Error(
          `성취기준 코드나 수준(${levelDef.ids.map((id) => levelDef.labels[id]).join('/')}) 정보를 찾지 못했습니다.`,
        );
      }
      const multiItems = extractEvalItems(sanitizedTables, levelDef);
      pendingUploadRef.current = null;
      setUploadPreview({
        itemId,
        fileName: file.name,
        missingNumbers,
        strippedPersonalInfo: strippedItems,
        multiItems: multiItems.length >= 2 ? multiItems : null,
        standards: analysis.standards,
        topicText: analysis.topics.join('\n'),
        ratingCols: analysis.ratingCols,
        selectedCol: 0,
      });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : '파일을 읽는 중 오류가 발생했습니다.',
      });
    } finally {
      setIsParsingFile(false);
    }
  };

  const dismissUploadIssue = () => {
    setUploadIssue(null);
    pendingUploadRef.current = null;
  };

  const continueWithPartialMeta = () => {
    const pending = pendingUploadRef.current;
    setUploadIssue(null);
    pendingUploadRef.current = null;
    if (!pending) return;
    setUploadPreview({
      itemId: pending.itemId,
      fileName: pending.fileName,
      missingNumbers: pending.missingNumbers,
      strippedPersonalInfo: pending.strippedItems,
      multiItems: null,
      standards: pending.standards,
      topicText: pending.topicText,
      ratingCols: [],
      selectedCol: 0,
    });
  };

  const applyDetectedLevelsAndReparse = (mode: LevelMode, labels: string[]) => {
    const pending = pendingUploadRef.current;
    if (!pending) {
      setUploadIssue(null);
      return;
    }
    const nextNames = buildLevelPatchFromSuggestion(mode, labels, levelNames);
    const nextDef = buildLevelDef(mode, nextNames);
    setLevelMode(mode);
    setLevelNames(nextNames);

    const analysis = analyzeEvalTables(pending.sanitizedTables, pending.curriculum, nextDef);
    const multiItems = extractEvalItems(pending.sanitizedTables, nextDef);
    const missingNumbers = findMissingStudentNumbers(pending.sanitizedTables, nextDef);

    if (analysis.ratingCols.length === 0) {
      setToast({
        type: 'error',
        message: `설정한 표기명(${nextDef.ids.map((id) => nextDef.labels[id]).join('/')})과 일치하는 열을 찾지 못했습니다. 표기명을 다시 확인해주세요.`,
      });
      return;
    }

    setUploadIssue(null);
    pendingUploadRef.current = null;
    setUploadPreview({
      itemId: pending.itemId,
      fileName: pending.fileName,
      missingNumbers,
      strippedPersonalInfo: pending.strippedItems,
      multiItems: multiItems.length >= 2 ? multiItems : null,
      standards: analysis.standards,
      topicText: analysis.topics.join('\n'),
      ratingCols: analysis.ratingCols,
      selectedCol: 0,
    });
    setToast({
      type: 'success',
      message: `성취 수준을 ${mode}단계(${nextDef.ids.map((id) => nextDef.labels[id]).join(' · ')})로 변경하고 다시 읽었습니다.`,
    });
  };

  const applyUploadPreview = () => {
    if (!uploadPreview) return;
    if (uploadPreview.missingNumbers.length > 0) {
      const merged = parseTransferNumbers(
        [transferNumbers, ...uploadPreview.missingNumbers].join(','),
      );
      setTransferNumbers(merged.join(', '));
    }
    if (uploadPreview.multiItems?.length) {
      const made = uploadPreview.multiItems.slice(0, MAX_EVAL_ITEMS).map((it) => ({
        ...makeEvalItem(),
        topic: it.topic.trim(),
        achievementStandard: it.standard.trim(),
        counts: { ...DEFAULT_LEVEL_COUNTS, ...it.counts },
        specificPositions: { ...DEFAULT_LEVEL_POSITIONS, ...it.positions },
      }));
      setSubjectData({ items: made });
      setUploadPreview(null);
      setToast({ type: 'success', message: `평가요소 ${made.length}개가 자동으로 구성되었습니다.` });
      return;
    }

    const col = uploadPreview.ratingCols[uploadPreview.selectedCol];
    setSubjectData((prev) => {
      const items = [...prev.items];
      const idx = Math.max(
        0,
        items.findIndex((it) => it.id === uploadPreview.itemId),
      );
      const target = items[idx] || makeEvalItem();
      items[idx] = {
        ...target,
        topic: uploadPreview.topicText.trim() || target.topic,
        achievementStandard: uploadPreview.standards.length
          ? uploadPreview.standards.join('\n')
          : target.achievementStandard,
        counts: col ? { ...target.counts, ...col.counts } : target.counts,
        specificPositions: col
          ? { ...target.specificPositions, ...col.positions }
          : target.specificPositions,
      };
      return { items };
    });
    setUploadPreview(null);
    setToast({ type: 'success', message: '평가표 내용이 해당 항목에 적용되었습니다.' });
  };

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
    isParsingFile,
    canResume: Boolean(resumeCursor),
    uploadPreview,
    setUploadPreview,
    uploadIssue,
    dismissUploadIssue,
    applyDetectedLevelsAndReparse,
    continueWithPartialMeta,
    handleUploadEvalFile,
    applyUploadPreview,
    generateSubject: () => runSubjectGeneration(false),
    resumeSubject: () => runSubjectGeneration(true),
    addMoreSubject,
    regenerateSubject,
    mergeSubjectToTemp,
  };
}
