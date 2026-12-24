import { AI_CHUNK_SIZE } from '../data/models';
import { GRADE_LEVEL_PROMPTS } from '../data/prompts';
import { buildStyleInstruction } from '../data/stylePresets';
import type { GradeLevel, SimpleResultItem, WritingStyleConfig } from '../types/domain';
import type { AuditFixMode, CoachIssue, NeisWarning } from '../types/neis';
import { buildForbiddenExactHint, buildForbiddenOpeningHint } from '../utils/aiHelpers';
import { getNeisByteLength } from '../utils/neis';
import { checkSpelling } from '../utils/text';
import { callGeminiStructured, type GeminiRequestConfig } from './geminiClient';

export async function generateSimilarBatch(params: {
  config: GeminiRequestConfig;
  gradeLevel: GradeLevel;
  writingStyle?: WritingStyleConfig;
  inputSentence: string;
  count: number;
  onProgress?: (label: string, current: number, total: number, preview?: string) => void;
}): Promise<SimpleResultItem[]> {
  const { config, gradeLevel, writingStyle, inputSentence, count, onProgress } = params;
  const systemPrompt = `당신은 생활기록부 문장 전문가입니다. 입력된 문장의 의미를 유지하되 어휘와 문장 구조를 다양하게 변형하여 요청한 개수만큼 생성하세요. 서로 다른 도입부와 어휘를 사용하고 '~함.', '~임.'으로 끝내며 JSON 객체 { "list": ["문장1", ...] }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;

  const collected: string[] = [];
  if (count > AI_CHUNK_SIZE) {
    onProgress?.('유사 문장 분할 생성 중...', 0, count);
  }

  for (let done = 0; done < count; done += AI_CHUNK_SIZE) {
    const batch = Math.min(AI_CHUNK_SIZE, count - done);
    const forbiddenHint = buildForbiddenOpeningHint(collected);
    const userQuery = `원본 문장: "${inputSentence}"\n생성 개수: ${batch}개\n${done > 0 ? '앞선 변형과 도입부·어휘가 겹치지 않는 새로운 표현으로 작성하세요.\n' : ''}반드시 '~함.', '~임.' 등으로 끝내세요. list 길이는 정확히 ${batch}입니다.${forbiddenHint}`;
    const response = await callGeminiStructured(
      {
        ...config,
        onStreamDelta: (preview) => onProgress?.('유사 문장 분할 생성 중...', done, count, preview),
      },
      userQuery,
      systemPrompt,
      { mode: 'list' },
    );
    if (!Array.isArray(response.list)) {
      throw new Error('AI 응답 형식이 올바르지 않습니다.');
    }
    let items = response.list.map((t) => String(t || '').trim()).filter(Boolean);
    if (items.length < batch) {
      const deficit = batch - items.length;
      try {
        const refill = await callGeminiStructured(
          config,
          `원본 문장: "${inputSentence}"\n부족한 유사 문장 ${deficit}개를 추가로 작성하세요.${buildForbiddenOpeningHint([...collected, ...items])}`,
          systemPrompt,
          { mode: 'list' },
        );
        if (Array.isArray(refill.list)) {
          items = [...items, ...refill.list.map((t) => String(t || '').trim()).filter(Boolean)];
        }
      } catch {
        // 확보된 결과 유지
      }
    }
    collected.push(...items.slice(0, batch));
    if (count > AI_CHUNK_SIZE) {
      onProgress?.('유사 문장 분할 생성 중...', Math.min(done + batch, count), count);
    }
  }

  return collected.map((text, idx) => ({
    id: `sim_${Date.now()}_${idx}`,
    text: checkSpelling(text),
  }));
}

export async function generateCumulativeList(
  config: GeminiRequestConfig,
  inputRecords: string,
  countPerSentence: number,
  writingStyle?: WritingStyleConfig,
): Promise<SimpleResultItem[]> {
  const systemPrompt = `당신은 초등학교 교사의 누가기록(행동발달 세부사항) 작성을 돕는 전문가입니다. 입력된 긴 기록을 분석하여 날짜별·상황별로 활용하기 좋은 간결한 관찰 사실 문장으로 분해하세요. 모든 문장은 '~함.', '~임.' 등 명사형 종결어미로 끝내고 JSON 객체 { "list": ["세부 문장1", ...] }으로 반환하세요.${buildStyleInstruction(writingStyle)}`;
  const userQuery = `원본 누가기록 문장들: "${inputRecords}"\n최소 개수: ${countPerSentence}개`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'list' });
  if (!Array.isArray(response.list)) {
    throw new Error('AI 응답 형식이 올바르지 않습니다.');
  }
  return response.list.map((text, idx) => ({
    id: `cum_${Date.now()}_${idx}`,
    text: checkSpelling(text),
  }));
}

export async function runNeisAuditFix(params: {
  config: GeminiRequestConfig;
  gradeLevel: GradeLevel;
  text: string;
  mode: AuditFixMode;
  byteLimit?: number;
  warnings?: NeisWarning[];
  coachIssues?: CoachIssue[];
  issueReasons?: string[];
  areaLabel?: string;
  avoidTexts?: string[];
  onStreamDelta?: (preview: string) => void;
}): Promise<string> {
  const {
    config,
    gradeLevel,
    text,
    mode,
    byteLimit = 1500,
    warnings = [],
    coachIssues = [],
    issueReasons = [],
    areaLabel,
    avoidTexts = [],
    onStreamDelta,
  } = params;
  const gradePrompt = GRADE_LEVEL_PROMPTS[gradeLevel] || '';

  let systemPrompt = '';
  let userQuery = '';

  if (mode === 'shorten') {
    const targetChars = Math.floor(byteLimit / 3.1);
    systemPrompt = `당신은 초등학교 생기부 편집 전문가입니다. 원문의 핵심 평가 내용은 유지하되 공백 포함 ${targetChars}자(약 ${byteLimit}바이트) 이내로 간결하게 축약하세요. 모든 문장은 '~함.', '~임.'으로 끝내고 JSON 객체 { "result": "축약문" }으로 반환하세요.\n\n${gradePrompt}`;
    userQuery = `원문 (${getNeisByteLength(text)}바이트): "${text}"\n목표: ${byteLimit}바이트 이하로 자연스럽게 축약`;
  } else if (mode === 'sanitize') {
    const warnText = warnings.map((w) => `${w.category}(${w.matched.join(', ')})`).join(', ');
    systemPrompt = `당신은 나이스(NEIS) 기재요령 검수 전문가입니다. 문장 속 기재 금지·유의 표현(대학/사교육/교외수상/외래어/영문자/주어/특수기호 등)을 교육부 기재요령에 안전한 순우리말·초등 생기부 문체로 순화하세요. 반드시 '~함.', '~임.'으로 끝내고 JSON 객체 { "result": "순화문" }으로 반환하세요.\n\n${gradePrompt}`;
    userQuery = `원문: "${text}"\n감지된 유의 항목: ${warnText}\n안전하고 자연스럽게 수정해주세요.`;
  } else if (mode === 'coach') {
    const issueSummary = coachIssues.map((c) => `- [${c.category}] ${c.message}`).join('\n');
    systemPrompt = `당신은 초등학교 생활기록부 품질 코칭 전문가입니다. 원문의 의미와 성취 수준은 그대로 지키되, 추상적 상투어('열심히 함', '성실함' 등)를 줄이고 관찰 가능한 구체적인 학습 과정·행동 사례·성장 변화가 생생하게 드러나도록 문장을 한 단계 업그레이드하세요. 문장 호흡을 자연스럽게 다듬고 어미를 다양화하며 '~함.', '~임.', '~보임.' 등 명사형으로 끝내고 JSON 객체 { "result": "개선문" }으로 반환하세요.\n\n${gradePrompt}`;
    userQuery = `원문: "${text}"\n\n[품질 코칭 개선 포인트]\n${issueSummary || '- 구체적인 수업 장면과 행동 과정 중심으로 보강'}\n\n위 포인트를 반영해 자연스럽게 구체화해주세요.`;
  } else if (mode === 'proofread') {
    const reasonsText = issueReasons.map((r) => `- ${r}`).join('\n');
    const areaLine = areaLabel ? `영역(과목): ${areaLabel}\n` : '';
    systemPrompt = `당신은 초등학교 생활기록부(NEIS) 교정 전문가입니다. 원문의 원래 의미와 관찰 사실은 최대한 보존하되, 지적된 맞춤법·띄어쓰기·조사 호응·명사형 종결어미·문맥 오류만 정확하고 자연스럽게 수정하세요. 모든 문장은 '~함.', '~임.', '~보임.' 등 명사형 종결어미로 끝내고 JSON 객체 { "result": "교정문" }으로 반환하세요.\n\n${gradePrompt}`;
    userQuery = `${areaLine}원문: "${text}"\n\n[수정해야 할 검수 지적 사항]\n${reasonsText || '- 맞춤법, 문법, 명사형 종결어미를 자연스럽게 교정'}\n\n위 지적 사항을 반영해 최소한으로 자연스럽게 교정해주세요.`;
  } else {
    const avoidBlock =
      avoidTexts.length > 0
        ? buildForbiddenOpeningHint(avoidTexts) + buildForbiddenExactHint(avoidTexts)
        : '';
    systemPrompt = `당신은 초등학교 생기부 문장 전문가입니다. 학급 내 다른 학생과 표현이 겹치지 않도록 도입부 구조와 서술 어휘를 완전히 새롭게 바꾸어 재작성하세요. 핵심 의미와 수준은 유지하며 반드시 '~함.', '~임.'으로 끝내고 JSON 객체 { "result": "재작성문" }으로 반환하세요.\n\n${gradePrompt}`;
    userQuery = `기존 문장: "${text}"\n도입부와 어휘가 겹치지 않는 새로운 표현으로 재작성하세요.${avoidBlock}`;
  }

  const response = await callGeminiStructured(
    {
      ...config,
      timeoutMs: config.timeoutMs ?? 25000,
      onStreamDelta: onStreamDelta ?? config.onStreamDelta,
    },
    userQuery,
    systemPrompt,
    { mode: 'result' },
  );
  const fixed = response.result || response.list?.[0];
  if (!fixed) throw new Error('문장 보정 응답이 비어 있습니다.');
  return checkSpelling(fixed);
}
