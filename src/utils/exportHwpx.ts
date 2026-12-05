import { getNeisByteLength } from './neis';

export interface HwpxRow {
  no: number | string;
  level: string;
  text: string;
}

function escapeXml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSectionXml(title: string, rows: HwpxRow[], byteLimit: number): string {
  const makeCell = (colAddr: number, rowAddr: number, width: number, text: string, isHeader = false) => `
    <hp:tc name="" header="${isHeader ? '1' : '0'}" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="2">
      <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
        <hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
          <hp:run charPrIDRef="${isHeader ? '1' : '0'}"><hp:t>${escapeXml(text)}</hp:t></hp:run>
        </hp:p>
      </hp:subList>
      <hp:cellAddr colAddr="${colAddr}" rowAddr="${rowAddr}"/>
      <hp:cellSpan colSpan="1" rowSpan="1"/>
      <hp:cellSz width="${width}" height="1800"/>
      <hp:cellMargin left="140" right="140" top="100" bottom="100"/>
    </hp:tc>`;

  const colWidths = [4200, 6800, 7400, 26600];
  const headerRow = `
    <hp:tr>
      ${makeCell(0, 0, colWidths[0], '번호', true)}
      ${makeCell(1, 0, colWidths[1], '수준/영역', true)}
      ${makeCell(2, 0, colWidths[2], '글자·바이트', true)}
      ${makeCell(3, 0, colWidths[3], '생기부 내용', true)}
    </hp:tr>`;

  const bodyRows = rows
    .map((r, i) => {
      const bytes = getNeisByteLength(r.text);
      const metric = `${r.text.length}자 / ${bytes}/${byteLimit}B`;
      return `
    <hp:tr>
      ${makeCell(0, i + 1, colWidths[0], String(r.no))}
      ${makeCell(1, i + 1, colWidths[1], r.level || '일반')}
      ${makeCell(2, i + 1, colWidths[2], metric)}
      ${makeCell(3, i + 1, colWidths[3], r.text)}
    </hp:tr>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section">
  <hp:p id="1" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:secPr textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
      <hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY">
        <hp:margin header="4252" footer="4252" gutter="0" left="7200" right="7200" top="5668" bottom="4252"/>
      </hp:pagePr>
    </hp:secPr>
    <hp:run charPrIDRef="1"><hp:t>${escapeXml(title)}</hp:t></hp:run>
  </hp:p>
  <hp:p id="2" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="100" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length + 1}" colCnt="4" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="45000" widthRelTo="ABSOLUTE" height="${(rows.length + 1) * 1800}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="200" bottom="200"/>
        ${headerRow}
        ${bodyRows}
      </hp:tbl>
    </hp:run>
  </hp:p>
</hs:sec>`;
}

const CONTAINER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container">
  <ocf:rootfiles>
    <ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/>
  </ocf:rootfiles>
</ocf:container>`;

const VERSION_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="0" os="1" xmlVersion="1.4" application="vibehong-studio" appVersion="2.0.0"/>`;

const CONTENT_HPF = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id="">
  <opf:metadata>
    <opf:title>vibehong 생기부</opf:title>
    <opf:language>ko</opf:language>
  </opf:metadata>
  <opf:manifest>
    <opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>
    <opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>
  </opf:manifest>
  <opf:spine>
    <opf:itemref idref="header" linear="yes"/>
    <opf:itemref idref="section0" linear="yes"/>
  </opf:spine>
</opf:package>`;

const HEADER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="1.4" secCnt="1">
  <hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
  <hh:refList>
    <hh:borderFills itemCnt="2">
      <hh:borderFill id="1" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"/>
      <hh:borderFill id="2" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">
        <hh:leftBorder type="SOLID" width="0.12 mm" color="#CBD5E1"/>
        <hh:rightBorder type="SOLID" width="0.12 mm" color="#CBD5E1"/>
        <hh:topBorder type="SOLID" width="0.12 mm" color="#CBD5E1"/>
        <hh:bottomBorder type="SOLID" width="0.12 mm" color="#CBD5E1"/>
      </hh:borderFill>
    </hh:borderFills>
    <hh:charProperties itemCnt="2">
      <hh:charPr id="0" height="1000" textColor="#0F172A" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1"/>
      <hh:charPr id="1" height="1050" textColor="#0F172A" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1"><hh:bold/></hh:charPr>
    </hh:charProperties>
    <hh:paraProperties itemCnt="1">
      <hh:paraPr id="0" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">
        <hh:align horizontal="LEFT" vertical="BASELINE"/>
      </hh:paraPr>
    </hh:paraProperties>
    <hh:styles itemCnt="1">
      <hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/>
    </hh:styles>
  </hh:refList>
</hh:head>`;

/**
 * 표준 OWPML 기반 정식 .hwpx 문서 Blob 생성 (동적 jszip 로드)
 */
export async function buildHwpxBlob(
  title: string,
  rows: HwpxRow[],
  byteLimit = 1500,
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  zip.file('version.xml', VERSION_XML);
  zip.file('META-INF/container.xml', CONTAINER_XML);
  zip.file('Contents/content.hpf', CONTENT_HPF);
  zip.file('Contents/header.xml', HEADER_XML);
  zip.file('Contents/section0.xml', buildSectionXml(title, rows, byteLimit));

  return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip' });
}
