import { GRADE_LEVEL_PROMPTS } from '../data/prompts';
import type { BehaviorData, BehaviorResultItem, BehaviorSummaryLevels, GradeLevel } from '../types/domain';
import { checkSpelling } from '../utils/text';
import { callGeminiStructured, type GeminiRequestConfig } from './geminiClient';

function buildBehaviorCustomInfo(data: BehaviorData): string {
  const positiveTags = Object.entries(data.selectedTags)
    .filter(([, state]) => state === 'positive')
    .map(([tag]) => tag);
  const negativeTags = Object.entries(data.selectedTags)
    .filter(([, state]) => state === 'negative')
    .map(([tag]) => tag);

  let info = '';
  if (positiveTags.length > 0) info += `강조할 긍정 특성: ${positiveTags.join(', ')}. `;
  if (negativeTags.length > 0) info += `개선이 필요한 보완 특성: ${negativeTags.join(', ')}. `;
  if (data.customText.trim()) info += `추가 관찰 내용: ${data.customText.trim()}`;
  return info || '없음';
}

export async function generateBehaviorList(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  data: BehaviorData,
): Promise<BehaviorResultItem[]> {
  const customInfo = buildBehaviorCustomInfo(data);
  const systemPrompt = `당신은 초등학교 교사입니다. 학생의 특성(인성, 학습, 교우관계)과 특이사항을 바탕으로 생활기록부 행동특성 및 종합의견을 작성하세요.
1. 초등학생 대상이므로 '고양함', '제고함' 같은 어려운 말 대신 쉬운 우리말을 사용하세요.
2. '팔로워십', '리더십' 등 외래어 대신 '따르는 자세', '이끄는 힘' 등으로 순화하세요.
3. 모든 문장은 '~함.', '~임.'으로 끝내고 JSON 객체 { "list": ["문장1", ...] } 형태로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}`;

  const userQuery = `인성: ${data.personality}\n학습: ${data.learning}\n교우관계: ${data.social}\n특이사항: "${customInfo}"\n생성할 문장 개수: ${data.count}개`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt);
  if (!Array.isArray(response.list) || response.list.length === 0) {
    throw new Error('AI 응답 형식이 올바르지 않습니다.');
  }
  return response.list.map((text, index) => ({
    id: Date.now() + index,
    text: checkSpelling(text),
    isLoading: false,
  }));
}

export async function generateAdditionalBehavior(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  data: BehaviorData,
  count: number,
): Promise<BehaviorResultItem[]> {
  const customInfo = buildBehaviorCustomInfo(data);
  const systemPrompt = `당신은 초등학교 교사입니다. 학생의 행동특성을 풍부하게 설명하는 추가 문장을 생성하세요. 쉬운 우리말을 사용하고 모든 문장은 '~함.', '~임.'으로 끝내며 JSON 객체 { "list": ["문장1", ...] } 형태로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}`;
  const userQuery = `인성: ${data.personality}\n학습: ${data.learning}\n교우관계: ${data.social}\n특이사항: "${customInfo}"\n추가로 생성할 문장 개수: ${count}개`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt);
  const list = response.list || [];
  return list.map((text, index) => ({
    id: Date.now() + index,
    text: checkSpelling(text),
    isLoading: false,
  }));
}

export async function refreshBehaviorSentence(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  oldText: string,
): Promise<string> {
  const systemPrompt = `당신은 생활기록부 문장 전문가입니다. 입력된 문장의 의미를 유지하되 어휘와 구조를 다양하게 변형하여 새로운 문장으로 작성하세요. 쉬운 우리말을 사용하고 '~함.', '~임.'으로 끝내며 JSON 객체 { "result": "변환문" }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}`;
  const userQuery = `원본 문장: "${oldText}"\n새롭게 표현을 바꿔주세요.`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt);
  const fixed = response.result || response.list?.[0];
  if (!fixed) throw new Error('문장 변환 응답이 비어 있습니다.');
  return checkSpelling(fixed);
}

export async function regenerateBehaviorSummaryText(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  levels: BehaviorSummaryLevels,
): Promise<string> {
  const systemPrompt = `당신은 초등학교 담임교사입니다. 학생의 행동발달상황 종합의견을 자연스러운 한 문단(3~5문장)으로 작성하세요.
- 학습 태도 수준: ${levels.학습}
- 인성(성품) 수준: ${levels.인성}
- 교우관계 수준: ${levels.교우관계}
수준 단어(매우우수/우수 등)를 그대로 쓰지 말고 구체적인 모습으로 서술하세요. 모든 문장은 '~함.', '~임.'으로 끝내고 JSON 객체 { "result": "문단 내용" }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}`;

  const userQuery = `학습:${levels.학습}, 인성:${levels.인성}, 교우관계:${levels.교우관계} 수준을 반영한 행동발달 종합의견을 한 문단으로 작성하세요.`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt);
  const text = response.result || (Array.isArray(response.list) ? response.list.join(' ') : '');
  if (!text) throw new Error('종합의견 생성 응답이 비어 있습니다.');
  return checkSpelling(text);
}
