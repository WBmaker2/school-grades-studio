// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HighlightedNeisText } from '../../components/common/HighlightedNeisText';

describe('HighlightedNeisText inline warning popover', () => {
  afterEach(() => cleanup());

  it('opens an inline detail popover with quick sanitize action when clicking a highlighted term', () => {
    const onQuickSanitize = vi.fn();
    render(
      <HighlightedNeisText
        text="수학 경시대회 준비에 참여하며 적극적으로 문제를 해결함."
        onQuickSanitize={onQuickSanitize}
      />,
    );

    const mark = screen.getByText('경시대회');
    fireEvent.click(mark);

    expect(screen.getByRole('dialog', { name: '기재 유의 표현 상세 안내' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('순화하기'));
    expect(onQuickSanitize).toHaveBeenCalledTimes(1);
  });
});
