// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NeisExtensionGuideModal } from '../../components/modals/NeisExtensionGuideModal';
import { QuickCopyList } from '../../components/common/QuickCopyList';

describe('NeisExtensionGuideModal & QuickCopyList install entry', () => {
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
    delete document.documentElement.dataset.sgNeisExtension;
    vi.restoreAllMocks();
  });

  it('renders ZIP download link, browser address copy buttons, and 5-step install guide', () => {
    const onClose = vi.fn();
    render(<NeisExtensionGuideModal open={true} onClose={onClose} />);

    expect(screen.getByText('NEIS 순차 자동입력 확장프로그램 설치')).toBeInTheDocument();
    expect(screen.getByText('미설치')).toBeInTheDocument();

    const dlLink = screen.getByRole('link', { name: /확장프로그램 다운로드/i });
    expect(dlLink).toHaveAttribute('download', 'neis-autofill-extension.zip');
    expect(dlLink.getAttribute('href')).toContain('neis-autofill-extension.zip');

    expect(screen.getByRole('button', { name: 'Chrome 주소 복사' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edge 주소 복사' })).toBeInTheDocument();
    expect(screen.getByText('확장프로그램 ZIP 파일 다운로드')).toBeInTheDocument();
    expect(screen.getByText('새로고침 후 NEIS 1번 입력칸 클릭')).toBeInTheDocument();
  });

  it('shows connected badge when extension version is detected', () => {
    document.documentElement.dataset.sgNeisExtension = '0.1.0';
    render(<NeisExtensionGuideModal open={true} onClose={vi.fn()} />);

    expect(screen.getByText('연결됨 v0.1.0')).toBeInTheDocument();
  });

  it('opens install guide modal from QuickCopyList toolbar button', () => {
    render(
      <QuickCopyList
        items={[{ key: '1', copyKey: 'k1', studentNo: 1, text: '학생 기록 테스트임.' }]}
        byteLimit={1500}
        copiedIds={{}}
        onCopySingle={vi.fn()}
        onCopyAll={vi.fn()}
      />,
    );

    const installBtn = screen.getByRole('button', { name: /자동입력 설치/i });
    fireEvent.click(installBtn);

    expect(screen.getByText('NEIS 순차 자동입력 확장프로그램 설치')).toBeInTheDocument();
  });
});
