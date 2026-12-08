import type { ParsedSummarySheet, SummarySheetRecord } from '../../types/audit';
import { finalizeParsedSheet } from './tableBuilder';

/**
 * API 키 없이 즉시 체험 가능한 초등 5학년 NEIS 종합일람표 샘플 데이터
 */
export function buildDemoSummarySheet(): ParsedSummarySheet {
  const records: SummarySheetRecord[] = [
    {
      id: 'demo_s01_국어',
      studentNo: 1,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText:
        '글의 중심 내용을  정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함 .토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      currentText:
        '글의 중심 내용을  정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함 .토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      aiAudited: false,
    },
    {
      id: 'demo_s01_수학',
      studentNo: 1,
      section: 'subject',
      areaLabel: '수학',
      byteLimit: 1500,
      originalText:
        '리코더로 제재곡의 가락을 정확하게 연주하고 수채화 물감의 농담을 살려 풍경을 아름답게 표현함.',
      currentText:
        '리코더로 제재곡의 가락을 정확하게 연주하고 수채화 물감의 농담을 살려 풍경을 아름답게 표현함.',
      aiAudited: false,
    },
    {
      id: 'demo_s01_행발',
      studentNo: 1,
      section: 'behavior',
      areaLabel: '행동특성 및 종합의견',
      byteLimit: 1500,
      originalText:
        '1학기 학급자치회 회장(2024.03.01.~2024.08.31.)으로서 학급 회의에서 역활을 충실히 수행하며 친구들을 잘 이끌어 줍니다. 유튜브 영상을 참고해 발표 자료를 정성껏 준비함',
      currentText:
        '1학기 학급자치회 회장(2024.03.01.~2024.08.31.)으로서 학급 회의에서 역활을 충실히 수행하며 친구들을 잘 이끌어 줍니다. 유튜브 영상을 참고해 발표 자료를 정성껏 준비함',
      aiAudited: false,
    },
    {
      id: 'demo_s02_국어',
      studentNo: 2,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText:
        ' 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함. 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함.',
      currentText:
        ' 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함. 이야기의 흐름을 파악하여 인물의 마음을 깊이 있게 이해하고  자신의 경험을 바탕으로 생생한 감상문을 작성함.',
      aiAudited: false,
    },
    {
      id: 'demo_s02_수학',
      studentNo: 2,
      section: 'subject',
      areaLabel: '수학',
      byteLimit: 1500,
      originalText:
        '분수의 덧셈과 뺄셈 원리를 구체물을 활용해 스스로 이해하고,다양한 풀이 방법을 친구들에게 차분하게 설명함.',
      currentText:
        '분수의 덧셈과 뺄셈 원리를 구체물을 활용해 스스로 이해하고,다양한 풀이 방법을 친구들에게 차분하게 설명함.',
      aiAudited: false,
    },
    {
      id: 'demo_s02_행발',
      studentNo: 2,
      section: 'behavior',
      areaLabel: '행동특성 및 종합의견',
      byteLimit: 1500,
      originalText:
        '평소 김민준 학생과 함께 모둠 활동을 성실하게 수행하며 어학원에서 배운 영어 실력을 바탕으로 적극적인 태도를 보임.',
      currentText:
        '평소 김민준 학생과 함께 모둠 활동을 성실하게 수행하며 어학원에서 배운 영어 실력을 바탕으로 적극적인 태도를 보임.',
      aiAudited: false,
    },
    {
      id: 'demo_s03_국어',
      studentNo: 3,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText:
        '글의 중심 내용을 정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함. 토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      currentText:
        '글의 중심 내용을 정확히 파악하고 자신의 생각을 근거를 들어 조리 있게 발표함. 토의 활동에서 친구의 의견을 경청하며 배려하는 태도를 보임.',
      aiAudited: false,
    },
    {
      id: 'demo_s03_수학',
      studentNo: 3,
      section: 'subject',
      areaLabel: '수학',
      byteLimit: 1500,
      originalText: '',
      currentText: '',
      aiAudited: false,
    },
    {
      id: 'demo_s03_행발',
      studentNo: 3,
      section: 'behavior',
      areaLabel: '행동특성 및 종합의견',
      byteLimit: 1500,
      originalText:
        '차분하고 성실한 태도로 수업에 참여하며 4학년 학습 과제도 빠짐없이 정리하는 습관이 잘 형성되어 있음. 친구의 어려움을 먼저 살피고 돕는 따뜻한 마음을 지님.',
      currentText:
        '차분하고 성실한 태도로 수업에 참여하며 4학년 학습 과제도 빠짐없이 정리하는 습관이 잘 형성되어 있음. 친구의 어려움을 먼저 살피고 돕는 따뜻한 마음을 지님.',
      aiAudited: false,
    },
    {
      id: 'demo_s04_국어',
      studentNo: 4,
      section: 'subject',
      areaLabel: '국어',
      byteLimit: 1500,
      originalText: '',
      currentText: '',
      aiAudited: false,
      isTransfer: true,
    },
  ];

  return finalizeParsedSheet({
    fileName: '샘플_5학년_NEIS_종합일람표.xlsx',
    format: 'xlsx',
    detectedLayout: 'wide-matrix',
    records,
    strippedPiiSummary: ['성명 열 완전 폐기', '주민등록번호 열 완전 폐기', '표지 학교명 제거'],
    sanitizedRawTables: [],
    parseWarnings: [],
  });
}
