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
import { callGeminiStructured, isAbortError, type GeminiRequestConfig } from './geminiClient';

export interface ParsedTaggedSentence {
  levelId: string | null;
  level: string;
  body: string;
}

export function parseTaggedSentence(rawText: string, levelDef: LevelDef): ParsedTaggedSentence {
  const trimmed = String(rawText ?? '')
    .trim()
    .replace(/^(?:[-*•·]|\d+[.)])\s+(?=\[)/, '');

  const match = trimmed.match(/^\[([^\]]*)\]\s*([\s\S]*)/);
  if (match) {
    const normalizedTag = normalizeCell(match[1]).toLowerCase();
    const strippedTag = normalizedTag
      .replace(/^(?:수준|단계|등급)[:：]?/, '')
      .replace(/(?:수준|단계|등급)$/, '');

    const findByTag = (candidate: string): string | undefined => {
      if (!candidate) return undefined;
      return (
        levelDef.ids.find((id) => normalizeCell(levelDef.labels[id]).toLowerCase() === candidate) ||
        levelDef.ids.find((id) => normalizeCell(id).toLowerCase() === candidate) ||
        (/^\d+$/.test(candidate) ? levelDef.ids[Number(candidate) - 1] : undefined)
      );
    };

    const foundId = findByTag(normalizedTag) || findByTag(strippedTag);
    if (foundId) {
      return {
        levelId: foundId,
        level: levelDef.labels[foundId],
        body: match[2].trim(),
      };
    }
    return {
      levelId: null,
      level: 'AI 생성',
      body: match[2].trim(),
    };
  }

  return {
    levelId: null,
    level: 'AI 생성',
    body: trimmed,
  };
}

export function parseSpecificPositionIndices(posStr: string | undefined): number[] {
  if (!posStr?.trim()) return [];
  const seen = new Set<number>();
  const indices: number[] = [];
  for (const part of posStr.split(/[,\s/]+/)) {
    const num = parseInt(part.trim(), 10);
    if (!Number.isNaN(num) && num >= 1 && num <= 99) {
      const idx = num - 1;
      if (!seen.has(idx)) {
        seen.add(idx);
        indices.push(idx);
      }
    }
  }
  return indices;
}

export function placeSentencesIntoSlots(
  collectedRaw: string[],
  item: EvalItem,
  itemIndex: number,
  levelDef: LevelDef,
  transferList: number[],
): SubjectResultItem[] {
  const itemLabel = `평가요소 ${itemIndex + 1}`;
  const allSentences: SubjectResultItem[] = collectedRaw.map((text, idx) => {
    const parsed = parseTaggedSentence(text, levelDef);
    return {
      id: Date.now() + itemIndex * 10000 + idx,
      level: parsed.level,
      levelId: parsed.levelId ?? 'AI 생성',
      text: checkSpelling(enforceSingleSentence(parsed.body)),
      itemIndex,
      itemLabel,
      isEditing: false,
    };
  });

  // 지정 번호(specificPositions), 기대 인원수(item.counts), 전학생 번호를 함께 반영해
  // 마지막 번호 학생(예: 10번)이 슬롯 범위 밖으로 잘리지 않도록 slotCount 계산
  const parsedSpecificByLevel = new Map<string, number[]>();
  let maxSpecifiedIdx = -1;
  for (const lvl of levelDef.ids) {
    const indices = parseSpecificPositionIndices(item.specificPositions[lvl]);
    if (indices.length > 0) {
      parsedSpecificByLevel.set(lvl, indices);
      for (const idx of indices) {
        if (idx > maxSpecifiedIdx) maxSpecifiedIdx = idx;
      }
    }
  }

  const expectedActiveCount = Math.max(allSentences.length, sumLevelCounts(item.counts, levelDef));
  const blankIdx = new Set<number>();
  transferList.forEach((n) => {
    if (n >= 1 && n - 1 < expectedActiveCount + blankIdx.size + 1) {
      blankIdx.add(n - 1);
    }
  });
  const tentativeSlotCount = Math.max(expectedActiveCount + blankIdx.size, maxSpecifiedIdx + 1);
  transferList.forEach((n) => {
    if (n >= 1 && n - 1 < tentativeSlotCount) {
      blankIdx.add(n - 1);
    }
  });

  const slotCount = Math.max(allSentences.length + blankIdx.size, tentativeSlotCount);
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

  for (const lvl of levelDef.ids) {
    const indices = (parsedSpecificByLevel.get(lvl) || []).filter(
      (i) => i >= 0 && i < slotCount && !blankIdx.has(i),
    );
    indices.forEach((index) => {
      if (sentencesByLevel[lvl]?.length > 0 && sortedArray[index] === null) {
        sortedArray[index] = sentencesByLevel[lvl].shift() ?? null;
      }
    });
  }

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

function buildItemCriteria(item: EvalItem): string {
  const topicText = item.topic.trim();
  const standardText = [item.achievementStandard.trim(), item.manualStandard.trim()]
    .filter(Boolean)
    .join('\n');
  const planText = (item.performancePlanContext || '').trim();
  let targetCriteria = '';
  if (standardText) targetCriteria += `[성취기준]: ${standardText}\n`;
  if (topicText) targetCriteria += `[세부 평가내용]: ${topicText}\n`;
  if (planText) {
    targetCriteria += `[수행평가 계획 참고자료 (${item.subject || '해당 교과'})]:\n${planText}\n`;
  }
  return targetCriteria;
}

function buildSubjectSystemRules(levelDef: LevelDef): string {
  const levelTagText = levelDef.ids.map((id) => `[${levelDef.labels[id]}]`).join(', ');
  return `당신은 초등학교 교과 학습 발달 상황을 작성하는 전문가입니다. 사용자의 성취기준 및 세부 평가내용과 수준별 개수를 바탕으로 자연스러운 평가 문장을 생성하세요.
1. 초등학생 대상이므로 지나치게 고차원적이거나 현학적인 표현('함양함', '제고함')은 피하고 이해하기 쉬운 단어를 사용하세요.
2. '커뮤니케이션', '피드백', '팔로우업' 등 외래어 대신 '소통', '조언', '지원' 등 쉬운 우리말을 사용하세요.
3. 사용자가 제공한 평가 조건 문장을 그대로 베끼지 말고 관찰 평어로 자연스럽게 서술하세요.
4. 학생들끼리 도입부 어구나 어휘가 반복되지 않게 문장 구조를 다양하게 변주하세요.
5. 각 항목은 반드시 마침표(.)로 끝나는 **정확히 1문장**으로만 작성하고, '~함.', '~임.' 등 명사형 종결어미로 끝내세요. 두 문장 이상으로 나누지 마세요.
6. 각 문장 앞에는 반드시 ${levelTagText} 중 해당하는 수준 태그를 붙이세요. 태그 밖 문장 본문에는 수준 이름을 쓰지 마세요.
7. [수행평가 계획 참고자료]가 제공되면 해당 과목에서 학생이 실제로 수행한 과제·평가 요소·평가 기준을 반영해 구체적으로 서술하되, 배점·시기·표 기호나 기준 문구를 그대로 복사하지 마세요.
8. 같은 평가요소 안에서 완전히 똑같은 문장이나 어순·조사만 바꾼 중복 문장을 절대 생성하지 마세요. 같은 수준이 여러 명이어도 관찰 장면·어휘·도입부를 모두 다르게 쓰세요.`;
}

export function resolveStudentLevelForItem(params: {
  item: EvalItem;
  itemIndex: number;
  position: number;
  levelDef: LevelDef;
  transferList: number[];
  existingResults: SubjectResultItem[];
}): string {
  const { item, itemIndex, position, levelDef, transferList, existingResults } = params;

  // 1순위: 해당 평가요소의 지정 번호(specificPositions)에 명시된 수준
  for (const lvl of levelDef.ids) {
    if (parseSpecificPositionIndices(item.specificPositions[lvl]).includes(position)) {
      return lvl;
    }
  }

  // 2순위: 기존 생성 결과 중 동일한 (번호, 평가요소)의 수준
  const exactExisting = existingResults.find(
    (r) =>
      r.position === position &&
      r.itemIndex === itemIndex &&
      !r.isBlank &&
      r.levelId &&
      levelDef.ids.includes(r.levelId as LevelDef['ids'][number]),
  );
  if (exactExisting?.levelId) {
    return exactExisting.levelId;
  }

  // 3순위: 인원수·지정번호·전학생 배치 규칙(placeSentencesIntoSlots와 동일)에 따른 슬롯 수준
  const parsedSpecificByLevel = new Map<string, number[]>();
  let maxSpecifiedIdx = -1;
  for (const lvl of levelDef.ids) {
    const indices = parseSpecificPositionIndices(item.specificPositions[lvl]);
    if (indices.length > 0) {
      parsedSpecificByLevel.set(lvl, indices);
      for (const idx of indices) {
        if (idx > maxSpecifiedIdx) maxSpecifiedIdx = idx;
      }
    }
  }

  const expectedActiveCount = sumLevelCounts(item.counts, levelDef);
  const blankIdx = new Set<number>();
  transferList.forEach((n) => {
    if (n >= 1 && n - 1 < expectedActiveCount + blankIdx.size + 1) {
      blankIdx.add(n - 1);
    }
  });
  const tentativeSlotCount = Math.max(expectedActiveCount + blankIdx.size, maxSpecifiedIdx + 1);
  transferList.forEach((n) => {
    if (n >= 1 && n - 1 < tentativeSlotCount) {
      blankIdx.add(n - 1);
    }
  });

  const slotCount = Math.max(tentativeSlotCount, position + 1);
  const slotLevels: Array<string | null> = new Array(slotCount).fill(null);
  const remainingByLevel: Record<string, number> = {};
  for (const lvl of levelDef.ids) {
    remainingByLevel[lvl] = Math.max(0, Number(item.counts[lvl]) || 0);
  }

  for (const lvl of levelDef.ids) {
    const indices = (parsedSpecificByLevel.get(lvl) || []).filter(
      (i) => i >= 0 && i < slotCount && !blankIdx.has(i),
    );
    for (const idx of indices) {
      if (remainingByLevel[lvl] > 0 && slotLevels[idx] === null) {
        slotLevels[idx] = lvl;
        remainingByLevel[lvl] -= 1;
      }
    }
  }

  const remainingQueue: string[] = [];
  for (const lvl of levelDef.ids) {
    for (let k = 0; k < remainingByLevel[lvl]; k++) {
      remainingQueue.push(lvl);
    }
  }
  for (let i = 0; i < slotCount && remainingQueue.length > 0; i++) {
    if (!blankIdx.has(i) && slotLevels[i] === null) {
      slotLevels[i] = remainingQueue.shift() ?? null;
    }
  }

  if (slotLevels[position]) {
    return slotLevels[position]!;
  }

  // 4순위: 같은 번호 학생의 다른 평가요소 수준 -> 인원이 배정된 첫 수준 -> 기본 수준
  const siblingExisting = existingResults.find(
    (r) =>
      r.position === position &&
      !r.isBlank &&
      r.levelId &&
      levelDef.ids.includes(r.levelId as LevelDef['ids'][number]),
  );
  if (siblingExisting?.levelId) {
    return siblingExisting.levelId;
  }

  const firstPositiveLevel = levelDef.ids.find((lvl) => (Number(item.counts[lvl]) || 0) > 0);
  if (firstPositiveLevel) return firstPositiveLevel;

  return levelDef.ids[Math.floor((levelDef.ids.length - 1) / 2)] ?? levelDef.ids[0];
}

export function replaceStudentResults(
  currentResults: SubjectResultItem[],
  position: number,
  nextStudentItems: SubjectResultItem[],
): SubjectResultItem[] {
  const positioned: SubjectResultItem[] = [];
  const unpositioned: SubjectResultItem[] = [];

  for (const item of currentResults) {
    if (item.position === undefined || item.position === null) {
      unpositioned.push(item);
    } else if (item.position !== position) {
      positioned.push(item);
    }
  }

  positioned.push(...nextStudentItems);
  positioned.sort((a, b) => {
    const posDiff = (a.position ?? 0) - (b.position ?? 0);
    if (posDiff !== 0) return posDiff;
    return (a.itemIndex ?? 0) - (b.itemIndex ?? 0);
  });

  return [...positioned, ...unpositioned];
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

  const styleBlock = buildStyleInstruction(writingStyle, { singleSentencePerItem: true });
  const baseSystemRules = buildSubjectSystemRules(levelDef);
  const gradeAndStyleSuffix = `\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${styleBlock}`;
  const listSystemPrompt = `${baseSystemRules}\n결과는 JSON 객체 { "list": ["[수준] 딱 1문장", ...] } 형태여야 합니다.${gradeAndStyleSuffix}`;
  const singleSystemPrompt = `${baseSystemRules}\n결과는 JSON 객체 { "result": "[수준] 딱 1문장" } 형태여야 합니다.${gradeAndStyleSuffix}`;

  for (let i = resumeCursor?.itemIndex ?? 0; i < items.length; i++) {
    const item = items[i];
    if (!evalItemHasContent(item)) continue;
    const chunks = splitCountsIntoChunks(item.counts, levelDef, AI_CHUNK_SIZE);
    const targetCriteria = buildItemCriteria(item);

    const startChunk = resumeCursor && i === resumeCursor.itemIndex ? resumeCursor.chunkIndex : 0;
    for (let cIdx = startChunk; cIdx < chunks.length; cIdx++) {
      const chunk = chunks[cIdx];
      const countsDescription = levelDef.ids
        .filter((id) => (chunk.counts[id] || 0) > 0)
        .map((id) => `[${levelDef.labels[id]}] 수준 ${chunk.counts[id]}개`)
        .join(', ');
      const forbiddenBlock =
        buildForbiddenOpeningHint(collectedPerItem[i]) +
        buildForbiddenExactHint(collectedPerItem[i]);
      const diversityHint =
        cIdx > 0
          ? `\n(분할 요청 ${cIdx + 1}/${chunks.length}회차: 앞선 문장들과 첫 어절·어휘가 겹치지 않도록 새로운 표현 위주로 작성하세요.)${forbiddenBlock}`
          : forbiddenBlock;
      const userQuery = `평가 조건:\n${targetCriteria}\n수준 순서(높음 → 낮음): ${levelDef.ids.map((id) => levelDef.labels[id]).join(' > ')}\n요청 개수 및 수준: ${countsDescription} (합계 정확히 ${chunk.size}개)\n반드시 위 수준별 개수를 빠짐없이 정확히 맞춰 총 ${chunk.size}개의 평가 문장을 만들어주세요. list 길이는 정확히 ${chunk.size}이며, 각 항목은 반드시 **딱 1문장**으로 서로 완전히 다른 문장이 되어야 합니다.${diversityHint}`;

      const response = await callGeminiStructured(
        {
          ...config,
          onStreamDelta: (preview) =>
            onProgress(`평가요소 ${i + 1} 생성 중...`, doneCount, grandTotal, preview),
        },
        userQuery,
        listSystemPrompt,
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

      // 기존 문장 및 현재 배치 내 완전 중복 문장을 제거하면서 수준별 요청 개수를 정확히 추적
      const seenKeys = new Set<string>(collectedPerItem[i].map(normalizeSentenceKey));
      const acceptedByLevel: Record<string, string[]> = {};
      levelDef.ids.forEach((id) => {
        acceptedByLevel[id] = [];
      });
      const untaggedFallback: string[] = [];

      const getMissingCounts = (): Record<string, number> => {
        const missing: Record<string, number> = {};
        for (const id of levelDef.ids) {
          const need = Math.max(0, (chunk.counts[id] || 0) - acceptedByLevel[id].length);
          if (need > 0) missing[id] = need;
        }
        return missing;
      };

      const getTotalMissing = (): number =>
        Object.values(getMissingCounts()).reduce((sum, n) => sum + n, 0);

      const getAcceptedFlat = (): string[] => levelDef.ids.flatMap((id) => acceptedByLevel[id]);

      const absorbCandidates = (candidates: string[], forcedLevelId?: string) => {
        const unique = dedupeExactSentences(candidates, seenKeys);
        for (const raw of unique) {
          const parsed = parseTaggedSentence(raw, levelDef);
          if (!parsed.body) continue;

          let targetId: string | null = parsed.levelId;
          if (
            forcedLevelId &&
            (!targetId || acceptedByLevel[targetId].length >= (chunk.counts[targetId] || 0))
          ) {
            targetId = forcedLevelId;
          }
          if (!targetId) {
            const missingIds = Object.keys(getMissingCounts());
            if (missingIds.length === 1) {
              targetId = missingIds[0];
            }
          }

          if (targetId && acceptedByLevel[targetId].length < (chunk.counts[targetId] || 0)) {
            acceptedByLevel[targetId].push(`[${levelDef.labels[targetId]}] ${parsed.body}`);
          } else if (!targetId) {
            untaggedFallback.push(parsed.body);
          }
        }
      };

      absorbCandidates(rawList);

      // 요청 개수 또는 수준별 개수가 부족하면 비스트리밍 단건/목록 보충 호출로 정확히 채움
      const refillConfig: GeminiRequestConfig = {
        ...config,
        onStreamDelta: undefined,
      };
      const maxRefillRounds = 4;
      let lastRefillError: unknown = null;

      for (let refillTry = 0; refillTry < maxRefillRounds && getTotalMissing() > 0; refillTry++) {
        const missingCounts = getMissingCounts();
        const missingIds = Object.keys(missingCounts);
        const deficit = getTotalMissing();
        const allSoFar = [...collectedPerItem[i], ...getAcceptedFlat()];
        const extraHint =
          buildForbiddenOpeningHint(allSoFar) + buildForbiddenExactHint(allSoFar);
        const freshnessHint =
          refillTry >= 1
            ? '\n(이전 문장과 겹치지 않도록 전혀 다른 관찰 장면과 새로운 서술 어휘를 사용하세요.)'
            : '';

        // 부족분이 1건이거나 후반 재시도(refillTry >= 2)에서는 수준별로 1건씩 단건 요청해 누락을 원천 차단
        if (deficit === 1 || refillTry >= 2) {
          for (const lvlId of missingIds) {
            const remainForLevel = Math.max(
              0,
              (chunk.counts[lvlId] || 0) - acceptedByLevel[lvlId].length,
            );
            for (let k = 0; k < remainForLevel; k++) {
              const curDeficit = getTotalMissing();
              onProgress(
                `평가요소 ${i + 1} 누락 문장 보충 중 (남은 ${curDeficit}건)...`,
                Math.min(doneCount + getAcceptedFlat().length, grandTotal),
                grandTotal,
              );
              const latestSoFar = [...collectedPerItem[i], ...getAcceptedFlat()];
              const latestHint =
                buildForbiddenOpeningHint(latestSoFar) + buildForbiddenExactHint(latestSoFar);
              const lvlLabel = levelDef.labels[lvlId];
              try {
                const singleRes = await callGeminiStructured(
                  refillConfig,
                  `평가 조건:\n${targetCriteria}\n수준 순서(높음 → 낮음): ${levelDef.ids.map((id) => levelDef.labels[id]).join(' > ')}\n[${lvlLabel}] 수준에 해당하는 서로 다른 평가 문장 딱 1개를 작성하세요. 반드시 "[${lvlLabel}] " 태그로 시작하고 **정확히 1문장**으로 끝내세요.${freshnessHint}${latestHint}`,
                  singleSystemPrompt,
                  { mode: 'result' },
                );
                const candidate = singleRes.result || singleRes.list?.[0];
                if (candidate) {
                  absorbCandidates([candidate], lvlId);
                }
              } catch (err) {
                if (isAbortError(err)) throw err;
                const msg = err instanceof Error ? err.message : '';
                if (msg.includes('API 키') || msg.includes('권한이 없습니다')) throw err;
                lastRefillError = err;
              }
            }
          }
          continue;
        }

        const missingDesc = missingIds
          .map((id) => `[${levelDef.labels[id]}] 수준 ${missingCounts[id]}개`)
          .join(', ');
        const missingTags = missingIds.map((id) => `[${levelDef.labels[id]}]`).join(', ');
        onProgress(
          `평가요소 ${i + 1} 누락 문장 ${deficit}건 보충 중...`,
          Math.min(doneCount + getAcceptedFlat().length, grandTotal),
          grandTotal,
        );
        try {
          const refillRes = await callGeminiStructured(
            refillConfig,
            `평가 조건:\n${targetCriteria}\n수준 순서(높음 → 낮음): ${levelDef.ids.map((id) => levelDef.labels[id]).join(' > ')}\n부족한 수준 및 개수: ${missingDesc} (합계 정확히 ${deficit}개)\n반드시 list 길이를 정확히 ${deficit}으로 맞추고, 각 항목 앞에 ${missingTags} 중 해당하는 수준 태그를 붙여 **딱 1문장**씩 추가로 작성하세요.${freshnessHint}${extraHint}`,
            listSystemPrompt,
            { mode: 'list' },
          );
          if (Array.isArray(refillRes.list)) {
            absorbCandidates(
              refillRes.list.filter(Boolean),
              missingIds.length === 1 ? missingIds[0] : undefined,
            );
          }
        } catch (err) {
          if (isAbortError(err)) throw err;
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('API 키') || msg.includes('권한이 없습니다')) throw err;
          lastRefillError = err;
        }
      }

      // 보충 후에도 수준 태그 없이 생성된 고유 문장이 남아 있다면 빈 수준에 배치
      if (getTotalMissing() > 0 && untaggedFallback.length > 0) {
        const missingCounts = getMissingCounts();
        for (const id of Object.keys(missingCounts)) {
          let need = missingCounts[id];
          while (need > 0 && untaggedFallback.length > 0) {
            const body = untaggedFallback.shift()!;
            acceptedByLevel[id].push(`[${levelDef.labels[id]}] ${body}`);
            need -= 1;
          }
        }
      }

      const sentenceList = getAcceptedFlat();
      if (sentenceList.length < chunk.size) {
        const reason =
          lastRefillError instanceof Error && lastRefillError.message
            ? ` (${lastRefillError.message})`
            : '';
        throw new Error(
          `평가요소 ${i + 1}의 문장이 요청 인원(${chunk.size}명)보다 부족하게 생성되었습니다 (${sentenceList.length}/${chunk.size}건)${reason}. 잠시 후 다시 시도하거나 [이어서 생성하기]를 눌러주세요.`,
        );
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

/**
 * 특정 번호(position) 학생의 교과 평어를 누락된 평가요소 없이
 * 입력된 모든 활성 평가요소(평가요소 1, 2, 3...)에 대해 새롭게 생성합니다.
 */
export async function regenerateStudentSubject(params: {
  config: GeminiRequestConfig;
  gradeLevel: GradeLevel;
  writingStyle?: WritingStyleConfig;
  items: EvalItem[];
  levelDef: LevelDef;
  transferList: number[];
  position: number;
  existingResults: SubjectResultItem[];
  onProgress?: (current: number, total: number) => void;
}): Promise<SubjectResultItem[]> {
  const {
    config,
    gradeLevel,
    writingStyle,
    items,
    levelDef,
    transferList,
    position,
    existingResults,
    onProgress,
  } = params;

  const activeEntries = items
    .map((item, itemIndex) => ({ item, itemIndex }))
    .filter(({ item }) => evalItemHasContent(item));

  if (activeEntries.length === 0) {
    throw new Error('1단계 기준 입력에 평가 내용 또는 성취기준이 없어 새로 생성할 수 없습니다.');
  }

  const styleBlock = buildStyleInstruction(writingStyle, { singleSentencePerItem: true });
  const baseSystemRules = buildSubjectSystemRules(levelDef);
  const gradeAndStyleSuffix = `\n\n${GRADE_LEVEL_PROMPTS[gradeLevel] || ''}${styleBlock}`;
  const singleSystemPrompt = `${baseSystemRules}\n결과는 JSON 객체 { "result": "[수준] 딱 1문장" } 형태여야 합니다.${gradeAndStyleSuffix}`;
  const levelOrderText = levelDef.ids.map((id) => levelDef.labels[id]).join(' > ');

  const generated: SubjectResultItem[] = [];
  const generatedTextsForStudent: string[] = [];
  const baseTimestamp = Date.now();

  onProgress?.(0, activeEntries.length);

  for (let idx = 0; idx < activeEntries.length; idx++) {
    const { item, itemIndex } = activeEntries[idx];
    const levelId = resolveStudentLevelForItem({
      item,
      itemIndex,
      position,
      levelDef,
      transferList,
      existingResults,
    });
    const levelLabel = levelDef.labels[levelId] || levelId;
    const targetCriteria = buildItemCriteria(item);

    const existingForSlot = existingResults.find(
      (r) => r.position === position && r.itemIndex === itemIndex && !r.isBlank,
    );
    const sameItemSentences = existingResults
      .filter((r) => r.itemIndex === itemIndex && !r.isBlank && Boolean(r.text.trim()))
      .map((r) => r.text.trim());
    const avoidTexts = [...sameItemSentences, ...generatedTextsForStudent];
    const avoidBlock =
      buildForbiddenOpeningHint(avoidTexts) + buildForbiddenExactHint(avoidTexts);

    const userQuery = `평가 조건:\n${targetCriteria}\n수준 순서(높음 → 낮음): ${levelOrderText}\n[${levelLabel}] 수준에 해당하는 ${position + 1}번 학생의 평가 문장 딱 1개를 작성하세요. 반드시 "[${levelLabel}] " 태그로 시작하고 **정확히 1문장**으로 끝내세요. 기존 문장이나 다른 학생의 문장과 도입부·어휘가 겹치지 않도록 새롭게 작성하세요.${avoidBlock}`;

    let rawCandidate = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await callGeminiStructured(config, userQuery, singleSystemPrompt, {
        mode: 'result',
      });
      const candidate = String(response.result || response.list?.[0] || '').trim();
      if (candidate && !isMalformedSentenceArtifact(candidate)) {
        rawCandidate = candidate;
        break;
      }
    }

    if (!rawCandidate) {
      throw new Error(`평가요소 ${itemIndex + 1} 문장 생성 응답이 비어 있습니다. 다시 시도해주세요.`);
    }

    const parsed = parseTaggedSentence(rawCandidate, levelDef);
    const body = parsed.body || rawCandidate;
    const cleanText = checkSpelling(enforceSingleSentence(body));
    generatedTextsForStudent.push(cleanText);

    generated.push({
      id: existingForSlot?.id ?? baseTimestamp + itemIndex * 10000 + position + 1,
      level: levelLabel,
      levelId,
      text: cleanText,
      position,
      itemIndex,
      itemLabel: `평가요소 ${itemIndex + 1}`,
      isEditing: false,
      isLoading: false,
    });

    onProgress?.(idx + 1, activeEntries.length);
  }

  return generated;
}
