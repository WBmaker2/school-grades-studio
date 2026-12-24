import { AI_CHUNK_SIZE } from '../data/models';
import { GRADE_LEVEL_PROMPTS } from '../data/prompts';
import { buildStyleInstruction } from '../data/stylePresets';
import type {
  CreativeData,
  CreativeResultItem,
  GradeLevel,
  OfficerResultItem,
  WritingStyleConfig,
} from '../types/domain';
import { buildForbiddenOpeningHint } from '../utils/aiHelpers';
import { checkSpelling, shuffle, withOfficerPrefix } from '../utils/text';
import { callGeminiStructured, type GeminiRequestConfig } from './geminiClient';

export async function generateCreativeBatch(params: {
  config: GeminiRequestConfig;
  gradeLevel: GradeLevel;
  writingStyle?: WritingStyleConfig;
  data: CreativeData;
  transferList: number[];
  existingResults?: CreativeResultItem[];
  onProgress: (label: string, current: number, total: number, preview?: string) => void;
  onPartialResults?: (partial: CreativeResultItem[]) => void;
}): Promise<{ results: CreativeResultItem[]; perStudentCount: number }> {
  const {
    config,
    gradeLevel,
    writingStyle,
    data,
    transferList,
    existingResults = [],
    onProgress,
    onPartialResults,
  } = params;
  const { category, studentCount, sentencesPerStudent, creativeMode, selectedEvents, customInput } = data;
  const activityDetails = customInput.trim();
  const isAutonomous = category === '자율활동';

  let perStudentCount = sentencesPerStudent;
  let perStudentActivities: string[][] | null = null;

  if (isAutonomous) {
    perStudentCount =
      creativeMode === 'option1'
        ? selectedEvents.length
        : Math.min(sentencesPerStudent, selectedEvents.length);
    perStudentActivities = Array.from({ length: studentCount }, () =>
      creativeMode === 'option1'
        ? shuffle(selectedEvents)
        : shuffle(selectedEvents).slice(0, perStudentCount),
    );
  }

  // 학생 번호 시퀀스 사전 계산(전학생 결번 제외)
  const studentNumbers: number[] = [];
  let cursorNo = 1;
  for (let i = 0; i < studentCount; i++) {
    while (transferList.includes(cursorNo)) cursorNo++;
    studentNumbers.push(cursorNo++);
  }

  const accumulated: CreativeResultItem[] = [...existingResults];
  const startFrom = accumulated.length;
  const gradePrompt = `${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;
  onProgress(`${category} 문장 분할 생성 중...`, startFrom, studentCount);

  for (let start = startFrom; start < studentCount; start += AI_CHUNK_SIZE) {
    const batchSize = Math.min(AI_CHUNK_SIZE, studentCount - start);
    const systemPrompt = `당신은 초등학교 교사입니다. 제시된 ${category} 활동을 바탕으로 생활기록부 창의적 체험활동 특기사항 평어를 작성하세요.
1. 활동 이름만 나열하지 말고 구체적인 참여 모습, 태도, 역할, 성장을 행동 묘사로 작성하세요.
2. 어려운 한자어·외래어를 피하고 초등학생에게 맞는 쉬운 우리말을 사용하세요.
3. 해당 영역(${category}) 내용만 포함하세요.
4. 한 학생의 단락 안에서 같은 활동을 중복해 쓰지 말고, 활동당 정확히 한 문장씩 작성하세요.
5. 학생들끼리 첫 문장 도입부나 어휘가 겹치지 않게 다양하게 표현하세요.
6. 모든 문장은 '~함.', '~임.'으로 끝내세요.
7. list의 각 원소는 한 학생의 완성된 단락이며 길이는 정확히 ${batchSize}입니다. JSON 객체 { "list": ["학생1 단락", ...] }으로 반환하세요.\n\n${gradePrompt}`;

    const forbiddenHint = buildForbiddenOpeningHint(accumulated.map((r) => r.text));
    let userQuery: string;
    if (isAutonomous && perStudentActivities) {
      const batchActs = perStudentActivities.slice(start, start + batchSize);
      const assignmentText = batchActs
        .map((acts, i) => `${studentNumbers[start + i]}번 학생: ${acts.join(', ')}`)
        .join('\n');
      userQuery = `활동 영역: ${category}\n이번 회차 생성 인원: ${batchSize}명 (전체 ${studentCount}명 중 ${start + 1}~${start + batchSize}번째)\n\n[학생별 배정 활동]\n${assignmentText}\n${activityDetails ? `\n추가 특이사항(참고): ${activityDetails}\n` : ''}\n각 학생 단락의 문장 수는 배정된 활동 수와 같아야 하며 list의 길이는 정확히 ${batchSize}입니다.${forbiddenHint}`;
    } else {
      userQuery = `활동 영역: ${category}\n이번 회차 생성 인원: ${batchSize}명 (전체 ${studentCount}명 중 ${start + 1}~${start + batchSize}번째)\n학생당 문장 수: ${perStudentCount}문장\n사용자 활동 정보: "${activityDetails}"\n\n${batchSize}명 각각 서로 다른 단락(${perStudentCount}문장)을 작성하세요. list의 길이는 정확히 ${batchSize}입니다.${forbiddenHint}`;
    }

    const response = await callGeminiStructured(
      {
        ...config,
        onStreamDelta: (preview) =>
          onProgress(`${category} 문장 분할 생성 중...`, accumulated.length, studentCount, preview),
      },
      userQuery,
      systemPrompt,
      { mode: 'list' },
    );
    if (!Array.isArray(response.list)) {
      throw new Error('AI 응답 형식이 올바르지 않습니다.');
    }

    const rawList = response.list.map((t) => String(t || '').trim()).filter(Boolean);
    let batchParagraphs: string[];
    if (perStudentCount <= 1) {
      batchParagraphs = rawList;
    } else if (rawList.length > batchSize) {
      batchParagraphs = [];
      for (let i = 0; i < rawList.length; i += perStudentCount) {
        batchParagraphs.push(rawList.slice(i, i + perStudentCount).join(' '));
      }
    } else {
      batchParagraphs = rawList;
    }

    if (batchParagraphs.length < batchSize) {
      const deficit = batchSize - batchParagraphs.length;
      const refillHint = buildForbiddenOpeningHint([
        ...accumulated.map((r) => r.text),
        ...batchParagraphs,
      ]);
      try {
        const refill = await callGeminiStructured(
          {
            ...config,
            onStreamDelta: (preview) =>
              onProgress(
                `${category} 부족분 ${deficit}명 보충 중...`,
                accumulated.length,
                studentCount,
                preview,
              ),
          },
          `활동 영역: ${category}\n부족한 ${deficit}명의 학생 단락(각 ${perStudentCount}문장)을 추가로 작성하세요. list 길이는 정확히 ${deficit}입니다.${refillHint}`,
          systemPrompt,
          { mode: 'list' },
        );
        if (Array.isArray(refill.list)) {
          batchParagraphs = [
            ...batchParagraphs,
            ...refill.list.map((t) => String(t || '').trim()).filter(Boolean),
          ];
        }
      } catch {
        // 보충 실패 시 확보된 결과 유지
      }
    }

    batchParagraphs.slice(0, batchSize).forEach((text, i) => {
      const idx = start + i;
      accumulated.push({
        id: Date.now() + idx,
        level: category,
        text: checkSpelling(text),
        studentNo: studentNumbers[idx],
        isLoading: false,
        isEditing: false,
      });
    });

    onProgress(`${category} 문장 분할 생성 중...`, Math.min(accumulated.length, studentCount), studentCount);
    onPartialResults?.([...accumulated]);
  }

  return { results: accumulated, perStudentCount };
}

export async function generateAdditionalCreative(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  data: CreativeData,
  count: number,
  writingStyle?: WritingStyleConfig,
): Promise<CreativeResultItem[]> {
  const { category, selectedEvents, customInput } = data;
  let activityDetails = customInput.trim();
  if (category === '자율활동') {
    const eventsList = selectedEvents.join(', ');
    activityDetails = [
      eventsList ? `실시한 활동 목록: ${eventsList}.` : '',
      activityDetails ? `추가 특이사항: ${activityDetails}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  const systemPrompt = `당신은 초등학교 교사입니다. 제시된 ${category} 활동을 바탕으로 구체적인 참여 모습과 태도를 담은 특기사항 평어를 추가로 생성하세요. 쉬운 우리말을 사용하고 '~함.', '~임.'으로 끝내며 JSON 객체 { "list": ["문장1", ...] }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;
  const userQuery = `활동 영역: ${category}\n활동 정보: "${activityDetails}"\n추가로 생성할 문장 개수: ${count}개`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'list' });

  return (response.list || []).map((text, index) => ({
    id: Date.now() + index,
    level: category,
    text: checkSpelling(text),
    isLoading: false,
    isEditing: false,
  }));
}

export async function regenerateCreativeItem(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  originalText: string,
  writingStyle?: WritingStyleConfig,
): Promise<string> {
  const systemPrompt = `당신은 생활기록부 창의적 체험활동 문장 전문가입니다. 입력된 단락의 문장 개수와 활동 내용은 유지하되 표현과 도입부를 새롭게 바꾸어 하나의 단락으로 반환하세요. '~함.', '~임.'으로 끝내고 JSON 객체 { "result": "재작성 단락" }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle)}`;
  const userQuery = `원본 창의체험 단락: "${originalText}"\n문장 개수는 유지하되 표현을 새롭게 바꿔 작성하세요.`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'result' });
  const fixed = response.result || response.list?.[0];
  if (!fixed) throw new Error('문장 재작성 응답이 비어 있습니다.');
  return checkSpelling(fixed);
}

function buildOfficerPrompt(semester: string, positionKor: string, gradeLevel: GradeLevel): string {
  return `당신은 초등학교 교사입니다. ${semester} 동안 ${positionKor}을(를) 맡은 학생의 생활기록부 임원 평어를 작성하세요.
1. 임원의 역할, 책임감, 이끄는 힘, 봉사 정신을 구체적으로 서술하세요.
2. 초등학생 수준에 맞는 쉬운 우리말을 사용하고 '~함.', '~임.'으로 끝내세요.
3. 문장 앞머리('${semester} 학급자치회 ${positionKor}(기간)으로서')는 프로그램이 자동 부착하므로 '으로서' 뒤에 이어질 서술만 작성하세요.
4. JSON 객체 { "list": ["문장1", ...] } 형태로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}`;
}

export async function generateOfficerBatch(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  semester: string,
): Promise<OfficerResultItem[]> {
  const genFor = async (positionKor: string, count: number) => {
    const prompt = buildOfficerPrompt(semester, positionKor, gradeLevel);
    const query = `학기: ${semester}\n직책: ${positionKor}\n생성할 평어 개수: ${count}개\n서로 겹치지 않는 다양한 평어를 작성하세요.`;
    const res = await callGeminiStructured(config, query, prompt, { mode: 'list' });
    if (!Array.isArray(res.list) || res.list.length === 0) {
      throw new Error('임원평어 응답 형식이 올바르지 않습니다.');
    }
    return res.list.slice(0, count);
  };

  const [presidentList, viceList] = await Promise.all([
    genFor('학급 회장', 4),
    genFor('학급 부회장', 8),
  ]);

  const base = Date.now();
  return [
    ...presidentList.map((text, idx) => ({
      id: base + idx,
      position: '회장' as const,
      text: withOfficerPrefix(semester, '회장', checkSpelling(text)),
      isEditing: false,
      isRegenerating: false,
    })),
    ...viceList.map((text, idx) => ({
      id: base + 100 + idx,
      position: '부회장' as const,
      text: withOfficerPrefix(semester, '부회장', checkSpelling(text)),
      isEditing: false,
      isRegenerating: false,
    })),
  ];
}

export async function regenerateOfficerSingle(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  semester: string,
  position: '회장' | '부회장',
): Promise<string> {
  const positionKor = position === '회장' ? '학급 회장' : '학급 부회장';
  const prompt = buildOfficerPrompt(semester, positionKor, gradeLevel);
  const query = `학기: ${semester}\n직책: ${positionKor}\n기존과 다른 새로운 평어 1개를 작성하세요.`;
  const res = await callGeminiStructured(config, query, prompt, { mode: 'list' });
  const text = res.list?.[0] || res.result;
  if (!text) throw new Error('임원평어 재생성 응답이 비어 있습니다.');
  return withOfficerPrefix(semester, position, checkSpelling(text));
}
