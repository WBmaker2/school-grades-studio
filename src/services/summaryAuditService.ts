import type {
  AuditIssue,
  AuditIssueCategory,
  AuditSeverity,
  SummarySheetRecord,
} from '../types/audit';
import type { GradeLevel } from '../types/domain';
import { runWithConcurrency } from '../utils/aiHelpers';
import { maskPromptPii } from '../utils/piiGuard';
import { callGeminiJson, type GeminiRequestConfig } from './geminiClient';

const MAX_RECORDS_PER_BATCH = 8;
const MAX_CHARS_PER_BATCH = 3200;

interface AiRawIssue {
  category?: string;
  severity?: string;
  title?: string;
  snippet?: string;
  reason?: string;
  suggestion?: string;
}

interface AiAuditResponse {
  results?: Array<{
    recordId?: string;
    issues?: AiRawIssue[];
  }>;
}

const SUMMARY_AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          recordId: { type: 'string' },
          issues: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                category: { type: 'string', enum: ['grammar', 'content', 'neis'] },
                severity: { type: 'string', enum: ['error', 'warn', 'info'] },
                title: { type: 'string' },
                snippet: { type: 'string' },
                reason: { type: 'string' },
                suggestion: { type: 'string' },
              },
              required: ['category', 'severity', 'title', 'snippet', 'reason', 'suggestion'],
            },
          },
        },
        required: ['recordId', 'issues'],
      },
    },
  },
  required: ['results'],
};

export function packAuditBatches(records: SummarySheetRecord[]): SummarySheetRecord[][] {
  const nonEmpty = records.filter((r) => r.currentText.trim().length > 0 && !r.isTransfer);
  const batches: SummarySheetRecord[][] = [];
  let current: SummarySheetRecord[] = [];
  let charSum = 0;

  for (const rec of nonEmpty) {
    const len = rec.currentText.length;
    if (
      current.length > 0 &&
      (current.length >= MAX_RECORDS_PER_BATCH || charSum + len > MAX_CHARS_PER_BATCH)
    ) {
      batches.push(current);
      current = [];
      charSum = 0;
    }
    current.push(rec);
    charSum += len;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

function normalizeCategory(raw?: string): AuditIssueCategory {
  if (raw === 'grammar' || raw === 'content' || raw === 'neis') return raw;
  return 'grammar';
}

function normalizeSeverity(raw?: string): AuditSeverity {
  if (raw === 'error' || raw === 'warn' || raw === 'info') return raw;
  return 'warn';
}

function buildAuditSystemPrompt(gradeLevel?: GradeLevel | null): string {
  const gradeLine = gradeLevel ? `대상 학년: 초등학교 ${gradeLevel}학년\n` : '';
  return `당신은 초등학교 생활기록부(NEIS 종합일람표) 최종 검수 전문가입니다.
${gradeLine}교사가 입력한 학생별·영역별 서술 문장을 정밀 검수하여 **실제로 수정이 필요한 오류만** JSON으로 보고하세요.

[집중 검수 항목]
1. 내용상의 오류 (category: "content")
   - 영역명(과목)과 맞지 않는 다른 과목·영역 내용 오붙여넣기 (예: 수학 칸에 미술·음악·사회 내용이 들어간 경우)
   - 한 항목 내부에서 앞뒤 문장이 논리적으로 모순되는 경우
   - 복사·붙여넣기 실수로 문장 앞·중간·끝이 잘려 의미가 불완전한 경우
   - 학생의 성향이나 능력을 단정적·부정적으로 낙인찍는 부적절한 문맥
2. 정밀 문법·맞춤법·띄어쓰기 오류 (category: "grammar")
   - 한글 맞춤법 오류, 의존명사·보조용언 띄어쓰기 오류
   - 조사 호응 오류(은/는, 이/가, 을/를, 으로/로), 주어-서술어 호응 오류
   - 이중 피동(보여짐, 쓰여짐, 되어짐 등), 어색한 번역투·비문
3. NEIS 기재요령 문맥 유의 (category: "neis")
   - 정규식으로 잡기 어려운 맥락적 사교육·교외수상·가정배경 암시

[엄격한 오탐 방지 규칙]
- 2칸 공백, 마침표 앞 공백 등 단순 기계적 공백은 이미 로컬 검사기가 처리하므로 중복 보고하지 마세요.
- 문장이 자연스럽고 오류가 없으면 반드시 issues를 빈 배열([])로 반환하세요.
- 단순 문체 취향 차이나 이미 올바른 생기부 표현은 지적하지 마세요.
- snippet은 반드시 전달받은 원문(text)에 **그대로 존재하는 짧은 부분 문자열**로 작성하세요.
- suggestion은 snippet을 대체할 자연스러운 수정 표현(또는 짧은 수정문)으로 제시하세요.
- 반드시 지정된 JSON 스키마 { "results": [ { "recordId": "...", "issues": [...] } ] } 형식으로만 응답하세요.`;
}

export function buildSafeBatchPayload(batch: SummarySheetRecord[]): Array<{
  recordId: string;
  areaLabel: string;
  achievementLevel?: string;
  text: string;
}> {
  return batch.map((rec) => ({
    recordId: rec.id,
    areaLabel: rec.areaLabel,
    ...(rec.achievementLevel ? { achievementLevel: rec.achievementLevel } : {}),
    // 성명 열은 로드 시 이미 폐기되었으며, 본문 내 잔존 가능 PII도 외부 전송 전 이중 마스킹
    text: maskPromptPii(rec.currentText),
  }));
}

export function mapAiResponseToIssues(
  response: AiAuditResponse,
  recordMap: Map<string, SummarySheetRecord>,
): AuditIssue[] {
  const out: AuditIssue[] = [];
  if (!Array.isArray(response?.results)) return out;

  let seq = 0;
  for (const item of response.results) {
    const recId = String(item?.recordId ?? '');
    const record = recordMap.get(recId);
    if (!record || !Array.isArray(item.issues)) continue;

    for (const raw of item.issues) {
      const title = String(raw?.title ?? '').trim();
      const reason = String(raw?.reason ?? '').trim();
      if (!title || !reason) continue;

      const snippet = String(raw?.snippet ?? '').trim();
      const suggestion = String(raw?.suggestion ?? '').trim();

      let start: number | undefined;
      let end: number | undefined;
      if (snippet.length >= 2) {
        const idx = record.currentText.indexOf(snippet);
        if (idx >= 0) {
          start = idx;
          end = idx + snippet.length;
        }
      }

      seq++;
      out.push({
        id: `${recId}__AI_${seq}_${Date.now()}`,
        recordId: recId,
        source: 'ai',
        category: normalizeCategory(raw?.category),
        ruleCode: `AI_${normalizeCategory(raw?.category).toUpperCase()}`,
        severity: normalizeSeverity(raw?.severity),
        title,
        message: reason,
        start,
        end,
        snippet: snippet || undefined,
        suggestion: suggestion || undefined,
        autoFixable: false,
        status: 'open',
      });
    }
  }
  return out;
}

export async function runAiSummaryAudit(params: {
  config: GeminiRequestConfig;
  gradeLevel?: GradeLevel | null;
  records: SummarySheetRecord[];
  onProgress?: (completedRecords: number, totalRecords: number, preview?: string) => void;
}): Promise<{
  auditedRecordIds: string[];
  issues: AuditIssue[];
  failedBatchCount: number;
}> {
  const { config, gradeLevel, records, onProgress } = params;
  const batches = packAuditBatches(records);
  const totalRecords = batches.reduce((acc, b) => acc + b.length, 0);
  if (batches.length === 0) {
    return { auditedRecordIds: [], issues: [], failedBatchCount: 0 };
  }

  const recordMap = new Map(records.map((r) => [r.id, r]));
  const systemPrompt = buildAuditSystemPrompt(gradeLevel);

  const collectedIssues: AuditIssue[] = [];
  const auditedIds: string[] = [];
  let completedRecords = 0;
  let failedBatchCount = 0;

  onProgress?.(0, totalRecords);

  await runWithConcurrency(
    batches,
    async (batch) => {
      const payload = buildSafeBatchPayload(batch);
      const userQuery = `다음 초등 생활기록부 종합일람표 항목(${payload.length}건)을 검수하세요.\n\n${JSON.stringify(payload, null, 2)}`;
      const response = await callGeminiJson<AiAuditResponse>(
        {
          ...config,
          timeoutMs: config.timeoutMs ?? 45000,
          onStreamDelta: (preview) => onProgress?.(completedRecords, totalRecords, preview),
        },
        userQuery,
        systemPrompt,
        SUMMARY_AUDIT_SCHEMA,
        { includeGlobalEvalRules: false },
      );

      const mapped = mapAiResponseToIssues(response, recordMap);
      collectedIssues.push(...mapped);
      batch.forEach((r) => auditedIds.push(r.id));
      return mapped;
    },
    {
      concurrency: 2,
      minIntervalMs: 400,
      signal: config.signal,
      onItemSettled: (idx, _val, err) => {
        if (err) {
          failedBatchCount++;
        } else {
          completedRecords += batches[idx]?.length ?? 0;
        }
        onProgress?.(completedRecords, totalRecords);
      },
    },
  );

  return {
    auditedRecordIds: auditedIds,
    issues: collectedIssues,
    failedBatchCount,
  };
}

/**
 * 학생 1명 단위 교차 일관성 AI 심층 검수:
 * 한 학생의 교과·창체·행발 전체를 묶어 영역 간 성향 모순, 성취도 불일치, 창체↔행발 중복 기재, 과목 오배치를 진단
 */
export async function runStudentCrossConsistencyAudit(params: {
  config: GeminiRequestConfig;
  gradeLevel?: GradeLevel | null;
  records: SummarySheetRecord[];
  onProgress?: (completedStudents: number, totalStudents: number, preview?: string) => void;
}): Promise<{
  auditedRecordIds: string[];
  issues: AuditIssue[];
  failedStudentCount: number;
}> {
  const { config, gradeLevel, records, onProgress } = params;
  const byStudent = new Map<number, SummarySheetRecord[]>();
  for (const r of records) {
    if (r.isTransfer || !r.currentText.trim()) continue;
    const list = byStudent.get(r.studentNo) ?? [];
    list.push(r);
    byStudent.set(r.studentNo, list);
  }

  // 영역이 2개 이상 있는 학생만 교차 검수 대상
  const studentGroups = [...byStudent.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => a[0] - b[0]);

  if (studentGroups.length === 0) {
    return { auditedRecordIds: [], issues: [], failedStudentCount: 0 };
  }

  const recordMap = new Map(records.map((r) => [r.id, r]));
  const gradeLine = gradeLevel ? `대상 학년: 초등학교 ${gradeLevel}학년\n` : '';
  const systemPrompt = `당신은 초등학교 생활기록부(NEIS 종합일람표) 학생 단위 교차 일관성 검수 전문가입니다.
${gradeLine}동일 학생 1명의 모든 영역(교과·창의적 체험활동·행동특성 및 종합의견) 기록을 한꺼번에 읽고 **교차 모순 및 기재요령 위반만** JSON으로 보고하세요.

[집중 검수 항목]
1. 영역 간 성향·태도 모순 (category: "content"): 한 영역에서는 소극적/어려움을 서술하고 다른 영역에서는 이유 없이 정반대 성향을 단정적으로 서술한 경우
2. 성취도 ↔ 서술 내용 불일치 (category: "content"): achievementLevel과 서술 수준이 명백히 어긋난 경우
3. 창체 ↔ 행동특성 중복 기재 (category: "neis"): 창의적 체험활동과 행동특성 및 종합의견에 사실상 같은 활동 내용을 반복 서술한 경우
4. 영역 오배치 (category: "content"): 특정 과목/영역 칸에 다른 영역 내용이 잘못 들어간 경우

[오탐 방지]
- 성장·변화 맥락이 자연스럽게 설명되어 있거나 과목 특성에 따른 정상적인 차이는 지적하지 마세요.
- 문제가 없으면 issues를 빈 배열([])로 반환하세요.
- snippet은 해당 recordId의 원문(text)에 그대로 존재하는 짧은 부분 문자열로 작성하세요.`;

  const collectedIssues: AuditIssue[] = [];
  const auditedIds: string[] = [];
  let completedStudents = 0;
  let failedStudentCount = 0;

  onProgress?.(0, studentGroups.length);

  await runWithConcurrency(
    studentGroups,
    async ([studentNo, groupRecords]) => {
      const payload = {
        studentNo,
        entries: buildSafeBatchPayload(groupRecords),
      };
      const userQuery = `다음 ${studentNo}번 학생의 전체 영역(${groupRecords.length}개) 기록을 교차 검수하세요.\n\n${JSON.stringify(payload, null, 2)}`;
      const response = await callGeminiJson<AiAuditResponse>(
        {
          ...config,
          timeoutMs: config.timeoutMs ?? 45000,
          onStreamDelta: (preview) => onProgress?.(completedStudents, studentGroups.length, preview),
        },
        userQuery,
        systemPrompt,
        SUMMARY_AUDIT_SCHEMA,
        { includeGlobalEvalRules: false },
      );

      const mapped = mapAiResponseToIssues(response, recordMap);
      collectedIssues.push(...mapped);
      groupRecords.forEach((r) => auditedIds.push(r.id));
      return mapped;
    },
    {
      concurrency: 2,
      minIntervalMs: 400,
      signal: config.signal,
      onItemSettled: (_idx, _val, err) => {
        if (err) failedStudentCount++;
        else completedStudents++;
        onProgress?.(completedStudents, studentGroups.length);
      },
    },
  );

  return {
    auditedRecordIds: auditedIds,
    issues: collectedIssues,
    failedStudentCount,
  };
}
