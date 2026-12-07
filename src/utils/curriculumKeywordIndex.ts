import type { GradeCurriculumMap } from '../types/domain';
import { normalizeCell } from './text';

// 교과 전반에 흔히 쓰여 과목 변별력이 없는 일반 교육과정 어휘 제외
const STOP_WORDS = new Set([
  '이해',
  '표현',
  '활동',
  '탐구',
  '설명',
  '발표',
  '정리',
  '비교',
  '관찰',
  '생각',
  '자신',
  '친구',
  '우리',
  '생활',
  '문제',
  '해결',
  '방법',
  '과정',
  '태도',
  '능력',
  '기초',
  '기본',
  '다양',
  '중심',
  '내용',
  '특징',
  '관계',
  '의미',
  '활용',
  '실천',
  '경험',
  '참여',
  '협력',
  '존중',
  '배려',
  '이야기',
  '알고',
  '한다',
  '있다',
  '통해',
  '바탕',
  '위해',
  '대해',
  '여러',
  '가지',
  '스스로',
  '적극',
  '성실',
  '모둠',
  '주변',
  '사회',
  '자연',
  '문화',
  '변화',
  '원리',
  '규칙',
  '자료',
  '정보',
  '목적',
  '상황',
  '결과',
  '판단',
  '평가',
  '계획',
  '제작',
  '구분',
  '분류',
  '찾고',
  '나누',
  '만들',
  '그리',
  '읽고',
  '쓰고',
  '듣고',
  '말하',
]);

// 수작업 정선 핵심 시그니처 키워드 (전 학년 공통)
export const BASE_SUBJECT_KEYWORDS: Record<string, string[]> = {
  국어: ['낱말', '문단', '독서', '감상문', '토론', '주장과 근거', '속담', '관용 표현', '맞춤법', '시 낭송', '읽기'],
  도덕: ['예절', '효도', '정직', '공정', '인권', '양심', '생명 존중', '도덕적 판단', '평화 통일', '봉사 정신'],
  사회: ['지도', '축척', '고장', '민주주의', '헌법', '삼권 분립', '경제 활동', '역사', '문화유산', '국회', '선거'],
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
    '사칙연산',
    '어림',
    '직육면체',
    '대칭',
  ],
  과학: [
    '실험',
    '현미경',
    '용액',
    '산과 염기',
    '전기 회로',
    '자석',
    '태양계',
    '생태계',
    '화산',
    '지층',
    '광합성',
    '열의 이동',
    '기체',
    '연소',
  ],
  실과: ['바느질', '요리', '조리', '식물 가꾸기', '반려동물', '소프트웨어', '프로그래밍', '로봇', '진로 탐색', '수송 수단', '생활 자원'],
  체육: ['줄넘기', '달리기', '피구', '티볼', '배드민턴', '뜀틀', '매트 운동', '드리블', '패스', '심폐지구력', '유연성', '체조'],
  음악: ['리코더', '단소', '가창', '합창', '장단', '가락', '박자', '제재곡', '계이름', '화음', '악기', '음정', '연주', '국악'],
  미술: ['수채화', '채색', '명암', '농담', '조소', '판화', '데생', '소묘', '조형', '구도', '붓', '물감', '스케치', '작품 감상'],
  영어: ['알파벳', '파닉스', '영어 대화', '영단어', '영어 문장', '원어민', '영어 노래', '영어 챈트', '어구', '영어 표현'],
  바른생활: ['기본 생활 습관', '인사 예절', '질서 지키기', '가족 사랑', '약속 지키기', '안전 규칙', '정리 정돈'],
  슬기로운생활: ['계절 변화', '동식물 관찰', '우리 동네', '가족의 모습', '교통수단', '전통 놀이', '탐구 활동'],
  즐거운생활: ['노래 부르기', '신체 표현', '리듬 악기', '꾸미기', '만들기', '놀이 활동', '그림 그리기'],
};

const indexCache = new WeakMap<GradeCurriculumMap, Record<string, string[]>>();

function extractTokensFromStandard(text: string): string[] {
  const cleaned = text.replace(/\[[^\]]+\]/g, ' ');
  const matches = cleaned.match(/[가-힣]{2,6}/g) ?? [];
  return matches
    .map((w) =>
      w.replace(/(에서|으로|에게|부터|까지|처럼|보다|은|는|이|가|을|를|의|와|과|도|만|로|에)$/, ''),
    )
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * 2022 개정 교육과정 성취기준 맵에서 과목별 배타적(DF=1) 키워드 인덱스를 동적 구축
 */
export function buildSubjectKeywordIndex(
  curriculum?: GradeCurriculumMap,
): Record<string, string[]> {
  if (!curriculum) return BASE_SUBJECT_KEYWORDS;
  const cached = indexCache.get(curriculum);
  if (cached) return cached;

  const subjectTokenSets = new Map<string, Set<string>>();
  const docFreq = new Map<string, number>();

  for (const [rawSubject, standards] of Object.entries(curriculum)) {
    const subj = normalizeCell(rawSubject);
    if (!subj || !Array.isArray(standards)) continue;
    const tokenSet = subjectTokenSets.get(subj) ?? new Set<string>();
    for (const std of standards) {
      for (const tok of extractTokensFromStandard(std.text || '')) {
        tokenSet.add(tok);
      }
    }
    subjectTokenSets.set(subj, tokenSet);
  }

  for (const tokens of subjectTokenSets.values()) {
    for (const tok of tokens) {
      docFreq.set(tok, (docFreq.get(tok) ?? 0) + 1);
    }
  }

  const merged: Record<string, string[]> = {};
  for (const [subj, baseList] of Object.entries(BASE_SUBJECT_KEYWORDS)) {
    merged[subj] = [...baseList];
  }

  for (const [subj, tokens] of subjectTokenSets.entries()) {
    const exclusive = [...tokens].filter((t) => (docFreq.get(t) ?? 0) === 1 && t.length >= 2);
    const existing = new Set(merged[subj] ?? []);
    for (const tok of exclusive.slice(0, 60)) {
      existing.add(tok);
    }
    merged[subj] = [...existing];
  }

  indexCache.set(curriculum, merged);
  return merged;
}

export function matchCanonicalSubjectName(
  areaLabel: string,
  index: Record<string, string[]>,
): string | null {
  const norm = normalizeCell(areaLabel);
  // 긴 과목명 우선 (예: '바른생활' > '생활')
  const keys = Object.keys(index).sort((a, b) => b.length - a.length);
  for (const subj of keys) {
    if (norm.includes(subj)) return subj;
  }
  return null;
}
