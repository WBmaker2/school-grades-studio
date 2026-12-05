const SAFE_LATIN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/(\d+(?:\.\d+)?)\s*cm\b/gi, '$1센티미터'],
  [/(\d+(?:\.\d+)?)\s*mm\b/gi, '$1밀리미터'],
  [/(\d+(?:\.\d+)?)\s*km\b/gi, '$1킬로미터'],
  [/(\d+(?:\.\d+)?)\s*kg\b/gi, '$1킬로그램'],
  [/(\d+(?:\.\d+)?)\s*ml\b/gi, '$1밀리리터'],
  [/(\d+(?:\.\d+)?)\s*m\b/gi, '$1미터'],
  [/(\d+(?:\.\d+)?)\s*g\b/gi, '$1그램'],
  [/(\d+(?:\.\d+)?)\s*L\b/g, '$1리터'],
  [/\bAI\b/gi, '인공지능'],
  [/\bSW\b/gi, '소프트웨어'],
  [/\bPPT\b/gi, '발표 자료'],
  [/\bPDF\b/gi, '문서 파일'],
  [/\bQR\b/gi, '정보무늬'],
  [/\bSNS\b/gi, '누리소통망'],
  [/\bVR\b/gi, '가상현실'],
  [/\bAR\b/gi, '증강현실'],
  [/\bUCC\b/gi, '창작 영상'],
  [/\bSTEAM\b/gi, '융합 인재'],
  [/\bICT\b/gi, '정보통신기술'],
];

/**
 * 생기부 문장 안전 후처리:
 * - 흔한 단위·약어(cm, AI, SW, PPT 등)는 우리말로 안전 치환
 * - 치환되지 않은 영문자는 문장 훼손을 막기 위해 삭제하지 않고 보존(NEIS 검수에서 경고 표시)
 * - 나이스 깨짐 특수기호 및 빈 괄호, 중복 공백, 마침표 정리
 */
export function checkSpelling(text: string): string {
  let fixed = String(text ?? '').trim();
  for (const [pattern, replacement] of SAFE_LATIN_REPLACEMENTS) {
    fixed = fixed.replace(pattern, replacement);
  }
  fixed = fixed.replace(/[□△○※▶◀◆■●☆★▲▽▼◇◎∇]/g, '');
  fixed = fixed.replace(/\[\s*\]|\(\s*\)|\{\s*\}|<\s*>|‘\s*’|“\s*”|''|""/g, '');
  fixed = fixed.replace(/\s{2,}/g, ' ').trim();
  fixed = fixed.replace(/\.+$/, '.');
  if (fixed && !fixed.endsWith('.') && !fixed.endsWith('!') && !fixed.endsWith('?')) {
    fixed += '.';
  }
  return fixed;
}

export function calculateRows(text: string, charsPerLine = 50): number {
  if (!text) return 2;
  return Math.max(2, Math.ceil(text.length / charsPerLine));
}

export function normalizeCell(val: unknown): string {
  return String(val ?? '')
    .replace(/\s+/g, '')
    .trim();
}

export function parseTransferNumbers(raw: string): number[] {
  const nums = String(raw ?? '')
    .split(/[,\s/]+/)
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 99);
  return [...new Set(nums)].sort((a, b) => a - b);
}

export function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 학년도 계산 (1~2월은 전년도 학년도로 간주)
 */
export function getCurrentSchoolYear(now: Date = new Date()): number {
  return now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear();
}

export function officerPeriod(semester: string, now: Date = new Date()): string {
  const year = getCurrentSchoolYear(now);
  return semester === '1학기'
    ? `(${year}.03.01.~${year}.08.31.)`
    : `(${year}.09.01.~${year + 1}.02.28.)`;
}

export function withOfficerPrefix(
  semester: string,
  position: '회장' | '부회장',
  body: string,
  now: Date = new Date(),
): string {
  const cleaned = body
    .replace(/^(1학기|2학기)\s*학급자치회\s*(회장|부회장)\([^)]*\)\s*(으로서|로)\s*/, '')
    .trim();
  return `${semester} 학급자치회 ${position}${officerPeriod(semester, now)}으로서 ${cleaned}`;
}

export async function copyToClipboard(text: string, targetDocument: Document = document): Promise<boolean> {
  const win = targetDocument.defaultView;
  if (win?.navigator?.clipboard?.writeText) {
    try {
      await win.navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  const textarea = targetDocument.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  targetDocument.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = targetDocument.execCommand('copy');
  } catch {
    ok = false;
  }
  targetDocument.body.removeChild(textarea);
  return ok;
}
