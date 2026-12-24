import { useRef, useState } from 'react';
import type { EvalUploadIssueState } from '../components/workspaces/subject/EvalUploadIssueModal';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import type { GradeCurriculumMap, LevelDef, LevelMode } from '../types/domain';
import type { UploadPreviewState } from '../types/neis';
import {
  buildLevelPatchFromSuggestion,
  detectRatingCandidates,
} from '../utils/evalLevelDetect';
import {
  buildLevelDef,
  DEFAULT_LEVEL_COUNTS,
  DEFAULT_LEVEL_POSITIONS,
  makeEvalItem,
  MAX_EVAL_ITEMS,
} from '../utils/evalLevels';
import {
  analyzeEvalTables,
  extractEvalItems,
  extractTablesFromFile,
  findMissingStudentNumbers,
  sanitizePersonalInfoFromTables,
  type TableMatrix,
} from '../utils/fileParser';
import { parseNeisSubjectBlockTables } from '../utils/neisSubjectParser';
import { parseTransferNumbers } from '../utils/text';

interface PendingEvalUpload {
  itemId: string;
  fileName: string;
  sanitizedTables: TableMatrix[];
  curriculum: GradeCurriculumMap;
  planContext: string;
  strippedItems: string[];
  standards: string[];
  topicText: string;
  missingNumbers: number[];
  planStandardCount: number;
}

export function useEvalFileUpload(levelDef: LevelDef) {
  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const levelNames = useWorkspaceStore((s) => s.levelNames);
  const transferNumbers = useWorkspaceStore((s) => s.transferNumbers);
  const subjectData = useWorkspaceStore((s) => s.subjectData);
  const setLevelMode = useWorkspaceStore((s) => s.setLevelMode);
  const setLevelNames = useWorkspaceStore((s) => s.setLevelNames);
  const setTransferNumbers = useWorkspaceStore((s) => s.setTransferNumbers);
  const setSubjectData = useWorkspaceStore((s) => s.setSubjectData);
  const customStandards = useSettingsStore((s) => s.customStandards);
  const setToast = useUiStore((s) => s.setToast);

  const [isParsingFile, setIsParsingFile] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<UploadPreviewState | null>(null);
  const [uploadIssue, setUploadIssue] = useState<EvalUploadIssueState | null>(null);
  const pendingUploadRef = useRef<PendingEvalUpload | null>(null);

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
      const sourceItem = subjectData.items.find((it) => it.id === itemId);
      const planContext = sourceItem?.performancePlanContext?.trim() || '';
      const rawTables = await extractTablesFromFile(file);
      const { sanitizedTables, strippedItems } = sanitizePersonalInfoFromTables(rawTables);
      const curriculum = await loadCurriculumForGrade(gradeLevel, customStandards);
      // 1순위: NEIS [교과평가 - 교과별 평가] 세로 학생 블록 형식 전용 파서
      const neisBlock = parseNeisSubjectBlockTables(
        sanitizedTables,
        curriculum,
        levelDef,
        planContext,
      );
      if (neisBlock) {
        pendingUploadRef.current = null;
        setUploadPreview({
          itemId,
          fileName: file.name,
          missingNumbers: neisBlock.missingNumbers,
          strippedPersonalInfo: strippedItems,
          multiItems: neisBlock.items.length >= 2 ? neisBlock.items : null,
          standards: neisBlock.standards,
          usedPlanAssist: Boolean(planContext),
          planStandardCount: neisBlock.planStandardCount,
          levelMappingNotice: neisBlock.levelMappingNotice,
          topicText: neisBlock.topics.join('\n'),
          ratingCols: neisBlock.ratingCols,
          selectedCol: 0,
        });
        return;
      }

      // 2순위: 가로형(학생 행 × 평가요소 열) 일반 평가표 파서
      const analysis = analyzeEvalTables(sanitizedTables, curriculum, levelDef, planContext);
      const missingNumbers = findMissingStudentNumbers(sanitizedTables, levelDef);

      if (analysis.ratingCols.length === 0) {
        const suggestion = detectRatingCandidates(sanitizedTables, levelDef);
        if (suggestion) {
          pendingUploadRef.current = {
            itemId,
            fileName: file.name,
            sanitizedTables,
            curriculum,
            planContext,
            strippedItems,
            standards: analysis.standards,
            topicText: analysis.topics.join('\n'),
            missingNumbers,
            planStandardCount: analysis.planStandardCount,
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

      const multiItems = extractEvalItems(sanitizedTables, levelDef, curriculum, planContext);
      pendingUploadRef.current = null;
      setUploadPreview({
        itemId,
        fileName: file.name,
        missingNumbers,
        strippedPersonalInfo: strippedItems,
        multiItems: multiItems.length >= 2 ? multiItems : null,
        standards: analysis.standards,
        usedPlanAssist: Boolean(planContext),
        planStandardCount: analysis.planStandardCount,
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
      usedPlanAssist: Boolean(pending.planContext),
      planStandardCount: pending.planStandardCount,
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

    const neisBlock = parseNeisSubjectBlockTables(
      pending.sanitizedTables,
      pending.curriculum,
      nextDef,
      pending.planContext,
    );
    if (neisBlock) {
      setUploadIssue(null);
      pendingUploadRef.current = null;
      setUploadPreview({
        itemId: pending.itemId,
        fileName: pending.fileName,
        missingNumbers: neisBlock.missingNumbers,
        strippedPersonalInfo: pending.strippedItems,
        multiItems: neisBlock.items.length >= 2 ? neisBlock.items : null,
        standards: neisBlock.standards,
        usedPlanAssist: Boolean(pending.planContext),
        planStandardCount: neisBlock.planStandardCount,
        levelMappingNotice: neisBlock.levelMappingNotice,
        topicText: neisBlock.topics.join('\n'),
        ratingCols: neisBlock.ratingCols,
        selectedCol: 0,
      });
      setToast({
        type: 'success',
        message: `성취 수준을 ${mode}단계(${nextDef.ids.map((id) => nextDef.labels[id]).join(' · ')})로 변경하고 다시 읽었습니다.`,
      });
      return;
    }

    const analysis = analyzeEvalTables(
      pending.sanitizedTables,
      pending.curriculum,
      nextDef,
      pending.planContext,
    );
    const multiItems = extractEvalItems(
      pending.sanitizedTables,
      nextDef,
      pending.curriculum,
      pending.planContext,
    );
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
      usedPlanAssist: Boolean(pending.planContext),
      planStandardCount: analysis.planStandardCount,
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
      const src = subjectData.items.find((it) => it.id === uploadPreview.itemId);
      const made = uploadPreview.multiItems.slice(0, MAX_EVAL_ITEMS).map((it) => ({
        ...makeEvalItem(src?.subject),
        topic: it.topic.trim(),
        achievementStandard: it.standard.trim(),
        performancePlanContext: src?.performancePlanContext,
        performancePlanFileName: src?.performancePlanFileName,
        performancePlanMeta: src?.performancePlanMeta,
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

  return {
    isParsingFile,
    uploadPreview,
    setUploadPreview,
    uploadIssue,
    dismissUploadIssue,
    applyDetectedLevelsAndReparse,
    continueWithPartialMeta,
    handleUploadEvalFile,
    applyUploadPreview,
  };
}
