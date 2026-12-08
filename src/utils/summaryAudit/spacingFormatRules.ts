import type { AuditIssue, SummarySheetRecord } from '../../types/audit';
import { checkUnbalancedPairs } from './textHelpers';

export function collectSpacingAndFormatIssues(
  record: SummarySheetRecord,
  text: string,
  trimmed: string,
  nextId: (recordId: string, ruleCode: string) => string,
): AuditIssue[] {
  const issues: AuditIssue[] = [];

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

  // 2칸 이상 연속 띄어쓰기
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

  // 특수 공백 (전각 공백, NBSP, 탭)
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
      message:
        '전각 공백, 줄바꿈 방지 공백(NBSP) 또는 탭 문자가 포함되어 있습니다. 일반 띄어쓰기로 바꾸세요.',
      start: m.index,
      end: m.index + m[0].length,
      snippet: m[0],
      suggestion: ' ',
      autoFixable: true,
      status: 'open',
    });
    m = specialSpaceRe.exec(text);
  }

  // 문장 맨 앞/뒤 불필요한 공백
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

  // 문장부호 앞 공백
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

  // 마침표 뒤 공백 누락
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

  // 쉼표 뒤 공백 누락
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

  // 괄호 안쪽 불필요한 공백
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

  // 보이지 않는 제어문자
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
      message:
        '복사·붙여넣기 과정에서 숨은 제어문자(ZWSP 등)가 섞였습니다. NEIS 저장 오류를 막기 위해 제거하세요.',
      start: m.index,
      end: m.index + m[0].length,
      snippet: m[0],
      suggestion: '',
      autoFixable: true,
      status: 'open',
    });
    m = invisibleRe.exec(text);
  }

  // 중복 문장부호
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

  // 끝 마침표 누락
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

  // 문장 중간 불필요한 줄바꿈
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
      message:
        '문장이 끝나지 않은 상태에서 줄바꿈(Enter)이 들어가 있습니다. 불필요한 줄바꿈은 공백 1칸으로 정리하세요.',
      start: lbIdx,
      end: lbIdx + 1,
      snippet: '\n',
      suggestion: ' ',
      autoFixable: true,
      status: 'open',
    });
    m = midLinebreakRe.exec(text);
  }

  // 괄호/따옴표 짝 불일치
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

  return issues;
}
