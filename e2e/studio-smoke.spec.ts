import { expect, test } from '@playwright/test';

test.describe('생기부 스튜디오 핵심 여정 스모크 E2E', () => {
  test('샘플 체험 → 금지어 팝오버·품질 코칭 → 빠른 복사 → 커맨드 팔레트(⌘K) → 프리셋 공유', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. 학년 선택 화면(랜딩)에서 '생기부 스튜디오' 로고, 3단계 가이드 및 샘플 체험 버튼 확인
    await expect(page.getByRole('button', { name: '생기부 스튜디오 랜딩 페이지로 이동' })).toContainText(
      '생기부 스튜디오',
    );
    await expect(page.getByText('무료 API 키 연결')).toBeVisible();
    const demoBtn = page.getByRole('button', { name: /샘플|체험/ });
    await demoBtn.first().click();

    // 2. 교과평가 결과 화면 진입, 검수 바 및 로컬 품질 코칭 배지 확인
    await expect(page.getByText(/검수 필요/)).toBeVisible();
    await expect(page.getByRole('button', { name: /품질 \d+점/ }).first()).toBeVisible();

    // 3. 인라인 금지어 클릭 시 상세 팝오버 표시 확인
    const warningMark = page.locator('mark').first();
    if (await warningMark.isVisible()) {
      await warningMark.click();
      await expect(page.getByRole('dialog', { name: '기재 유의 표현 상세 안내' })).toBeVisible();
      await page.keyboard.press('Escape');
    }

    // 4. 통합 보관함으로 합치기 -> 나이스 빠른 복사 -> 미니 창 띄우기 버튼 확인
    await page.getByRole('button', { name: /통합 보관함으로 합치기/ }).click();
    await page.getByRole('button', { name: /나이스 빠른 복사/ }).click();
    await expect(page.getByRole('button', { name: /미니 창 띄우기/ })).toBeVisible();

    // 5. 커맨드 팔레트(Ctrl+K) 열어 초성 검색으로 동학년 프리셋 공유 모달 실행
    await page.keyboard.press('Control+k');
    const cmdInput = page.getByLabel('빠른 명령 검색');
    await expect(cmdInput).toBeVisible();
    await cmdInput.fill('동학년');
    await cmdInput.press('Enter');
    await expect(page.getByText('동학년 협업 프리셋 공유')).toBeVisible();
    await page.keyboard.press('Escape');

    // 6. 교과평가 기준 입력으로 이동: 기본 3단계 확인 -> 5단계 전환 -> 평가표 불러오기 사용법 모달 확인
    await page.getByRole('tab', { name: /1\. 기준 입력/ }).click();
    await expect(page.getByRole('button', { name: '3단계' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '5단계' }).click();
    await expect(page.getByRole('button', { name: '5단계' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '평가표 불러오기 사용법' }).click();
    await expect(page.getByText('평가표 불러오기 사용 방법')).toBeVisible();
    await expect(page.getByRole('button', { name: /샘플 평가표/ })).toBeVisible();
    await page.keyboard.press('Escape');

    // 7. 행동발달 학급 일괄(표)로 이동하여 학생 수를 8명, 9명으로 직접 지정
    await page.getByRole('button', { name: /행동발달/ }).first().click();
    await page.getByRole('tab', { name: /3\. 학급 일괄/ }).click();
    const countInput = page.getByLabel('학생 수 직접 입력');
    await countInput.fill('8');
    await countInput.press('Enter');
    await expect(page.getByText(/학급 전체 행동발달 표 \(8명/)).toBeVisible();
    await countInput.fill('9');
    await page.getByRole('button', { name: '적용', exact: true }).click();
    await expect(page.getByText(/학급 전체 행동발달 표 \(9명/)).toBeVisible();

    // 8. 상단 왼쪽 '생기부 스튜디오' 클릭 시 랜딩 페이지로 복귀 및 최근 작업 이어하기 유지 확인
    await page.getByRole('button', { name: '생기부 스튜디오 랜딩 페이지로 이동' }).click();
    await expect(page.getByText('담당 학년을 선택하고')).toBeVisible();
    await expect(page.getByText('최근 작업 바로 이어하기')).toBeVisible();
  });
});
