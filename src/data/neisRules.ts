import type { CustomNeisRule, NeisWarningRule } from '../types/neis';

export const NEIS_WARNING_RULES: NeisWarningRule[] = [
  {
    category: '대학·사교육·기관명',
    level: 'error',
    regex:
      /(서울대|연세대|고려대|카이스트|포스텍|대학교|영재원|어학원|교습소|사설\s*학원|방과후\s*학원|인강|어학연수|해외\s*봉사)/g,
    tip: '특정 대학·기관명·사교육·어학연수 관련 명칭은 기재할 수 없습니다.',
  },
  {
    category: '교외 대회·수상',
    level: 'error',
    regex:
      /(전국\s*대회|시\s*대회|도\s*대회|외부\s*대회|교외\s*대회|올림피아드|경시대회|대상을\s*수상|금상|은상|동상|최우수상|우수상|장려상|교내\s*수상)/g,
    tip: '교외 대회 참가 및 수상 실적은 기재 금지 항목입니다.',
  },
  {
    category: '어학·공인시험·출판',
    level: 'error',
    regex:
      /(토익|토플|텝스|아이엘츠|한능검|한국사능력검정|공인\s*어학|인증\s*시험|자격증|급수\s*취득|모의고사|논문\s*게재|특허\s*출원|도서\s*출간)/g,
    tip: '공인어학시험·자격증·모의고사·논문·특허·도서 출간 사실은 기재할 수 없습니다.',
  },
  {
    category: '점수·석차 표현',
    level: 'error',
    regex: /(\d{1,3}\s*점(을|으로|대|\s*획득|\s*맞음)?|성적\s*석차|반\s*\d+등|전교\s*\d+등)/g,
    tip: '교과 학습 발달 상황에는 점수·등수·석차 대신 성취 수준과 성장 과정을 서술하세요.',
  },
  {
    category: '부모·가정배경',
    level: 'error',
    regex:
      /(부모님의\s*직업|아버지의\s*직업|어머니의\s*직업|경제적\s*형편|가정\s*형편|부모\s*사회적)/g,
    tip: '부모의 사회·경제적 지위를 암시하는 표현은 기재할 수 없습니다.',
  },
  {
    category: '영문자 포함',
    level: 'warn',
    regex: /[A-Za-z]{2,}/g,
    tip: '알파벳 대신 우리말 표현으로 순화하는 것이 안전합니다.',
  },
  {
    category: '금지 특수기호',
    level: 'warn',
    regex: /[□△○※▶◀◆■●☆★▲▽▼◇◎∇]/g,
    tip: '나이스 입력 시 깨질 수 있는 특수기호를 제거하세요.',
  },
  {
    category: '불필요한 주어',
    level: 'warn',
    regex: /(?:^|\s)(학생은|학생이|○○|OO)/g,
    tip: '생기부는 주어("학생은" 등) 없이 행동 중심으로 바로 서술합니다.',
  },
  {
    category: '외래어·상표명',
    level: 'warn',
    regex:
      /(유튜브|틱톡|인스타그램|페이스북|카카오톡|챗GPT|패들렛|캔바|커뮤니케이션|피드백|팔로우업|리더십|팔로워십)/g,
    tip: '특정 상표명이나 외래어는 쉬운 우리말로 바꾸면 좋습니다.',
  },
];

function escapeRegexLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildCustomNeisRules(customs: CustomNeisRule[]): NeisWarningRule[] {
  const out: NeisWarningRule[] = [];
  for (const item of customs) {
    const tokens = item.keyword
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 1);
    if (tokens.length === 0) continue;
    const pattern = tokens.map(escapeRegexLiteral).join('|');
    out.push({
      category: '커스텀 금지어',
      level: item.level,
      regex: new RegExp(`(${pattern})`, 'gi'),
      tip: item.tip.trim() || '교사가 등록한 사용자 정의 기재 유의어입니다.',
    });
  }
  return out;
}

export function getNeisByteLimit(
  domain: 'subject' | 'behavior' | 'creative' | 'tools',
  category?: string,
): number {
  if (domain === 'creative' && category === '진로활동') return 2100;
  return 1500;
}
