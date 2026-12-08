import type { AuditIssue, SummarySheetRecord } from '../../types/audit';
import { matchCanonicalSubjectName } from '../curriculumKeywordIndex';
import { getNeisByteLength } from '../neis';
import { detectPromptPii } from '../piiGuard';
import { COMMON_TYPO_RULES, HIGH_PRAISE_PATTERNS, SUPPORT_NEEDED_PATTERNS } from './dictionaries';
import { hasNominalEnding, splitSentencesWithOffsets } from './textHelpers';
import type { SingleRecordAuditContext } from './types';

export function collectContentAndNeisIssues(
  record: SummarySheetRecord,
  text: string,
  trimmed: string,
  ctx: SingleRecordAuditContext,
  nextId: (recordId: string, ruleCode: string) => string,
): AuditIssue[] {
  const issues: AuditIssue[] = [];

  // NEIS 기재 금지어·유의어 + 커스텀 금지어 사전
  for (const rule of ctx.mergedNeisRules) {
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

  // 문장별 명사형 종결어미 검사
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

  // NEIS 바이트 한도 초과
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

  // 본문 내 개인정보(실명 의심·학교명·연락처·주민번호) 혼입 검사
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

  // 기초 오탈자·띄어쓰기 사전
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

  // 전년도 날짜/연도 오기재 잔존
  const yearDateRe = /(20[12]\d)\.(0[1-9]|1[0-2])\.(0[1-9]|[12]\d|3[01])/g;
  let m = yearDateRe.exec(text);
  while (m !== null) {
    const year = parseInt(m[1], 10);
    if (year < ctx.currentSchoolYear) {
      issues.push({
        id: nextId(record.id, 'WRONG_SCHOOL_YEAR'),
        recordId: record.id,
        source: 'local',
        category: 'content',
        ruleCode: 'WRONG_SCHOOL_YEAR',
        severity: 'warn',
        title: `전년도 날짜 표기 의심 (${m[0]})`,
        message: `현재 학년도(${ctx.currentSchoolYear}학년도)보다 이전 연도(${year}년)가 기재되어 있습니다. 작년 문구 복사 실수가 아닌지 확인하세요.`,
        start: m.index,
        end: m.index + m[0].length,
        snippet: m[0],
        autoFixable: false,
        status: 'open',
      });
    }
    m = yearDateRe.exec(text);
  }

  // 담당 학년과 다른 학년 표기 혼입
  if (ctx.targetGrade) {
    const gradeMentionRe = /(?<![전저고중\d])([1-6])\s*학년/g;
    m = gradeMentionRe.exec(text);
    while (m !== null) {
      const mentioned = parseInt(m[1], 10);
      if (mentioned !== ctx.targetGrade) {
        issues.push({
          id: nextId(record.id, 'WRONG_GRADE_MENTION'),
          recordId: record.id,
          source: 'local',
          category: 'content',
          ruleCode: 'WRONG_GRADE_MENTION',
          severity: 'warn',
          title: `타 학년 표기 의심 (${m[0]})`,
          message: `현재 스튜디오 설정 학년(${ctx.targetGrade}학년)과 다른 '${m[0]}' 표기가 포함되어 있습니다. 오기재가 아닌지 확인하세요.`,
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

  // 2022 개정 교육과정 전 교과 키워드 불일치
  const canonicalSubject = matchCanonicalSubjectName(record.areaLabel, ctx.subjectKeywordIndex);
  if (canonicalSubject && trimmed.length >= 25) {
    const ownKeywords = ctx.subjectKeywordIndex[canonicalSubject] || [];
    const ownHits = ownKeywords.filter((k) => text.includes(k));
    if (ownHits.length === 0) {
      for (const [otherSubject, otherKeywords] of Object.entries(ctx.subjectKeywordIndex)) {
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

  // 성취도(상/하) ↔ 서술 내용 극성 모순 탐지
  if (record.achievementTier && trimmed.length >= 20) {
    const highPraiseHits = HIGH_PRAISE_PATTERNS.filter((re) => re.test(text)).length;
    const supportHits = SUPPORT_NEEDED_PATTERNS.filter((re) => re.test(text)).length;
    if (record.achievementTier === 'low' && highPraiseHits >= 2 && supportHits === 0) {
      issues.push({
        id: nextId(record.id, 'ACHIEVEMENT_TEXT_MISMATCH'),
        recordId: record.id,
        source: 'local',
        category: 'content',
        ruleCode: 'ACHIEVEMENT_TEXT_MISMATCH',
        severity: 'error',
        title: `성취도(${record.achievementLevel}) ↔ 서술 내용 모순 의심`,
        message: `성취도는 '${record.achievementLevel}'이지만 서술 내용은 최상위 성취 표현 위주로 작성되어 있습니다. 다른 수준 학생의 문장을 잘못 붙여넣기했는지 확인하세요.`,
        autoFixable: false,
        status: 'open',
      });
    } else if (record.achievementTier === 'high' && supportHits >= 2 && highPraiseHits === 0) {
      issues.push({
        id: nextId(record.id, 'ACHIEVEMENT_TEXT_MISMATCH'),
        recordId: record.id,
        source: 'local',
        category: 'content',
        ruleCode: 'ACHIEVEMENT_TEXT_MISMATCH',
        severity: 'error',
        title: `성취도(${record.achievementLevel}) ↔ 서술 내용 모순 의심`,
        message: `성취도는 '${record.achievementLevel}'이지만 서술 내용은 기초 보충·도움 필요 표현 위주입니다. 성취도와 서술 내용이 일치하는지 확인하세요.`,
        autoFixable: false,
        status: 'open',
      });
    }
  }

  // 1회성 로컬 타 학생(및 본인) 실명 혼입 대조 결과 반영
  const peerLeaks = ctx.oneShotLeaksByRecord.get(record.id) ?? [];
  for (const leak of peerLeaks) {
    if (record.currentText === record.originalText) {
      const who =
        leak.leakedStudentNo === record.studentNo
          ? `본인(${leak.leakedStudentNo}번, ${leak.maskedName})`
          : `다른 학생(${leak.leakedStudentNo}번, ${leak.maskedName})`;
      issues.push({
        id: nextId(record.id, 'PEER_NAME_IN_BODY'),
        recordId: record.id,
        source: 'local',
        category: 'neis',
        ruleCode: 'PEER_NAME_IN_BODY',
        severity: 'error',
        title: `학급 명부 실명 혼입 감지 (${leak.maskedName})`,
        message: `본문에 ${who}의 성명과 일치하는 표기가 포함되어 있습니다. 복사·붙여넣기 과정에서 학생 이름이 남았는지 즉시 확인해 삭제하세요.`,
        start: leak.start,
        end: leak.end,
        autoFixable: false,
        status: 'open',
      });
    }
  }

  // 동학년/학교 표기 통일 규칙 검사
  for (const rule of ctx.consistencyRules) {
    const preferred = rule.preferredTerm.trim();
    if (!preferred) continue;
    for (const variant of rule.variantTerms) {
      const cleanVar = variant.trim();
      if (!cleanVar || cleanVar === preferred) continue;
      let from = 0;
      while (from < text.length) {
        const idx = text.indexOf(cleanVar, from);
        if (idx === -1) break;
        issues.push({
          id: nextId(record.id, 'TERM_INCONSISTENCY'),
          recordId: record.id,
          source: 'local',
          category: 'consistency',
          ruleCode: 'TERM_INCONSISTENCY',
          severity: 'warn',
          title: `표기 통일 권장 ('${cleanVar}' → '${preferred}')`,
          message: rule.tip || `동학년 권장 표기 '${preferred}'(으)로 통일하는 것을 권장합니다.`,
          start: idx,
          end: idx + cleanVar.length,
          snippet: cleanVar,
          suggestion: preferred,
          autoFixable: false,
          status: 'open',
        });
        from = idx + cleanVar.length;
      }
    }
  }

  // 셀 내부 동일 문장 중복 붙여넣기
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

  return issues;
}
