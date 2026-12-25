# 실사용자 테스트 기반 UX·신뢰성 개선 계획 (QA_UX_IMPROVEMENTS_PLAN)

> 작성일: 2026-12-25  
> 대상: 생기부 스튜디오 (`school-grades-studio`)  
> 검증 방식: 실제 브라우저(ego-browser) 데스크톱(947×886) · 모바일(390×844) 전 워크스페이스 실사용 시나리오 QA

---

## 1. 배경 및 목표

초등 교사 실무 흐름(랜딩 → 샘플 체험 → 교과평가 기준 입력·결과·빠른 복사·NEIS 확장 안내 → 행동발달 단일/일괄 → 창의적 체험활동 → 문장 도우미 → NEIS 종합일람표 검수·매트릭스·확인서 → 모바일 반응형)을 실제 브라우저에서 직접 수행하며 발견한 **신뢰성·레이아웃·UX 마찰·일관성 개선점 12건**을 우선순위(P0~P2)에 따라 일괄 구현하고, 단위 테스트·빌드·브라우저 재검증 후 배포한다.

---

## 2. 개선 항목별 상세 구현 계획

### P0 · 신뢰성 및 레이아웃 깨짐 수정

#### 1) 종합일람표 개인정보·임시저장 안내 문구 정합성 개선
- **대상 파일**: `src/components/workspaces/audit/AuditUploadPanel.tsx`
- **문제**: 업로드 화면 배너에는 *"IndexedDB/localStorage에 남기지 않고 현재 탭을 닫으면 자동 소멸됩니다"*라고 안내하지만, 실제 기본 동작(`auditSessionDb.ts`)은 익명화된 검수 진행 상태를 IndexedDB에 자동 임시저장한다.
- **구현**:
  - 성명 등 개인정보 열과 원본 표는 로드 즉시 폐기됨을 명시하고, 익명화된 검수 진행 상태는 이어하기를 위해 브라우저 IndexedDB에 임시저장되며 `공용 PC 보안 모드` 또는 `임시저장 끄기` 설정 시 탭 종료와 함께 자동 소멸됨을 정확히 안내한다.

#### 2) 모바일(390px) 상단 헤더·랜딩 헤더 레이아웃 충돌 해결
- **대상 파일**: `src/components/layout/StudioHeader.tsx`, `src/components/common/ProjectSlotSwitcher.tsx`, `src/components/layout/GradeSelectionScreen.tsx`
- **문제**: 390px 화면에서 `StudioHeader` 좌측 브레드크럼과 우측 유틸리티 버튼이 물리적으로 겹치며, 하단 5개 작업 탭 우측 배지가 가장자리에 걸린다. 랜딩 헤더 버튼은 2줄(`업데이/트 내역`)로 줄바꿈된다.
- **구현**:
  - `StudioHeader` 좌측 브레드크럼에 `flex-1 min-w-0 overflow-hidden`을 적용하고, `ProjectSlotSwitcher` 트리거의 모바일 최대 폭을 조정(`max-w-[116px] sm:max-w-[190px]`).
  - 모바일(<640px)에서 공간이 부족한 `⌘K`·`글자크기` 버튼은 상단 1행에서 숨기고 `도구` 드롭다운 메뉴 안에서도 실행할 수 있게 배치해 기능 접근성을 유지한다.
  - 하단 5개 탭 바는 모바일 패딩/간격을 컴팩트하게(`px-1 sm:px-3.5 gap-1`) 조정해 배지 잘림을 없앤다.
  - `GradeSelectionScreen` 헤더 유틸리티 버튼에 `whitespace-nowrap`을 추가한다.

#### 3) 로컬 품질 코칭 점수에 NEIS 금지어·유의 표현 반영
- **대상 파일**: `src/types/neis.ts`, `src/utils/qualityCoach.ts`, `src/components/common/QualityCoachBadge.tsx`
- **문제**: NEIS 기재 유의어·금지어가 4건 감지된 문장도 구체적 행동 동사가 3개 이상이면 `품질 98점 (우수)`으로 표시되어 검수 경고와 모순된다.
- **구현**:
  - `CoachIssue['category']`에 `'NEIS 기재 유의'` 추가.
  - `analyzeSentenceQuality(rawText, customRules?)`에서 `checkNeisWarnings(text, customRules)`를 수행해 `error` 위반 시 감점 및 최대 점수 68점(`보완 추천`), `warn` 위반 시 감점 및 최대 점수 79점(`양호`)으로 제한한다.
  - `QualityCoachBadge`에서 `useSettingsStore`의 `customRules`를 전달해 커스텀 금지어 사전도 코칭 점수에 즉시 반영되도록 연동한다.

---

### P1 · 핵심 실사용 UX 마찰 개선

#### 4) 하단 플로팅 액션바(`StickyActionBar`) 포커스/스크롤 가림 방지
- **대상 파일**: `src/index.css`, `src/components/workspaces/subject/SubjectSetupView.tsx`, `src/components/workspaces/behavior/BehaviorSetupView.tsx`, `src/components/workspaces/creative/CreativeSetupView.tsx`
- **구현**:
  - `html`에 `scroll-padding-top: 7.5rem; scroll-padding-bottom: 6.5rem;` 추가해 키보드 포커스 및 `scrollIntoView` 시 상단 헤더·하단 플로팅 바 뒤로 요소가 가려지지 않게 한다.
  - 설정 화면 하단에 충분한 여백(`pb-4`)을 확보한다.

#### 5) API 키 미설정 시 원클릭 설정 동선 연결
- **대상 파일**: `src/types/neis.ts`, `src/components/common/ToastBanner.tsx`, `src/stores/useUiStore.ts`
- **구현**:
  - `ToastMessage`에 선택적 `action?: { label: string; onClick: () => void }` 필드를 추가하고 `ToastBanner`에서 액션 버튼을 렌더링한다.
  - `useUiStore.setToast`에서 API 키 미설정 에러 메시지가 표시될 때 별도 `action`이 없으면 자동으로 `{ label: 'API 키 설정', onClick: () => get().setShowApiKeyModal(true) }`을 연결해 모든 워크스페이스에서 원클릭으로 모달을 열 수 있게 한다.

#### 6) 행동발달 결과 화면 문장 선택·합치기 UX 개선
- **대상 파일**: `src/components/workspaces/behavior/BehaviorResultView.tsx`, `src/components/workspaces/behavior/BehaviorWorkspace.tsx`
- **구현**:
  - 개별 행동발달 문장 카드에 선택 체크박스를 추가(기본 전체 선택, 개별 선택/해제 가능)하고, 버튼 문구를 **`선택 문장 하나로 이어 붙이기 (선택 N/전체 M)`**로 명확화한다.
  - 체크된 문장만 종합의견으로 이어 붙이도록 `onCombine`과 연동한다.
  - 개별 문장 카드에서도 NEIS 유의어가 감지되면 하이라이트 안내를 직관적으로 확인할 수 있게 보완한다.

#### 7) NEIS 확장프로그램 설치 모달 방향 문구 수정
- **대상 파일**: `src/components/modals/NeisExtensionGuideModal.tsx`
- **구현**: 1단계 설명 문구의 *"아래 초록색 다운로드 버튼을 눌러"*를 버튼 실제 위치에 맞게 *"위 초록색 다운로드 버튼을 눌러"*로 수정한다.

#### 8) 종합일람표 대시보드·확인서 수치 기준 통일 및 아이콘 보정
- **대상 파일**: `src/components/workspaces/audit/AuditDashboardHeader.tsx`, `src/components/workspaces/audit/AuditCertificateModal.tsx`
- **구현**:
  - `AuditDashboardHeader`: 전출생 제외 기준(`activeRecordsCount`, `activeStudentCount`, `transferStudentCount`)으로 `AI 심층 완료` 분모를 확인서와 일치시키고, `띄어쓰기·서식` 카드의 부제는 해당 카테고리 내 자동 교정 가능 건수를 표기해 카드 총합보다 큰 숫자가 노출되는 혼동을 없앤다.
  - `AuditCertificateModal`: `재적 N명(전출 M명 제외)`으로 표기를 명확화하고, 필수 오류가 남아있을 때(`!isCleanPass`) `CheckCircle2` 대신 `AlertTriangle` 아이콘을 표시한다.

#### 9) 교과평가 일괄 보정 툴바(`BatchAuditBar`) 버튼 위계 정리
- **대상 파일**: `src/components/common/BatchAuditBar.tsx`
- **구현**:
  - `문제 문장 일괄 보정` 버튼에 총 대상 건수(`문제 문장 일괄 보정 (N)`)를 표기한다.
  - 2개 이상 유형이 동시에 감지되어 3개 보정 버튼이 함께 노출될 때는 `문제 문장 일괄 보정 (N)`을 주(solid indigo) CTA로 두고, 개별 유형 버튼(`유의 표현 일괄 순화`, `내용 중복 일괄 해소`)은 보조(outline/tinted) 스타일로 위계를 분리한다. (단일 유형만 존재할 때는 기존 강조 스타일 유지)

---

### P2 · 가독성·편의성·모바일 폴리싱

#### 10) 유의어 물결 하이라이트 주변 조사 띄어쓰기 착시 완화
- **대상 파일**: `src/index.css`
- **구현**: `.neis-mark-error`, `.neis-mark-warn`, `.audit-issue-info`의 좌우 패딩을 `padding: 0 1px;`로 축소해 한글 조사(`리더십과`)가 띄어 쓴 것처럼 벌어지는 착시를 줄인다.

#### 11) 교과평가 결과 보기 전환 & 종합일람표 상단 요약 접기
- **대상 파일**: `src/components/workspaces/subject/SubjectResultView.tsx`, `src/components/workspaces/audit/AuditDashboardHeader.tsx`
- **구현**:
  - `SubjectResultView`: `xl` 미만 화면에서 `1. 생성 목록` / `2. 통합 보관함` 이중 중첩 스크롤 피로를 줄이기 위해 빠른 보기 전환(`함께 보기` / `생성 목록` / `통합 보관함`)을 제공한다(기본 `함께 보기` 유지).
  - `AuditDashboardHeader`: 6개 KPI 요약 카드를 접고 펼칠 수 있는 컴팩트 토글(`요약 접기` / `요약 펼치기`)을 추가해 검수 카드 영역의 가시성을 높인다.

#### 12) 세부 화면 일관성 및 모바일 표 대응
- **대상 파일**: `src/components/workspaces/creative/CreativeSetupView.tsx`, `src/components/workspaces/tools/SimilarSentenceView.tsx`, `src/components/workspaces/audit/AuditCardHeader.tsx`, `src/components/workspaces/behavior/BehaviorBatchView.tsx`
- **구현**:
  - `CreativeSetupView`: `동일 활동 적용`에서 최대 선택 개수 도달 시 비활성화 이유와 해제/전환 방법을 1줄 안내로 표시한다.
  - `SimilarSentenceView`: 내보내기 버튼을 `누가기록 나누기`와 동일한 레이블 버튼(`엑셀(.xlsx)`, `한글(.hwpx)`)으로 통일하고, 결과 0건일 때 `disabled` 처리하며 CTA 버튼 톤을 `violet` 워크스페이스와 조화롭게 정비한다.
  - `AuditCardHeader`: 다크 모드 `복사` 버튼의 고대비 순백(`dark:bg-slate-100`)을 차분한 다크 표면 톤(`dark:bg-slate-700 dark:text-white`)으로 조정한다.
  - `BehaviorBatchView`: 표 컨테이너에 `overflow-x-auto`와 `min-w-[540px]`, 헤더·번호 셀 `whitespace-nowrap`을 적용해 모바일에서 세로 글자 쪼개짐을 방지하고 `관찰 메모` 열을 스크롤로 편집할 수 있게 한다.

---

## 3. 검증 및 배포 계획

1. 단위/컴포넌트 테스트 보강 (`qualityCoach.test.ts`, `SubjectResultView.test.tsx`, `SummaryAuditWorkspace.test.tsx` 등)
2. `npm run check` (`lint` + `typecheck` + `test` + `build`) 100% 통과 확인
3. `ego-browser`로 데스크톱 & 모바일(390px) 재검증 후 세션/서버 정리
4. `src/data/changelog.ts` 업데이트, Git 커밋 및 `origin/main` 푸시 → GitHub Actions Pages 배포 완료 확인
