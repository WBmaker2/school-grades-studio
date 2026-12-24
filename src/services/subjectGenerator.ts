import { AI_CHUNK_SIZE } from '../data/models';
import { GRADE_LEVEL_PROMPTS } from '../data/prompts';
import { buildStyleInstruction } from '../data/stylePresets';
import type {
  EvalItem,
  GradeLevel,
  LevelDef,
  SubjectResultItem,
  WritingStyleConfig,
} from '../types/domain';
import {
  buildForbiddenExactHint,
  buildForbiddenOpeningHint,
  dedupeExactSentences,
  enforceSingleSentence,
  isMalformedSentenceArtifact,
  normalizeSentenceKey,
} from '../utils/aiHelpers';
import { evalItemHasContent, splitCountsIntoChunks, sumLevelCounts } from '../utils/evalLevels';
import { checkSpelling, normalizeCell, shuffle } from '../utils/text';
import { callGeminiStructured, type GeminiRequestConfig } from './geminiClient';

function placeSentencesIntoSlots(
  collectedRaw: string[],
  item: EvalItem,
  itemIndex: number,
  levelDef: LevelDef,
  transferList: number[],
): SubjectResultItem[] {
  const itemLabel = `평가요소 ${itemIndex + 1}`;
  const allSentences: SubjectResultItem[] = collectedRaw.map((text, idx) => {
    let level = 'AI 생성';
    let levelId = 'AI 생성';
    let body = String(text ?? '').trim();
    const match = body.match(/^\[([^\]]*)\]\s*([\s\S]*)/);
    if (match) {
      const tag = normalizeCell(match[1]).toLowerCase();
      const foundId =
        levelDef.ids.find((id) => normalizeCell(levelDef.labels[id]).toLowerCase() === tag) ||
        levelDef.ids[Number(tag) - 1];
      if (foundId) {
        level = levelDef.labels[foundId];
        levelId = foundId;
      }
      body = match[2];
    }
    return {
      id: Date.now() + itemIndex * 10000 + idx,
      level,
      levelId,
      text: checkSpelling(enforceSingleSentence(body)),
      itemIndex,
      itemLabel,
      isEditing: false,
    };
  });

  const totalCount = allSentences.length;
  const blankIdx = new Set<number>();
  transferList.forEach((n) => {
    if (n - 1 < totalCount + blankIdx.size + 1) blankIdx.add(n - 1);
  });
  const slotCount = totalCount + blankIdx.size;
  const sortedArray: Array<SubjectResultItem | null> = new Array(slotCount).fill(null);

  blankIdx.forEach((i) => {
    sortedArray[i] = {
      id: Date.now() + itemIndex * 10000 + 9000 + i,
      level: '전학생',
      levelId: '전학생',
      text: '',
      isBlank: true,
      itemIndex,
      itemLabel,
      isEditing: false,
    };
  });

  const sentencesByLevel: Record<string, SubjectResultItem[]> = { 'AI 생성': [] };
  levelDef.ids.forEach((id) => {
    sentencesByLevel[id] = [];
  });
  allSentences.forEach((s) => {
    if (s.levelId && sentencesByLevel[s.levelId]) sentencesByLevel[s.levelId].push(s);
    else sentencesByLevel['AI 생성'].push(s);
  });

  Object.entries(item.specificPositions).forEach(([lvl, posStr]) => {
    if (!levelDef.ids.includes(lvl as LevelDef['ids'][number]) || !posStr?.trim()) return;
    const indices = posStr
      .split(',')
      .map((s) => parseInt(s.trim(), 10) - 1)
      .filter((i) => !Number.isNaN(i) && i >= 0 && i < slotCount && !blankIdx.has(i));
    indices.forEach((index) => {
      if (sentencesByLevel[lvl]?.length > 0 && sortedArray[index] === null) {
        sortedArray[index] = sentencesByLevel[lvl].shift() ?? null;
      }
    });
  });

  const remaining: SubjectResultItem[] = [];
  Object.values(sentencesByLevel).forEach((arr) => remaining.push(...arr));
  for (let i = 0; i < slotCount; i++) {
    if (sortedArray[i] === null && remaining.length > 0) {
      sortedArray[i] = remaining.shift() ?? null;
    }
  }

  sortedArray.forEach((s, i) => {
    if (s) s.position = i;
  });

  return sortedArray.filter((s): s is SubjectResultItem => s !== null && !s.isBlank);
}

export interface SubjectResumeCursor {
  itemIndex: number;
  chunkIndex: number;
  collectedPerItem: string[][];
}

export async function generateSubjectBatch(params: {
  config: GeminiRequestConfig;
  gradeLevel: GradeLevel;
  writingStyle?: WritingStyleConfig;
  items: EvalItem[];
  levelDef: LevelDef;
  transferList: number[];
  randomPick: number;
  resumeCursor?: SubjectResumeCursor | null;
  onProgress: (label: string, current: number, total: number, preview?: string) => void;
  onPartialResults?: (partial: SubjectResultItem[], cursor: SubjectResumeCursor) => void;
}): Promise<SubjectResultItem[]> {
  const {
    config,
    gradeLevel,
    writingStyle,
    items,
    levelDef,
    transferList,
    randomPick,
    resumeCursor,
    onProgress,
    onPartialResults,
  } = params;

  const activeItems = items.filter(evalItemHasContent);
  const grandTotal = activeItems.reduce((sum, it) => sum + sumLevelCounts(it.counts, levelDef), 0);
  const collectedPerItem: string[][] = resumeCursor
    ? resumeCursor.collectedPerItem.map((arr) => [...arr])
    : items.map(() => []);

  let doneCount = collectedPerItem.reduce((s, arr) => s + arr.length, 0);
  onProgress('교과평가 문장 분할 생성 중...', doneCount, grandTotal);

  const buildCombined = () => {
    const perItemResults = items.map((it, idx) =>
      collectedPerItem[idx].length > 0
        ? placeSentencesIntoSlots(collectedPerItem[idx], it, idx, levelDef, transferList)
        : [],
    );
    const maxPos =
      Math.max(-1, ...perItemResults.flatMap((arr) => arr.map((s) => s.position ?? -1))) + 1;
    const pickN = randomPick < activeItems.length ? randomPick : 0;
    const combined: SubjectResultItem[] = [];
    for (let p = 0; p < maxPos; p++) {
      let row = perItemResults
        .map((arr) => arr.find((x) => x.position === p))
        .filter((x): x is SubjectResultItem => Boolean(x));
      if (pickN > 0 && row.length > pickN) {
        row = shuffle(row)
          .slice(0, pickN)
          .sort((a, b) => (a.itemIndex ?? 0) - (b.itemIndex ?? 0));
      }
      combined.push(...row);
    }
    return combined;
  };

  const levelTagText = levelDef.ids.map((id) => `[${levelDef.labels[id]}]`).join(', ');
  const styleBlock = buildStyleInstruction(writingStyle, { singleSentencePerItem: true });
  const baseSystemPrompt = `당신은 초등학교 교과 학습 발달 상황을 작성하는 전문가입니다. 사용자의 성취기준 및 세부 평가내용과 수준별 개수를 바탕으로 자연스러운 평가 문장을 생성하세요.
1. 초등학생 대상이므로 지나치게 고차원적이거나 현학적인 표현('함양함', '제고함')은 피하고 이해하기 쉬운 단어를 사용하세요.
2. '커뮤니케이션', '피드백', '팔로우업' 등 외래어 대신 '소통', '조언', '지원' 등 쉬운 우리말을 사용하세요.
3. 사용자가 제공한 평가 조건 문장을 그대로 베끼지 말고 관찰 평어로 자연스럽게 서술하세요.
4. 학생들끼리 도입부 어구나 어휘가 반복되지 않게 문장 구조를 다양하게 변주하세요.
5. 각 항목은 반드시 마침표(.)로 끝나는 **정확히 1문장**으로만 작성하고, '~함.', '~임.' 등 명사형 종결어미로 끝내세요. 두 문장 이상으로 나누지 마세요.
6. 각 문장 앞에는 반드시 ${levelTagText} 중 해당하는 수준 태그를 붙이세요. 태그 밖 문장 본문에는 수준 이름을 쓰지 마세요.
7. [수행평가 계획 참고자료]가 제공되면 해당 과목에서 학생이 실제로 수행한 과제·평가 요소·평가 기준을 반영해 구체적으로 서술하되, 배점·시기·표 기호나 기준 문구를 그대로 복사하지 마세요.
8. 같은 평가요소 안에서 완전히 똑같은 문장이나 어순·조사만 바꾼 중복 문장을 절대 생성하지 마세요. 같은 수준이 여러 명이어도 관찰 장면·어휘·도입부를 모두 다르게 쓰세요.
결과는 JSON 객체 { "list": ["[수준] 딱 1문장", ...] } 형태여야 합니다.`;
  const systemPrompt = `${baseSystemPrompt}\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${styleBlock}`;

  for (let i = resumeCursor?.itemIndex ?? 0; i < items.length; i++) {
    const item = items[i];
    const topicText = item.topic.trim();
    const standardText = [item.achievementStandard.trim(), item.manualStandard.trim()]
      .filter(Boolean)
      .join('\n');
    if (!topicText && !standardText) continue;

    const chunks = splitCountsIntoChunks(item.counts, levelDef, AI_CHUNK_SIZE);
    const planText = (item.performancePlanContext || '').trim();
    let targetCriteria = '';
    if (standardText) targetCriteria += `[성취기준]: ${standardText}\n`;
    if (topicText) targetCriteria += `[세부 평가내용]: ${topicText}\n`;
    if (planText) {
      targetCriteria += `[수행평가 계획 참고자료 (${item.subject || '해당 교과'})]:\n${planText}\n`;
    }

    const startChunk = resumeCursor && i === resumeCursor.itemIndex ? resumeCursor.chunkIndex : 0;
    for (let cIdx = startChunk; cIdx < chunks.length; cIdx++) {
      const chunk = chunks[cIdx];
      const countsDescription = levelDef.ids
        .filter((id) => (chunk.counts[id] || 0) > 0)
        .map((id) => `${levelDef.labels[id]} 수준 ${chunk.counts[id]}개`)
        .join(', ');
      const forbiddenBlock =
        buildForbiddenOpeningHint(collectedPerItem[i]) +
        buildForbiddenExactHint(collectedPerItem[i]);
      const diversityHint =
        cIdx > 0
          ? `\n(분할 요청 ${cIdx + 1}/${chunks.length}회차: 앞선 문장들과 첫 어절·어휘가 겹치지 않도록 새로운 표현 위주로 작성하세요.)${forbiddenBlock}`
          : forbiddenBlock;
      const userQuery = `평가 조건:\n${targetCriteria}\n수준 순서(높음 → 낮음): ${levelDef.ids.map((id) => levelDef.labels[id]).join(' > ')}\n요청 개수 및 수준: ${countsDescription}을 종합하여 총 ${chunk.size}개의 평가 문장을 만들어주세요. list 길이는 정확히 ${chunk.size}이며, 각 항목은 반드시 **딱 1문장**으로 서로 완전히 다른 문장이 되어야 합니다.${diversityHint}`;

      const response = await callGeminiStructured(
        {
          ...config,
          onStreamDelta: (preview) =>
            onProgress(`평가요소 ${i + 1} 생성 중...`, doneCount, grandTotal, preview),
        },
        userQuery,
        systemPrompt,
        { mode: 'list' },
      );

      const rawList = Array.isArray(response.list)
        ? response.list
            .map((s) => String(s ?? '').trim())
            .filter((s) => s.length > 0 && !isMalformedSentenceArtifact(s))
        : [];
      if (rawList.length === 0) {
        throw new Error('AI 응답 형식이 올바르지 않습니다. 다시 시도해주세요.');
      }

      // 기존 문장 및 현재 배치 내 완전 중복 문장을 제거
      const seenKeys = new Set<string>(collectedPerItem[i].map(normalizeSentenceKey));
      let sentenceList = dedupeExactSentences(rawList, seenKeys).slice(0, chunk.size);

      // 요청 개수보다 부족하거나 중복 제거로 빈 자리가 생기면 최대 2회 보충 호출
      for (let refillTry = 0; refillTry < 2 && sentenceList.length < chunk.size; refillTry++) {
        const deficit = chunk.size - sentenceList.length;
        const allSoFar = [...collectedPerItem[i], ...sentenceList];
        const extraHint =
          buildForbiddenOpeningHint(allSoFar) + buildForbiddenExactHint(allSoFar);
        try {
          const refillRes = await callGeminiStructured(
            {
              ...config,
              onStreamDelta: (preview) =>
                onProgress(`평가요소 ${i + 1} 비중복 문장 ${deficit}건 보충 중...`, doneCount, grandTotal, preview),
            },
            `평가 조건:\n${targetCriteria}\n부족한 ${deficit}개의 서로 다른 평가 문장을 추가로 작성하세요. list 길이는 정확히 ${deficit}이며, 각 항목은 반드시 **딱 1문장**이어야 합니다.${extraHint}`,
            systemPrompt,
            { mode: 'list' },
          );
          if (Array.isArray(refillRes.list)) {
            const added = dedupeExactSentences(refillRes.list.filter(Boolean), seenKeys);
            sentenceList = [...sentenceList, ...added].slice(0, chunk.size);
          }
        } catch {
          break;
        }
      }

      collectedPerItem[i].push(...sentenceList);
      doneCount += sentenceList.length;
      onProgress(`평가요소 ${i + 1} 생성 중...`, Math.min(doneCount, grandTotal), grandTotal);
      onPartialResults?.(buildCombined(), {
        itemIndex: cIdx + 1 < chunks.length ? i : i + 1,
        chunkIndex: cIdx + 1 < chunks.length ? cIdx + 1 : 0,
        collectedPerItem: collectedPerItem.map((arr) => [...arr]),
      });
    }
  }

  const finalCombined = buildCombined();
  if (finalCombined.length === 0) {
    throw new Error('AI 응답 형식이 올바르지 않습니다.');
  }
  return finalCombined;
}

export async function generateAdditionalSubject(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  items: EvalItem[],
  count: number,
  writingStyle?: WritingStyleConfig,
): Promise<SubjectResultItem[]> {
  const activeItems = items.filter(evalItemHasContent);
  let criteria = '';
  activeItems.forEach((it, i) => {
    const st = [it.achievementStandard.trim(), it.manualStandard.trim()].filter(Boolean).join('\n');
    const tp = it.topic.trim();
    const pl = (it.performancePlanContext || '').trim();
    if (st || tp) {
      criteria += `[평가요소 ${i + 1}]\n`;
      if (st) criteria += `성취기준: ${st}\n`;
      if (tp) criteria += `세부 평가내용: ${tp}\n`;
      if (pl) criteria += `수행평가 계획 참고자료 (${it.subject || '해당 교과'}): ${pl}\n`;
    }
  });

  const systemPrompt = `사용자의 평가 기준(성취기준 및 세부 평가내용)을 바탕으로 추가적인 교과 평가 문장을 생성하세요. 초등학교 학생 수준에 맞는 쉽고 바른 우리말을 사용하고, 각 항목은 반드시 **정확히 1문장**으로 서로 겹치지 않게 작성하며 '~함.', '~임.'으로 끝내세요. JSON 객체 { "list": ["딱 1문장", ...] } 형식으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle, { singleSentencePerItem: true })}`;
  const userQuery = `평가 기준:\n${criteria}\n추가로 생성할 문장 개수: ${count}개\n다양한 수준으로 섞어 각 항목을 서로 다른 1문장씩 생성해주세요.`;

  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'list' });
  const seenKeys = new Set<string>();
  const uniqueList = dedupeExactSentences(response.list || [], seenKeys).slice(0, count);
  return uniqueList.map((text, index) => ({
    id: Date.now() + index,
    level: '추가생성',
    text: checkSpelling(enforceSingleSentence(text)),
    isEditing: false,
  }));
}

export async function regenerateSubjectItem(
  config: GeminiRequestConfig,
  gradeLevel: GradeLevel,
  originalText: string,
  writingStyle?: WritingStyleConfig,
): Promise<string> {
  const systemPrompt = `입력된 교과 평가 문장을 동일한 의미를 가지지만 다른 표현과 도입부 구조의 **정확히 1문장**으로 재작성하세요. 초등학생 생기부에 적합한 쉬운 우리말을 사용하고 '~함.', '~임.'으로 끝내세요. JSON 객체 { "result": "재작성된 1문장" }으로 반환하세요.\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${buildStyleInstruction(writingStyle, { singleSentencePerItem: true })}`;
  const userQuery = `원본 문장: "${originalText}"\n다른 어휘와 표현으로 1문장으로 재작성해주세요.`;
  const response = await callGeminiStructured(config, userQuery, systemPrompt, { mode: 'result' });
  const fixed = response.result || response.list?.[0];
  if (!fixed) throw new Error('문장 재작성 응답이 비어 있습니다.');
  return checkSpelling(enforceSingleSentence(fixed));
}
