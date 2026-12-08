export interface LocalTypoRule {
  regex: RegExp;
  title: string;
  message: string;
  suggestion: string;
  autoFixable: boolean;
}

export const COMMON_TYPO_RULES: LocalTypoRule[] = [
  {
    regex: /역활/g,
    title: '맞춤법 오류 (역활 → 역할)',
    message: "'역활'은 잘못된 표기입니다. '역할'로 수정하세요.",
    suggestion: '역할',
    autoFixable: true,
  },
  {
    regex: /되서/g,
    title: '맞춤법 오류 (되서 → 돼서)',
    message: "'되어서'의 준말은 '돼서'입니다.",
    suggestion: '돼서',
    autoFixable: true,
  },
  {
    regex: /몇일/g,
    title: '맞춤법 오류 (몇일 → 며칠)',
    message: "'몇일'은 '며칠'로 표기해야 합니다.",
    suggestion: '며칠',
    autoFixable: true,
  },
  {
    regex: /금새/g,
    title: '맞춤법 오류 (금새 → 금세)',
    message: "'금시에'의 준말은 '금세'입니다.",
    suggestion: '금세',
    autoFixable: true,
  },
  {
    regex: /어떻해/g,
    title: '맞춤법 오류 (어떻해 → 어떻게)',
    message: "'어떻해'는 잘못된 표기입니다. 문맥에 맞게 '어떻게' 또는 '어떡해'로 수정하세요.",
    suggestion: '어떻게',
    autoFixable: false,
  },
  {
    regex: /오랫만/g,
    title: '맞춤법 오류 (오랫만 → 오랜만)',
    message: "'오랫만'은 '오랜만'이 바른 표기입니다.",
    suggestion: '오랜만',
    autoFixable: true,
  },
  {
    regex: /설레임/g,
    title: '맞춤법 오류 (설레임 → 설렘)',
    message: "'설레다'의 명사형은 '설렘'입니다.",
    suggestion: '설렘',
    autoFixable: true,
  },
  {
    regex: /웬지/g,
    title: '맞춤법 오류 (웬지 → 왠지)',
    message: "'왜인지'의 준말은 '왠지'입니다.",
    suggestion: '왠지',
    autoFixable: true,
  },
  {
    regex: /할수있/g,
    title: '띄어쓰기 오류 (할수있 → 할 수 있)',
    message: "의존명사 '수'는 앞뒤로 띄어 써야 합니다('할 수 있').",
    suggestion: '할 수 있',
    autoFixable: true,
  },
  {
    regex: /할수\s*없/g,
    title: '띄어쓰기 오류 (할수 없 → 할 수 없)',
    message: "의존명사 '수'는 앞말과 띄어 써야 합니다('할 수 없').",
    suggestion: '할 수 없',
    autoFixable: true,
  },
  {
    regex: /(?:함함|임임|음음)(?=[.!?\s]|$)/g,
    title: '어미 중복 오타',
    message: '종결어미 글자가 중복 입력되었습니다.',
    suggestion: '함',
    autoFixable: false,
  },
  {
    regex: /(?:\s|^)(을\s+를|를\s+을|은\s+는|는\s+은|이\s+가|가\s+이)(?=\s)/g,
    title: '조사 중복 오타',
    message: '조사가 연속으로 중복 입력되었습니다.',
    suggestion: '',
    autoFixable: false,
  },
];

export const HIGH_PRAISE_PATTERNS = [
  /매우\s*우수/,
  /탁월/,
  /완벽/,
  /뛰어난\s*(이해|실력|능력|표현)/,
  /스스로\s*척척/,
  /깊이\s*있게\s*이해/,
  /매우\s*정확하게/,
];

export const SUPPORT_NEEDED_PATTERNS = [
  /도움을\s*받아/,
  /지도가\s*필요/,
  /보충이\s*필요/,
  /연습이\s*필요/,
  /어려움을\s*겪/,
  /다소\s*(부족|미흡|서툴)/,
  /노력이\s*필요/,
];

export const TRAIT_CONTRADICTION_PAIRS: Array<{
  label: string;
  lowPattern: RegExp;
  highPattern: RegExp;
}> = [
  {
    label: '발표 태도',
    lowPattern: /(발표[에를]?\s*(소극적|주저|어려워|부끄러워)|발표\s*자신감이\s*부족)/,
    highPattern: /(적극적으로\s*발표|발표를\s*주도|자신감\s*있게\s*발표)/,
  },
  {
    label: '모둠 협력',
    lowPattern: /(모둠\s*활동[에을]?\s*(소극적|어려움)|협동[이에]?\s*(어려움|미흡))/,
    highPattern: /(모둠\s*활동을\s*주도|적극적으로\s*협력|협동심이\s*매우\s*우수)/,
  },
  {
    label: '수업 집중도',
    lowPattern: /(주의가\s*산만|집중[이을]?\s*(어려워|유지하기\s*어렵)|산만한\s*모습)/,
    highPattern: /(항상\s*높은\s*집중력|매우\s*집중하여\s*수업|흔들림\s*없이\s*집중)/,
  },
];

export const COMMON_COMPOUND_BASES = [
  '현장체험학습',
  '학급자치회',
  '독서토론회',
  '진로체험활동',
  '봉사활동',
  '동아리활동',
  '자율활동',
  '안전교육',
  '학교폭력예방',
  '환경보호활동',
];
