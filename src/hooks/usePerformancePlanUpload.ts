import { useState } from 'react';
import { useUiStore } from '../stores/useUiStore';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import {
  extractSubjectPlanSection,
  parsePerformancePlanFile,
  type ParsedPerformancePlanDocument,
  type SubjectPlanExtractResult,
} from '../utils/performancePlanParser';

export interface PerformancePlanPreviewState {
  itemId: string;
  doc: ParsedPerformancePlanDocument;
  selectedSubject: string;
  extract: SubjectPlanExtractResult;
  editedText: string;
}

export function usePerformancePlanUpload() {
  const setToast = useUiStore((s) => s.setToast);
  const setSubjectData = useWorkspaceStore((s) => s.setSubjectData);
  const [isParsingPlan, setIsParsingPlan] = useState(false);
  const [planPreview, setPlanPreview] = useState<PerformancePlanPreviewState | null>(null);

  const handleUploadPlanFile = async (file: File, itemId: string, preferredSubject: string) => {
    setIsParsingPlan(true);
    try {
      const doc = await parsePerformancePlanFile(file);
      const initialSubject = preferredSubject.trim() || doc.detectedSubjects[0] || '국어';
      const extract = extractSubjectPlanSection(doc.lines, initialSubject);
      setPlanPreview({
        itemId,
        doc,
        selectedSubject: initialSubject,
        extract,
        editedText: extract.extractedText,
      });
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : '수행평가 계획 파일을 읽는 중 오류가 발생했습니다.',
      });
    } finally {
      setIsParsingPlan(false);
    }
  };

  const changePlanSubject = (subject: string) => {
    setPlanPreview((prev) => {
      if (!prev) return null;
      const extract = extractSubjectPlanSection(prev.doc.lines, subject);
      return {
        ...prev,
        selectedSubject: subject,
        extract,
        editedText: extract.extractedText,
      };
    });
  };

  const updatePlanText = (text: string) => {
    setPlanPreview((prev) => (prev ? { ...prev, editedText: text } : null));
  };

  const applyPlanPreview = () => {
    if (!planPreview) return;
    const trimmed = planPreview.editedText.trim();
    if (!trimmed) {
      setToast({
        type: 'error',
        message: 'AI 참고자료로 적용할 수행평가 계획 내용이 비어 있습니다.',
      });
      return;
    }

    const planMeta = {
      matchedLineCount:
        planPreview.extract.matchedLineCount ||
        trimmed.split('\n').filter(Boolean).length,
      totalLineCount: planPreview.extract.totalLineCount,
      detectedSubjectCount: planPreview.doc.detectedSubjects.length,
    };

    setSubjectData((prev) => ({
      items: prev.items.map((it) => {
        const isTarget = it.id === planPreview.itemId;
        const isSameSubjectEmptyPlan =
          !it.performancePlanContext?.trim() &&
          (!it.subject || it.subject === planPreview.selectedSubject);
        if (!isTarget && !isSameSubjectEmptyPlan) return it;
        return {
          ...it,
          subject: planPreview.selectedSubject || it.subject,
          performancePlanContext: trimmed,
          performancePlanFileName: planPreview.doc.fileName,
          performancePlanMeta: planMeta,
        };
      }),
    }));

    setToast({
      type: 'success',
      message: `${planPreview.selectedSubject} 수행평가 계획 내용을 AI 참고자료로 적용했습니다.`,
    });
    setPlanPreview(null);
  };

  return {
    isParsingPlan,
    planPreview,
    setPlanPreview,
    handleUploadPlanFile,
    changePlanSubject,
    updatePlanText,
    applyPlanPreview,
  };
}
