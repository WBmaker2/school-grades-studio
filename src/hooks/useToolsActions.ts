import { useCallback, useState } from 'react';
import type { GeminiRequestConfig } from '../services/geminiClient';
import {
  generateCumulativeList,
  generateSimilarBatch,
  runNeisAuditFix,
} from '../services/toolsGenerator';
import type { AuditFixMode, GenerationProgress, NeisWarning, ToastMessage } from '../types/neis';
import { downloadAsExcel, downloadTextAsHWP, type ExportableRow } from '../utils/exportFiles';
import { copyToClipboard } from '../utils/text';
import type { useWorkspaceStorage } from './useWorkspaceStorage';

type StorageApi = ReturnType<typeof useWorkspaceStorage>;

export function useToolsActions(params: {
  storage: StorageApi;
  config: GeminiRequestConfig;
  setProgress: (p: GenerationProgress) => void;
  setToast: (msg: ToastMessage | null) => void;
}) {
  const { storage, config, setProgress, setToast } = params;

  const [busyAuditId, setBusyAuditId] = useState<string | null>(null);
  const [isGeneratingSimilar, setIsGeneratingSimilar] = useState(false);
  const [isGeneratingCumulative, setIsGeneratingCumulative] = useState(false);

  const handleCopy = useCallback(
    async (text: string, trackId?: string) => {
      if (!text.trim()) {
        setToast({ type: 'error', message: '복사할 내용이 없습니다.' });
        return;
      }
      const ok = await copyToClipboard(text);
      if (ok) {
        if (trackId) storage.setCopiedIds((prev) => ({ ...prev, [trackId]: true }));
        setToast({
          type: 'success',
          message: '클립보드에 복사되었습니다. 나이스(NEIS)에 붙여넣기(Ctrl+V)하세요.',
        });
      } else {
        setToast({ type: 'error', message: '복사에 실패했습니다. 직접 선택해 복사해주세요.' });
      }
    },
    [storage, setToast],
  );

  const handleExportExcel = useCallback(
    async (title: string, data: Array<string | ExportableRow>, byteLimit = 1500) => {
      const res = await downloadAsExcel(title, data, byteLimit);
      setToast({ type: res.ok ? 'success' : 'error', message: res.message });
    },
    [setToast],
  );

  const handleExportHwp = useCallback(
    (title: string, content: string | Array<string | { text: string }>) => {
      const res = downloadTextAsHWP(title, content);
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
      extra?: { byteLimit?: number; warnings?: NeisWarning[] },
    ) => {
      if (!storage.gradeLevel) return;
      setBusyAuditId(auditKey);
      try {
        const fixed = await runNeisAuditFix({
          config,
          gradeLevel: storage.gradeLevel,
          text,
          mode,
          byteLimit: extra?.byteLimit,
          warnings: extra?.warnings,
        });
        apply(fixed);
        const msgMap: Record<AuditFixMode, string> = {
          shorten: '나이스 바이트 기준에 맞춰 문장을 축약했습니다.',
          sanitize: '기재 유의 표현을 안전한 생기부 문체로 순화했습니다.',
          dedup: '다른 학생과 겹치지 않도록 표현을 재작성했습니다.',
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
    [config, storage.gradeLevel, setToast],
  );

  const generateSimilar = async () => {
    if (!storage.gradeLevel) return;
    if (!storage.similarSentenceData.inputSentence.trim()) {
      setToast({ type: 'error', message: '변환할 원본 문장을 입력해주세요.' });
      return;
    }
    setIsGeneratingSimilar(true);
    storage.setSimilarSentenceResults([]);
    try {
      const results = await generateSimilarBatch({
        config,
        gradeLevel: storage.gradeLevel,
        inputSentence: storage.similarSentenceData.inputSentence,
        count: storage.similarSentenceData.count,
        onProgress: (label, current, total) => setProgress({ active: true, label, current, total }),
      });
      storage.setSimilarSentenceResults(results);
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '유사 문장 생성 실패' });
    } finally {
      setIsGeneratingSimilar(false);
      setProgress({ active: false, label: '', current: 0, total: 0 });
    }
  };

  const generateCumulative = async () => {
    if (!storage.cumulativeData.inputRecords.trim()) {
      setToast({ type: 'error', message: '분해할 원본 기록 문장을 입력해주세요.' });
      return;
    }
    setIsGeneratingCumulative(true);
    storage.setCumulativeResults([]);
    try {
      const results = await generateCumulativeList(
        config,
        storage.cumulativeData.inputRecords,
        storage.cumulativeData.countPerSentence,
      );
      storage.setCumulativeResults(results);
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : '누가기록 생성 실패' });
    } finally {
      setIsGeneratingCumulative(false);
    }
  };

  return {
    busyAuditId,
    isGeneratingSimilar,
    isGeneratingCumulative,
    handleCopy,
    handleExportExcel,
    handleExportHwp,
    handleAuditFix,
    generateSimilar,
    generateCumulative,
  };
}
