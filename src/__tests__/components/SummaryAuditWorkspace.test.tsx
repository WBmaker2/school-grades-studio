// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SummaryAuditWorkspace } from '../../components/workspaces/audit/SummaryAuditWorkspace';
import { useAuditStore } from '../../stores/useAuditStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';

describe('NEIS 종합일람표 검수 워크스페이스 UI', () => {
  afterEach(() => {
    cleanup();
    useAuditStore.getState().clearSession();
    useWorkspaceStore.setState({ gradeLevel: null });
  });

  it('개인정보 즉시 폐기 안내를 표시하고, 샘플 로드 -> 2칸 공백 시각화 -> 공백·서식 일괄 수정이 동작한다', () => {
    useWorkspaceStore.setState({ gradeLevel: 5 });

    render(
      <SummaryAuditWorkspace
        config={{
          apiKey: '',
          model: 'gemini-3.5-flash-lite',
        }}
      />,
    );

    // 1) 초기 업로드 화면에 개인정보 즉시 완전 폐기 안내 표시
    expect(screen.getByText(/학생 성명 열 로드 즉시 완전 폐기/i)).toBeInTheDocument();

    // 2) 샘플 종합일람표 체험 클릭
    fireEvent.click(screen.getByRole('button', { name: /샘플 종합일람표로 체험하기/i }));

    // 3) 개인정보 폐기 배너 및 2칸 공백 마커(··) 표시 확인
    expect(screen.getByText(/개인정보 보호 적용됨/i)).toBeInTheDocument();
    expect(screen.getByText(/성명 열 완전 폐기/i)).toBeInTheDocument();
    expect(screen.getAllByText('··').length).toBeGreaterThan(0);

    // 4) 공백·서식 오류 일괄 수정 실행 후 2칸 공백 마커가 모두 정리됨
    const fixAllBtn = screen.getByRole('button', { name: /공백·서식 오류 일괄 수정/i });
    fireEvent.click(fixAllBtn);
    expect(screen.queryByText('··')).not.toBeInTheDocument();

    // 5) '필수 수정' 필터 전환 동작 확인
    fireEvent.click(screen.getByRole('button', { name: '필수 수정' }));
    expect(screen.getByText(/과목 내용 불일치 의심/i)).toBeInTheDocument();

    // 6) 학급 매트릭스 히트맵 뷰 전환 및 미니 복사 창 버튼 노출 확인
    expect(screen.getByRole('button', { name: /미니 복사 창/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /학급 매트릭스/i }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    // 매트릭스 셀 클릭 시 카드 목록으로 자동 복귀
    fireEvent.click(screen.getAllByRole('button', { name: /오류 \d+/i })[0]);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
