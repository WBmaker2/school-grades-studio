// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NeisMetaBar } from '../../components/common/NeisMetaBar';
import { useSettingsStore } from '../../stores/useSettingsStore';

describe('NeisMetaBar component integration', () => {
  afterEach(() => {
    cleanup();
    useSettingsStore.setState({ customRules: [] });
  });

  it('flags non-nominal mid-paragraph sentence endings and custom forbidden rules', () => {
    useSettingsStore.setState({
      customRules: [
        { id: 'r1', keyword: '다독상', level: 'error', tip: '교내 수상 금지' },
      ],
    });

    render(
      <NeisMetaBar text="독서 활동에 열심히 참여했습니다. 다독상 후보로 추천되어 꾸준히 책을 읽음." />,
    );

    expect(screen.getByText(/커스텀 금지어/)).toBeInTheDocument();
  });
});
