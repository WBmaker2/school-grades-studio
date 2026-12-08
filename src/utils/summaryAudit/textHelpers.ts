export function makeIssueId(recordId: string, ruleCode: string, seq: number): string {
  return `${recordId}__${ruleCode}__${seq}`;
}

export function splitSentencesWithOffsets(
  text: string,
): Array<{ text: string; start: number; end: number }> {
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

export function hasNominalEnding(sentence: string): boolean {
  const cleanedEnd = sentence.replace(/[.!?'"”’)\]]+$/g, '').trim();
  if (!cleanedEnd) return true;
  const lastChar = cleanedEnd.slice(-1);
  const code = lastChar.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return true;
  const jong = (code - 0xac00) % 28;
  // 종성 16 = ㅁ 받침 (~함, ~임, ~음, ~보임, ~드러냄, ~돋보임, ~우수함 등)
  return jong === 16;
}

export function checkUnbalancedPairs(text: string): string[] {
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
