export function checkSpelling(text: string): string {
  let fixed = String(text ?? '').trim();
  fixed = fixed.replace(/[A-Za-z]/g, '');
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

export function officerPeriod(semester: string): string {
  return semester === '1학기'
    ? '(2026.날짜.확인.~2026.날짜.확인.)'
    : '(2026.날짜.확인.~2027.날짜.확인.)';
}

export function withOfficerPrefix(semester: string, position: '회장' | '부회장', body: string): string {
  const cleaned = body
    .replace(/^(1학기|2학기)\s*학급자치회\s*(회장|부회장)\([^)]*\)\s*(으로서|로)\s*/, '')
    .trim();
  return `${semester} 학급자치회 ${position}${officerPeriod(semester)}으로서 ${cleaned}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}
