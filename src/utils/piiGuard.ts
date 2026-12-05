import type { PiiFinding } from '../types/neis';

const RRN_REGEX = /\b\d{6}-?[1-4]\d{6}\b/g;
const PHONE_REGEX = /01[016789]-?\d{3,4}-?\d{4}/g;
const EMAIL_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const SCHOOL_REGEX = /[가-힣]{2,10}(?:초등학교|초교)/g;

// 흔한 한국 성씨 + 2음절 이름 뒤에 학생/호칭/조사가 붙는 실명 의심 패턴
const COMMON_SURNAMES =
  '김|이|박|최|정|강|조|윤|장|임|한|오|서|신|권|황|안|송|류|전|홍|고|문|양|손|배|백|허|유|남|심|노|하|곽|성|차|주|우|구|민|진|지|엄|채|원|천|방|공|현|변|염';
const NAME_PATTERN = new RegExp(
  `(?:^|[\\s,"'(])((?:${COMMON_SURNAMES})[가-힣]{2})(?=\\s*(?:학생|어린이|군|양)|(?:은|는|이|가|을|를|의|와|과)\\s)`,
  'g',
);

const NON_NAME_WORDS = new Set([
  '이야기',
  '이해력',
  '이해함',
  '정리하',
  '정확하',
  '정직한',
  '강조하',
  '조절하',
  '조사하',
  '장점을',
  '한글을',
  '서로와',
  '신체적',
  '안전을',
  '문제를',
  '문장을',
  '문단을',
  '양보를',
  '배려하',
  '배움을',
  '유지하',
  '노력하',
  '성실하',
  '성취기',
  '자신의',
  '주도적',
  '우수한',
  '구체적',
  '민주적',
  '진지하',
  '지도하',
  '원리를',
  '방법을',
  '공동체',
  '현상을',
  '변화를',
]);

export function detectPromptPii(text: string): PiiFinding[] {
  const str = String(text ?? '');
  if (!str.trim()) return [];
  const findings: PiiFinding[] = [];

  const rrn = [...new Set(str.match(RRN_REGEX) || [])];
  if (rrn.length > 0) {
    findings.push({ category: '주민등록번호', severity: 'high', matches: rrn.slice(0, 3) });
  }

  const phones = [...new Set(str.match(PHONE_REGEX) || [])];
  if (phones.length > 0) {
    findings.push({ category: '전화번호', severity: 'high', matches: phones.slice(0, 3) });
  }

  const emails = [...new Set(str.match(EMAIL_REGEX) || [])];
  if (emails.length > 0) {
    findings.push({ category: '이메일', severity: 'high', matches: emails.slice(0, 3) });
  }

  const schools = [...new Set(str.match(SCHOOL_REGEX) || [])];
  if (schools.length > 0) {
    findings.push({ category: '학교명', severity: 'medium', matches: schools.slice(0, 3) });
  }

  const names = new Set<string>();
  const re = new RegExp(NAME_PATTERN.source, 'g');
  let m = re.exec(str);
  while (m !== null) {
    const candidate = m[1];
    if (candidate && !NON_NAME_WORDS.has(candidate)) {
      names.add(candidate);
    }
    m = re.exec(str);
  }
  if (names.size > 0) {
    findings.push({
      category: '학생 실명 의심',
      severity: 'medium',
      matches: [...names].slice(0, 5),
    });
  }

  return findings;
}

export function maskPromptPii(text: string): string {
  let out = String(text ?? '');
  out = out.replace(RRN_REGEX, '[주민번호 제외]');
  out = out.replace(PHONE_REGEX, '[연락처 제외]');
  out = out.replace(EMAIL_REGEX, '[이메일 제외]');
  out = out.replace(SCHOOL_REGEX, '우리 학교');
  out = out.replace(new RegExp(NAME_PATTERN.source, 'g'), (full, name: string) => {
    if (NON_NAME_WORDS.has(name)) return full;
    return full.replace(name, '학생');
  });
  return out;
}

export function hasHighSeverityPii(findings: PiiFinding[]): boolean {
  return findings.some((f) => f.severity === 'high');
}
