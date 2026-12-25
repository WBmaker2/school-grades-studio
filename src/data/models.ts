export interface GeminiModelOption {
  id: string;
  label: string;
  badge: string;
  description: string;
}

/** 구글 제미나이 무료 API 기본 권장 모델 (무료 한도: RPM 15 · TPM 250K · RPD 500) */
export const FIXED_MODEL_ID = 'gemini-3.5-flash-lite';
export const FALLBACK_MODEL_ID = 'gemini-3.8-flash';

export const AVAILABLE_MODELS: GeminiModelOption[] = [
  {
    id: FIXED_MODEL_ID,
    label: 'Gemini 3.5 Flash-Lite (고정 · 일 500회)',
    badge: '고정',
    description:
      '구글 제미나이 무료 API 기준 일일 500회(분당 15회) 한도와 빠른 응답 속도로 학급 전체 생기부 생성에 최적화된 고정 모델입니다.',
  },
];

/** 고급 설정에서 선택 가능한 모델 목록 (기본 Flash-Lite + 정밀 검수/폴백용 Flash) */
export const OPTIONAL_ADVANCED_MODELS: GeminiModelOption[] = [
  {
    id: FIXED_MODEL_ID,
    label: 'Gemini 3.5 Flash-Lite (기본 권장 · 일 500회)',
    badge: '기본',
    description: '무료 API 일 500회 · 분당 15회 한도로 대량 학급 생성·검수에 최적화되어 있습니다.',
  },
  {
    id: FALLBACK_MODEL_ID,
    label: 'Gemini 3.8 Flash (정밀 문맥 · 고급/폴백)',
    badge: '고급',
    description: '문맥 이해와 문법 검수 정밀도가 높은 상위 모델입니다. (유료 키 또는 429 폴백 권장)',
  },
];

export const DEFAULT_MODEL_ID = FIXED_MODEL_ID;

/** 대량 생성 시 JSON 파싱 안정성과 응답 속도를 위한 자동 분할 단위 */
export const AI_CHUNK_SIZE = 12;

export const WORKSPACE_STORAGE_KEY = 'vibehong_studio_workspace_v2';
export const PROJECTS_STORAGE_KEY = 'vibehong_studio_projects_v3';
export const PROJECTS_IDB_KEY = 'vibehong_studio_projects_v4';
export const CUSTOM_RULES_IDB_KEY = 'vibehong_custom_neis_rules_v1';
export const AUDIT_CONSISTENCY_RULES_IDB_KEY = 'vibehong_audit_consistency_rules_v1';
export const AUDIT_SESSION_IDB_KEY = 'vibehong_audit_session_v1';
export const AUDIT_PERSIST_PREF_KEY = 'vibehong_audit_persist_enabled_v1';
export const CUSTOM_STANDARDS_IDB_KEY = 'vibehong_custom_standards_v1';
export const FAVORITE_STANDARDS_KEY = 'vibehong_favorite_standards_v1';
export const API_KEY_STORAGE_KEY = 'vibehong_gemini_api_key';
export const API_KEY_MODE_STORAGE_KEY = 'vibehong_api_key_mode_v2';
export const LEGACY_API_KEY_MODE_STORAGE_KEY = 'vibehong_api_key_mode';
export const PREFERRED_MODEL_STORAGE_KEY = 'vibehong_preferred_model_v1';
export const AUTO_FALLBACK_STORAGE_KEY = 'vibehong_auto_fallback_v1';
export const THEME_STORAGE_KEY = 'color-scheme';
