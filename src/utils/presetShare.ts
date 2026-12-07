import type {
  CustomCurriculumEntry,
  EvalItem,
  GradeLevel,
  LevelMode,
  WritingStyleConfig,
} from '../types/domain';
import type { AuditConsistencyRule, CustomNeisRule, PiiFinding } from '../types/neis';
import { detectPromptPii } from './piiGuard';

export interface PresetSubjectTemplate {
  subject: string;
  topic: string;
  achievementStandard: string;
  manualStandard: string;
}

export interface TeacherPresetPackV1 {
  schema: 'vibehong-preset-v1';
  title: string;
  createdAt: string;
  gradeLevel: GradeLevel;
  writingStyle?: WritingStyleConfig;
  levelMode?: LevelMode;
  levelNames?: Record<string, string>;
  subjectTemplates?: PresetSubjectTemplate[];
  creativeEvents?: string[];
  customRules?: CustomNeisRule[];
  auditConsistencyRules?: AuditConsistencyRule[];
  customStandards?: CustomCurriculumEntry[];
}

export interface BuildPresetOptions {
  title: string;
  gradeLevel: GradeLevel;
  includeSubjectTemplates: boolean;
  includeWritingStyle: boolean;
  includeCreativeEvents: boolean;
  includeCustomRules: boolean;
  includeAuditConsistencyRules?: boolean;
  includeCustomStandards: boolean;
  subjectItems: EvalItem[];
  writingStyle: WritingStyleConfig;
  levelMode: LevelMode;
  levelNames: Record<string, string>;
  creativeEvents: string[];
  customRules: CustomNeisRule[];
  auditConsistencyRules?: AuditConsistencyRule[];
  customStandards: CustomCurriculumEntry[];
}

export function buildTeacherPresetPack(opts: BuildPresetOptions): TeacherPresetPackV1 {
  const pack: TeacherPresetPackV1 = {
    schema: 'vibehong-preset-v1',
    title: opts.title.trim() || `${opts.gradeLevel}학년 평가 프리셋`,
    createdAt: new Date().toISOString(),
    gradeLevel: opts.gradeLevel,
  };

  if (opts.includeSubjectTemplates) {
    pack.levelMode = opts.levelMode;
    pack.levelNames = { ...opts.levelNames };
    pack.subjectTemplates = opts.subjectItems
      .filter((it) => it.topic.trim() || it.achievementStandard.trim() || it.manualStandard.trim())
      .map((it) => ({
        subject: it.subject,
        topic: it.topic.trim(),
        achievementStandard: it.achievementStandard.trim(),
        manualStandard: it.manualStandard.trim(),
      }));
  }
  if (opts.includeWritingStyle) {
    pack.writingStyle = { ...opts.writingStyle };
  }
  if (opts.includeCreativeEvents && opts.creativeEvents.length > 0) {
    pack.creativeEvents = [...opts.creativeEvents];
  }
  if (opts.includeCustomRules && opts.customRules.length > 0) {
    pack.customRules = opts.customRules.map((r) => ({ ...r }));
  }
  if (
    opts.includeAuditConsistencyRules &&
    opts.auditConsistencyRules &&
    opts.auditConsistencyRules.length > 0
  ) {
    pack.auditConsistencyRules = opts.auditConsistencyRules.map((r) => ({
      ...r,
      variantTerms: [...r.variantTerms],
    }));
  }
  if (opts.includeCustomStandards && opts.customStandards.length > 0) {
    pack.customStandards = opts.customStandards.map((s) => ({
      ...s,
      standard: { ...s.standard },
    }));
  }

  return pack;
}

export function inspectPresetPackPii(pack: TeacherPresetPackV1): PiiFinding[] {
  const combined = [
    pack.title,
    pack.writingStyle?.exampleText || '',
    ...(pack.subjectTemplates || []).flatMap((t) => [t.topic, t.achievementStandard, t.manualStandard]),
    ...(pack.customStandards || []).map((c) => c.standard.text),
  ].join('\n');
  return detectPromptPii(combined);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(input as unknown as BufferSource);
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function inflateBytes(input: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('이 브라우저는 압축 코드 해제를 지원하지 않습니다. JSON 파일을 사용해주세요.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(input as unknown as BufferSource);
  await writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

export async function encodePresetCode(pack: TeacherPresetPackV1): Promise<string> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(pack));
  const compressed = await deflateBytes(jsonBytes);
  if (compressed && compressed.length < jsonBytes.length) {
    return `VB1Z_${bytesToBase64Url(compressed)}`;
  }
  return `VB1_${bytesToBase64Url(jsonBytes)}`;
}

export function validatePresetPack(raw: unknown): TeacherPresetPackV1 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('프리셋 형식이 올바르지 않습니다.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schema !== 'vibehong-preset-v1') {
    throw new Error('지원하지 않는 프리셋 버전입니다.');
  }
  const grade = Number(obj.gradeLevel);
  if (![1, 2, 3, 4, 5, 6].includes(grade)) {
    throw new Error('프리셋 학년 정보가 올바르지 않습니다.');
  }

  const sanitized: TeacherPresetPackV1 = {
    schema: 'vibehong-preset-v1',
    title: String(obj.title || '공유받은 프리셋').slice(0, 80),
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    gradeLevel: grade as GradeLevel,
  };

  if (obj.writingStyle && typeof obj.writingStyle === 'object') {
    const ws = obj.writingStyle as Record<string, unknown>;
    sanitized.writingStyle = {
      tone: ['balanced', 'objective', 'warm', 'action'].includes(String(ws.tone))
        ? (ws.tone as WritingStyleConfig['tone'])
        : 'balanced',
      length: ['concise', 'standard', 'detailed'].includes(String(ws.length))
        ? (ws.length as WritingStyleConfig['length'])
        : 'standard',
      exampleText: typeof ws.exampleText === 'string' ? ws.exampleText.slice(0, 600) : '',
    };
  }
  if (obj.levelMode === '3' || obj.levelMode === '4' || obj.levelMode === '5') {
    sanitized.levelMode = obj.levelMode;
  }
  if (obj.levelNames && typeof obj.levelNames === 'object') {
    const names: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.levelNames as Record<string, unknown>)) {
      names[k] = String(v || '').slice(0, 20);
    }
    sanitized.levelNames = names;
  }
  if (Array.isArray(obj.subjectTemplates)) {
    sanitized.subjectTemplates = obj.subjectTemplates
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
      .slice(0, 12)
      .map((t) => ({
        subject: String(t.subject || '국어').slice(0, 20),
        topic: String(t.topic || '').slice(0, 1000),
        achievementStandard: String(t.achievementStandard || '').slice(0, 2000),
        manualStandard: String(t.manualStandard || '').slice(0, 1000),
      }));
  }
  if (Array.isArray(obj.creativeEvents)) {
    sanitized.creativeEvents = obj.creativeEvents.map((e) => String(e).slice(0, 60)).slice(0, 40);
  }
  if (Array.isArray(obj.customRules)) {
    sanitized.customRules = obj.customRules
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .slice(0, 50)
      .map((r, idx) => ({
        id: String(r.id || `cr_${Date.now()}_${idx}`),
        keyword: String(r.keyword || '').slice(0, 200),
        level: (r.level === 'error' ? 'error' : 'warn') as 'error' | 'warn',
        tip: String(r.tip || '').slice(0, 200),
      }))
      .filter((r) => Boolean(r.keyword.trim()));
  }
  if (Array.isArray(obj.auditConsistencyRules)) {
    sanitized.auditConsistencyRules = obj.auditConsistencyRules
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .slice(0, 50)
      .map((r, idx) => ({
        id: String(r.id || `ac_${Date.now()}_${idx}`),
        preferredTerm: String(r.preferredTerm || '').slice(0, 80),
        variantTerms: Array.isArray(r.variantTerms)
          ? r.variantTerms
              .map((v) => String(v || '').trim().slice(0, 80))
              .filter(Boolean)
              .slice(0, 20)
          : [],
        tip: String(r.tip || '').slice(0, 200),
      }))
      .filter((r) => Boolean(r.preferredTerm.trim()) && r.variantTerms.length > 0);
  }
  if (Array.isArray(obj.customStandards)) {
    sanitized.customStandards = obj.customStandards
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
      .slice(0, 50)
      .map((c, idx) => {
        const std = (c.standard || {}) as Record<string, unknown>;
        const gradeGroup: '12' | '34' | '56' =
          c.gradeGroup === '12' || c.gradeGroup === '34' || c.gradeGroup === '56'
            ? c.gradeGroup
            : grade <= 2
              ? '12'
              : grade <= 4
                ? '34'
                : '56';
        return {
          id: String(c.id || `cs_${Date.now()}_${idx}`),
          gradeGroup,
          subject: String(c.subject || '학교자율').slice(0, 20),
          standard: {
            code: String(std.code || `자율-${idx + 1}`).slice(0, 30),
            domain: typeof std.domain === 'string' ? std.domain.slice(0, 30) : '학교자율',
            text: String(std.text || '').slice(0, 300),
            isCustom: true,
          },
        };
      })
      .filter((c) => Boolean(c.standard.text.trim()));
  }

  return sanitized;
}

export async function decodePresetCode(rawInput: string): Promise<TeacherPresetPackV1> {
  let token = rawInput.trim();
  const hashMatch = token.match(/#preset=([A-Za-z0-9_-]+)/);
  if (hashMatch) token = hashMatch[1];

  if (token.startsWith('{')) {
    return validatePresetPack(JSON.parse(token));
  }

  if (token.startsWith('VB1Z_')) {
    const rawBytes = base64UrlToBytes(token.slice(5));
    const inflated = await inflateBytes(rawBytes);
    const jsonStr = new TextDecoder().decode(inflated);
    return validatePresetPack(JSON.parse(jsonStr));
  }

  if (token.startsWith('VB1_')) {
    const rawBytes = base64UrlToBytes(token.slice(4));
    const jsonStr = new TextDecoder().decode(rawBytes);
    return validatePresetPack(JSON.parse(jsonStr));
  }

  throw new Error('올바른 공유 코드(VB1_ / VB1Z_) 또는 프리셋 링크가 아닙니다.');
}

export function buildPresetShareUrl(code: string): string {
  if (typeof window === 'undefined') return `#preset=${code}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#preset=${code}`;
}

export function downloadPresetPackFile(pack: TeacherPresetPackV1): void {
  const safeTitle = pack.title.replace(/[^\w가-힣-]/g, '_');
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeTitle}.vibehong-preset.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
