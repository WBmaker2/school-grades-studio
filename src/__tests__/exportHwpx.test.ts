import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { buildHwpxBlob, estimateHwpxRowHeight } from '../utils/exportHwpx';

describe('OWPML .hwpx document exporter', () => {
  it('generates a valid OWPML zip archive with escaped table rows', async () => {
    const blob = await buildHwpxBlob(
      '5학년 국어 교과평가 <1학기>',
      [
        {
          no: 1,
          level: '매우잘함',
          text: '토의 & 발표 활동에서 <핵심 근거>를 명확하게 제시함.',
        },
        {
          no: 2,
          level: '잘함',
          text: '글의 중심 내용을 구조화하여 요약함.',
        },
      ],
      1500,
    );

    expect(blob.size).toBeGreaterThan(200);
    const buffer = await blob.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);

    expect(await zip.file('mimetype')?.async('string')).toBe('application/hwp+zip');
    expect(zip.file('META-INF/container.xml')).not.toBeNull();
    expect(zip.file('Contents/content.hpf')).not.toBeNull();
    expect(zip.file('Contents/header.xml')).not.toBeNull();

    const sectionXml = await zip.file('Contents/section0.xml')?.async('string');
    expect(sectionXml).toBeDefined();
    expect(sectionXml).toContain('5학년 국어 교과평가 &lt;1학기&gt;');
    expect(sectionXml).toContain('토의 &amp; 발표 활동에서 &lt;핵심 근거&gt;를 명확하게 제시함.');
    expect(sectionXml).toContain('rowCnt="3"');
  });

  it('splits multiline text into multiple <hp:p> paragraphs, scales row height, and respects per-row byteLimit', async () => {
    const longMultiline =
      '첫 번째 문단에서 진로 탐색 활동에 적극적으로 참여하여 자신의 흥미와 적성을 구체적으로 탐색함.\n두 번째 문단에서는 직업인 인터뷰를 준비하며 질문을 논리적으로 정리하고 소감을 진솔하게 발표함.';
    const expectedHeight = estimateHwpxRowHeight(longMultiline);
    expect(expectedHeight).toBeGreaterThan(1800);

    const blob = await buildHwpxBlob(
      '진로활동 수정본',
      [
        {
          no: 1,
          level: '진로활동',
          text: longMultiline,
          byteLimit: 2100,
        },
      ],
      1500,
    );

    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const sectionXml = await zip.file('Contents/section0.xml')?.async('string');
    expect(sectionXml).toBeDefined();
    expect(sectionXml).toContain('/2100B');
    expect(sectionXml).toContain(`height="${expectedHeight}"`);
    expect(sectionXml).toContain('첫 번째 문단에서');
    expect(sectionXml).toContain('두 번째 문단에서는');
    // 줄바꿈이 별도 <hp:p id="1"> 문단으로 분리되었는지 확인
    expect(sectionXml).toContain('<hp:p id="1" paraPrIDRef="0"');
  });
});
