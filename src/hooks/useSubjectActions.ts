import { useMemo, useState } from 'react';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import {
  generateAdditionalSubject,
  generateSubjectBatch,
  regenerateSubjectItem,
  type SubjectResumeCursor,
} from '../services/subjectGenerator';
import type { SubStepState, WorkspaceId } from '../types/domain';
import type { GenerationProgress, ToastMessage, UploadPreviewState } from '../types/neis';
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
  detectPersonalInfo,
  extractEvalItems,
  extractTablesFromFile,
  findMissingStudentNumbers,
} from '../utils/fileParser';
import { normalizeCell, parseTransferNumbers } from '../utils/text';
import type { useWorkspaceStorage } from './useWorkspaceStorage';

type StorageApi = ReturnType<typeof useWorkspaceStorage>;

export function useSubjectActions(params: {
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
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<UploadPreviewState | null>(null);
  const [randomItemCount, setRandomItemCount] = useState(0);
  const [resumeCursor, setResumeCursor] = useState<SubjectResumeCursor | null>(null);

  const levelDef = useMemo(
    () => buildLevelDef(storage.levelMode, storage.levelNames),
    [storage.levelMode, storage.levelNames],
  );
  const levelDuplicated = useMemo(
    () =>
      new Set(levelDef.ids.map((id) => normalizeCell(levelDef.labels[id]))).size !==
      levelDef.ids.length,
    [levelDef],
  );
  const randomPick =
    storage.subjectData.items.length >= 3
      ? Math.min(randomItemCount, storage.subjectData.items.length - 1)
      : 0;

  const handleUploadEvalFile = async (file: File, itemId: string) => {
    if (!storage.gradeLevel) return;
    setIsParsingFile(true);
    try {
      const tables = await extractTablesFromFile(file);
      const personal = detectPersonalInfo(tables);
      if (personal.length > 0) {
        throw new Error(
          `개인정보(${personal.join(' · ')})가 포함되어 업로드할 수 없습니다. 학생 이름·학교명·연락처를 삭제한 뒤 다시 시도해주세요.`,
        );
      }
      const curriculum = await loadCurriculumForGrade(storage.gradeLevel);
      const analysis = analyzeEvalTables(tables, curriculum, levelDef);
      if (!analysis.ratingCols.length && !analysis.standards.length && !analysis.topics.length) {
        throw new Error(
          `성취기준 코드나 수준(${levelDef.ids.map((id) => levelDef.labels[id]).join('/')}) 정보를 찾지 못했습니다.`,
        );
      }
      const multiItems = extractEvalItems(tables, levelDef);
      const missingNumbers = findMissingStudentNumbers(tables, levelDef);
      setUploadPreview({
        itemId,
        fileName: file.name,
        missingNumbers,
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

  const applyUploadPreview = () => {
    if (!uploadPreview) return;
    if (uploadPreview.missingNumbers.length > 0) {
      const merged = parseTransferNumbers(
        [storage.transferNumbers, ...uploadPreview.missingNumbers].join(','),
      );
      storage.setTransferNumbers(merged.join(', '));
    }
    if (uploadPreview.multiItems?.length) {
      const made = uploadPreview.multiItems.slice(0, MAX_EVAL_ITEMS).map((it) => ({
        ...makeEvalItem(),
        topic: it.topic.trim(),
        achievementStandard: it.standard.trim(),
        counts: { ...DEFAULT_LEVEL_COUNTS, ...it.counts },
        specificPositions: { ...DEFAULT_LEVEL_POSITIONS, ...it.positions },
      }));
      storage.setSubjectData({ items: made });
      setUploadPreview(null);
      setToast({ type: 'success', message: `평가요소 ${made.length}개가 자동으로 구성되었습니다.` });
      return;
    }

    const col = uploadPreview.ratingCols[uploadPreview.selectedCol];
    storage.setSubjectData((prev) => {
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
    if (!storage.gradeLevel) return;
    const activeItems = storage.subjectData.items.filter(evalItemHasContent);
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

    const signal = startAbortable();
    setIsGenerating(true);
    setToast(null);
    if (!useResume) {
      storage.setSubjectResults([]);
      setResumeCursor(null);
    }

    let latestCursor: SubjectResumeCursor | null = useResume ? resumeCursor : null;
    try {
      const combined = await generateSubjectBatch({
        config: { ...config, signal },
        gradeLevel: storage.gradeLevel,
        writingStyle: storage.writingStyle,
        items: storage.subjectData.items,
        levelDef,
        transferList,
        randomPick,
        resumeCursor: useResume ? resumeCursor : null,
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
        onPartialResults: (partial, cursor) => {
          storage.setSubjectResults(partial);
          latestCursor = cursor;
          setWorkspace('subject');
          setSubStep((p) => ({ ...p, subject: 'result' }));
        },
      });
      storage.setSubjectResults(combined);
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
    if (!storage.gradeLevel) return;
    setIsGenerating(true);
    try {
      const list = await generateAdditionalSubject(
        config,
        storage.gradeLevel,
        storage.subjectData.items,
        count,
        storage.writingStyle,
      );
      storage.setSubjectResults((prev) => [...prev, ...list]);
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
    if (!storage.gradeLevel) return;
    const target = storage.subjectResults.find((item) => item.id === id);
    if (!target) return;
    storage.setSubjectResults((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isLoading: true } : item)),
    );
    try {
      const fixed = await regenerateSubjectItem(
        config,
        storage.gradeLevel,
        target.text,
        storage.writingStyle,
      );
      storage.setSubjectResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, text: fixed, isLoading: false } : item)),
      );
    } catch (err) {
      storage.setSubjectResults((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isLoading: false } : item)),
      );
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : '문장 재작성에 실패했습니다.',
      });
    }
  };

  const mergeSubjectToTemp = () => {
    const groups: Record<number, typeof storage.subjectResults> = {};
    const noPos: typeof storage.subjectResults = [];
    storage.subjectResults.forEach((s) => {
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
    storage.setTempSubjectResults((prev) => {
      const next = [...prev];
      units.forEach(({ text, studentNo }, idx) => {
        if (next[idx]) {
          next[idx] = {
            ...next[idx],
            text: `${next[idx].text.trim()} ${text}`.trim(),
            studentNo: next[idx].studentNo ?? studentNo,
          };
        } else {
          next[idx] = { id: `ts_${Date.now()}_${idx}`, level: '통합', text, studentNo, isEditing: false };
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
    handleUploadEvalFile,
    applyUploadPreview,
    generateSubject: () => runSubjectGeneration(false),
    resumeSubject: () => runSubjectGeneration(true),
    addMoreSubject,
    regenerateSubject,
    mergeSubjectToTemp,
  };
}
