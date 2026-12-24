import { AI_CHUNK_SIZE } from '../data/models';
import { GRADE_LEVEL_PROMPTS } from '../data/prompts';
import { buildStyleInstruction } from '../data/stylePresets';
import type {
  BehaviorBatchResultItem,
  BehaviorBatchRow,
  BehaviorData,
  BehaviorResultItem,
  BehaviorSummaryLevels,
  GradeLevel,
  WritingStyleConfig,
} from '../types/domain';
import { buildForbiddenOpeningHint } from '../utils/aiHelpers';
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
  writingStyle?: WritingStyleConfig,
): Promise<BehaviorResultItem[]> {
  const customInfo = buildBehaviorCustomInfo(data);
  const systemPrompt = `당신은 초등학교 교사입니다. 학생의 특성(인성, 학습, 교우관계)과 특이사항을 바탕으로 생활기록부 행동특성 및 종합의견을 작성하세요.
1. 초등학생 대상이므로 '고양함', '제고함' 같은 어려운 말 대신 쉬운 우리말을 사용하세요.
2. '팔로워십', '리더십' 등 외래어 대신 '따르는 자세', '이끄는 힘' 등으로 순화하세요.
3. 모든 문장은 '~함.', '~임.'으로 끝내고 JSON 객체 { "list": ["문장1", ...] } 형태로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;

  const userQuery = `인성: ${data.personality}\n학습: ${data.learning}\n교우관계: ${data.social}\n특이사항: "${customInfo}"\n생성할 문장 개수: ${data.count}개`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'list' });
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
  writingStyle?: WritingStyleConfig,
): Promise<BehaviorResultItem[]> {
  const customInfo = buildBehaviorCustomInfo(data);
  const systemPrompt = `당신은 초등학교 교사입니다. 학생의 행동특성을 풍부하게 설명하는 추가 문장을 생성하세요. 쉬운 우리말을 사용하고 모든 문장은 '~함.', '~임.'으로 끝내며 JSON 객체 { "list": ["문장1", ...] } 형태로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;
  const userQuery = `인성: ${data.personality}\n학습: ${data.learning}\n교우관계: ${data.social}\n특이사항: "${customInfo}"\n추가로 생성할 문장 개수: ${count}개`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'list' });
  return (response.list || []).map((text, index) => ({
    id: Date.now() + index,
    text: checkSpelling(text),
    isLoading: false,
  }));
}

export async function refreshBehaviorSentence(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  oldText: string,
  writingStyle?: WritingStyleConfig,
): Promise<string> {
  const systemPrompt = `당신은 생활기록부 문장 전문가입니다. 입력된 문장의 의미를 유지하되 어휘와 구조를 다양하게 변형하여 새로운 문장으로 작성하세요. 쉬운 우리말을 사용하고 '~함.', '~임.'으로 끝내며 JSON 객체 { "result": "변환문" }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;
  const userQuery = `원본 문장: "${oldText}"\n새롭게 표현을 바꿔주세요.`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'result' });
  const fixed = response.result || response.list?.[0];
  if (!fixed) throw new Error('문장 변환 응답이 비어 있습니다.');
  return checkSpelling(fixed);
}

export async function regenerateBehaviorSummaryText(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  levels: BehaviorSummaryLevels,
  writingStyle?: WritingStyleConfig,
): Promise<string> {
  const systemPrompt = `당신은 초등학교 담임교사입니다. 학생의 행동발달상황 종합의견을 자연스러운 한 문단(3~5문장)으로 작성하세요.
- 학습 태도 수준: ${levels.학습}
- 인성(성품) 수준: ${levels.인성}
- 교우관계 수준: ${levels.교우관계}
수준 단어(매우우수/우수 등)를 그대로 쓰지 말고 구체적인 모습으로 서술하세요. 모든 문장은 '~함.', '~임.'으로 끝내고 JSON 객체 { "result": "문단 내용" }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;

  const userQuery = `학습:${levels.학습}, 인성:${levels.인성}, 교우관계:${levels.교우관계} 수준을 반영한 행동발달 종합의견을 한 문단으로 작성하세요.`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'result' });
  const text = response.result || (Array.isArray(response.list) ? response.list.join(' ') : '');
  if (!text) throw new Error('종합의견 생성 응답이 비어 있습니다.');
  return checkSpelling(text);
}

/**
 * 학급 전체 행동발달 일괄(배치) 분할 생성 + 부분 결과 보존
 */
export async function generateBehaviorBatch(params: {
  config: GeminiRequestConfig;
  gradeLevel: GradeLevel;
  writingStyle?: WritingStyleConfig;
  rows: BehaviorBatchRow[];
  existingResults?: BehaviorBatchResultItem[];
  onProgress: (label: string, current: number, total: number, preview?: string) => void;
  onPartialResults?: (partial: BehaviorBatchResultItem[]) => void;
}): Promise<BehaviorBatchResultItem[]> {
  const { config, gradeLevel, writingStyle, rows, existingResults = [], onProgress, onPartialResults } =
    params;

  const doneSet = new Set(existingResults.map((r) => r.studentNo));
  const pendingRows = rows.filter((r) => !doneSet.has(r.studentNo));
  const accumulated = [...existingResults];
  const total = rows.length;

  onProgress('행동발달 학급 일괄 생성 중...', accumulated.length, total);

  const systemPrompt = `당신은 초등학교 담임교사입니다. 학생별 인성·학습·교우관계 수준과 교사 관찰 메모를 바탕으로 학생마다 자연스러운 행동발달 종합의견(3~4문장 한 문단)을 작성하세요.
1. 학생끼리 첫 문장 도입부와 어휘가 겹치지 않게 다양하게 작성하세요.
2. '매우우수/우수' 같은 등급 단어를 그대로 쓰지 말고 구체적 행동으로 서술하세요.
3. 모든 문장은 '~함.', '~임.'으로 끝내고 JSON 객체 { "list": ["학생1 종합의견", ...] }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;

  for (let start = 0; start < pendingRows.length; start += AI_CHUNK_SIZE) {
    const batch = pendingRows.slice(start, start + AI_CHUNK_SIZE);
    const desc = batch
      .map(
        (r) =>
          `${r.studentNo}번: 인성(${r.personality}), 학습(${r.learning}), 교우관계(${r.social})${r.memo.trim() ? `, 관찰메모: ${r.memo.trim()}` : ''}`,
      )
      .join('\n');
    const forbiddenHint = buildForbiddenOpeningHint(accumulated.map((r) => r.text));
    const userQuery = `다음 ${batch.length}명의 행동발달 종합의견을 순서대로 작성하세요. list 길이는 정확히 ${batch.length}입니다.\n\n${desc}${forbiddenHint}`;

    const res = await callGeminiStructured(
      {
        ...config,
        onStreamDelta: (preview) =>
          onProgress('행동발달 학급 일괄 생성 중...', accumulated.length, total, preview),
      },
      userQuery,
      systemPrompt,
      { mode: 'list' },
    );
    if (!Array.isArray(res.list) || res.list.length === 0) {
      throw new Error('행동발달 일괄 생성 응답 형식이 올바르지 않습니다.');
    }

    let texts = res.list.map((t) => String(t ?? '').trim()).filter(Boolean);
    if (texts.length < batch.length) {
      const missingRows = batch.slice(texts.length);
      const missingDesc = missingRows
        .map(
          (r) =>
            `${r.studentNo}번: 인성(${r.personality}), 학습(${r.learning}), 교우관계(${r.social})${r.memo.trim() ? `, 관찰메모: ${r.memo.trim()}` : ''}`,
        )
        .join('\n');
      const refillHint = buildForbiddenOpeningHint([...accumulated.map((r) => r.text), ...texts]);
      try {
        const refill = await callGeminiStructured(
          {
            ...config,
            onStreamDelta: (preview) =>
              onProgress(
                `행동발달 누락 ${missingRows.length}명 보충 중...`,
                accumulated.length,
                total,
                preview,
              ),
          },
          `누락된 다음 ${missingRows.length}명의 행동발달 종합의견을 순서대로 작성하세요. list 길이는 정확히 ${missingRows.length}입니다.\n\n${missingDesc}${refillHint}`,
          systemPrompt,
          { mode: 'list' },
        );
        if (Array.isArray(refill.list)) {
          texts = [...texts, ...refill.list.map((t) => String(t ?? '').trim()).filter(Boolean)];
        }
      } catch {
        // 보충 실패 시 확보된 결과 유지
      }
    }

    batch.forEach((row, i) => {
      const txt = texts[i];
      if (!txt) return;
      accumulated.push({
        id: `bb_${Date.now()}_${row.studentNo}`,
        studentNo: row.studentNo,
        text: checkSpelling(txt),
      });
    });

    accumulated.sort((a, b) => a.studentNo - b.studentNo);
    onProgress('행동발달 학급 일괄 생성 중...', Math.min(accumulated.length, total), total);
    onPartialResults?.([...accumulated]);
  }

  return accumulated;
}
