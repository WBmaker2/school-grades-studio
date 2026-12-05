import { describe, expect, it } from 'vitest';
import { parseBehaviorBatchTsv } from '../utils/tsvParser';

describe('parseBehaviorBatchTsv (Excel/Sheets paste parser)', () => {
  it('parses headered TSV and strips student name column automatically', () => {
    const tsv = [
      '번호\t성명\t인성\t학습\t교우\t관찰메모',
      '1\t홍길동\t매우우수\t우수\t매우우수\t발표력이 좋고 친구를 배려함',
      '2\t김철수\t잘함\t중\t노력\t꾸준히 노력하는 태도',
    ].join('\n');

    const res = parseBehaviorBatchTsv(tsv);
    expect(res.strippedNameColumn).toBe(true);
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0]).toEqual({
      studentNo: 1,
      personality: '매우우수',
      learning: '우수',
      social: '매우우수',
      memo: '발표력이 좋고 친구를 배려함',
    });
    expect(res.rows[1]).toEqual({
      studentNo: 2,
      personality: '우수',
      learning: '보통',
      social: '노력요함',
      memo: '꾸준히 노력하는 태도',
    });
  });

  it('parses headerless TSV without student number column', () => {
    const tsv = '매우우수\t우수\t보통\t책임감이 강함\n우수\t우수\t우수\t협동심이 좋음';
    const res = parseBehaviorBatchTsv(tsv);
    expect(res.strippedNameColumn).toBe(false);
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0].studentNo).toBe(1);
    expect(res.rows[1].studentNo).toBe(2);
  });
});
