// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickCopyList } from '../../components/common/QuickCopyList';

describe('QuickCopyList component integration', () => {
  afterEach(() => cleanup());

  it('supports keyboard ArrowDown/Enter copying and shows Document PiP mini window button', () => {
    const onCopySingle = vi.fn();
    const onCopyAll = vi.fn();

    render(
      <QuickCopyList
        items={[
          { key: '1', copyKey: 'k1', studentNo: 1, text: '첫 번째 학생 기록임.' },
          { key: '2', copyKey: 'k2', studentNo: 2, text: '두 번째 학생 기록임.' },
        ]}
        byteLimit={1500}
        copiedIds={{ k1: true }}
        onCopySingle={onCopySingle}
        onCopyAll={onCopyAll}
      />,
    );

    expect(screen.getByText('복사 진행률 1/2명 (50%)')).toBeInTheDocument();
    expect(screen.getByText('미니 창 띄우기')).toBeInTheDocument();

    const listbox = screen.getByRole('listbox');
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    fireEvent.keyDown(listbox, { key: 'Enter' });
    expect(onCopySingle).toHaveBeenCalledWith('두 번째 학생 기록임.', 'k2');
  });
});
