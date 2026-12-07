import type { PeerNameLeakFinding, SummarySheetRecord } from '../types/audit';

// 일반 한글 단어와 겹쳐 오탐할 수 있는 2~3음절 단어 제외
const COMMON_NON_PERSON_WORDS = new Set([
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
  '서로와',
  '안전을',
  '문제를',
  '문장을',
  '배려하',
  '성실하',
  '주도적',
  '우수한',
  '구체적',
  '민주적',
  '진지하',
  '공동체',
  '자신감',
  '창의적',
  '탐구심',
  '협동심',
  '책임감',
  '표현력',
  '집중력',
  '사고력',
  '관찰력',
  '김치',
  '이유',
  '박수',
  '최선',
  '정도',
  '강점',
  '조화',
  '장면',
  '한글',
  '서로',
  '신체',
  '안전',
  '문장',
  '양보',
  '배려',
  '노력',
  '성실',
  '성취',
  '자신',
  '주도',
  '우수',
  '구체',
  '민주',
  '원리',
  '방법',
  '현상',
  '변화',
]);

export function maskKoreanName(rawName: string): string {
  const clean = rawName.trim();
  if (clean.length <= 1) return '*';
  if (clean.length === 2) return `${clean[0]}*`;
  return `${clean[0]}${'*'.repeat(clean.length - 2)}${clean[clean.length - 1]}`;
}

/**
 * 1회성 로컬 타 학생(및 본인) 실명 혼입 대조 (Zero-Retention 원칙 준수):
 * - 전달받은 rawStudentNames Map을 이용해 본문에 실명이 오기재됐는지 1회만 검사
 * - 반환값에는 실명 원문 대신 마스킹 문자열('김*수')과 오프셋만 기록
 * - 함수 종료 직전 finally에서 rawStudentNames를 즉시 clear()하여 메모리 잔존 차단
 */
export function detectPeerNameLeakOneShot(
  records: SummarySheetRecord[],
  rawStudentNames: Map<number, string>,
): PeerNameLeakFinding[] {
  const findings: PeerNameLeakFinding[] = [];
  const tempList: Array<{ studentNo: number; name: string; masked: string }> = [];

  try {
    for (const [studentNo, rawName] of rawStudentNames.entries()) {
      const clean = rawName.replace(/\s+/g, '').trim();
      // 2~4음절 순수 한글 이름만 대상
      if (!/^[가-힣]{2,4}$/.test(clean)) continue;
      if (COMMON_NON_PERSON_WORDS.has(clean)) continue;
      tempList.push({
        studentNo,
        name: clean,
        masked: maskKoreanName(clean),
      });
    }

    if (tempList.length === 0) return findings;

    for (const rec of records) {
      const text = rec.originalText;
      if (!text || text.length < 4) continue;

      for (const entry of tempList) {
        let searchFrom = 0;
        while (searchFrom < text.length) {
          const idx = text.indexOf(entry.name, searchFrom);
          if (idx === -1) break;
          // 2음절 이름은 앞뒤가 한글 어절의 일부가 아닌 독립 경계일 때만 매칭해 오탐 방지
          const prevChar = idx > 0 ? text[idx - 1] : '';
          const nextChar = idx + entry.name.length < text.length ? text[idx + entry.name.length] : '';
          const prevIsHangul = /[가-힣]/.test(prevChar);
          const nextIsAllowed =
            !nextChar ||
            !/[가-힣]/.test(nextChar) ||
            /^(?:은|는|이|가|을|를|의|와|과|랑|에게|한테|학생|어린이|군|양)/.test(
              text.slice(idx + entry.name.length),
            );

          if (!prevIsHangul && nextIsAllowed) {
            findings.push({
              recordId: rec.id,
              leakedStudentNo: entry.studentNo,
              maskedName: entry.masked,
              start: idx,
              end: idx + entry.name.length,
            });
            break;
          }
          searchFrom = idx + entry.name.length;
        }
      }
    }

    return findings;
  } finally {
    // 1회 대조 직후 성명 원문 메모리 즉시 파기
    rawStudentNames.clear();
    for (let i = 0; i < tempList.length; i++) {
      tempList[i].name = '';
    }
    tempList.length = 0;
  }
}
