export interface GeminiModelOption {
  id: string;
  label: string;
  badge: string;
  description: string;
}

/** 구글 제미나이 무료 API 기본 사용 모델 */
export const PRIMARY_FREE_MODEL_ID = 'gemini-4-hydrogen';

/** Hydrogen 한도 초과(429/RESOURCE_EXHAUSTED) 시 자동 대체 모델 */
export const FALLBACK_MODEL_ID = 'gemini-3.8-flash';

export const AVAILABLE_MODELS: GeminiModelOption[] = [
  {
    id: PRIMARY_FREE_MODEL_ID,
    label: 'Gemini 4 Hydrogen (무료 API 기본 · 권장)',
    badge: '기본',
    description:
      '구글 제미나이 무료 API 기본 모델입니다. 사용량 한도 초과 시 gemini-3.8-flash로 자동 전환됩니다.',
  },
  {
    id: FALLBACK_MODEL_ID,
    label: 'Gemini 3.8 Flash (Hydrogen 한도 초과 대체)',
    badge: '대체',
    description:
      'gemini-4-hydrogen 한도 초과 시 자동 대체되는 모델이며, 직접 선택해서 사용할 수도 있습니다.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (초고속 · 대량 생성)',
    badge: '초고속',
    description: '학급 전체 30~50명 대량 생성 시 가장 빠르고 경제적으로 응답합니다.',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon (고품질 · 정교한 표현)',
    badge: '고품질',
    description: '학생별 문장 다양성과 세부 관찰 묘사가 더욱 풍부합니다.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (최상위 · 심층 문장력)',
    badge: '최상위',
    description: '복합 성취기준과 종합의견에서 가장 세련된 표현을 생성합니다.',
  },
];

export const DEFAULT_MODEL_ID = PRIMARY_FREE_MODEL_ID;

/** 대량 생성 시 JSON 파싱 안정성과 응답 속도를 위한 자동 분할 단위 */
export const AI_CHUNK_SIZE = 12;

export const WORKSPACE_STORAGE_KEY = 'vibehong_studio_workspace_v2';
export const API_KEY_STORAGE_KEY = 'vibehong_gemini_api_key';
export const THEME_STORAGE_KEY = 'color-scheme';
