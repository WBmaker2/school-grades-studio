export interface GeminiModelOption {
  id: string;
  label: string;
  badge: string;
  description: string;
}

/** 구글 제미나이 무료 API 고정 사용 모델 (무료 한도: RPM 15 · TPM 250K · RPD 500) */
export const FIXED_MODEL_ID = 'gemini-3.5-flash-lite';

export const AVAILABLE_MODELS: GeminiModelOption[] = [
  {
    id: FIXED_MODEL_ID,
    label: 'Gemini 3.5 Flash-Lite (고정 · 일 500회)',
    badge: '고정',
    description:
      '구글 제미나이 무료 API 기준 일일 500회(분당 15회) 한도와 빠른 응답 속도로 학급 전체 생기부 생성에 최적화된 고정 모델입니다.',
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
export const CUSTOM_STANDARDS_IDB_KEY = 'vibehong_custom_standards_v1';
export const FAVORITE_STANDARDS_KEY = 'vibehong_favorite_standards_v1';
export const API_KEY_STORAGE_KEY = 'vibehong_gemini_api_key';
export const API_KEY_MODE_STORAGE_KEY = 'vibehong_api_key_mode';
export const THEME_STORAGE_KEY = 'color-scheme';
