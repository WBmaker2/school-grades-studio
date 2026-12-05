import { expect, test } from '@playwright/test';

test.describe('vibehong 생기부 스튜디오 핵심 여정 스모크 E2E', () => {
  test('샘플 체험 → 금지어 팝오버·품질 코칭 → 빠른 복사 → 커맨드 팔레트(⌘K) → 프리셋 공유', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. 학년 선택 화면에서 3단계 가이드 및 샘플 체험 버튼 클릭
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
  });
});
