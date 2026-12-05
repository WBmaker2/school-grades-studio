// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiKeyModal } from '../../components/modals/ApiKeyModal';

describe('ApiKeyModal component integration', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.open = false;
    });
  });

  afterEach(() => cleanup());

  it('allows toggling public PC session storage mode when saving API key', () => {
    const onSaveKey = vi.fn();
    const onClose = vi.fn();

    render(
      <ApiKeyModal
        open={true}
        onClose={onClose}
        apiKey=""
        storageMode="local"
        onSaveKey={onSaveKey}
      />,
    );

    const input = screen.getByPlaceholderText(/AIzaSy/);
    fireEvent.change(input, { target: { value: 'AIzaSyTestKey12345' } });

    const sessionCheckbox = screen.getByRole('checkbox');
    fireEvent.click(sessionCheckbox);

    fireEvent.click(screen.getByText('저장하기'));
    expect(onSaveKey).toHaveBeenCalledWith('AIzaSyTestKey12345', 'session');
    expect(onClose).toHaveBeenCalled();
  });
});
