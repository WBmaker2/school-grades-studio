// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../../components/modals/CommandPalette';
import { useUiStore } from '../../stores/useUiStore';

describe('CommandPalette component integration (Cmd/Ctrl+K + Korean choseong)', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.open = false;
    });
  });

  afterEach(() => {
    cleanup();
    useUiStore.setState({ showCommandPalette: false, showCustomRulesModal: false });
  });

  it('filters commands by Hangul choseong and executes on Enter', () => {
    useUiStore.setState({ showCommandPalette: true });
    render(<CommandPalette darkMode={false} onToggleDarkMode={vi.fn()} />);

    const input = screen.getByLabelText('빠른 명령 검색');
    fireEvent.change(input, { target: { value: 'ㄱㅈㅇ' } });
    expect(screen.getByText(/커스텀 금지어 사전/)).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(useUiStore.getState().showCustomRulesModal).toBe(true);
    expect(useUiStore.getState().showCommandPalette).toBe(false);
  });
});
