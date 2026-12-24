// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudioHeader } from '../../components/layout/StudioHeader';
import { useUiStore } from '../../stores/useUiStore';
import { hasGeneratedSubjectComments, useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { ProjectStoreV3, SubjectResultItem } from '../../types/domain';
import { snapshotToFields } from '../../stores/workspaceDefaults';

function makeResult(id: string, text: string, extra?: Partial<SubjectResultItem>): SubjectResultItem {
  return {
    id,
    level: '상',
    levelId: '상',
    text,
    ...extra,
  };
}

describe('교과평가 과목·프로젝트 슬롯 전환/추가 시 기본 탭 동기화', () => {
  beforeEach(() => {
    localStorage.clear();
    useUiStore.setState({
      workspace: 'subject',
      subStep: { subject: 'setup', behavior: 'setup', creative: 'setup', tools: 'similar' },
      showLanding: false,
      headerFolded: false,
      toast: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hasGeneratedSubjectComments는 실제 평어 문장이 있을 때만 true를 반환한다', () => {
    expect(hasGeneratedSubjectComments({ subjectResults: [], tempSubjectResults: [] })).toBe(false);
    expect(
      hasGeneratedSubjectComments({
        subjectResults: [makeResult('b1', '', { isBlank: true })],
        tempSubjectResults: [],
      }),
    ).toBe(false);
    expect(
      hasGeneratedSubjectComments({
        subjectResults: [makeResult('s1', '토론 활동에 적극적으로 참여함.')],
        tempSubjectResults: [],
      }),
    ).toBe(true);
    expect(
      hasGeneratedSubjectComments({
        subjectResults: [],
        tempSubjectResults: [makeResult('t1', '통합 보관함 평어 문장임.')],
      }),
    ).toBe(true);
  });

  it('2. 생성 결과·모음 탭에서 새 과목·프로젝트 슬롯을 추가하면 1. 기준 입력 탭으로 전환된다', () => {
    const existingStore: ProjectStoreV3 = {
      version: 3,
      activeSlotId: 'slot_korean',
      slots: [
        {
          id: 'slot_korean',
          name: '1학기 국어',
          updatedAt: '2026-12-24T00:00:00.000Z',
          snapshot: {
            gradeLevel: 5,
            subjectResults: [makeResult('r1', '글의 중심 내용을 파악하여 논리적으로 발표함.')],
          },
        },
      ],
    };

    useWorkspaceStore.setState({
      ...snapshotToFields(existingStore.slots[0].snapshot),
      store: existingStore,
    });
    useUiStore.setState({
      workspace: 'subject',
      subStep: { subject: 'result', behavior: 'setup', creative: 'setup', tools: 'similar' },
    });

    render(<StudioHeader darkMode={false} onToggleDarkMode={vi.fn()} />);

    // 슬롯 드롭다운 열고 새 슬롯 추가
    fireEvent.click(screen.getByRole('button', { name: /1학기 국어/ }));
    const input = screen.getByPlaceholderText('새 슬롯 (예: 1학기 수학)');
    fireEvent.change(input, { target: { value: '1학기 수학' } });
    fireEvent.click(screen.getByRole('button', { name: '추가' }));

    expect(useWorkspaceStore.getState().store.slots).toHaveLength(2);
    expect(useUiStore.getState().subStep.subject).toBe('setup');
  });

  it('1. 기준 입력 탭에서 기존에 평어를 생성했던 슬롯을 불러오면 2. 생성 결과·모음 탭으로 전환된다', () => {
    const multiSlotStore: ProjectStoreV3 = {
      version: 3,
      activeSlotId: 'slot_empty',
      slots: [
        {
          id: 'slot_empty',
          name: '1학기 과학 (빈 슬롯)',
          updatedAt: '2026-12-24T00:00:00.000Z',
          snapshot: { gradeLevel: 5, subjectResults: [], tempSubjectResults: [] },
        },
        {
          id: 'slot_with_results',
          name: '1학기 국어 (생성 완료)',
          updatedAt: '2026-12-24T00:01:00.000Z',
          snapshot: {
            gradeLevel: 5,
            subjectResults: [makeResult('r1', '읽기 자료의 핵심을 정확히 정리하여 발표함.')],
          },
        },
        {
          id: 'slot_with_temp_only',
          name: '1학기 사회 (통합 모음)',
          updatedAt: '2026-12-24T00:02:00.000Z',
          snapshot: {
            gradeLevel: 5,
            subjectResults: [],
            tempSubjectResults: [makeResult('t1', '지역 사회의 변화 과정을 탐구하여 보고서로 정리함.')],
          },
        },
      ],
    };

    useWorkspaceStore.setState({
      ...snapshotToFields(multiSlotStore.slots[0].snapshot),
      store: multiSlotStore,
    });
    useUiStore.setState({
      workspace: 'subject',
      subStep: { subject: 'setup', behavior: 'setup', creative: 'setup', tools: 'similar' },
    });

    render(<StudioHeader darkMode={false} onToggleDarkMode={vi.fn()} />);

    // 생성 결과가 있는 국어 슬롯 선택 -> result 탭
    fireEvent.click(screen.getByRole('button', { name: /1학기 과학/ }));
    fireEvent.click(screen.getByRole('button', { name: '1학기 국어 (생성 완료)' }));
    expect(useUiStore.getState().subStep.subject).toBe('result');

    // 다시 빈 슬롯 선택 -> setup 탭
    fireEvent.click(screen.getByRole('button', { name: /1학기 국어/ }));
    fireEvent.click(screen.getByRole('button', { name: '1학기 과학 (빈 슬롯)' }));
    expect(useUiStore.getState().subStep.subject).toBe('setup');

    // 통합 보관함(tempSubjectResults)만 있는 사회 슬롯 선택 -> result 탭
    fireEvent.click(screen.getByRole('button', { name: /1학기 과학/ }));
    fireEvent.click(screen.getByRole('button', { name: '1학기 사회 (통합 모음)' }));
    expect(useUiStore.getState().subStep.subject).toBe('result');
  });

  it('현재 슬롯 삭제 시 전환된 슬롯의 평어 유무에 맞춰 기본 탭이 설정된다', () => {
    const store: ProjectStoreV3 = {
      version: 3,
      activeSlotId: 'slot_b',
      slots: [
        {
          id: 'slot_a',
          name: '1학기 국어',
          updatedAt: '2026-12-24T00:00:00.000Z',
          snapshot: {
            gradeLevel: 5,
            subjectResults: [makeResult('r1', '토의 과정에 적극적으로 참여하여 의견을 나눔.')],
          },
        },
        {
          id: 'slot_b',
          name: '1학기 수학',
          updatedAt: '2026-12-24T00:01:00.000Z',
          snapshot: { gradeLevel: 5, subjectResults: [] },
        },
      ],
    };

    useWorkspaceStore.setState({
      ...snapshotToFields(store.slots[1].snapshot),
      store,
    });
    useUiStore.setState({
      subStep: { subject: 'setup', behavior: 'setup', creative: 'setup', tools: 'similar' },
    });

    useWorkspaceStore.getState().deleteProjectSlot('slot_b');

    expect(useWorkspaceStore.getState().store.activeSlotId).toBe('slot_a');
    expect(useUiStore.getState().subStep.subject).toBe('result');
  });
});
