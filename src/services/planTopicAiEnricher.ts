import type { GradeLevel } from '../types/domain';
import { maskPromptPii } from '../utils/piiGuard';
import { callGeminiJson, type GeminiRequestConfig } from './geminiClient';

export interface EvalTopicEnrichInput {
  index: number;
  label: string;
  standard: string;
  rawTopic: string;
}

export interface EvalTopicEnrichOutput {
  index: number;
  unitName?: string;
  enrichedTopic: string;
  matchedFromPlan: boolean;
}

interface AiPlanTopicResponse {
  items?: Array<{
    index?: number;
    unitName?: string;
    enrichedTopic?: string;
    matchedFromPlan?: boolean;
  }>;
}

const PLAN_TOPIC_ENRICH_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          unitName: { type: 'string' },
          enrichedTopic: { type: 'string' },
          matchedFromPlan: { type: 'boolean' },
        },
        required: ['index', 'enrichedTopic', 'matchedFromPlan'],
      },
    },
  },
  required: ['items'],
};

const MAX_AI_PLAN_CHARS = 5800;

function buildSystemPrompt(gradeLevel: GradeLevel | null | undefined, subject?: string): string {
  const gradeLine = gradeLevel ? `대상 학년: 초등학교 ${gradeLevel}학년\n` : '';
  const subjectLine = subject?.trim() ? `대상 교과: ${subject.trim()}\n` : '';

  return `당신은 초등학교 교과평가 및 수행평가 계획 분석 전문가입니다.
${gradeLine}${subjectLine}교사가 업로드한 [수행평가 계획]에서 각 평가요소에 해당하는 **단원명**과 그 아래(또는 해당 행·영역)에 자세히 적힌 **교수학습 내용(수업 활동, 탐구·표현 과정, 활용 자료, 관찰 포인트 등)**을 정확히 찾아, NEIS 평가표의 간략한 평가요소를 구체적이고 상세한 '평가 과제 · 수업 관찰 내용'으로 정리하세요.

[작성 규칙]
1. [수행평가 계획]에서 각 평가요소의 성취기준 코드, 영역, 평가요소명, 단원 맥락과 일치하는 **단원명**과 **교수학습 내용**을 모두 찾아 반영하세요.
2. NEIS 엑셀에 적힌 짧은 평가요소 제목만 반복하지 말고, 수행평가 계획에 적힌 구체적인 수업 활동·제재·자료·탐구 절차·표현 방식·관찰 내용을 풍부하고 명확하게 담아내세요.
3. enrichedTopic은 교사가 바로 읽고 수정하거나 세특 평어 생성의 근거로 활용할 수 있도록 아래 형식(줄바꿈 포함, 총 120~320자 내외)으로 깔끔하게 작성하세요.
   - 단원명이 확인되면 첫 줄: [단원] 단원명
   - 다음 줄: [평가 과제] 핵심 평가 과제 요약
   - 다음 줄: [교수·학습 및 수업 관찰 내용] 수행평가 계획의 교수학습 내용을 바탕으로 수업에서 진행한 구체적인 활동·과정·관찰 포인트를 1~2문장으로 상세히 서술
4. [수행평가 계획]에 없는 내용을 임의로 지어내지 마세요. 특정 평가요소와 관련된 내용이 계획서에 전혀 없다면 matchedFromPlan을 false로 두고, 기존 rawTopic을 그대로 반환하세요.
5. 배점, 반영 비율(%), 평가 시기(월·주), 평가 방법 표 기호(◎/○/△), 학교명, 교사명, 학생 성명 등 행정 정보나 수준별 등급 문구는 제외하세요.
6. 입력받은 items의 모든 index에 대해 빠짐없이 응답하며, 반드시 지정된 JSON 스키마 { "items": [...] }로만 답하세요.`;
}

/**
 * 업로드된 수행평가 계획의 단원명·교수학습 내용을 Gemini AI로 분석해
 * 각 평가요소의 '평가 과제 · 수업 관찰 내용'을 구체적으로 작성합니다.
 */
export async function enrichEvalTopicsWithAi(params: {
  config: GeminiRequestConfig;
  gradeLevel?: GradeLevel | null;
  subject?: string;
  planContext: string;
  items: EvalTopicEnrichInput[];
}): Promise<Map<number, EvalTopicEnrichOutput>> {
  const { config, gradeLevel, subject, planContext, items } = params;
  const result = new Map<number, EvalTopicEnrichOutput>();
  const trimmedPlan = planContext.trim();
  if (!trimmedPlan || items.length === 0) {
    return result;
  }

  const safePlan = maskPromptPii(trimmedPlan).slice(0, MAX_AI_PLAN_CHARS);
  const safeItems = items.map((it) => ({
    index: it.index,
    label: maskPromptPii(it.label),
    standard: maskPromptPii(it.standard),
    rawTopic: maskPromptPii(it.rawTopic),
  }));

  const userQuery = `[수행평가 계획 (${subject?.trim() || '해당 교과'})]
${safePlan}

[NEIS 교과별 평가 파일에서 읽은 평가요소 목록 (${safeItems.length}개)]
${JSON.stringify(safeItems, null, 2)}

위 수행평가 계획의 단원명과 교수학습 내용을 참고하여 각 평가요소(index별)의 '평가 과제 · 수업 관찰 내용(enrichedTopic)'을 구체적이고 자세하게 작성해주세요.`;

  const response = await callGeminiJson<AiPlanTopicResponse>(
    {
      ...config,
      timeoutMs: config.timeoutMs ?? 35000,
    },
    userQuery,
    buildSystemPrompt(gradeLevel, subject),
    PLAN_TOPIC_ENRICH_SCHEMA,
    { includeGlobalEvalRules: false },
  );

  const validIndices = new Set(items.map((it) => it.index));
  for (const entry of response.items ?? []) {
    const idx = typeof entry?.index === 'number' ? entry.index : Number(entry?.index);
    if (!Number.isInteger(idx) || !validIndices.has(idx)) continue;
    const text = String(entry?.enrichedTopic ?? '').trim();
    if (!text) continue;
    const unitName = String(entry?.unitName ?? '').trim() || undefined;
    const matchedFromPlan = Boolean(entry?.matchedFromPlan);
    result.set(idx, {
      index: idx,
      unitName,
      enrichedTopic: text,
      matchedFromPlan,
    });
  }

  return result;
}
