import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadCurriculumForGrade } from '../data/curriculum/loader';
import { isAbortError, type GeminiRequestConfig } from '../services/geminiClient';
import {
  runAiSummaryAudit,
  runStudentCrossConsistencyAudit,
} from '../services/summaryAuditService';
import { runNeisAuditFix } from '../services/toolsGenerator';
import { useAuditStore } from '../stores/useAuditStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import type { ManualColumnMapping } from '../types/audit';
import type { GradeCurriculumMap } from '../types/domain';
import type { AuditFixMode } from '../types/neis';
import {
  downloadAuditChecklistExcel,
  downloadCorrectedSummaryExcel,
  downloadCorrectedSummaryHwpx,
} from '../utils/exportAuditReport';
import { checkNeisWarnings } from '../utils/neis';
import { maskPromptPii } from '../utils/piiGuard';
import {
  buildDemoSummarySheet,
  parseSummaryFile,
  parseSummaryPaste,
  remapSummaryTables,
} from '../utils/summaryParser';
import { copyToClipboard } from '../utils/text';

export function useSummaryAudit(params: { config: GeminiRequestConfig }) {
  const { config } = params;

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const customRules = useSettingsStore((s) => s.customRules);
  const auditConsistencyRules = useSettingsStore((s) => s.auditConsistencyRules);
  const customStandards = useSettingsStore((s) => s.customStandards);
  const [curriculum, setCurriculum] = useState<GradeCurriculumMap | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    if (!gradeLevel) {
      setCurriculum(undefined);
      return;
    }
    void loadCurriculumForGrade(gradeLevel, customStandards).then((map) => {
      if (alive) setCurriculum(map);
    });
    return () => {
      alive = false;
    };
  }, [gradeLevel, customStandards]);

  const sheet = useAuditStore((s) => s.sheet);
  const records = useAuditStore((s) => s.records);
  const issues = useAuditStore((s) => s.issues);
  const loadParsedSheet = useAuditStore((s) => s.loadParsedSheet);
  const loadBaselineSheet = useAuditStore((s) => s.loadBaselineSheet);
  const clearBaselineSheet = useAuditStore((s) => s.clearBaselineSheet);
  const rerunLocalAudit = useAuditStore((s) => s.rerunLocalAudit);
  const mergeAiIssues = useAuditStore((s) => s.mergeAiIssues);
  const updateRecordText = useAuditStore((s) => s.updateRecordText);
  const undoRecordText = useAuditStore((s) => s.undoRecordText);
  const restoreOriginalRecord = useAuditStore((s) => s.restoreOriginalRecord);
  const applySuggestion = useAuditStore((s) => s.applySuggestion);
  const ignoreIssue = useAuditStore((s) => s.ignoreIssue);
  const reopenIssue = useAuditStore((s) => s.reopenIssue);
  const fixAllMechanicalIssues = useAuditStore((s) => s.fixAllMechanicalIssues);
  const markRecordCopied = useAuditStore((s) => s.markRecordCopied);
  const clearSession = useAuditStore((s) => s.clearSession);

  const setToast = useUiStore((s) => s.setToast);
  const setProgress = useUiStore((s) => s.setProgress);
  const startAbortable = useUiStore((s) => s.startAbortable);
  const clearAbort = useUiStore((s) => s.clearAbort);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);

  const [isParsing, setIsParsing] = useState(false);
  const [isRunningAi, setIsRunningAi] = useState(false);
  const [busyAiFixRecordId, setBusyAiFixRecordId] = useState<string | null>(null);

  const auditOptions = useMemo(
    () => ({ gradeLevel, customRules, auditConsistencyRules, curriculum }),
    [gradeLevel, customRules, auditConsistencyRules, curriculum],
  );

  // 커스텀 금지어/표기 통일 규칙/교육과정 변경 시 열려있는 일람표 자동 재검수
  useEffect(() => {
    if (sheet) {
      rerunLocalAudit(auditOptions);
    }
  }, [auditOptions, rerunLocalAudit, sheet]);

  const notifyLoaded = useCallback(
    (studentCount: number, recordCount: number, strippedPii: string[]) => {
      const openCount = useAuditStore
        .getState()
        .issues.filter((i) => i.status === 'open').length;
      const piiNote =
        strippedPii.length > 0 ? ` · 개인정보(${strippedPii.join(', ')}) 즉시 폐기 완료` : '';
      setToast({
        type: 'success',
        message: `${studentCount}명 · ${recordCount}개 항목 로컬 검수 완료 (점검 필요 ${openCount}건${piiNote})`,
      });
    },
    [setToast],
  );

  const handleFileUpload = useCallback(
    async (file: File) => {
      setIsParsing(true);
      try {
        const parsed = await parseSummaryFile(file);
        loadParsedSheet(parsed, auditOptions);
        notifyLoaded(parsed.studentCount, parsed.records.length, parsed.strippedPiiSummary);
      } catch (err) {
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : '종합일람표 파일을 읽지 못했습니다.',
        });
      } finally {
        setIsParsing(false);
      }
    },
    [auditOptions, loadParsedSheet, notifyLoaded, setToast],
  );

  const handlePasteImport = useCallback(
    (rawText: string, defaultArea?: string) => {
      setIsParsing(true);
      try {
        const parsed = parseSummaryPaste(rawText, defaultArea);
        loadParsedSheet(parsed, auditOptions);
        notifyLoaded(parsed.studentCount, parsed.records.length, parsed.strippedPiiSummary);
        return true;
      } catch (err) {
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : '붙여넣은 내용을 분석하지 못했습니다.',
        });
        return false;
      } finally {
        setIsParsing(false);
      }
    },
    [auditOptions, loadParsedSheet, notifyLoaded, setToast],
  );

  const handleUploadBaselineFile = useCallback(
    async (file: File) => {
      setIsParsing(true);
      try {
        const parsed = await parseSummaryFile(file);
        const res = loadBaselineSheet(parsed, auditOptions);
        setToast({
          type: 'success',
          message: `1학기 비교 완료: ${res.matchedCount}개 항목 대조 (1학기 복붙 의심 ${res.copyPasteCount}건 · 개인정보 즉시 폐기)`,
        });
      } catch (err) {
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : '1학기 비교 파일을 읽지 못했습니다.',
        });
      } finally {
        setIsParsing(false);
      }
    },
    [auditOptions, loadBaselineSheet, setToast],
  );

  const handleClearBaseline = useCallback(() => {
    clearBaselineSheet(auditOptions);
    setToast({ type: 'info', message: '1학기 비교 기준 일람표를 메모리에서 해제했습니다.' });
  }, [auditOptions, clearBaselineSheet, setToast]);

  const handleLoadDemo = useCallback(() => {
    const demo = buildDemoSummarySheet();
    loadParsedSheet(demo, auditOptions);
    notifyLoaded(demo.studentCount, demo.records.length, demo.strippedPiiSummary);
  }, [auditOptions, loadParsedSheet, notifyLoaded]);

  const handleRemapColumns = useCallback(
    (mapping: ManualColumnMapping) => {
      if (!sheet) return false;
      try {
        const remapped = remapSummaryTables(sheet, mapping);
        loadParsedSheet(remapped, auditOptions);
        setToast({
          type: 'success',
          message: `열 매핑을 반영해 ${remapped.studentCount}명 · ${remapped.records.length}개 항목을 다시 검수했습니다.`,
        });
        return true;
      } catch (err) {
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : '열 매핑 적용에 실패했습니다.',
        });
        return false;
      }
    },
    [auditOptions, loadParsedSheet, setToast, sheet],
  );

  const handleRunAiAudit = useCallback(
    async (targetRecordIds?: string[]) => {
      if (!config.apiKey.trim()) {
        setToast({
          type: 'info',
          message: 'AI 심층 문맥·문법 검수를 실행하려면 먼저 Gemini API 키를 연결해주세요.',
        });
        setShowApiKeyModal(true);
        return;
      }

      const targets = targetRecordIds
        ? records.filter((r) => targetRecordIds.includes(r.id) && r.currentText.trim().length > 0 && !r.isTransfer)
        : records.filter((r) => r.currentText.trim().length > 0 && !r.isTransfer);

      if (targets.length === 0) {
        setToast({ type: 'info', message: 'AI 심층 검수 대상 항목이 없습니다.' });
        return;
      }

      const signal = startAbortable();
      setIsRunningAi(true);
      setProgress({
        active: true,
        label: `AI 심층 내용·문법 검수 중... (0/${targets.length}건 · 개인정보 제외)`,
        current: 0,
        total: targets.length,
      });

      try {
        const result = await runAiSummaryAudit({
          config: { ...config, signal },
          gradeLevel,
          records: targets,
          onProgress: (done, total, streamPreview) =>
            setProgress({
              active: true,
              label: `AI 심층 내용·문법 검수 중... (${done}/${total}건 · 개인정보 제외)`,
              current: done,
              total,
              streamPreview,
            }),
        });

        mergeAiIssues(result.auditedRecordIds, result.issues);

        if (result.failedBatchCount > 0) {
          setToast({
            type: result.auditedRecordIds.length > 0 ? 'info' : 'error',
            message: `AI 검수 ${result.auditedRecordIds.length}건 완료 (오류 ${result.issues.length}건 발견 · ${result.failedBatchCount}개 배치는 일시 오류로 건너뜀)`,
          });
        } else {
          setToast({
            type: 'success',
            message: `AI 심층 검수 완료! ${result.auditedRecordIds.length}개 항목에서 문맥·문법 수정 제안 ${result.issues.length}건을 찾았습니다.`,
          });
        }
      } catch (err) {
        setToast({
          type: isAbortError(err) ? 'info' : 'error',
          message: isAbortError(err)
            ? 'AI 심층 검수를 중단했습니다.'
            : err instanceof Error
              ? err.message
              : 'AI 심층 검수 중 오류가 발생했습니다.',
        });
      } finally {
        clearAbort();
        setIsRunningAi(false);
        setProgress({ active: false, label: '', current: 0, total: 0 });
      }
    },
    [
      clearAbort,
      config,
      gradeLevel,
      mergeAiIssues,
      records,
      setProgress,
      setShowApiKeyModal,
      setToast,
      startAbortable,
    ],
  );

  const handleFixAllMechanical = useCallback(
    (recordIds: string[] | null = null) => {
      const res = fixAllMechanicalIssues(recordIds, auditOptions);
      if (res.totalFixedItems === 0) {
        setToast({
          type: 'info',
          message: '자동으로 일괄 수정할 공백·서식 오류가 없습니다.',
        });
        return;
      }
      setToast({
        type: 'success',
        message: `${res.fixedRecords}개 항목에서 공백·서식·중복 오류 ${res.totalFixedItems}건을 일괄 교정했습니다.`,
      });
    },
    [auditOptions, fixAllMechanicalIssues, setToast],
  );

  const handleRunStudentCrossAudit = useCallback(async () => {
    if (!config.apiKey.trim()) {
      setToast({
        type: 'info',
        message: '학생 단위 교차 일관성 AI 검수를 실행하려면 먼저 Gemini API 키를 연결해주세요.',
      });
      setShowApiKeyModal(true);
      return;
    }

    const signal = startAbortable();
    setIsRunningAi(true);
    setProgress({
      active: true,
      label: '학생 단위 교차 일관성 AI 검수 중... (개인정보 제외)',
      current: 0,
      total: 1,
    });

    try {
      const result = await runStudentCrossConsistencyAudit({
        config: { ...config, signal },
        gradeLevel,
        records,
        onProgress: (done, total, streamPreview) =>
          setProgress({
            active: true,
            label: `학생 단위 교차 일관성 AI 검수 중... (${done}/${total}명 · 개인정보 제외)`,
            current: done,
            total: Math.max(1, total),
            streamPreview,
          }),
      });

      if (result.auditedRecordIds.length === 0) {
        setToast({
          type: 'info',
          message: '2개 이상 영역을 가진 교차 검수 대상 학생이 없습니다.',
        });
        return;
      }

      mergeAiIssues(result.auditedRecordIds, result.issues);
      setToast({
        type: result.failedStudentCount > 0 ? 'info' : 'success',
        message: `학생 교차 일관성 AI 검수 완료! 영역 간 모순·중복 ${result.issues.length}건을 발견했습니다.`,
      });
    } catch (err) {
      setToast({
        type: isAbortError(err) ? 'info' : 'error',
        message: isAbortError(err)
          ? '학생 교차 AI 검수를 중단했습니다.'
          : err instanceof Error
            ? err.message
            : '학생 교차 AI 검수 중 오류가 발생했습니다.',
      });
    } finally {
      clearAbort();
      setIsRunningAi(false);
      setProgress({ active: false, label: '', current: 0, total: 0 });
    }
  }, [
    clearAbort,
    config,
    gradeLevel,
    mergeAiIssues,
    records,
    setProgress,
    setShowApiKeyModal,
    setToast,
    startAbortable,
  ]);

  const handleAiFixRecord = useCallback(
    async (recordId: string, mode: AuditFixMode) => {
      if (!config.apiKey.trim()) {
        setToast({
          type: 'info',
          message: 'AI 원클릭 교정을 실행하려면 먼저 Gemini API 키를 연결해주세요.',
        });
        setShowApiKeyModal(true);
        return;
      }
      const target = records.find((r) => r.id === recordId);
      if (!target || !target.currentText.trim()) return;

      const openIssues = issues.filter((i) => i.recordId === recordId && i.status === 'open');
      const maskedText = maskPromptPii(target.currentText);
      const effectiveGrade = gradeLevel ?? 5;

      setBusyAiFixRecordId(recordId);
      try {
        const fixed = await runNeisAuditFix({
          config,
          gradeLevel: effectiveGrade,
          text: maskedText,
          mode,
          byteLimit: target.byteLimit,
          warnings: mode === 'sanitize' ? checkNeisWarnings(maskedText, customRules) : undefined,
          issueReasons:
            mode === 'proofread'
              ? openIssues.map((i) => `[${i.title}] ${i.message}`)
              : undefined,
          areaLabel: target.areaLabel,
        });
        updateRecordText(recordId, fixed, auditOptions);
        const msgMap: Record<AuditFixMode, string> = {
          shorten: '바이트 기준에 맞춰 문장을 축약했습니다.',
          sanitize: 'NEIS 유의 표현을 안전한 생기부 문체로 순화했습니다.',
          dedup: '타 학생과 겹치지 않도록 표현을 다변화했습니다.',
          coach: '구체적인 행동·과정 중심으로 문장을 보강했습니다.',
          proofread: '지적된 문법·종결어미·오류 사항을 AI로 교정했습니다.',
        };
        setToast({ type: 'success', message: `${target.studentNo}번 ${target.areaLabel}: ${msgMap[mode]}` });
      } catch (err) {
        setToast({
          type: 'error',
          message: `AI 교정 실패: ${err instanceof Error ? err.message : '알 수 없는 오류'}`,
        });
      } finally {
        setBusyAiFixRecordId(null);
      }
    },
    [
      auditOptions,
      config,
      customRules,
      gradeLevel,
      issues,
      records,
      setShowApiKeyModal,
      setToast,
      updateRecordText,
    ],
  );

  const handleCopyText = useCallback(
    async (text: string, label: string, recordId?: string) => {
      if (!text.trim()) {
        setToast({ type: 'error', message: '복사할 내용이 없습니다.' });
        return;
      }
      const ok = await copyToClipboard(text);
      if (ok && recordId) {
        markRecordCopied(recordId);
      }
      setToast({
        type: ok ? 'success' : 'error',
        message: ok
          ? `${label} 수정본을 복사했습니다. NEIS 해당 칸에 붙여넣기(Ctrl+V)하세요.`
          : '복사에 실패했습니다.',
      });
    },
    [markRecordCopied, setToast],
  );

  const handleExportChecklist = useCallback(async () => {
    if (!sheet) return;
    const res = await downloadAuditChecklistExcel(sheet.fileName, records, issues);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  }, [issues, records, setToast, sheet]);

  const handleExportCorrectedExcel = useCallback(async () => {
    if (!sheet) return;
    const res = await downloadCorrectedSummaryExcel(sheet.fileName, records, issues);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  }, [issues, records, setToast, sheet]);

  const handleExportCorrectedHwpx = useCallback(async () => {
    if (!sheet) return;
    const res = await downloadCorrectedSummaryHwpx(sheet.fileName, records);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  }, [records, setToast, sheet]);

  return {
    isParsing,
    isRunningAi,
    busyAiFixRecordId,
    handleFileUpload,
    handleUploadBaselineFile,
    handleClearBaseline,
    handlePasteImport,
    handleLoadDemo,
    handleRemapColumns,
    handleRunAiAudit,
    handleRunStudentCrossAudit,
    handleAiFixRecord,
    handleFixAllMechanical,
    handleUpdateText: (recordId: string, nextText: string) =>
      updateRecordText(recordId, nextText, auditOptions),
    handleUndoText: (recordId: string) => {
      const ok = undoRecordText(recordId, auditOptions);
      if (ok) setToast({ type: 'info', message: '이전 상태로 되돌렸습니다.' });
    },
    handleRestoreOriginal: (recordId: string) => {
      restoreOriginalRecord(recordId, auditOptions);
      setToast({ type: 'info', message: '업로드 원문으로 복원했습니다.' });
    },
    handleApplySuggestion: (issueId: string) => {
      const ok = applySuggestion(issueId, auditOptions);
      if (ok) setToast({ type: 'success', message: '수정 제안을 본문에 반영했습니다.' });
    },
    handleIgnoreIssue: ignoreIssue,
    handleReopenIssue: reopenIssue,
    handleCopyText,
    handleExportChecklist,
    handleExportCorrectedExcel,
    handleExportCorrectedHwpx,
    handleClearSession: () => {
      clearSession();
      setToast({ type: 'info', message: '업로드된 종합일람표 데이터를 메모리에서 완전히 비웠습니다.' });
    },
  };
}
