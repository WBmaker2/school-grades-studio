import { describe, expect, it } from 'vitest';
import {
  buildSafeBatchPayload,
  mapAiResponseToIssues,
  packAuditBatches,
} from '../services/summaryAuditService';
import type { SummarySheetRecord } from '../types/audit';

function makeRec(id: string, studentNo: number, areaLabel: string, text: string): SummarySheetRecord {
  return {
    id,
    studentNo,
    section: 'subject',
    areaLabel,
    byteLimit: 1500,
    originalText: text,
    currentText: text,
    aiAudited: false,
  };
}

describe('2단계 AI 심층 검수 서비스 (summaryAuditService)', () => {
  it('빈 항목과 전출생은 제외하고 최대 8건/배치로 안전하게 분할한다', () => {
    const records: SummarySheetRecord[] = Array.from({ length: 10 }, (_, idx) =>
      makeRec(`r_${idx}`, idx + 1, '국어', '글의 중심 내용을 정확히 파악하여 발표함.'),
    );
    records.push({ ...makeRec('r_empty', 11, '국어', '') });
    records.push({ ...makeRec('r_trans', 12, '국어', '내용'), isTransfer: true });

    const batches = packAuditBatches(records);
    expect(batches).toHaveLength(2);
    expect(batches[0]).toHaveLength(8);
    expect(batches[1]).toHaveLength(2);
  });

  it('AI 전송 payload 생성 시 본문 잔존 개인정보(연락처·학교명·실명 의심)를 이중 마스킹한다', () => {
    const rec = makeRec(
      'r_pii',
      1,
      '행동특성 및 종합의견',
      '행복초등학교 010-1234-5678 김민준 학생은 모둠 활동을 성실히 이끌어감.',
    );
    const payload = buildSafeBatchPayload([rec]);
    expect(payload[0].text).not.toContain('010-1234-5678');
    expect(payload[0].text).not.toContain('행복초등학교');
    expect(payload[0].text).not.toContain('김민준');
  });

  it('AI JSON 응답의 snippet을 원문 오프셋(start, end)으로 정확히 매핑한다', () => {
    const rec = makeRec(
      'r_gram',
      2,
      '국어',
      '자신의 생각이 잘 보여짐. 친구의 의견을 경청함.',
    );
    const map = new Map([[rec.id, rec]]);
    const mapped = mapAiResponseToIssues(
      {
        results: [
          {
            recordId: 'r_gram',
            issues: [
              {
                category: 'grammar',
                severity: 'warn',
                title: '이중 피동 표현',
                snippet: '보여짐',
                reason: "'보여짐'은 이중 피동입니다. '보임'으로 고치세요.",
                suggestion: '보임',
              },
            ],
          },
        ],
      },
      map,
    );

    expect(mapped).toHaveLength(1);
    expect(mapped[0].start).toBe(rec.currentText.indexOf('보여짐'));
    expect(mapped[0].end).toBe(mapped[0].start! + 3);
    expect(mapped[0].source).toBe('ai');
    expect(mapped[0].suggestion).toBe('보임');
  });
});
