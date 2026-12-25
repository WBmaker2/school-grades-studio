import type { CoachIssue, CustomNeisRule, QualityCoachReport } from '../types/neis';
import { checkNeisWarnings } from './neis';

const CLICHE_PATTERNS: RegExp[] = [
  /열심히\s*(함|함여|참여함|노력함|활동함)/g,
  /매우\s*(잘함|우수함|훌륭함|뛰어남|성실함)/g,
  /항상\s*(성실함|바름|적극적임|모범적임)/g,
  /성실하게\s*(임함|참여함|활동함)/g,
  /적극적으로\s*(참여함|활동함|임함)/g,
  /탁월한\s*능력/g,
  /모범이\s*됨/g,
];

const CONCRETE_ACTION_REGEX =
  /(발표|탐구|설명|정리|비교|실험|토의|토론|협력|관찰|해결|표현|실천|적용|분석|제작|조사|설계|측정|경청|배려|조정|제시|기록|나눔|도움|이끌|구체물|그림|도표|그래프|근거|원리|과정)/g;

/**
 * API 호출 없이 브라우저에서 즉시 동작하는 초등 생기부 품질 휴리스틱 분석기 (0~100점)
 * - NEIS 기재 금지어·유의 표현을 함께 반영해 경고 배지와 점수 간 모순을 방지합니다.
 */
export function analyzeSentenceQuality(
  rawText: string | null | undefined,
  customRules: CustomNeisRule[] = [],
): QualityCoachReport {
  const text = String(rawText ?? '').trim();
  if (!text) {
    return { score: 0, grade: '보완 추천', issues: [], strengths: [] };
  }

  let score = 92;
  const issues: CoachIssue[] = [];
  const strengths: string[] = [];

  // 0. NEIS 기재 금지어·유의 표현 반영
  const neisWarnings = checkNeisWarnings(text, customRules);
  const errorWarns = neisWarnings.filter((w) => w.level === 'error');
  const cautionWarns = neisWarnings.filter((w) => w.level !== 'error');
  if (neisWarnings.length > 0) {
    const errorHits = errorWarns.reduce((sum, w) => sum + w.matched.length, 0);
    const cautionHits = cautionWarns.reduce((sum, w) => sum + w.matched.length, 0);
    const errorPenalty = errorHits > 0 ? Math.min(36, 20 + (errorHits - 1) * 6) : 0;
    const cautionPenalty = cautionHits > 0 ? Math.min(24, 10 + (cautionHits - 1) * 4) : 0;
    score -= errorPenalty + cautionPenalty;

    const allMatched = [...new Set(neisWarnings.flatMap((w) => w.matched))].slice(0, 4);
    const categories = [...new Set(neisWarnings.map((w) => w.category))].slice(0, 2);
    issues.push({
      id: 'neis-warning',
      category: 'NEIS 기재 유의',
      severity: 'suggest',
      message: `${categories.join(', ')} 표현이 감지되었습니다. NEIS 안전 문체로 순화하세요.`,
      matched: allMatched,
    });
  }

  // 1. 추상적 상투어 과다 탐지
  const clicheHits = new Set<string>();
  for (const re of CLICHE_PATTERNS) {
    const matches = text.match(re);
    if (matches) {
      matches.forEach((m) => clicheHits.add(m.trim()));
    }
  }
  if (clicheHits.size >= 2) {
    score -= 18;
    issues.push({
      id: 'cliche-high',
      category: '상투어 과다',
      severity: 'suggest',
      message: '추상적인 칭찬 표현이 반복됩니다. 구체적인 수업 장면이나 행동 근거로 바꿔보세요.',
      matched: [...clicheHits].slice(0, 3),
    });
  } else if (clicheHits.size === 1 && text.length < 95) {
    score -= 10;
    issues.push({
      id: 'cliche-short',
      category: '상투어 과다',
      severity: 'info',
      message: '일반적인 칭찬 문구에 구체적 활동 사례를 한 가지 덧붙이면 설득력이 높아집니다.',
      matched: [...clicheHits],
    });
  }

  // 2. 구체적 행동·과정 근거 확인
  const concreteMatches = [...new Set(text.match(CONCRETE_ACTION_REGEX) || [])];
  if (concreteMatches.length >= 3) {
    score = Math.min(100, score + 6);
    strengths.push(`구체적 행동·과정 표현 풍부 (${concreteMatches.slice(0, 3).join(', ')})`);
  } else if (concreteMatches.length === 0) {
    score -= 22;
    issues.push({
      id: 'concrete-missing',
      category: '구체적 근거 부족',
      severity: 'suggest',
      message: '탐구·설명·토의·협력 등 관찰 가능한 행동 동사가 부족합니다. 구체적 사례를 보강하세요.',
    });
  } else if (concreteMatches.length === 1 && text.length >= 60) {
    score -= 8;
    issues.push({
      id: 'concrete-light',
      category: '구체적 근거 부족',
      severity: 'info',
      message: '활동 결과뿐 아니라 문제 해결 과정이나 태도 변화를 한 가지 더 드러내면 좋습니다.',
    });
  }

  // 3. 문장 호흡 및 분량 균형
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (text.length < 45) {
    score -= 14;
    issues.push({
      id: 'length-too-short',
      category: '문장 호흡 점검',
      severity: 'suggest',
      message: `분량이 다소 짧습니다(${text.length}자). 학생의 참여 과정과 성장을 보충해보세요.`,
    });
  } else if (sentences.some((s) => s.length > 135)) {
    score -= 10;
    issues.push({
      id: 'sentence-runon',
      category: '문장 호흡 점검',
      severity: 'info',
      message: '135자를 넘는 긴 문장이 있습니다. 두 문장으로 나누면 가독성이 좋아집니다.',
    });
  } else if (text.length >= 80) {
    strengths.push('가독성 좋은 문장 길이와 호흡');
  }

  // 4. 표현 다양성(접속 어미/종결 어미 반복)
  const hamyeoCount = (text.match(/하며|하고|하여/g) || []).length;
  const hamEndCount = sentences.filter((s) => /함[.!?]?$/.test(s)).length;
  if (hamyeoCount >= 4) {
    score -= 8;
    issues.push({
      id: 'connector-repeat',
      category: '표현 다양성',
      severity: 'info',
      message: `'~하며 / ~하고' 연결이 ${hamyeoCount}회 반복됩니다. 문장을 끊거나 어휘를 다양화해보세요.`,
    });
  } else if (sentences.length >= 3 && hamEndCount === sentences.length) {
    score -= 6;
    issues.push({
      id: 'ending-monotone',
      category: '표현 다양성',
      severity: 'info',
      message: "모든 문장이 '~함.'으로만 끝납니다. '~보임.', '~드러냄.', '~돋보임.' 등을 섞어보세요.",
    });
  } else if (sentences.length >= 2) {
    strengths.push('자연스러운 어미 변화');
  }

  let cappedScore = score;
  if (errorWarns.length > 0) {
    cappedScore = Math.min(cappedScore, 68);
  } else if (cautionWarns.length > 0) {
    cappedScore = Math.min(cappedScore, 79);
  }

  const finalScore = Math.max(20, Math.min(100, Math.round(cappedScore)));
  const grade: QualityCoachReport['grade'] =
    finalScore >= 85 ? '우수' : finalScore >= 70 ? '양호' : '보완 추천';

  return { score: finalScore, grade, issues, strengths };
}
