// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BehaviorBatchToolbar } from '../../components/workspaces/behavior/BehaviorBatchToolbar';

afterEach(cleanup);

describe('BehaviorBatchToolbar', () => {
  it('allows setting arbitrary student counts like 8 and 9 via input or steppers', () => {
    const onResize = vi.fn();
    render(
      <BehaviorBatchToolbar
        rowCount={10}
        showPasteBox={false}
        pasteDraft=""
        onTogglePasteBox={vi.fn()}
        onChangePasteDraft={vi.fn()}
        onApplyPaste={vi.fn()}
        onResize={onResize}
      />,
    );

    const input = screen.getByLabelText('학생 수 직접 입력');
    fireEvent.change(input, { target: { value: '8' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onResize).toHaveBeenCalledWith(8);

    fireEvent.change(input, { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(onResize).toHaveBeenCalledWith(9);

    fireEvent.click(screen.getByLabelText('학생 수 1명 줄이기'));
    expect(onResize).toHaveBeenCalledWith(9);
  });
});
