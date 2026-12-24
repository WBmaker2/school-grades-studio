import type { WritingStyleConfig } from '../types/domain';

export const DEFAULT_WRITING_STYLE: WritingStyleConfig = {
  tone: 'balanced',
  length: 'standard',
  exampleText: '',
};

export const TONE_PRESETS: Array<{
  id: WritingStyleConfig['tone'];
  label: string;
  hint: string;
  instruction: string;
}> = [
  {
    id: 'balanced',
    label: '균형 표준형',
    hint: '객관적 사실과 긍정적 성장을 고르게 서술',
    instruction: '객관적인 관찰 사실과 학생의 긍정적 성장 모습을 균형 있게 서술하세요.',
  },
  {
    id: 'objective',
    label: '담백·객관형',
    hint: '수식어를 줄이고 사실·성취 중심으로 간결하게 서술',
    instruction: '감정적 수식어를 최소화하고 성취 기준과 관찰된 행동 사실 위주로 담백하게 서술하세요.',
  },
  {
    id: 'warm',
    label: '따뜻·격려형',
    hint: '노력 과정과 잠재력을 따뜻하게 담아 서술',
    instruction: '학생의 노력 과정, 배려심, 성장 가능성을 따뜻하고 격려하는 시선으로 담아내세요.',
  },
  {
    id: 'action',
    label: '구체 행동 중심형',
    hint: '수업·활동 장면과 구체적 역할을 생생하게 서술',
    instruction: '수업과 활동 속에서 학생이 수행한 구체적인 행동·역할·해결 과정을 중심으로 서술하세요.',
  },
];

export const LENGTH_PRESETS: Array<{
  id: WritingStyleConfig['length'];
  label: string;
  instruction: string;
}> = [
  {
    id: 'concise',
    label: '간결 (1~2문장)',
    instruction: '각 항목을 핵심 위주의 간결한 1~2문장(약 80~140자)으로 작성하세요.',
  },
  {
    id: 'standard',
    label: '표준 (2~3문장)',
    instruction: '각 항목을 자연스러운 2~3문장(약 150~240자) 분량으로 작성하세요.',
  },
  {
    id: 'detailed',
    label: '풍부 (3~4문장)',
    instruction: '각 항목을 과정과 결과가 잘 드러나는 3~4문장(약 250~360자) 분량으로 충실히 작성하세요.',
  },
];

export function buildStyleInstruction(
  style?: WritingStyleConfig,
  options?: { singleSentencePerItem?: boolean },
): string {
  if (!style) return '';
  const tone = TONE_PRESETS.find((t) => t.id === style.tone) || TONE_PRESETS[0];
  const length = LENGTH_PRESETS.find((l) => l.id === style.length) || LENGTH_PRESETS[1];

  const lines = [
    '\n[교사 맞춤 문체 및 분량 지침]',
    `- 문체 스타일(${tone.label}): ${tone.instruction}`,
    options?.singleSentencePerItem
      ? '- 분량 규칙(교과평가): 각 평가요소 항목마다 반드시 마침표(.)로 끝나는 **정확히 1문장**으로만 작성하세요. 두 문장 이상으로 나누지 마세요.'
      : `- 권장 분량(${length.label}): ${length.instruction}`,
  ];

  const ex = style.exampleText?.trim();
  if (ex) {
    lines.push(
      `- 교사 예시 문체 참고(아래 예시의 어조·호흡·어휘 수준을 참고하되 내용은 그대로 베끼지 마세요):\n"${ex}"`,
    );
  }
  return lines.join('\n');
}
