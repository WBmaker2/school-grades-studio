import { expect, test } from '@playwright/test';

test.describe('vibehong 생기부 스튜디오 핵심 여정 스모크 E2E', () => {
  test('샘플 체험 → NEIS 검수 확인 → 나이스 빠른 복사 → 프리셋 공유 모달 열기', async ({ page }) => {
    await page.goto('/');

    // 1. 학년 선택 화면에서 샘플 체험 버튼 클릭
    const demoBtn = page.getByRole('button', { name: /샘플|체험/ });
    await expect(demoBtn.first()).toBeVisible();
    await demoBtn.first().click();

    // 2. 교과평가 결과 화면 진입 및 검수 필요 바 확인
    await expect(page.getByText(/검수 필요/)).toBeVisible();

    // 3. 통합 보관함으로 합치기 -> 나이스 빠른 복사 모드 전환 -> 미니 창 띄우기 버튼 확인
    await page.getByRole('button', { name: /통합 보관함으로 합치기/ }).click();
    await page.getByRole('button', { name: /나이스 빠른 복사/ }).click();
    await expect(page.getByRole('button', { name: /미니 창 띄우기/ })).toBeVisible();

    // 4. 동학년 프리셋 공유 모달 열기
    await page.getByRole('button', { name: /공유/ }).first().click();
    await expect(page.getByText('동학년 협업 프리셋 공유')).toBeVisible();
  });
});
