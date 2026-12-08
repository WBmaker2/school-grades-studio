import { expect, test } from '@playwright/test';

test.describe('NEIS 종합일람표 오류·문법·띄어쓰기 검수 E2E', () => {
  test('랜딩 바로가기 → 개인정보 즉시 폐기 안내 → 샘플 로드 → 2칸 공백 마커 → 일괄 수정 → Diff 비교 → 익명 임시저장 복원 및 즉시 파기', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. 랜딩 페이지에서 'NEIS 종합일람표 바로 검수하기' 클릭
    await page.getByRole('button', { name: /NEIS 종합일람표 바로 검수하기/ }).click();

    // 2. 5번째 독립 탭 활성화 및 개인정보 즉시 완전 폐기 안내 카드 확인
    await expect(
      page.getByRole('heading', { name: 'NEIS 종합일람표 오류·문법·띄어쓰기 검수' }),
    ).toBeVisible();
    await expect(page.getByText(/학생 성명 열 로드 즉시 완전 폐기/)).toBeVisible();

    // 3. 샘플 종합일람표 로드
    await page.getByRole('button', { name: /API 키 없이 샘플 종합일람표로 체험하기/ }).click();
    await expect(page.getByText(/개인정보 보호 적용됨/)).toBeVisible();
    await expect(page.getByText(/학생 번호 기준 익명 검수/)).toBeVisible();

    // 4. 2칸 공백 마커(··)가 시각화되어 표시되는지 확인
    const spaceMarkers = page.locator('.audit-space-mark');
    await expect(spaceMarkers.first()).toBeVisible();

    // 5. 공백·서식 오류 일괄 수정 클릭 -> 2칸 공백 마커 사라짐 & Diff 비교 가능
    await page.getByRole('button', { name: /공백·서식 오류 일괄 수정/ }).click();
    await expect(spaceMarkers).toHaveCount(0);

    // 6. 수정된 첫 카드에서 [비교] 버튼 클릭 시 del/ins Diff 표시 확인
    await page.getByRole('button', { name: '비교', exact: true }).first().click();
    await expect(page.locator('del').first()).toBeVisible();

    // 6-b. 학급 매트릭스 히트맵 전환 & 결재용 검수 확인서 모달 열기 확인
    await page.getByRole('button', { name: /학급 매트릭스/ }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await page.getByRole('button', { name: /검수 확인서 출력/ }).click();
    await expect(page.getByText('NEIS 종합일람표 검수 완료 요약 확인서')).toBeVisible();
    await page.keyboard.press('Escape');

    // 7. 익명 임시저장 완료(디바운스 600ms) 후 새로고침 시 수정된 검수 세션 자동 복원 확인
    await expect(page.getByText(/익명 임시저장 \d{2}:\d{2}/)).toBeVisible({ timeout: 5000 });
    await page.reload();
    await page.getByRole('button', { name: /종합일람표 검수|일람표|검수 이어하기/ }).first().click();
    await expect(page.getByText(/개인정보 보호 적용됨/)).toBeVisible();
    await expect(spaceMarkers).toHaveCount(0);

    // 8. '임시저장 끄기' 클릭 후 새로고침 시 저장소에 남지 않고 초기화됨을 확인
    await page.getByRole('button', { name: '임시저장 끄기' }).click();
    await expect(page.getByText(/메모리 전용 \(임시저장 꺼짐\)/)).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: /종합일람표 검수|일람표/ }).first().click();
    await expect(page.getByText(/NEIS 종합일람표 파일을 여기에 놓거나/)).toBeVisible();
  });
});
