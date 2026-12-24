import { useCallback, useEffect, useRef, useState } from 'react';
import type { EvalUploadIssueState } from '../components/workspaces/subject/EvalUploadIssueModal';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import {
  enrichEvalTopicsWithAi,
  type EvalTopicEnrichInput,
} from '../services/planTopicAiEnricher';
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
  subject: string;
  planContext: string;
  strippedItems: string[];
  standards: string[];
  topicText: string;
  missingNumbers: number[];
  planStandardCount: number;
}

export function useEvalFileUpload(levelDef: LevelDef, config: GeminiRequestConfig) {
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
  const [enrichingItemId, setEnrichingItemId] = useState<string | null>(null);
  const [uploadPreview, setUploadPreviewState] = useState<UploadPreviewState | null>(null);
  const [uploadIssue, setUploadIssue] = useState<EvalUploadIssueState | null>(null);
  const pendingUploadRef = useRef<PendingEvalUpload | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiReqIdRef = useRef(0);

  const abortPreviewAi = useCallback(() => {
    aiReqIdRef.current += 1;
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortPreviewAi();
    };
  }, [abortPreviewAi]);

  const setUploadPreview = useCallback(
    (next: UploadPreviewState | null) => {
      if (next === null) {
        abortPreviewAi();
      }
      setUploadPreviewState(next);
    },
    [abortPreviewAi],
  );

  const resolvePlanSource = (itemId: string) => {
    const direct = subjectData.items.find((it) => it.id === itemId);
    if (direct?.performancePlanContext?.trim()) {
      return {
        subject: direct.subject,
        planContext: direct.performancePlanContext.trim(),
        planFileName: direct.performancePlanFileName,
        planMeta: direct.performancePlanMeta,
      };
    }
    const sameSubject = direct?.subject
      ? subjectData.items.find(
          (it) => it.subject === direct.subject && it.performancePlanContext?.trim(),
        )
      : undefined;
    const anyPlan =
      sameSubject || subjectData.items.find((it) => it.performancePlanContext?.trim());
    return {
      subject: direct?.subject || anyPlan?.subject || '',
      planContext: anyPlan?.performancePlanContext?.trim() || '',
      planFileName: anyPlan?.performancePlanFileName,
      planMeta: anyPlan?.performancePlanMeta,
    };
  };

  const runAiTopicEnrichForPreview = useCallback(
    async (preview: UploadPreviewState, forceOverwrite = false) => {
      const planContext = preview.planContext?.trim() || '';
      if (!planContext) return;

      if (!config.apiKey.trim()) {
        setUploadPreviewState((prev) =>
          prev
            ? {
                ...prev,
                aiEnrichStatus: 'no-key',
                aiEnrichMessage:
                  'API 키를 설정하면 AI가 수행평가 계획의 교수학습 내용을 분석해 평가 과제·수업 관찰 내용을 더 구체적으로 자동 작성합니다.',
              }
            : null,
        );
        return;
      }

      const itemsToEnrich: EvalTopicEnrichInput[] = preview.multiItems?.length
        ? preview.multiItems.map((it, idx) => ({
            index: idx,
            label: it.label,
            standard: it.standard,
            rawTopic: it.rawTopic || it.topic,
          }))
        : [
            {
              index: 0,
              label: preview.ratingCols[preview.selectedCol]?.label || preview.fileName,
              standard: preview.standards.join('\n'),
              rawTopic: preview.rawTopicText || preview.topicText,
            },
          ];

      if (itemsToEnrich.every((it) => !it.rawTopic.trim() && !it.standard.trim())) {
        return;
      }

      abortPreviewAi();
      const reqId = aiReqIdRef.current;
      const controller = new AbortController();
      aiAbortRef.current = controller;

      const baselineMultiTopics = preview.multiItems?.map((it) => it.topic) ?? null;
      const baselineSingleTopic = preview.topicText;

      setUploadPreviewState((prev) =>
        prev
          ? {
              ...prev,
              aiEnrichStatus: 'loading',
              aiEnrichMessage:
                'AI가 수행평가 계획의 단원명·교수학습 내용을 참고해 평가 과제·수업 관찰 내용을 구체적으로 정리하고 있습니다...',
            }
          : null,
      );

      try {
        const enrichedMap = await enrichEvalTopicsWithAi({
          config: { ...config, signal: controller.signal },
          gradeLevel,
          subject: preview.subject,
          planContext,
          items: itemsToEnrich,
        });

        if (reqId !== aiReqIdRef.current) return;

        let appliedCount = 0;
        setUploadPreviewState((prev) => {
          if (!prev) return null;

          if (prev.multiItems?.length) {
            const nextItems = prev.multiItems.map((it, idx) => {
              const hit = enrichedMap.get(idx);
              if (!hit?.matchedFromPlan || !hit.enrichedTopic) return it;
              const untouched = baselineMultiTopics && it.topic === baselineMultiTopics[idx];
              if (!forceOverwrite && !untouched) return it;
              appliedCount += 1;
              return {
                ...it,
                topic: hit.enrichedTopic,
                topicEnrichedFromPlan: true,
                topicEnrichedSource: 'ai' as const,
              };
            });
            return {
              ...prev,
              multiItems: nextItems,
              aiEnrichStatus: 'done',
              aiEnrichMessage:
                appliedCount > 0
                  ? `AI가 수행평가 계획의 단원명·교수학습 내용을 반영해 평가요소 ${appliedCount}개의 내용을 구체적으로 작성했습니다.`
                  : '수행평가 계획에서 일치하는 교수학습 내용을 찾지 못해 기존 내용을 유지했습니다.',
            };
          }

          const singleHit = enrichedMap.get(0);
          const untouched = prev.topicText === baselineSingleTopic;
          if (singleHit?.matchedFromPlan && singleHit.enrichedTopic && (forceOverwrite || untouched)) {
            appliedCount = 1;
            return {
              ...prev,
              topicText: singleHit.enrichedTopic,
              topicEnrichedFromPlan: true,
              topicEnrichedSource: 'ai',
              aiEnrichStatus: 'done',
              aiEnrichMessage:
                'AI가 수행평가 계획의 단원명·교수학습 내용을 반영해 평가 과제·수업 관찰 내용을 구체적으로 작성했습니다.',
            };
          }
          return {
            ...prev,
            aiEnrichStatus: 'done',
            aiEnrichMessage:
              '수행평가 계획에서 일치하는 교수학습 내용을 찾지 못해 기존 내용을 유지했습니다.',
          };
        });
      } catch (err) {
        if (reqId !== aiReqIdRef.current) return;
        if (isAbortError(err)) {
          setUploadPreviewState((prev) =>
            prev
              ? {
                  ...prev,
                  aiEnrichStatus: 'idle',
                  aiEnrichMessage: undefined,
                }
              : null,
          );
          return;
        }
        setUploadPreviewState((prev) =>
          prev
            ? {
                ...prev,
                aiEnrichStatus: 'error',
                aiEnrichMessage:
                  err instanceof Error
                    ? err.message
                    : 'AI 교수학습 내용 상세화 중 오류가 발생했습니다.',
              }
            : null,
        );
      } finally {
        if (aiAbortRef.current === controller) {
          aiAbortRef.current = null;
        }
      }
    },
    [abortPreviewAi, config, gradeLevel],
  );

  const openPreviewAndMaybeEnrich = (preview: UploadPreviewState) => {
    setUploadPreviewState(preview);
    if (preview.planContext?.trim()) {
      void runAiTopicEnrichForPreview(preview, false);
    }
  };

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
      const planSrc = resolvePlanSource(itemId);
      const planContext = planSrc.planContext;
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
        const single = neisBlock.items.length === 1 ? neisBlock.items[0] : null;
        openPreviewAndMaybeEnrich({
          itemId,
          fileName: file.name,
          missingNumbers: neisBlock.missingNumbers,
          strippedPersonalInfo: strippedItems,
          multiItems: neisBlock.items.length >= 2 ? neisBlock.items : null,
          standards: neisBlock.standards,
          usedPlanAssist: Boolean(planContext),
          planStandardCount: neisBlock.planStandardCount,
          levelMappingNotice: neisBlock.levelMappingNotice,
          topicText: single ? single.topic : neisBlock.topics.join('\n'),
          rawTopicText: single ? single.rawTopic || single.label : neisBlock.topics.join('\n'),
          topicEnrichedFromPlan: single ? single.topicEnrichedFromPlan : undefined,
          topicEnrichedSource: single ? single.topicEnrichedSource : undefined,
          subject: planSrc.subject,
          planContext: planContext || undefined,
          aiEnrichStatus: 'idle',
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
            subject: planSrc.subject,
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
      const single = multiItems.length === 1 ? multiItems[0] : null;
      const singleStandards =
        analysis.standards.length > 0
          ? analysis.standards
          : single?.standard
            ? single.standard.split('\n').filter(Boolean)
            : [];

      pendingUploadRef.current = null;
      openPreviewAndMaybeEnrich({
        itemId,
        fileName: file.name,
        missingNumbers,
        strippedPersonalInfo: strippedItems,
        multiItems: multiItems.length >= 2 ? multiItems : null,
        standards: singleStandards,
        usedPlanAssist: Boolean(planContext),
        planStandardCount: analysis.planStandardCount,
        topicText: single ? single.topic : analysis.topics.join('\n'),
        rawTopicText: single ? single.rawTopic || single.label : analysis.topics.join('\n'),
        topicEnrichedFromPlan: single ? single.topicEnrichedFromPlan : undefined,
        topicEnrichedSource: single ? single.topicEnrichedSource : undefined,
        subject: planSrc.subject,
        planContext: planContext || undefined,
        aiEnrichStatus: 'idle',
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
    openPreviewAndMaybeEnrich({
      itemId: pending.itemId,
      fileName: pending.fileName,
      missingNumbers: pending.missingNumbers,
      strippedPersonalInfo: pending.strippedItems,
      multiItems: null,
      standards: pending.standards,
      usedPlanAssist: Boolean(pending.planContext),
      planStandardCount: pending.planStandardCount,
      topicText: pending.topicText,
      rawTopicText: pending.topicText,
      subject: pending.subject,
      planContext: pending.planContext || undefined,
      aiEnrichStatus: 'idle',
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
      const single = neisBlock.items.length === 1 ? neisBlock.items[0] : null;
      openPreviewAndMaybeEnrich({
        itemId: pending.itemId,
        fileName: pending.fileName,
        missingNumbers: neisBlock.missingNumbers,
        strippedPersonalInfo: pending.strippedItems,
        multiItems: neisBlock.items.length >= 2 ? neisBlock.items : null,
        standards: neisBlock.standards,
        usedPlanAssist: Boolean(pending.planContext),
        planStandardCount: neisBlock.planStandardCount,
        levelMappingNotice: neisBlock.levelMappingNotice,
        topicText: single ? single.topic : neisBlock.topics.join('\n'),
        rawTopicText: single ? single.rawTopic || single.label : neisBlock.topics.join('\n'),
        topicEnrichedFromPlan: single ? single.topicEnrichedFromPlan : undefined,
        topicEnrichedSource: single ? single.topicEnrichedSource : undefined,
        subject: pending.subject,
        planContext: pending.planContext || undefined,
        aiEnrichStatus: 'idle',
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

    const single = multiItems.length === 1 ? multiItems[0] : null;
    setUploadIssue(null);
    pendingUploadRef.current = null;
    openPreviewAndMaybeEnrich({
      itemId: pending.itemId,
      fileName: pending.fileName,
      missingNumbers,
      strippedPersonalInfo: pending.strippedItems,
      multiItems: multiItems.length >= 2 ? multiItems : null,
      standards: analysis.standards,
      usedPlanAssist: Boolean(pending.planContext),
      planStandardCount: analysis.planStandardCount,
      topicText: single ? single.topic : analysis.topics.join('\n'),
      rawTopicText: single ? single.rawTopic || single.label : analysis.topics.join('\n'),
      topicEnrichedFromPlan: single ? single.topicEnrichedFromPlan : undefined,
      topicEnrichedSource: single ? single.topicEnrichedSource : undefined,
      subject: pending.subject,
      planContext: pending.planContext || undefined,
      aiEnrichStatus: 'idle',
      ratingCols: analysis.ratingCols,
      selectedCol: 0,
    });
    setToast({
      type: 'success',
      message: `성취 수준을 ${mode}단계(${nextDef.ids.map((id) => nextDef.labels[id]).join(' · ')})로 변경하고 다시 읽었습니다.`,
    });
  };

  const rerunAiTopicEnrich = () => {
    if (!uploadPreview) return;
    void runAiTopicEnrichForPreview(uploadPreview, true);
  };

  const cancelAiTopicEnrich = () => {
    abortPreviewAi();
    setUploadPreviewState((prev) =>
      prev ? { ...prev, aiEnrichStatus: 'idle', aiEnrichMessage: undefined } : null,
    );
  };

  const enrichCardTopicWithAi = async (itemId: string) => {
    const target = subjectData.items.find((it) => it.id === itemId);
    if (!target) return;
    const planContext = target.performancePlanContext?.trim() || '';
    if (!planContext) {
      setToast({
        type: 'error',
        message: '먼저 수행평가 계획 파일을 업로드해주세요.',
      });
      return;
    }
    if (!config.apiKey.trim()) {
      setToast({
        type: 'error',
        message: '우측 상단 [API 설정]에서 Gemini API 키를 먼저 입력해주세요.',
      });
      return;
    }

    const standardText = [target.achievementStandard.trim(), target.manualStandard.trim()]
      .filter(Boolean)
      .join('\n');
    if (!target.topic.trim() && !standardText) {
      setToast({
        type: 'error',
        message: '성취기준 또는 평가요소 내용을 먼저 입력하거나 NEIS 평가표를 불러와주세요.',
      });
      return;
    }

    setEnrichingItemId(itemId);
    try {
      const enrichedMap = await enrichEvalTopicsWithAi({
        config,
        gradeLevel,
        subject: target.subject,
        planContext,
        items: [
          {
            index: 0,
            label: target.subject || '평가요소',
            standard: standardText,
            rawTopic: target.topic.trim(),
          },
        ],
      });
      const hit = enrichedMap.get(0);
      if (hit?.matchedFromPlan && hit.enrichedTopic) {
        setSubjectData((prev) => ({
          items: prev.items.map((it) =>
            it.id === itemId ? { ...it, topic: hit.enrichedTopic } : it,
          ),
        }));
        setToast({
          type: 'success',
          message: '수행평가 계획의 단원명·교수학습 내용을 반영해 구체적으로 정리했습니다.',
        });
      } else {
        setToast({
          type: 'info',
          message: '수행평가 계획에서 일치하는 단원·교수학습 내용을 찾지 못했습니다.',
        });
      }
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'AI 교수학습 내용 상세화 중 오류가 발생했습니다.',
      });
    } finally {
      setEnrichingItemId(null);
    }
  };

  const applyUploadPreview = () => {
    if (!uploadPreview) return;
    abortPreviewAi();
    const planSrc = resolvePlanSource(uploadPreview.itemId);

    if (uploadPreview.missingNumbers.length > 0) {
      const merged = parseTransferNumbers(
        [transferNumbers, ...uploadPreview.missingNumbers].join(','),
      );
      setTransferNumbers(merged.join(', '));
    }
    if (uploadPreview.multiItems?.length) {
      const made = uploadPreview.multiItems.slice(0, MAX_EVAL_ITEMS).map((it) => ({
        ...makeEvalItem(planSrc.subject || undefined),
        topic: it.topic.trim(),
        achievementStandard: it.standard.trim(),
        performancePlanContext: planSrc.planContext || undefined,
        performancePlanFileName: planSrc.planFileName,
        performancePlanMeta: planSrc.planMeta,
        counts: { ...DEFAULT_LEVEL_COUNTS, ...it.counts },
        specificPositions: { ...DEFAULT_LEVEL_POSITIONS, ...it.positions },
      }));
      setSubjectData({ items: made });
      setUploadPreviewState(null);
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
        performancePlanContext: target.performancePlanContext || planSrc.planContext || undefined,
        performancePlanFileName: target.performancePlanFileName || planSrc.planFileName,
        performancePlanMeta: target.performancePlanMeta || planSrc.planMeta,
        counts: col ? { ...target.counts, ...col.counts } : target.counts,
        specificPositions: col
          ? { ...target.specificPositions, ...col.positions }
          : target.specificPositions,
      };
      return { items };
    });
    setUploadPreviewState(null);
    setToast({ type: 'success', message: '평가표 내용이 해당 항목에 적용되었습니다.' });
  };

  return {
    isParsingFile,
    enrichingItemId,
    uploadPreview,
    setUploadPreview,
    uploadIssue,
    dismissUploadIssue,
    applyDetectedLevelsAndReparse,
    continueWithPartialMeta,
    handleUploadEvalFile,
    rerunAiTopicEnrich,
    cancelAiTopicEnrich,
    enrichCardTopicWithAi,
    applyUploadPreview,
  };
}
