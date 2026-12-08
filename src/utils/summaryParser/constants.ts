import type { AchievementTier, AuditDomainSection } from '../../types/audit';
import { normalizeCell } from '../text';

export type RawTableMatrix = string[][];

export const PII_COLUMN_KEYWORDS = new Map<string, string>([
  ['성명', '성명 열'],
  ['이름', '성명 열'],
  ['학생명', '성명 열'],
  ['학생이름', '성명 열'],
  ['주민번호', '주민등록번호 열'],
  ['주민등록번호', '주민등록번호 열'],
  ['생년월일', '생년월일 열'],
  ['주소', '주소 열'],
  ['연락처', '연락처 열'],
  ['전화번호', '연락처 열'],
  ['휴대폰', '연락처 열'],
  ['이메일', '이메일 열'],
  ['학부모', '보호자 정보 열'],
  ['보호자', '보호자 정보 열'],
  ['보호자성명', '보호자 정보 열'],
  ['보호자연락처', '보호자 정보 열'],
]);

export const STUDENT_NO_HEADERS = new Set(['번호', '번', '출석번호', '학번', 'no', 'no.', '순번']);
export const STATUS_HEADERS = new Set(['학적', '학적상태', '학적변동', '재학상태', '구분', '비고']);
export const AREA_COL_HEADERS = new Set([
  '교과',
  '과목',
  '영역',
  '항목',
  '교과목',
  '활동영역',
  '영역명',
  '구분',
]);
export const CONTENT_COL_HEADERS = new Set([
  '내용',
  '세부능력및특기사항',
  '특기사항',
  '교과학습발달상황',
  '발달상황',
  '서술내용',
  '입력내용',
  '종합의견',
  '행동특성및종합의견',
  '활동내용',
]);

export const NON_NARRATIVE_KEYWORDS = [
  '학년',
  '반',
  '성별',
  '출결',
  '수업일수',
  '결석',
  '지각',
  '조퇴',
  '결과',
  '성취도',
  '성취수준',
  '평가결과',
  '단계',
  '등급',
  '시수',
  '이수시간',
  '시간',
  '봉사시간',
  '희망분야',
  '진로희망',
  '특기',
  '흥미',
  '학적',
  '학적상태',
  '학적변동',
  '비고',
  '번호',
];

export const SUBJECT_KEYWORDS = [
  '국어',
  '도덕',
  '사회',
  '수학',
  '과학',
  '실과',
  '체육',
  '음악',
  '미술',
  '영어',
  '바른생활',
  '슬기로운생활',
  '즐거운생활',
  '안전한생활',
  '통합',
  '학교자율시간',
  '교과학습발달상황',
  '세부능력및특기사항',
  '교과발달상황',
  '교과종합의견',
];

export const CREATIVE_KEYWORDS = [
  '자율활동',
  '자율자치활동',
  '자율·자치활동',
  '자율',
  '동아리활동',
  '동아리',
  '봉사활동',
  '봉사',
  '진로활동',
  '진로',
  '창의적체험활동',
  '창체',
];

export const BEHAVIOR_KEYWORDS = [
  '행동특성및종합의견',
  '행동특성',
  '종합의견',
  '행발',
  '1학기종합의견',
  '2학기종합의견',
];

export const TRANSFER_REGEX = /(전출|면제|유예|자퇴|전학|결번)/;
export const ACHIEVEMENT_COL_KEYWORDS = ['성취도', '성취수준', '평가결과', '단계', '등급'];
export const SCHOOL_NAME_REGEX = /[가-힣]{2,12}(?:초등학교|초교)/g;

export function parseAchievementTier(raw: string): {
  level: string;
  tier: AchievementTier;
} | null {
  const clean = String(raw ?? '').trim();
  const norm = normalizeCell(clean).toUpperCase();
  if (!norm) return null;
  if (norm === '매우잘함' || norm === '상' || norm === 'A' || norm === '수') {
    return { level: clean, tier: 'high' };
  }
  if (
    norm === '잘함' ||
    norm === '보통' ||
    norm === '중' ||
    norm === 'B' ||
    norm === 'C' ||
    norm === '우' ||
    norm === '미'
  ) {
    return { level: clean, tier: 'mid' };
  }
  if (
    norm === '노력요함' ||
    norm === '하' ||
    norm === 'D' ||
    norm === 'E' ||
    norm === '양' ||
    norm === '가'
  ) {
    return { level: clean, tier: 'low' };
  }
  return null;
}

export function isAchievementHeader(header: string): boolean {
  const parts = header
    .split(/[-–/|>]/)
    .map((p) => normalizeCell(p))
    .filter(Boolean);
  const leaf = parts[parts.length - 1] || normalizeCell(header);
  return ACHIEVEMENT_COL_KEYWORDS.some((k) => leaf === k || leaf.endsWith(k));
}

export function extractSubjectPrefix(header: string): string {
  const first = header.split(/[-–/|>\s]/)[0] || header;
  return normalizeCell(first);
}

export function classifyAreaMeta(areaLabel: string): {
  section: AuditDomainSection;
  byteLimit: number;
} {
  const norm = normalizeCell(areaLabel);
  if (norm.includes('진로')) {
    return { section: 'creative', byteLimit: 2100 };
  }
  if (BEHAVIOR_KEYWORDS.some((k) => norm.includes(k))) {
    return { section: 'behavior', byteLimit: 1500 };
  }
  if (CREATIVE_KEYWORDS.some((k) => norm.includes(k))) {
    return { section: 'creative', byteLimit: 1500 };
  }
  if (SUBJECT_KEYWORDS.some((k) => norm.includes(k))) {
    return { section: 'subject', byteLimit: 1500 };
  }
  return { section: 'unknown', byteLimit: 1500 };
}

export function isPiiHeader(cell: string): string | null {
  const norm = normalizeCell(cell).toLowerCase();
  if (!norm) return null;
  for (const [key, label] of PII_COLUMN_KEYWORDS.entries()) {
    if (norm === key || norm.endsWith(key) || (key.length >= 3 && norm.includes(key))) {
      return label;
    }
  }
  return null;
}

export function isNonNarrativeHeader(header: string): boolean {
  const norm = normalizeCell(header);
  if (!norm) return true;
  if (
    norm.includes('특기사항') ||
    norm.includes('발달상황') ||
    norm.includes('종합의견') ||
    norm.includes('행동특성') ||
    norm.includes('세부능력')
  ) {
    return false;
  }
  const parts = header
    .split(/[-–/|>]/)
    .map((p) => normalizeCell(p))
    .filter(Boolean);
  const leaf = parts[parts.length - 1] || norm;
  if (NON_NARRATIVE_KEYWORDS.some((k) => leaf === k || leaf.endsWith(k))) {
    if (norm.includes('학교자율시간')) return false;
    return true;
  }
  return false;
}

export function parseStudentNo(raw: string): number | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  const mExplicit = trimmed.match(/(\d{1,2})\s*번$/);
  if (mExplicit) {
    const n = parseInt(mExplicit[1], 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  if (/^\d{1,2}$/.test(trimmed)) {
    const n = parseInt(trimmed, 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  if (/^[1-6]\d{4}$/.test(trimmed)) {
    const n = parseInt(trimmed.slice(-2), 10);
    return n >= 1 && n <= 60 ? n : null;
  }
  return null;
}
