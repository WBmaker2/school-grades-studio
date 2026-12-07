// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GradeSelectionScreen } from '../../components/layout/GradeSelectionScreen';
import { StudioHeader } from '../../components/layout/StudioHeader';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';

describe('생기부 스튜디오 브랜드 제목 및 랜딩 복귀 내비게이션', () => {
  afterEach(() => {
    cleanup();
    useUiStore.setState({ showLanding: false, headerFolded: false });
    useWorkspaceStore.setState({ gradeLevel: null });
  });

  it('랜딩 페이지 왼쪽 위에 생기부 스튜디오 제목을 표시하고 클릭 시 홈 이동 핸들러를 호출한다', () => {
    const onGoHome = vi.fn();
    render(
      <GradeSelectionScreen
        onSelectGrade={vi.fn()}
        onStartDemo={vi.fn()}
        onResumeSlot={vi.fn()}
        onGoHome={onGoHome}
        darkMode={false}
        onToggleDarkMode={vi.fn()}
        hasApiKey={false}
        onOpenApiKey={vi.fn()}
      />,
    );

    const logoBtn = screen.getByRole('button', { name: '생기부 스튜디오 랜딩 페이지로 이동' });
    expect(logoBtn).toHaveTextContent('생기부 스튜디오');
    expect(screen.queryByText(/vibehong/i)).not.toBeInTheDocument();

    fireEvent.click(logoBtn);
    expect(onGoHome).toHaveBeenCalledTimes(1);
  });

  it('스튜디오 헤더의 생기부 스튜디오 클릭 시 학년 데이터를 유지한 채 랜딩 페이지로 돌아간다', () => {
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    useWorkspaceStore.setState({ gradeLevel: 5 });
    useUiStore.setState({ showLanding: false, headerFolded: false });

    render(<StudioHeader darkMode={false} onToggleDarkMode={vi.fn()} />);

    const logoBtn = screen.getByRole('button', { name: '생기부 스튜디오 랜딩 페이지로 이동' });
    expect(logoBtn).toHaveTextContent('생기부 스튜디오');

    fireEvent.click(logoBtn);
    expect(useUiStore.getState().showLanding).toBe(true);
    expect(useWorkspaceStore.getState().gradeLevel).toBe(5);

    scrollSpy.mockRestore();
  });
});
