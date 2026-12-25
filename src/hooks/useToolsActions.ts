import { useCallback, useState } from 'react';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import {
  generateCumulativeList,
  generateSimilarBatch,
  runNeisAuditFix,
} from '../services/toolsGenerator';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import type { AuditFixMode, CoachIssue, DuplicateInfo, NeisWarning } from '../types/neis';
import { runWithConcurrency } from '../utils/aiHelpers';
import { downloadAsExcel, downloadTextAsHWP, type ExportableRow } from '../utils/exportFiles';
import { checkNeisWarnings, getNeisByteLength, selectDedupTargets } from '../utils/neis';
import { maskPromptPii } from '../utils/piiGuard';
import { copyToClipboard } from '../utils/text';

export type BatchAuditFilter = 'all' | 'sanitize' | 'dedup';

export function useToolsActions(params: { config: GeminiRequestConfig }) {
  const { config } = params;

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const similarSentenceData = useWorkspaceStore((s) => s.similarSentenceData);
  const cumulativeData = useWorkspaceStore((s) => s.cumulativeData);
  const setCopiedIds = useWorkspaceStore((s) => s.setCopiedIds);
  const setSimilarSentenceResults = useWorkspaceStore((s) => s.setSimilarSentenceResults);
  const setCumulativeResults = useWorkspaceStore((s) => s.setCumulativeResults);
  const pushSentenceHistory = useWorkspaceStore((s) => s.pushSentenceHistory);

  const customRules = useSettingsStore((s) => s.customRules);

  const startAbortable = useUiStore((s) => s.startAbortable);
  const clearAbort = useUiStore((s) => s.clearAbort);
  const setProgress = useUiStore((s) => s.setProgress);
  const setToast = useUiStore((s) => s.setToast);
  const requestPiiDecision = useUiStore((s) => s.requestPiiDecision);

  const [busyAuditId, setBusyAuditId] = useState<string | null>(null);
  const [batchFixFilter, setBatchFixFilter] = useState<BatchAuditFilter | null>(null);
  const [isGeneratingSimilar, setIsGeneratingSimilar] = useState(false);
  const [isGeneratingCumulative, setIsGeneratingCumulative] = useState(false);
  const isFixingBatch = batchFixFilter !== null;

  const handleCopy = useCallback(
    async (text: string, trackId?: string) => {
      if (!text.trim()) {
        setToast({ type: 'error', message: '복사할 내용이 없습니다.' });
        return;
      }
      const ok = await copyToClipboard(text);
      if (ok) {
        if (trackId) setCopiedIds((prev) => ({ ...prev, [trackId]: true }));
        setToast({
          type: 'success',
          message: '클립보드에 복사되었습니다. 나이스(NEIS)에 붙여넣기(Ctrl+V)하세요.',
        });
      } else {
        setToast({ type: 'error', message: '복사에 실패했습니다. 직접 선택해 복사해주세요.' });
      }
    },
    [setCopiedIds, setToast],
  );

  const handleExportExcel = useCallback(
    async (title: string, data: Array<string | ExportableRow>, byteLimit = 1500) => {
      const res = await downloadAsExcel(title, data, byteLimit, customRules);
      setToast({ type: res.ok ? 'success' : 'error', message: res.message });
    },
    [setToast, customRules],
  );

  const handleExportHwp = useCallback(
    async (title: string, content: string | Array<string | ExportableRow>, byteLimit = 1500) => {
      const res = await downloadTextAsHWP(title, content, byteLimit);
      setToast({ type: res.ok ? 'success' : 'error', message: res.message });
    },
    [setToast],
  );

  const handleAuditFix = useCallback(
    async (
      auditKey: string,
      text: string,
      mode: AuditFixMode,
      apply: (fixed: string) => void,
      extra?: {
        byteLimit?: number;
        warnings?: NeisWarning[];
        coachIssues?: CoachIssue[];
        historyKey?: string;
      },
    ) => {
      if (!gradeLevel) return;
      if (!config.apiKey.trim()) {
        setToast({
          type: 'error',
          message:
            'Gemini API 키가 설정되지 않았습니다. 우측 상단 [API 설정] 버튼에서 키를 입력해주세요.',
        });
        return;
      }
      setBusyAuditId(auditKey);
      try {
        const fixed = await runNeisAuditFix({
          config,
          gradeLevel,
          text,
          mode,
          byteLimit: extra?.byteLimit,
          warnings: extra?.warnings,
          coachIssues: extra?.coachIssues,
        });
        const labelMap: Record<AuditFixMode, string> = {
          shorten: '바이트 축약',
          sanitize: '유의어 순화',
          dedup: '중복 해소',
          coach: '품질 코칭 구체화',
          proofread: 'AI 문법·내용 교정',
        };
        pushSentenceHistory(extra?.historyKey || auditKey, text, labelMap[mode]);
        apply(fixed);
        const msgMap: Record<AuditFixMode, string> = {
          shorten: '나이스 바이트 기준에 맞춰 문장을 축약했습니다.',
          sanitize: '기재 유의 표현을 안전한 생기부 문체로 순화했습니다.',
          dedup: '다른 학생과 겹치지 않도록 표현을 재작성했습니다.',
          coach: '구체적 행동·과정 중심으로 문장을 한 단계 업그레이드했습니다.',
          proofread: '지적된 문법·종결어미·오류 사항을 교정했습니다.',
        };
        setToast({ type: 'success', message: msgMap[mode] });
      } catch (err) {
        setToast({
          type: 'error',
          message: `문장 보정 실패: ${err instanceof Error ? err.message : '알 수 없는 오류'}`,
        });
      } finally {
        setBusyAuditId(null);
      }
    },
    [config, gradeLevel, pushSentenceHistory, setToast],
  );

  /**
   * 경고가 있는 문장만 추려 제한 동시성(concurrency=2, RPM 15 보호)으로 병렬 일괄 보정
   * filter: 'all' (전체 문제 문장) | 'sanitize' (유의 표현만 일괄 순화) | 'dedup' (내용 중복만 일괄 해소)
   */
  const handleBatchAuditFix = useCallback(
    async <T extends { id: string | number; text: string; isBlank?: boolean }>(
      items: T[],
      byteLimit: number,
      duplicates: Record<string | number, DuplicateInfo>,
      onApplyOne: (id: string | number, fixed: string) => void,
      historyPrefix = 'audit',
      filter: BatchAuditFilter = 'all',
    ) => {
      if (!gradeLevel) return;
      if (!config.apiKey.trim()) {
        setToast({
          type: 'error',
          message:
            'Gemini API 키가 설정되지 않았습니다. 우측 상단 [API 설정] 버튼에서 키를 입력해주세요.',
        });
        return;
      }

      const dedupTargetList = filter === 'dedup' ? selectDedupTargets(items) : [];
      const targets: T[] =
        filter === 'sanitize'
          ? items.filter(
              (it) =>
                !it.isBlank &&
                Boolean(it.text.trim()) &&
                checkNeisWarnings(it.text, customRules).length > 0,
            )
          : filter === 'dedup'
            ? dedupTargetList.length > 0
              ? dedupTargetList.map((entry) => entry.item)
              : items.filter((it) => !it.isBlank && Boolean(it.text.trim()) && Boolean(duplicates[it.id]))
            : items.filter((it) => {
                if (it.isBlank || !it.text.trim()) return false;
                return (
                  getNeisByteLength(it.text) > byteLimit ||
                  checkNeisWarnings(it.text, customRules).length > 0 ||
                  Boolean(duplicates[it.id])
                );
              });

      if (targets.length === 0) {
        const emptyMsg =
          filter === 'sanitize'
            ? '유의 표현 보완이 필요한 문장이 없습니다.'
            : filter === 'dedup'
              ? '내용 중복 해소가 필요한 문장이 없습니다.'
              : '보정이 필요한 문장이 없습니다.';
        setToast({ type: 'info', message: emptyMsg });
        return;
      }

      const progressTitle =
        filter === 'sanitize'
          ? '유의 표현 일괄 순화 중...'
          : filter === 'dedup'
            ? '내용 중복 일괄 해소 중...'
            : '검수 문장 병렬 일괄 보정 중...';
      const historyReason =
        filter === 'sanitize'
          ? '유의 표현 일괄 순화'
          : filter === 'dedup'
            ? '내용 중복 일괄 해소'
            : '일괄 보정';

      const targetIdSet = new Set(targets.map((t) => t.id));
      const avoidPool: string[] = items
        .filter((it) => !it.isBlank && Boolean(it.text.trim()) && !targetIdSet.has(it.id))
        .map((it) => it.text.trim());

      const signal = startAbortable();
      setBatchFixFilter(filter);
      setProgress({
        active: true,
        label: `${progressTitle} (0/${targets.length})`,
        current: 0,
        total: targets.length,
      });
      let fixedCount = 0;
      let failedCount = 0;

      try {
        await runWithConcurrency(
          targets,
          async (item) => {
            const isOver = getNeisByteLength(item.text) > byteLimit;
            const warns = checkNeisWarnings(item.text, customRules);
            const mode: AuditFixMode =
              filter === 'sanitize'
                ? 'sanitize'
                : filter === 'dedup'
                  ? 'dedup'
                  : isOver
                    ? 'shorten'
                    : warns.length > 0
                      ? 'sanitize'
                      : 'dedup';
            const avoidTexts = mode === 'dedup' ? [...avoidPool, item.text.trim()] : undefined;
            const fixed = await runNeisAuditFix({
              config: { ...config, signal, timeoutMs: 25000 },
              gradeLevel,
              text: item.text,
              mode,
              byteLimit,
              warnings: warns,
              avoidTexts,
              onStreamDelta: (preview) =>
                setProgress({
                  active: true,
                  label: `${progressTitle} (${fixedCount + failedCount}/${targets.length})`,
                  current: fixedCount + failedCount,
                  total: targets.length,
                  streamPreview: preview,
                }),
            });
            if (mode === 'dedup') {
              avoidPool.push(fixed);
            }
            pushSentenceHistory(`${historyPrefix}_${item.id}`, item.text, historyReason);
            onApplyOne(item.id, fixed);
            return fixed;
          },
          {
            concurrency: 2,
            minIntervalMs: 350,
            signal,
            onItemSettled: (_idx, _val, err) => {
              if (err) failedCount++;
              else fixedCount++;
              setProgress({
                active: true,
                label: `${progressTitle} (${fixedCount + failedCount}/${targets.length})`,
                current: fixedCount + failedCount,
                total: targets.length,
              });
            },
          },
        );

        const doneUnit =
          filter === 'sanitize'
            ? `유의 표현 ${fixedCount}건을 일괄 순화했습니다.`
            : filter === 'dedup'
              ? `중복 문장 ${fixedCount}건을 재작성해 내용 중복을 해소했습니다.`
              : `문제 문장 ${fixedCount}건을 일괄 보정했습니다.`;

        if (failedCount > 0) {
          setToast({
            type: fixedCount > 0 ? 'info' : 'error',
            message:
              fixedCount > 0
                ? `${doneUnit} (${failedCount}건은 시간 초과 등으로 건너뜀)`
                : `일괄 보정에 실패했습니다. (${failedCount}건 시간 초과 또는 오류)`,
          });
        } else {
          setToast({ type: 'success', message: doneUnit });
        }
      } catch (err) {
        setToast({
          type: isAbortError(err) ? 'info' : 'error',
          message: isAbortError(err)
            ? `일괄 보정이 중단되었습니다. (${fixedCount}건 반영 완료)`
            : err instanceof Error
              ? err.message
              : '일괄 보정 중 오류가 발생했습니다.',
        });
      } finally {
        clearAbort();
        setBatchFixFilter(null);
        setProgress({ active: false, label: '', current: 0, total: 0 });
      }
    },
    [
      config,
      gradeLevel,
      customRules,
      pushSentenceHistory,
      startAbortable,
      clearAbort,
      setProgress,
      setToast,
    ],
  );

  const generateSimilar = async () => {
    if (!gradeLevel) return;
    if (!similarSentenceData.inputSentence.trim()) {
      setToast({ type: 'error', message: '변환할 기준 문장을 입력해주세요.' });
      return;
    }
    const decision = await requestPiiDecision(similarSentenceData.inputSentence);
    if (decision === 'cancel') return;
    const inputText =
      decision === 'mask'
        ? maskPromptPii(similarSentenceData.inputSentence)
        : similarSentenceData.inputSentence;

    const signal = startAbortable();
    setIsGeneratingSimilar(true);
    setSimilarSentenceResults([]);
    try {
      const results = await generateSimilarBatch({
        config: { ...config, signal },
        gradeLevel,
        writingStyle,
        inputSentence: inputText,
        count: similarSentenceData.count,
        onProgress: (label, current, total, streamPreview) =>
          setProgress({ active: true, label, current, total, streamPreview }),
      });
      setSimilarSentenceResults(results);
    } catch (err) {
      setToast({
        type: isAbortError(err) ? 'info' : 'error',
        message: err instanceof Error ? err.message : '유사 문장 생성 실패',
      });
    } finally {
      clearAbort();
      setIsGeneratingSimilar(false);
      setProgress({ active: false, label: '', current: 0, total: 0 });
    }
  };

  const generateCumulative = async () => {
    if (!cumulativeData.inputRecords.trim()) {
      setToast({ type: 'error', message: '분해할 원본 기록 문장을 입력해주세요.' });
      return;
    }
    const decision = await requestPiiDecision(cumulativeData.inputRecords);
    if (decision === 'cancel') return;
    const recordsText =
      decision === 'mask'
        ? maskPromptPii(cumulativeData.inputRecords)
        : cumulativeData.inputRecords;

    setIsGeneratingCumulative(true);
    setCumulativeResults([]);
    try {
      const results = await generateCumulativeList(
        config,
        recordsText,
        cumulativeData.countPerSentence,
        writingStyle,
      );
      setCumulativeResults(results);
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '누가기록 생성 실패' });
    } finally {
      setIsGeneratingCumulative(false);
    }
  };

  return {
    busyAuditId,
    isFixingBatch,
    batchFixFilter,
    isGeneratingSimilar,
    isGeneratingCumulative,
    handleCopy,
    handleExportExcel,
    handleExportHwp,
    handleAuditFix,
    handleBatchAuditFix,
    generateSimilar,
    generateCumulative,
  };
}
