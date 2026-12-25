// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SubjectResultView } from '../../components/workspaces/subject/SubjectResultView';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { SubjectResultItem } from '../../types/domain';
import { analyzeDuplicates } from '../../utils/neis';

function renderResultView(overrides: Partial<Parameters<typeof SubjectResultView>[0]> = {}) {
  const subjectResults: SubjectResultItem[] = overrides.subjectResults ?? [
    {
      id: 'r1',
      level: '상',
      levelId: '상',
      text: '분수의 덧셈 원리를 그림으로 정확하게 설명하고 실생활 문제를 해결함.',
      position: 0,
      itemIndex: 0,
      itemLabel: '평가요소 1',
    },
    {
      id: 'r2',
      level: '중',
      levelId: '중',
      text: '모둠 토의에서 친구의 의견을 경청하고 핵심 근거를 정리하여 발표함.',
      position: 1,
      itemIndex: 0,
      itemLabel: '평가요소 1',
    },
  ];
  const tempSubjectResults: SubjectResultItem[] = overrides.tempSubjectResults ?? [];
  const subjectDuplicates =
    overrides.subjectDuplicates ??
    analyzeDuplicates(subjectResults, (item, idx) => `${(item.position ?? idx) + 1}번`);
  const tempSubjectDuplicates =
    overrides.tempSubjectDuplicates ??
    analyzeDuplicates(tempSubjectResults, (item, idx) => `${item.studentNo ?? idx + 1}번`);

  const props: Parameters<typeof SubjectResultView>[0] = {
    subjectResults,
    tempSubjectResults,
    subjectDuplicates,
    tempSubjectDuplicates,
    activeEvalIndices: [0],
    copiedIds: {},
    busyAuditId: null,
    isGenerating: false,
    isFixingBatch: false,
    batchFixFilter: null,
    regeneratingPosition: null,
    regeneratingStudentStep: null,
    canResume: false,
    onResumeGenerate: vi.fn(),
    onRegenerateAll: vi.fn(),
    onRegenerateStudent: vi.fn(),
    onBatchFix: vi.fn(),
    onBatchFixSanitize: vi.fn(),
    onBatchFixDedup: vi.fn(),
    onBatchFixTempSanitize: vi.fn(),
    onBatchFixTempDedup: vi.fn(),
    onAddMore: vi.fn(),
    onResetCopied: vi.fn(),
    onMergeToTemp: vi.fn(),
    onClearTemp: vi.fn(),
    onCopy: vi.fn(),
    onEditChange: vi.fn(),
    onToggleEdit: vi.fn(),
    onRegenerate: vi.fn(),
    onDelete: vi.fn(),
    onAuditFix: vi.fn(),
    onUpdateSubjectText: vi.fn(),
    onUpdateTempText: vi.fn(),
    onExportExcel: vi.fn(),
    onExportHwp: vi.fn(),
    ...overrides,
  };

  render(<SubjectResultView {...props} />);
  return props;
}

describe('SubjectResultView batch audit & regeneration controls', () => {
  afterEach(() => {
    cleanup();
    useSettingsStore.setState({ customRules: [] });
  });

  it('hides batch sanitize and dedup buttons when there are no warnings or duplicates', () => {
    renderResultView();

    expect(screen.queryByRole('button', { name: /유의 표현 일괄 순화/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /내용 중복 일괄 해소/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /문제 문장 일괄 보정/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /평어 전체 새로 생성/ })).toBeInTheDocument();
  });

  it('shows only the batch sanitize button when warnings exist and triggers onBatchFixSanitize', () => {
    const props = renderResultView({
      subjectResults: [
        {
          id: 'w1',
          level: '상',
          levelId: '상',
          text: '영어학원에서 배운 내용을 바탕으로 발표했습니다.',
          position: 0,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
        {
          id: 'w2',
          level: '중',
          levelId: '중',
          text: '분수의 덧셈 원리를 그림으로 설명하고 문제를 정확하게 해결함.',
          position: 1,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
      ],
    });

    const sanitizeBtn = screen.getByRole('button', { name: /유의 표현 일괄 순화 \(1\)/ });
    expect(sanitizeBtn).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /내용 중복 일괄 해소/ })).not.toBeInTheDocument();

    fireEvent.click(sanitizeBtn);
    expect(props.onBatchFixSanitize).toHaveBeenCalledTimes(1);
  });

  it('shows only the batch dedup button when duplicates exist and triggers onBatchFixDedup', () => {
    const props = renderResultView({
      subjectResults: [
        {
          id: 'd1',
          level: '상',
          levelId: '상',
          text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 협력하여 과제를 해결함.',
          position: 0,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
        {
          id: 'd2',
          level: '상',
          levelId: '상',
          text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 성실하게 과제를 완성함.',
          position: 1,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
      ],
    });

    const dedupBtn = screen.getByRole('button', { name: /내용 중복 일괄 해소 \(2\)/ });
    expect(dedupBtn).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /유의 표현 일괄 순화/ })).not.toBeInTheDocument();

    fireEvent.click(dedupBtn);
    expect(props.onBatchFixDedup).toHaveBeenCalledTimes(1);
  });

  it('renders regenerate-all and per-student regenerate buttons with missing evaluation element badge', () => {
    const props = renderResultView({
      activeEvalIndices: [0, 1, 2],
      subjectResults: [
        {
          id: 's1_e1',
          level: '상',
          levelId: '상',
          text: '줄넘기 기본 동작을 정확하게 수행함.',
          position: 0,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
        {
          id: 's1_e2',
          level: '상',
          levelId: '상',
          text: '공을 안정적으로 주고받으며 협력함.',
          position: 0,
          itemIndex: 1,
          itemLabel: '평가요소 2',
        },
        {
          id: 's1_e3',
          level: '상',
          levelId: '상',
          text: '매트 위에서 바른 자세로 구르기를 완성함.',
          position: 0,
          itemIndex: 2,
          itemLabel: '평가요소 3',
        },
        {
          id: 's2_e1',
          level: '중',
          levelId: '중',
          text: '줄넘기 동작을 차분하게 연습하여 익힘.',
          position: 1,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
      ],
    });

    // 2번 학생은 평가요소 2, 3이 누락됨 -> '평가요소 2개 누락' 배지 표시
    expect(screen.getByText('평가요소 2개 누락')).toBeInTheDocument();

    const regenAllBtn = screen.getByRole('button', { name: '평어 전체 새로 생성' });
    fireEvent.click(regenAllBtn);
    expect(props.onRegenerateAll).toHaveBeenCalledTimes(1);

    const perStudentBtns = screen.getAllByRole('button', { name: '평어 새로 생성' });
    expect(perStudentBtns).toHaveLength(2);
    fireEvent.click(perStudentBtns[1]);
    expect(props.onRegenerateStudent).toHaveBeenCalledWith(1);
  });

  it('displays total issue count on the combined batch fix button when both warnings and duplicates exist', () => {
    const props = renderResultView({
      subjectResults: [
        {
          id: 'd1',
          level: '상',
          levelId: '상',
          text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 협력하여 과제를 해결함.',
          position: 0,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
        {
          id: 'd2',
          level: '상',
          levelId: '상',
          text: '수업 시간에 적극적으로 발표하며 친구의 의견을 존중하고 성실하게 과제를 완성함.',
          position: 1,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
        {
          id: 'w1',
          level: '중',
          levelId: '중',
          text: '학생은 모둠 토의에서 유튜브 자료를 정리해 발표함.',
          position: 2,
          itemIndex: 0,
          itemLabel: '평가요소 1',
        },
      ],
    });

    const allFixBtn = screen.getByRole('button', { name: /문제 문장 일괄 보정 \(3\)/ });
    expect(allFixBtn).toBeInTheDocument();
    fireEvent.click(allFixBtn);
    expect(props.onBatchFix).toHaveBeenCalledTimes(1);
  });
});
