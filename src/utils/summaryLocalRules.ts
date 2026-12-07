import type { AuditIssue, SummarySheetRecord } from '../types/audit';
import type { GradeLevel } from '../types/domain';
import type { CustomNeisRule } from '../types/neis';
import { computeTextSimilarity, getMergedNeisRules, getNeisByteLength } from './neis';
import { detectPromptPii } from './piiGuard';
import { getCurrentSchoolYear, normalizeCell } from './text';

interface LocalTypoRule {
  regex: RegExp;
  title: string;
  message: string;
  suggestion: string;
  autoFixable: boolean;
}

const COMMON_TYPO_RULES: LocalTypoRule[] = [
  {
    regex: /역활/g,
    title: '맞춤법 오류 (역활 → 역할)',
    message: "'역활'은 잘못된 표기입니다. '역할'로 수정하세요.",
    suggestion: '역할',
    autoFixable: true,
  },
  {
    regex: /되서/g,
    title: '맞춤법 오류 (되서 → 돼서)',
    message: "'되어서'의 준말은 '돼서'입니다.",
    suggestion: '돼서',
    autoFixable: true,
  },
  {
    regex: /몇일/g,
    title: '맞춤법 오류 (몇일 → 며칠)',
    message: "'몇일'은 '며칠'로 표기해야 합니다.",
    suggestion: '며칠',
    autoFixable: true,
  },
  {
    regex: /금새/g,
    title: '맞춤법 오류 (금새 → 금세)',
    message: "'금시에'의 준말은 '금세'입니다.",
    suggestion: '금세',
    autoFixable: true,
  },
  {
    regex: /어떻해/g,
    title: '맞춤법 오류 (어떻해 → 어떻게)',
    message: "'어떻해'는 잘못된 표기입니다. 문맥에 맞게 '어떻게' 또는 '어떡해'로 수정하세요.",
    suggestion: '어떻게',
    autoFixable: false,
  },
  {
    regex: /오랫만/g,
    title: '맞춤법 오류 (오랫만 → 오랜만)',
    message: "'오랫만'은 '오랜만'이 바른 표기입니다.",
    suggestion: '오랜만',
    autoFixable: true,
  },
  {
    regex: /설레임/g,
    title: '맞춤법 오류 (설레임 → 설렘)',
    message: "'설레다'의 명사형은 '설렘'입니다.",
    suggestion: '설렘',
    autoFixable: true,
  },
  {
    regex: /웬지/g,
    title: '맞춤법 오류 (웬지 → 왠지)',
    message: "'왜인지'의 준말은 '왠지'입니다.",
    suggestion: '왠지',
    autoFixable: true,
  },
  {
    regex: /할수있/g,
    title: '띄어쓰기 오류 (할수있 → 할 수 있)',
    message: "의존명사 '수'는 앞뒤로 띄어 써야 합니다('할 수 있').",
    suggestion: '할 수 있',
    autoFixable: true,
  },
  {
    regex: /할수\s*없/g,
    title: '띄어쓰기 오류 (할수 없 → 할 수 없)',
    message: "의존명사 '수'는 앞말과 띄어 써야 합니다('할 수 없').",
    suggestion: '할 수 없',
    autoFixable: true,
  },
  {
    regex: /(?:함함|임임|음음)(?=[.!?\s]|$)/g,
    title: '어미 중복 오타',
    message: '종결어미 글자가 중복 입력되었습니다.',
    suggestion: '함',
    autoFixable: false,
  },
  {
    regex: /(?:\s|^)(을\s+를|를\s+을|은\s+는|는\s+은|이\s+가|가\s+이)(?=\s)/g,
    title: '조사 중복 오타',
    message: '조사가 연속으로 중복 입력되었습니다.',
    suggestion: '',
    autoFixable: false,
  },
];

// 교과별 고유 키워드 사전 (오붙여넣기 휴리스틱용)
const SUBJECT_SIGNATURE_KEYWORDS: Record<string, string[]> = {
  수학: [
    '분수',
    '소수',
    '도형',
    '덧셈',
    '뺄셈',
    '곱셈',
    '나눗셈',
    '방정식',
    '비율',
    '약수',
    '배수',
    '넓이',
    '부피',
    '각도',
    '그래프',
    '연산',
    '계산',
    '규칙성',
    '사칙연산',
    '어림',
  ],
  음악: [
    '리코더',
    '단소',
    '가창',
    '합창',
    '장단',
    '가락',
    '박자',
    '제재곡',
    '계이름',
    '화음',
    '악기',
    '음정',
    '연주',
    '노래',
    '국악',
  ],
  미술: [
    '수채화',
    '채색',
    '명암',
    '농담',
    '조소',
    '판화',
    '데생',
    '소묘',
    '조형',
    '구도',
    '붓',
    '물감',
    '스케치',
    '작품 감상',
  ],
  체육: [
    '줄넘기',
    '달리기',
    '피구',
    '티볼',
    '배드민턴',
    '뜀틀',
    '매트 운동',
    '체력',
    '패스',
    '드리블',
    '심폐지구력',
    '유연성',
    '경쟁 활동',
  ],
  영어: [
    '알파벳',
    '파닉스',
    '영어 대화',
    '영단어',
    '영어 문장',
    '원어민',
    '영어 노래',
    '영어 챈트',
    '역할극',
    '어구',
  ],
  과학: [
    '실험',
    '관찰',
    '현미경',
    '용액',
    '산과 염기',
    '전기 회로',
    '자석',
    '태양계',
    '날씨',
    '생태계',
    '화산',
    '지층',
    '식물의 구조',
    '열의 이동',
  ],
};

function detectCanonicalSubject(areaLabel: string): string | null {
  const norm = normalizeCell(areaLabel);
  for (const subject of Object.keys(SUBJECT_SIGNATURE_KEYWORDS)) {
    if (norm.includes(subject)) return subject;
  }
  return null;
}

function makeIssueId(recordId: string, ruleCode: string, seq: number): string {
  return `${recordId}__${ruleCode}__${seq}`;
}

function splitSentencesWithOffsets(text: string): Array<{ text: string; start: number; end: number }> {
  const result: Array<{ text: string; start: number; end: number }> = [];
  const regex = /[^.!?\n]+[.!?]?/g;
  let m = regex.exec(text);
  while (m !== null) {
    const raw = m[0];
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      const lead = raw.length - raw.trimStart().length;
      const start = m.index + lead;
      const end = start + trimmed.length;
      result.push({ text: trimmed, start, end });
    }
    m = regex.exec(text);
  }
  return result;
}

function hasNominalEnding(sentence: string): boolean {
  const cleanedEnd = sentence.replace(/[.!?'"”’)\]]+$/g, '').trim();
  if (!cleanedEnd) return true;
  const lastChar = cleanedEnd.slice(-1);
  const code = lastChar.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return true;
  const jong = (code - 0xac00) % 28;
  // 종성 16 = ㅁ 받침 (~함, ~임, ~음, ~보임, ~드러냄, ~돋보임, ~우수함 등)
  return jong === 16;
}

function checkUnbalancedPairs(text: string): string[] {
  const unbalanced: string[] = [];
  const pairs: Array<[string, string, string]> = [
    ['(', ')', '소괄호 ()'],
    ['[', ']', '대괄호 []'],
    ['‘', '’', "작은따옴표 ‘’"],
    ['“', '”', '큰따옴표 “”'],
  ];
  for (const [openCh, closeCh, label] of pairs) {
    let depth = 0;
    let broken = false;
    for (const ch of text) {
      if (ch === openCh) depth++;
      else if (ch === closeCh) {
        depth--;
        if (depth < 0) {
          broken = true;
          break;
        }
      }
    }
    if (broken || depth !== 0) {
      unbalanced.push(label);
    }
  }
  return unbalanced;
}

export interface LocalAuditOptions {
  gradeLevel?: GradeLevel | null;
  customRules?: CustomNeisRule[];
  schoolYear?: number;
}

/**
 * 1단계 로컬 즉시 정밀 검사 엔진 (API 불필요 · 0ms · 100% 결정적 탐지)
 */
export function runLocalSummaryAudit(
  records: SummarySheetRecord[],
  options: LocalAuditOptions = {},
): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const customRules = options.customRules ?? [];
  const mergedNeisRules = getMergedNeisRules(customRules);
  const currentSchoolYear = options.schoolYear ?? getCurrentSchoolYear();
  const targetGrade = options.gradeLevel ?? null;

  let seq = 0;
  const nextId = (recordId: string, ruleCode: string) => makeIssueId(recordId, ruleCode, ++seq);

  // 1) 개별 레코드 단위 규칙 검사
  for (const record of records) {
    const text = record.currentText ?? '';
    const trimmed = text.trim();

    // 1-1. 공란 / 단문 검사 (전출생 제외)
    if (!trimmed) {
      if (!record.isTransfer) {
        issues.push({
          id: nextId(record.id, 'EMPTY_ENTRY'),
          recordId: record.id,
          source: 'local',
          category: 'consistency',
          ruleCode: 'EMPTY_ENTRY',
          severity: 'error',
          title: '미입력(공란)',
          message: `${record.studentNo}번 학생의 '${record.areaLabel}' 내용이 비어 있습니다. 누락 여부를 확인하세요.`,
          autoFixable: false,
          status: 'open',
        });
      }
      continue;
    }

    if (trimmed.length < 20) {
      issues.push({
        id: nextId(record.id, 'TOO_SHORT_ENTRY'),
        recordId: record.id,
        source: 'local',
        category: 'consistency',
        ruleCode: 'TOO_SHORT_ENTRY',
        severity: 'warn',
        title: `지나치게 짧은 기재 (${trimmed.length}자)`,
        message: '내용이 20자 미만으로 매우 짧습니다. 문장이 잘렸거나 입력이 덜 되었는지 확인하세요.',
        start: 0,
        end: text.length,
        snippet: trimmed,
        autoFixable: false,
        status: 'open',
      });
    }

    // 1-2. 2칸 이상 연속 띄어쓰기 (DOUBLE_SPACE)
    const doubleSpaceRe = / {2,}/g;
    let m = doubleSpaceRe.exec(text);
    while (m !== null) {
      const count = m[0].length;
      issues.push({
        id: nextId(record.id, 'DOUBLE_SPACE'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'DOUBLE_SPACE',
        severity: 'error',
        title: `${count}칸 연속 띄어쓰기`,
        message: `공백이 ${count}칸 연속 입력되었습니다. 1칸 띄어쓰기로 수정하세요.`,
        start: m.index,
        end: m.index + count,
        snippet: m[0],
        suggestion: ' ',
        autoFixable: true,
        status: 'open',
      });
      m = doubleSpaceRe.exec(text);
    }

    // 1-3. 특수 공백 (전각 공백, NBSP, 탭)
    const specialSpaceRe = /[\u3000\u00A0\t]+/g;
    m = specialSpaceRe.exec(text);
    while (m !== null) {
      issues.push({
        id: nextId(record.id, 'SPECIAL_SPACE'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'SPECIAL_SPACE',
        severity: 'error',
        title: '특수 공백·탭 문자 포함',
        message: '전각 공백, 줄바꿈 방지 공백(NBSP) 또는 탭 문자가 포함되어 있습니다. 일반 띄어쓰기로 바꾸세요.',
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        suggestion: ' ',
        autoFixable: true,
        status: 'open',
      });
      m = specialSpaceRe.exec(text);
    }

    // 1-4. 문장 맨 앞/뒤 불필요한 공백
    const leadingMatch = text.match(/^[ \t\u3000\u00A0]+/);
    if (leadingMatch && leadingMatch[0].length > 0) {
      issues.push({
        id: nextId(record.id, 'EDGE_SPACE'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'EDGE_SPACE',
        severity: 'warn',
        title: '문장 앞 불필요한 공백',
        message: '항목 시작 부분에 불필요한 공백이 있습니다.',
        start: 0,
        end: leadingMatch[0].length,
        snippet: leadingMatch[0],
        suggestion: '',
        autoFixable: true,
        status: 'open',
      });
    }
    const trailingMatch = text.match(/[ \t\u3000\u00A0]+$/);
    if (trailingMatch && trailingMatch[0].length > 0) {
      const start = text.length - trailingMatch[0].length;
      issues.push({
        id: nextId(record.id, 'EDGE_SPACE'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'EDGE_SPACE',
        severity: 'warn',
        title: '문장 끝 불필요한 공백',
        message: '항목 끝 부분에 불필요한 공백이 있습니다.',
        start,
        end: text.length,
        snippet: trailingMatch[0],
        suggestion: '',
        autoFixable: true,
        status: 'open',
      });
    }

    // 1-5. 문장부호 앞 공백 ('함 .', '하고 ,')
    const spaceBeforePunctRe = / +([.,!?])/g;
    m = spaceBeforePunctRe.exec(text);
    while (m !== null) {
      if (m.index > 0) {
        issues.push({
          id: nextId(record.id, 'SPACE_BEFORE_PUNCT'),
          recordId: record.id,
          source: 'local',
          category: 'spacing',
          ruleCode: 'SPACE_BEFORE_PUNCT',
          severity: 'error',
          title: `문장부호('${m[1]}') 앞 공백`,
          message: `문장부호 '${m[1]}' 앞에는 공백 없이 붙여 써야 합니다.`,
          start: m.index,
          end: m.index + m[0].length,
          snippet: m[0],
          suggestion: m[1],
          autoFixable: true,
          status: 'open',
        });
      }
      m = spaceBeforePunctRe.exec(text);
    }

    // 1-6. 마침표 뒤 공백 누락 (소수점 3.14, 날짜 2026.03.01., 생략부호 제외)
    const missingSpaceAfterPeriodRe = /(?<![0-9.])\.([가-힣A-Za-z])/g;
    m = missingSpaceAfterPeriodRe.exec(text);
    while (m !== null) {
      issues.push({
        id: nextId(record.id, 'MISSING_SPACE_AFTER_PERIOD'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'MISSING_SPACE_AFTER_PERIOD',
        severity: 'error',
        title: '마침표 뒤 띄어쓰기 누락',
        message: '문장이 끝난 마침표(.) 뒤에는 1칸 띄어 써야 합니다.',
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        suggestion: `. ${m[1]}`,
        autoFixable: true,
        status: 'open',
      });
      m = missingSpaceAfterPeriodRe.exec(text);
    }

    // 1-7. 쉼표 뒤 공백 누락 (천단위 숫자 1,000 제외)
    const missingSpaceAfterCommaRe = /(?<![0-9]),([가-힣A-Za-z])/g;
    m = missingSpaceAfterCommaRe.exec(text);
    while (m !== null) {
      issues.push({
        id: nextId(record.id, 'MISSING_SPACE_AFTER_COMMA'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'MISSING_SPACE_AFTER_COMMA',
        severity: 'warn',
        title: '쉼표 뒤 띄어쓰기 누락',
        message: '쉼표(,) 뒤에는 1칸 띄어 쓰는 것을 권장합니다.',
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        suggestion: `, ${m[1]}`,
        autoFixable: true,
        status: 'open',
      });
      m = missingSpaceAfterCommaRe.exec(text);
    }

    // 1-8. 괄호 안쪽 불필요한 공백
    const bracketInnerOpenRe = /([(\[‘“]) +/g;
    m = bracketInnerOpenRe.exec(text);
    while (m !== null) {
      issues.push({
        id: nextId(record.id, 'BRACKET_INNER_SPACE'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'BRACKET_INNER_SPACE',
        severity: 'warn',
        title: '여는 괄호·따옴표 뒤 공백',
        message: `여는 기호 '${m[1]}' 뒤의 불필요한 공백을 제거하세요.`,
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        suggestion: m[1],
        autoFixable: true,
        status: 'open',
      });
      m = bracketInnerOpenRe.exec(text);
    }
    const bracketInnerCloseRe = / +([)\]’”])/g;
    m = bracketInnerCloseRe.exec(text);
    while (m !== null) {
      issues.push({
        id: nextId(record.id, 'BRACKET_INNER_SPACE'),
        recordId: record.id,
        source: 'local',
        category: 'spacing',
        ruleCode: 'BRACKET_INNER_SPACE',
        severity: 'warn',
        title: '닫는 괄호·따옴표 앞 공백',
        message: `닫는 기호 '${m[1]}' 앞의 불필요한 공백을 제거하세요.`,
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        suggestion: m[1],
        autoFixable: true,
        status: 'open',
      });
      m = bracketInnerCloseRe.exec(text);
    }

    // 1-9. 보이지 않는 제어문자
    const invisibleRe = /(?:\u200B|\u200C|\u200D|\uFEFF|\r)+/g;
    m = invisibleRe.exec(text);
    while (m !== null) {
      issues.push({
        id: nextId(record.id, 'INVISIBLE_CHAR'),
        recordId: record.id,
        source: 'local',
        category: 'format',
        ruleCode: 'INVISIBLE_CHAR',
        severity: 'error',
        title: '보이지 않는 제어문자 혼입',
        message: '복사·붙여넣기 과정에서 숨은 제어문자(ZWSP 등)가 섞였습니다. NEIS 저장 오류를 막기 위해 제거하세요.',
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        suggestion: '',
        autoFixable: true,
        status: 'open',
      });
      m = invisibleRe.exec(text);
    }

    // 1-10. 중복 문장부호 ('..', ',,')
    const doublePunctRe = /(\.{2,}|,{2,})/g;
    m = doublePunctRe.exec(text);
    while (m !== null) {
      const unit = m[0][0];
      issues.push({
        id: nextId(record.id, 'DOUBLE_PUNCT'),
        recordId: record.id,
        source: 'local',
        category: 'format',
        ruleCode: 'DOUBLE_PUNCT',
        severity: 'error',
        title: `중복 문장부호 ('${m[0]}')`,
        message: `문장부호 '${unit}'가 중복 입력되었습니다.`,
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        suggestion: unit,
        autoFixable: true,
        status: 'open',
      });
      m = doublePunctRe.exec(text);
    }

    // 1-11. 끝 마침표 누락
    if (trimmed.length >= 8 && !/[.!?]$/.test(trimmed.replace(/['"”’)\]]+$/g, ''))) {
      const endStart = Math.max(0, text.trimEnd().length - 4);
      const endPos = text.trimEnd().length;
      issues.push({
        id: nextId(record.id, 'MISSING_END_PERIOD'),
        recordId: record.id,
        source: 'local',
        category: 'format',
        ruleCode: 'MISSING_END_PERIOD',
        severity: 'warn',
        title: '마침표 누락',
        message: '문장 끝에 마침표(.)가 누락되었습니다.',
        start: endStart,
        end: endPos,
        snippet: text.slice(endStart, endPos),
        suggestion: `${text.slice(endStart, endPos)}.`,
        autoFixable: true,
        status: 'open',
      });
    }

    // 1-12. 문장 중간 불필요한 줄바꿈
    const midLinebreakRe = /([^.!?\n])\n([^\n])/g;
    m = midLinebreakRe.exec(text);
    while (m !== null) {
      const lbIdx = m.index + 1;
      issues.push({
        id: nextId(record.id, 'UNEXPECTED_LINEBREAK'),
        recordId: record.id,
        source: 'local',
        category: 'format',
        ruleCode: 'UNEXPECTED_LINEBREAK',
        severity: 'warn',
        title: '문장 중간 줄바꿈',
        message: '문장이 끝나지 않은 상태에서 줄바꿈(Enter)이 들어가 있습니다. 불필요한 줄바꿈은 공백 1칸으로 정리하세요.',
        start: lbIdx,
        end: lbIdx + 1,
        snippet: '\n',
        suggestion: ' ',
        autoFixable: true,
        status: 'open',
      });
      m = midLinebreakRe.exec(text);
    }

    // 1-13. 괄호/따옴표 짝 불일치
    const unbalanced = checkUnbalancedPairs(text);
    if (unbalanced.length > 0) {
      issues.push({
        id: nextId(record.id, 'UNBALANCED_BRACKET'),
        recordId: record.id,
        source: 'local',
        category: 'format',
        ruleCode: 'UNBALANCED_BRACKET',
        severity: 'error',
        title: `괄호·따옴표 짝 불일치 (${unbalanced.join(', ')})`,
        message: `${unbalanced.join(', ')}의 열림과 닫힘 개수가 맞지 않습니다. 누락된 기호를 보완하세요.`,
        autoFixable: false,
        status: 'open',
      });
    }

    // 1-14. NEIS 기재 금지어·유의어 + 커스텀 금지어 사전
    for (const rule of mergedNeisRules) {
      const flags = rule.regex.flags.includes('g') ? rule.regex.flags : `${rule.regex.flags}g`;
      const re = new RegExp(rule.regex.source, flags);
      let match = re.exec(text);
      while (match !== null) {
        if (!match[0]) break;
        const lead = match[0].length - match[0].trimStart().length;
        const start = match.index + lead;
        const end = match.index + match[0].length;
        issues.push({
          id: nextId(record.id, `NEIS_${rule.category}`),
          recordId: record.id,
          source: 'local',
          category: 'neis',
          ruleCode: `NEIS_${rule.category}`,
          severity: rule.level,
          title: `NEIS 유의 표현 (${rule.category})`,
          message: rule.tip,
          start,
          end,
          snippet: text.slice(start, end),
          autoFixable: false,
          status: 'open',
        });
        match = re.exec(text);
      }
    }

    // 1-15. 문장별 명사형 종결어미 검사
    const sentences = splitSentencesWithOffsets(text);
    for (const sent of sentences) {
      if (sent.text.length < 6) continue;
      if (!hasNominalEnding(sent.text)) {
        const tailLen = Math.min(8, sent.text.length);
        const tailStart = sent.end - tailLen;
        issues.push({
          id: nextId(record.id, 'NON_NOMINAL_ENDING'),
          recordId: record.id,
          source: 'local',
          category: 'neis',
          ruleCode: 'NON_NOMINAL_ENDING',
          severity: 'warn',
          title: '명사형 종결어미 점검',
          message:
            "구어체·서술체 어미가 감지되었습니다. 생기부는 '~함.', '~임.', '~보임.' 등 명사형 종결어미로 통일하세요.",
          start: tailStart,
          end: sent.end,
          snippet: text.slice(tailStart, sent.end),
          autoFixable: false,
          status: 'open',
        });
      }
    }

    // 1-16. NEIS 바이트 한도 초과
    const byteLen = getNeisByteLength(text);
    if (byteLen > record.byteLimit) {
      issues.push({
        id: nextId(record.id, 'BYTE_OVERFLOW'),
        recordId: record.id,
        source: 'local',
        category: 'neis',
        ruleCode: 'BYTE_OVERFLOW',
        severity: 'error',
        title: `NEIS 바이트 초과 (${byteLen} / ${record.byteLimit}B)`,
        message: `'${record.areaLabel}' 영역 최대 허용 용량(${record.byteLimit}바이트)을 ${byteLen - record.byteLimit}바이트 초과했습니다.`,
        autoFixable: false,
        status: 'open',
      });
    }

    // 1-17. 본문 내 개인정보(실명 의심·학교명·연락처·주민번호) 혼입 검사
    const piiFindings = detectPromptPii(text);
    for (const pii of piiFindings) {
      for (const matchedToken of pii.matches) {
        const idx = text.indexOf(matchedToken);
        issues.push({
          id: nextId(record.id, 'PII_IN_BODY'),
          recordId: record.id,
          source: 'local',
          category: 'neis',
          ruleCode: 'PII_IN_BODY',
          severity: 'error',
          title: `본문 내 개인정보 의심 (${pii.category})`,
          message: `본문에 '${matchedToken}'(${pii.category}) 표현이 감지되었습니다. 학생 실명·학교명·개인정보는 생기부 본문에 기재하지 않도록 확인하세요.`,
          start: idx >= 0 ? idx : undefined,
          end: idx >= 0 ? idx + matchedToken.length : undefined,
          snippet: matchedToken,
          autoFixable: false,
          status: 'open',
        });
      }
    }

    // 1-18. 기초 오탈자·띄어쓰기 사전
    for (const typo of COMMON_TYPO_RULES) {
      const re = new RegExp(typo.regex.source, typo.regex.flags);
      let match = re.exec(text);
      while (match !== null) {
        if (!match[0]) break;
        const lead = match[0].length - match[0].trimStart().length;
        const start = match.index + lead;
        const end = match.index + match[0].length;
        issues.push({
          id: nextId(record.id, 'COMMON_TYPO'),
          recordId: record.id,
          source: 'local',
          category: 'grammar',
          ruleCode: 'COMMON_TYPO',
          severity: 'warn',
          title: typo.title,
          message: typo.message,
          start,
          end,
          snippet: text.slice(start, end),
          suggestion: typo.suggestion || undefined,
          autoFixable: false,
          status: 'open',
        });
        match = re.exec(text);
      }
    }

    // 1-19. 전년도 날짜/연도 오기재 잔존 (작년 임원 기간 등 복붙 실수)
    const yearDateRe = /(20[12]\d)\.(0[1-9]|1[0-2])\.(0[1-9]|[12]\d|3[01])/g;
    m = yearDateRe.exec(text);
    while (m !== null) {
      const year = parseInt(m[1], 10);
      if (year < currentSchoolYear) {
        issues.push({
          id: nextId(record.id, 'WRONG_SCHOOL_YEAR'),
          recordId: record.id,
          source: 'local',
          category: 'content',
          ruleCode: 'WRONG_SCHOOL_YEAR',
          severity: 'warn',
          title: `전년도 날짜 표기 의심 (${m[0]})`,
          message: `현재 학년도(${currentSchoolYear}학년도)보다 이전 연도(${year}년)가 기재되어 있습니다. 작년 문구 복사 실수가 아닌지 확인하세요.`,
          start: m.index,
          end: m.index + m[0].length,
          snippet: m[0],
          autoFixable: false,
          status: 'open',
        });
      }
      m = yearDateRe.exec(text);
    }

    // 1-20. 담당 학년과 다른 학년 표기 혼입
    if (targetGrade) {
      const gradeMentionRe = /(?<![전저고중\d])([1-6])\s*학년/g;
      m = gradeMentionRe.exec(text);
      while (m !== null) {
        const mentioned = parseInt(m[1], 10);
        if (mentioned !== targetGrade) {
          issues.push({
            id: nextId(record.id, 'WRONG_GRADE_MENTION'),
            recordId: record.id,
            source: 'local',
            category: 'content',
            ruleCode: 'WRONG_GRADE_MENTION',
            severity: 'warn',
            title: `타 학년 표기 의심 (${m[0]})`,
            message: `현재 스튜디오 설정 학년(${targetGrade}학년)과 다른 '${m[0]}' 표기가 포함되어 있습니다. 오기재가 아닌지 확인하세요.`,
            start: m.index,
            end: m.index + m[0].length,
            snippet: m[0],
            autoFixable: false,
            status: 'open',
          });
        }
        m = gradeMentionRe.exec(text);
      }
    }

    // 1-21. 교과 고유 키워드 불일치(과목 오붙여넣기 휴리스틱)
    const canonicalSubject = detectCanonicalSubject(record.areaLabel);
    if (canonicalSubject && trimmed.length >= 25) {
      const ownKeywords = SUBJECT_SIGNATURE_KEYWORDS[canonicalSubject] || [];
      const ownHits = ownKeywords.filter((k) => text.includes(k));
      if (ownHits.length === 0) {
        for (const [otherSubject, otherKeywords] of Object.entries(SUBJECT_SIGNATURE_KEYWORDS)) {
          if (otherSubject === canonicalSubject) continue;
          const otherHits = otherKeywords.filter((k) => text.includes(k));
          if (otherHits.length >= 2) {
            issues.push({
              id: nextId(record.id, 'SUBJECT_KEYWORD_MISMATCH'),
              recordId: record.id,
              source: 'local',
              category: 'content',
              ruleCode: 'SUBJECT_KEYWORD_MISMATCH',
              severity: 'error',
              title: `과목 내용 불일치 의심 (${canonicalSubject} 칸에 ${otherSubject} 내용)`,
              message: `'${record.areaLabel}' 항목에 '${otherSubject}' 관련 어휘(${otherHits.slice(0, 3).join(', ')})가 집중적으로 포함되어 있습니다. 다른 과목 문장을 잘못 붙여넣기했는지 확인하세요.`,
              autoFixable: false,
              status: 'open',
            });
            break;
          }
        }
      }
    }

    // 1-22. 셀 내부 동일 문장 중복 붙여넣기
    const seenSentenceNorm = new Map<string, { start: number; end: number }>();
    for (const sent of sentences) {
      const normSent = sent.text.replace(/\s+/g, '');
      if (normSent.length < 12) continue;
      if (seenSentenceNorm.has(normSent)) {
        issues.push({
          id: nextId(record.id, 'IN_CELL_DUPLICATE'),
          recordId: record.id,
          source: 'local',
          category: 'consistency',
          ruleCode: 'IN_CELL_DUPLICATE',
          severity: 'error',
          title: '셀 내 동일 문장 중복',
          message: '같은 항목 안에 동일한 문장이 두 번 이상 중복 입력되었습니다.',
          start: sent.start,
          end: sent.end,
          snippet: sent.text,
          suggestion: '',
          autoFixable: true,
          status: 'open',
        });
      } else {
        seenSentenceNorm.set(normSent, { start: sent.start, end: sent.end });
      }
    }
  }

  // 2) 레코드 간 교차 정합성 검사
  // 2-1. 같은 학생의 서로 다른 영역/과목에 동일 문장 오붙여넣기
  const byStudent = new Map<number, SummarySheetRecord[]>();
  for (const r of records) {
    if (!r.currentText.trim()) continue;
    const list = byStudent.get(r.studentNo) ?? [];
    list.push(r);
    byStudent.set(r.studentNo, list);
  }
  for (const [, studentRecords] of byStudent) {
    for (let i = 0; i < studentRecords.length; i++) {
      for (let j = i + 1; j < studentRecords.length; j++) {
        const a = studentRecords[i];
        const b = studentRecords[j];
        if (a.areaLabel === b.areaLabel) continue;
        if (a.currentText.trim().length < 20 || b.currentText.trim().length < 20) continue;
        const sim = computeTextSimilarity(a.currentText, b.currentText);
        if (sim >= 0.85) {
          const pct = Math.round(sim * 100);
          issues.push({
            id: nextId(b.id, 'SAME_STUDENT_CROSS_AREA_DUP'),
            recordId: b.id,
            source: 'local',
            category: 'consistency',
            ruleCode: 'SAME_STUDENT_CROSS_AREA_DUP',
            severity: 'error',
            title: `동일 학생 타 영역 복붙 의심 (${a.areaLabel}과 ${pct}% 일치)`,
            message: `${b.studentNo}번 학생의 '${a.areaLabel}' 내용과 '${b.areaLabel}' 내용이 ${pct}% 일치합니다. 다른 과목 칸에 잘못 붙여넣기했는지 확인하세요.`,
            autoFixable: false,
            status: 'open',
          });
        }
      }
    }
  }

  // 2-2. 같은 영역 내 타 학생 간 완전 복붙/고유사 중복 (85% 이상)
  const byArea = new Map<string, SummarySheetRecord[]>();
  for (const r of records) {
    if (!r.currentText.trim() || r.currentText.trim().length < 25) continue;
    const list = byArea.get(r.areaLabel) ?? [];
    list.push(r);
    byArea.set(r.areaLabel, list);
  }
  for (const [, areaRecords] of byArea) {
    if (areaRecords.length < 2) continue;
    for (let i = 0; i < areaRecords.length; i++) {
      let bestSim = 0;
      let bestPeerNo = 0;
      for (let j = 0; j < areaRecords.length; j++) {
        if (i === j) continue;
        if (areaRecords[i].studentNo === areaRecords[j].studentNo) continue;
        const sim = computeTextSimilarity(areaRecords[i].currentText, areaRecords[j].currentText);
        if (sim > bestSim) {
          bestSim = sim;
          bestPeerNo = areaRecords[j].studentNo;
        }
      }
      if (bestSim >= 0.85) {
        const pct = Math.round(bestSim * 100);
        issues.push({
          id: nextId(areaRecords[i].id, 'CROSS_STUDENT_DUPLICATE'),
          recordId: areaRecords[i].id,
          source: 'local',
          category: 'consistency',
          ruleCode: 'CROSS_STUDENT_DUPLICATE',
          severity: 'warn',
          title: `타 학생과 문장 거의 동일 (${bestPeerNo}번과 ${pct}% 일치)`,
          message: `같은 '${areaRecords[i].areaLabel}' 영역에서 ${bestPeerNo}번 학생과 내용이 ${pct}% 일치합니다. 학생 개별 특성이 드러나도록 표현을 다변화하거나 오붙여넣기 여부를 확인하세요.`,
          autoFixable: false,
          status: 'open',
        });
      }
    }
  }

  return issues;
}
