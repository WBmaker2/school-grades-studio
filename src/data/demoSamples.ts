import type { WorkspaceSnapshot } from '../types/domain';
import { DEFAULT_MODEL_ID } from './models';
import { createDefaultLevelNames, DEFAULT_LEVEL_COUNTS, DEFAULT_LEVEL_POSITIONS } from '../utils/evalLevels';

/**
 * API 키 없이 10초 만에 전체 기능(바이트·금지어 인라인 하이라이트·중복 감지·빠른 복사·엑셀/HWPX)을
 * 체험할 수 있는 샘플 워크스페이스 스냅샷
 */
export function buildDemoWorkspaceSnapshot(): Partial<WorkspaceSnapshot> {
  return {
    version: 3,
    savedAt: new Date().toISOString(),
    gradeLevel: 5,
    selectedModel: DEFAULT_MODEL_ID,
    levelMode: '4',
    levelNames: createDefaultLevelNames(),
    transferNumbers: '5',
    subjectData: {
      items: [
        {
          id: 'demo_eval_1',
          subject: '국어',
          topic: '주장과 근거의 타당성을 살피며 모둠 토의·토론에 참여하고 자신의 의견을 글로 정리하는 수행평가',
          achievementStandard:
            '[6국01-03] 절차와 규칙을 지키고 근거를 제시하며 토론한다.\n[6국03-04] 적절한 근거와 알맞은 표현을 사용하여 주장하는 글을 쓴다.',
          manualStandard: '',
          counts: { ...DEFAULT_LEVEL_COUNTS, 매우잘함: 2, 잘함: 2, 보통: 1, 노력요함: 0 },
          specificPositions: { ...DEFAULT_LEVEL_POSITIONS },
        },
      ],
    },
    subjectResults: [
      {
        id: 'demo_sr_1',
        level: '매우잘함',
        levelId: '매우잘함',
        position: 0,
        itemIndex: 0,
        itemLabel: '평가요소 1',
        text: '토론의 절차와 규칙을 바르게 지키며 신뢰할 수 있는 자료를 근거로 들어 자신의 주장을 논리적으로 펼침. 상대의 의견을 끝까지 경청하고 핵심을 요약해 설득력 있는 글로 완성함.',
      },
      {
        id: 'demo_sr_2',
        level: '잘함',
        levelId: '잘함',
        position: 1,
        itemIndex: 0,
        itemLabel: '평가요소 1',
        // 의도적으로 금지어/유의어 포함(인라인 하이라이트 체험용)
        text: '학생은 모둠 토의에서 뛰어난 리더십과 커뮤니케이션 능력으로 유튜브 자료를 정리해 발표함.',
      },
      {
        id: 'demo_sr_3',
        level: '잘함',
        levelId: '잘함',
        position: 2,
        itemIndex: 0,
        itemLabel: '평가요소 1',
        // 1번과 유사한 도입부(중복 주의 배지 체험용)
        text: '토론의 절차와 규칙을 바르게 지키며 다양한 자료를 근거로 들어 자신의 생각을 차분하게 표현함. 친구들의 발표를 잘 듣고 글의 구조를 알맞게 정리해 작성함.',
      },
      {
        id: 'demo_sr_4',
        level: '보통',
        levelId: '보통',
        position: 3,
        itemIndex: 0,
        itemLabel: '평가요소 1',
        text: '모둠 토론 활동에 성실히 참여하여 자신의 의견을 제시하고, 교사의 안내에 따라 주장과 근거가 드러나도록 짧은 글을 완성함.',
      },
    ],
    tempSubjectResults: [
      {
        id: 'demo_ts_1',
        level: '통합',
        studentNo: 1,
        text: '토론의 절차와 규칙을 바르게 지키며 신뢰할 수 있는 자료를 근거로 들어 자신의 주장을 논리적으로 펼침. 상대의 의견을 끝까지 경청하고 핵심을 요약해 설득력 있는 글로 완성함.',
      },
      {
        id: 'demo_ts_2',
        level: '통합',
        studentNo: 2,
        text: '학생은 모둠 토의에서 뛰어난 리더십과 커뮤니케이션 능력으로 유튜브 자료를 정리해 발표함.',
      },
      {
        id: 'demo_ts_3',
        level: '통합',
        studentNo: 3,
        text: '토론의 절차와 규칙을 바르게 지키며 다양한 자료를 근거로 들어 자신의 생각을 차분하게 표현함. 친구들의 발표를 잘 듣고 글의 구조를 알맞게 정리해 작성함.',
      },
      {
        id: 'demo_ts_4',
        level: '통합',
        studentNo: 4,
        text: '모둠 토론 활동에 성실히 참여하여 자신의 의견을 제시하고, 교사의 안내에 따라 주장과 근거가 드러나도록 짧은 글을 완성함.',
      },
    ],
    behaviorData: {
      personality: '매우우수',
      learning: '우수',
      social: '매우우수',
      selectedTags: { 배려심: 'positive', 자기주도성: 'positive', 발표력: 'negative' },
      customText: '모둠 활동에서 친구의 이야기를 끝까지 듣고 궂은일을 먼저 맡음.',
      count: 4,
    },
    behaviorResults: [
      { id: 'demo_br_1', text: '평소 온화하고 배려심 깊은 태도로 친구들의 이야기를 끝까지 경청하며 따뜻한 학급 분위기를 만드는 데 기여함.' },
      { id: 'demo_br_2', text: '학습 과제를 스스로 계획하고 성실하게 해결하려는 자기주도적 태도가 돋보이며 정리 습관이 매우 바름.' },
      { id: 'demo_br_3', text: '여러 사람 앞에서 발표할 때 다소 수줍어하나 차분하게 준비한 내용을 끝까지 전달하려는 꾸준한 노력을 보임.' },
    ],
    combinedBehaviorResult:
      '평소 온화하고 배려심 깊은 태도로 친구들의 이야기를 끝까지 경청하며 따뜻한 학급 분위기를 만드는 데 기여함. 학습 과제를 스스로 계획하고 성실하게 해결하려는 자기주도적 태도가 돋보이며 정리 습관이 매우 바름. 여러 사람 앞에서 발표할 때 다소 수줍어하나 차분하게 준비한 내용을 끝까지 전달하려는 꾸준한 노력을 보임.',
    creativeData: {
      category: '자율활동',
      count: 3,
      studentCount: 3,
      sentencesPerStudent: 2,
      creativeMode: 'option1',
      selectedEvents: ['학급 자치회(다모임)', '환경·생태전환교육'],
      customInput: '학급 분리배출 캠페인 실천',
    },
    creativeResults: [
      {
        id: 'demo_cr_1',
        level: '자율활동',
        studentNo: 1,
        text: '학급 자치회 시간에 교실 규칙을 주제로 합리적인 의견을 제안하고 다수의 결정을 존중하는 민주시민의 자세를 보임. 환경·생태전환교육에서 분리배출 안내 표지판을 직접 제작해 학급 내 자원 순환 실천을 이끌어냄.',
      },
      {
        id: 'demo_cr_2',
        level: '자율활동',
        studentNo: 2,
        text: '학급 다모임에서 친구들의 다양한 제안을 꼼꼼히 기록하며 원활한 회의 진행을 도움. 환경 보호 활동에 깊은 관심을 가지고 일회용품 줄이기 다짐을 일상 속에서 꾸준히 실천함.',
      },
    ],
    tempCreativeResults: [
      {
        id: 'demo_tc_1',
        level: '자율활동',
        studentNo: 1,
        text: '학급 자치회 시간에 교실 규칙을 주제로 합리적인 의견을 제안하고 다수의 결정을 존중하는 민주시민의 자세를 보임. 환경·생태전환교육에서 분리배출 안내 표지판을 직접 제작해 학급 내 자원 순환 실천을 이끌어냄.',
      },
      {
        id: 'demo_tc_2',
        level: '자율활동',
        studentNo: 2,
        text: '학급 다모임에서 친구들의 다양한 제안을 꼼꼼히 기록하며 원활한 회의 진행을 도움. 환경 보호 활동에 깊은 관심을 가지고 일회용품 줄이기 다짐을 일상 속에서 꾸준히 실천함.',
      },
    ],
    copiedIds: {},
  };
}
