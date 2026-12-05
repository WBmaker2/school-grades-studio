import type { BehaviorBatchRow } from '../types/domain';
import { normalizeCell } from './text';

const VALID_LEVELS = ['매우우수', '우수', '보통', '노력요함'] as const;

const LEVEL_ALIASES = new Map<string, string>([
  ['매우우수', '매우우수'],
  ['매우잘함', '매우우수'],
  ['최상', '매우우수'],
  ['상', '매우우수'],
  ['a', '매우우수'],
  ['우수', '우수'],
  ['잘함', '우수'],
  ['중상', '우수'],
  ['b', '우수'],
  ['보통', '보통'],
  ['중', '보통'],
  ['c', '보통'],
  ['노력요함', '노력요함'],
  ['노력', '노력요함'],
  ['지도필요', '노력요함'],
  ['하', '노력요함'],
  ['d', '노력요함'],
]);

function normalizeLevel(raw: string | undefined): string | null {
  const key = normalizeCell(raw).toLowerCase();
  if (!key) return null;
  if ((VALID_LEVELS as readonly string[]).includes(key)) return key;
  return LEVEL_ALIASES.get(key) ?? null;
}

const PII_COL_NAMES = new Set(['성명', '이름', '학생명', '학생이름', '연락처', '전화번호']);

export interface ParsedBehaviorTsv {
  rows: BehaviorBatchRow[];
  strippedNameColumn: boolean;
}

/**
 * 엑셀/구글시트에서 복사한 탭(TSV) 또는 쉼표(CSV) 텍스트를 행동발달 일괄 표로 파싱
 * 지원 형식:
 * - [번호] [성명(자동제외)] [인성] [학습] [교우] [관찰메모]
 * - [번호] [인성] [학습] [교우] [관찰메모]
 * - [인성] [학습] [교우] [관찰메모]
 */
export function parseBehaviorBatchTsv(rawText: string, maxRows = 45): ParsedBehaviorTsv {
  const lines = String(rawText ?? '')
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) return { rows: [], strippedNameColumn: false };

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const matrix = lines.map((line) => line.split(delimiter).map((c) => c.trim()));

  // 첫 행이 헤더인지 판별하고 성명 열 자동 제외
  let startRow = 0;
  let strippedNameColumn = false;
  let dropColIndices = new Set<number>();

  const firstRowNorm = matrix[0].map((c) => normalizeCell(c));
  const looksLikeHeader = firstRowNorm.some((c) =>
    ['번호', '번', '성명', '이름', '인성', '학습', '교우', '교우관계', '메모', '관찰메모'].includes(c),
  );
  if (looksLikeHeader) {
    startRow = 1;
    firstRowNorm.forEach((c, idx) => {
      if (PII_COL_NAMES.has(c)) {
        dropColIndices.add(idx);
        strippedNameColumn = true;
      }
    });
  } else if (matrix[0].length >= 5) {
    // 헤더 없이 [번호, 홍길동, 우수, 우수, 우수, 메모] 형태 감지
    const c0 = matrix[0][0];
    const c1 = matrix[0][1];
    const c2 = matrix[0][2];
    if (/^\d{1,2}번?$/.test(c0) && !normalizeLevel(c1) && /^[가-힣]{2,4}$/.test(c1) && normalizeLevel(c2)) {
      dropColIndices = new Set([1]);
      strippedNameColumn = true;
    }
  }

  const parsed: BehaviorBatchRow[] = [];
  for (let r = startRow; r < matrix.length && parsed.length < maxRows; r++) {
    const cells = matrix[r].filter((_, idx) => !dropColIndices.has(idx));
    if (cells.length === 0) continue;

    let cursor = 0;
    let studentNo = parsed.length + 1;
    if (/^\d{1,2}번?$/.test(cells[0])) {
      const n = parseInt(cells[0].replace(/[^0-9]/g, ''), 10);
      if (!Number.isNaN(n) && n >= 1 && n <= 60) {
        studentNo = n;
        cursor = 1;
      }
    }

    const personality = normalizeLevel(cells[cursor]) ?? '우수';
    const learning = normalizeLevel(cells[cursor + 1]) ?? '우수';
    const social = normalizeLevel(cells[cursor + 2]) ?? '우수';
    const memoParts = cells.slice(cursor + 3).filter(Boolean);

    parsed.push({
      studentNo,
      personality,
      learning,
      social,
      memo: memoParts.join(' '),
    });
  }

  return { rows: parsed, strippedNameColumn };
}
