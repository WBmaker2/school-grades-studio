import { normalizeCell } from '../text';
import {
  isPiiHeader,
  parseStudentNo,
  type RawTableMatrix,
  SCHOOL_NAME_REGEX,
  STUDENT_NO_HEADERS,
} from './constants';

/**
 * PII 폐기 직전 파서 지역 메모리에서만 학급 번호->성명 매핑을 임시 추출 (외부 노출 금지)
 */
export function extractTemporaryStudentNameMap(tables: RawTableMatrix[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const table of tables) {
    let nameCol = -1;
    let noCol = -1;
    const scanRows = Math.min(5, table.length);
    for (let r = 0; r < scanRows; r++) {
      table[r].forEach((cell, cIdx) => {
        const norm = normalizeCell(cell).toLowerCase();
        if (
          nameCol === -1 &&
          (norm === '성명' || norm === '이름' || norm === '학생명' || norm === '학생이름')
        ) {
          nameCol = cIdx;
        }
        if (noCol === -1 && STUDENT_NO_HEADERS.has(norm)) {
          noCol = cIdx;
        }
      });
    }
    if (nameCol === -1) continue;
    const effectiveNoCol = noCol >= 0 ? noCol : 0;
    let lastNo = 0;
    for (let r = 1; r < table.length; r++) {
      const row = table[r] || [];
      const parsedNo = parseStudentNo(row[effectiveNoCol] || '');
      if (parsedNo !== null) lastNo = parsedNo;
      if (lastNo === 0) continue;
      const candidate = (row[nameCol] || '').trim();
      if (/^[가-힣]{2,4}$/.test(candidate) && !map.has(lastNo)) {
        map.set(lastNo, candidate);
      }
    }
  }
  return map;
}

/**
 * 로드 즉시 PII 열(성명·주민번호·연락처·주소·보호자 등)을 완전 삭제하고 표지 학교명 제거
 */
export function stripPiiColumnsImmediately(tables: RawTableMatrix[]): {
  sanitizedTables: RawTableMatrix[];
  strippedSummary: string[];
} {
  const strippedSet = new Set<string>();

  const sanitizedTables = tables.map((table) => {
    const piiCols = new Set<number>();
    const scanRows = Math.min(5, table.length);
    for (let r = 0; r < scanRows; r++) {
      table[r].forEach((cell, cIdx) => {
        const hit = isPiiHeader(cell);
        if (hit) {
          piiCols.add(cIdx);
          strippedSet.add(`${hit} 완전 폐기`);
        }
      });
    }

    return table.map((row, rIdx) =>
      row
        .filter((_, cIdx) => !piiCols.has(cIdx))
        .map((cell) => {
          if (rIdx <= 2 && SCHOOL_NAME_REGEX.test(cell)) {
            strippedSet.add('표지 학교명 제거');
            return cell.replace(SCHOOL_NAME_REGEX, '');
          }
          return cell;
        }),
    );
  });

  return {
    sanitizedTables,
    strippedSummary: [...strippedSet],
  };
}
