const CHOSEONG_LIST = [
  'ㄱ',
  'ㄲ',
  'ㄴ',
  'ㄷ',
  'ㄸ',
  'ㄹ',
  'ㅁ',
  'ㅂ',
  'ㅃ',
  'ㅅ',
  'ㅆ',
  'ㅇ',
  'ㅈ',
  'ㅉ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ',
];

const CHOSEONG_SET = new Set(CHOSEONG_LIST);

export function extractChoseong(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = Math.floor((code - 0xac00) / 588);
      out += CHOSEONG_LIST[idx] ?? text[i];
    } else {
      out += text[i];
    }
  }
  return out;
}

export function isChoseongOnlyQuery(query: string): boolean {
  const cleaned = query.replace(/\s+/g, '');
  if (!cleaned) return false;
  for (const ch of cleaned) {
    if (!CHOSEONG_SET.has(ch)) return false;
  }
  return true;
}

/**
 * 일반 부분 일치(대소문자 무시) + 한글 초성 검색(예: 'ㅂㅅ' -> '분수') 통합 매칭
 */
export function matchKoreanQuery(target: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const t = target.toLowerCase();
  if (t.includes(q)) return true;

  const compactTarget = target.replace(/\s+/g, '');
  const compactQuery = rawQuery.replace(/\s+/g, '');
  if (!compactQuery) return true;

  if (isChoseongOnlyQuery(compactQuery)) {
    return extractChoseong(compactTarget).includes(compactQuery);
  }
  return false;
}
