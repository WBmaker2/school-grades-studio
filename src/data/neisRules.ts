import type { NeisWarningRule } from '../types/neis';

export const NEIS_WARNING_RULES: NeisWarningRule[] = [
  {
    category: '대학·사교육·기관명',
    level: 'error',
    regex: /(서울대|연세대|고려대|카이스트|포스텍|대학교|영재원|어학원|교습소|사설\s*학원|방과후\s*학원|인강)/g,
    tip: '특정 대학·기관명·사교육 관련 명칭은 기재할 수 없습니다.',
  },
  {
    category: '교외 대회·수상',
    level: 'error',
    regex: /(전국\s*대회|시\s*대회|도\s*대회|외부\s*대회|교외\s*대회|올림피아드|경시대회|대상을\s*수상|금상|은상|동상|최우수상|우수상|장려상)/g,
    tip: '교외 대회 참가 및 수상 실적은 기재 금지 항목입니다.',
  },
  {
    category: '어학·공인시험',
    level: 'error',
    regex: /(토익|토플|텝스|아이엘츠|한능검|한국사능력검정|공인\s*어학|자격증|급수\s*취득)/g,
    tip: '공인어학시험 점수 및 교외 자격증 취득 사실은 기재할 수 없습니다.',
  },
  {
    category: '부모·가정배경',
    level: 'error',
    regex: /(부모님의\s*직업|아버지의\s*직업|어머니의\s*직업|경제적\s*형편|가정\s*형편|부모\s*사회적)/g,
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
    regex: /(유튜브|틱톡|인스타그램|페이스북|커뮤니케이션|피드백|팔로우업|리더십|팔로워십)/g,
    tip: '특정 상표명이나 외래어는 쉬운 우리말로 바꾸면 좋습니다.',
  },
];

export function getNeisByteLimit(domain: 'subject' | 'behavior' | 'creative' | 'tools', category?: string): number {
  if (domain === 'creative' && category === '진로활동') return 2100;
  return 1500;
}
