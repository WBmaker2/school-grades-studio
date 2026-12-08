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

  it('reveals advanced model & 429 auto-fallback controls when expanded and saves them', () => {
    const onSaveKey = vi.fn();
    const onChangeModelSettings = vi.fn();
    const onClose = vi.fn();

    render(
      <ApiKeyModal
        open={true}
        onClose={onClose}
        apiKey="AIzaSyExistingKey"
        storageMode="local"
        onSaveKey={onSaveKey}
        preferredModel="gemini-3.5-flash-lite"
        enableAutoFallback={false}
        onChangeModelSettings={onChangeModelSettings}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /고급 모델 설정/ }));
    const select = screen.getByLabelText(/기본 생성·검수 모델 선택/);
    fireEvent.change(select, { target: { value: 'gemini-3.8-flash' } });

    const fallbackCheckbox = screen.getByLabelText(/429 한도 초과 시 보조 모델 자동 폴백 허용/);
    fireEvent.click(fallbackCheckbox);

    fireEvent.click(screen.getByText('저장하기'));
    expect(onChangeModelSettings).toHaveBeenCalledWith('gemini-3.8-flash', true);
    expect(onSaveKey).toHaveBeenCalledWith('AIzaSyExistingKey', 'local');
  });
});
