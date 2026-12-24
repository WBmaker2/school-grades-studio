// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ChangelogModal } from '../../components/modals/ChangelogModal';
import { CHANGELOG_ENTRIES } from '../../data/changelog';

describe('업데이트 내역 오버레이 팝업 모달', () => {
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
  });

  it('날짜별 업데이트 내역을 최신순으로 렌더링하고 닫기 버튼을 처리한다', () => {
    const onClose = vi.fn();
    render(<ChangelogModal open onClose={onClose} />);

    expect(screen.getByRole('heading', { name: '업데이트 내역' })).toBeInTheDocument();
    expect(screen.getByText('2026.12.24')).toBeInTheDocument();
    expect(screen.getByText('2026.12.05')).toBeInTheDocument();
    expect(screen.getByText('최신')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('모방·벤치마크 관련 표현을 일절 포함하지 않는다', () => {
    const fullText = CHANGELOG_ENTRIES.flatMap((g) => [
      g.date,
      g.title,
      ...g.items.map((i) => i.text),
    ]).join('\n');

    expect(fullText).not.toMatch(/모방|벤치마크|벤치마킹|클론|베꼈|참고\s*사이트/i);
  });
});
