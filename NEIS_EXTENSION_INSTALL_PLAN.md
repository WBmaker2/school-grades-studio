# NEIS 자동입력 확장프로그램 배포·설치 안내 구현 및 추후 삭제 계획

> **목적**: Chrome 웹 스토어 공식 등록 전 단계에서, 일반 교사 사용자가 웹앱 안에서 **원클릭 ZIP 다운로드 + 5단계 설치 안내**로 `extension/neis-autofill` 확장프로그램을 쉽게 설치·사용할 수 있게 합니다.  
> **수명 주기**: 실제 NEIS 검증 및 Chrome 웹 스토어(및 Edge 애드온) 등록이 완료되면, 본 문서의 **「2. 추후 삭제·교체 계획」** 체크리스트에 따라 수동 ZIP 설치 안내 관련 파일과 코드를 깔끔하게 제거·단순화합니다.

---

## 1. 구현 계획 (현재 단계 — 수동 ZIP 설치 지원)

### 1-1. 확장프로그램 ZIP 자동 패키징 및 배포 설정
- **`scripts/pack-extension.mjs` 추가**
  - 기존 의존성(`jszip`)을 활용해 `extension/neis-autofill/` 전체를 `public/neis-autofill-extension.zip`으로 자동 압축 생성
  - 압축 내부 최상위에 `neis-autofill/` 폴더를 두어, 사용자가 압축을 풀었을 때 파일이 흩어지지 않고 **`neis-autofill` 폴더(안에 `manifest.json` 포함)**가 깔끔하게 생성되도록 구성
- **`package.json` 스크립트 연결**
  - `"pack:extension": "node scripts/pack-extension.mjs"` 추가
  - `"build"` 실행 전 자동으로 ZIP을 최신화(`npm run pack:extension && tsc -b && vite build`)하여 로컬 빌드와 GitHub Pages 배포 모두 항상 최신 확장프로그램을 제공
- **`vite.config.ts` PWA 예외 설정**
  - Workbox `navigateFallbackDenylist: [/\.zip$/i]` 추가 → PWA Service Worker가 `.zip` 파일 다운로드를 `index.html`로 가로채지 않도록 보호

### 1-2. 웹앱 브릿지 헬퍼 보강 (`src/utils/neisExtensionBridge.ts`)
- `getNeisExtensionZipUrl()` 유틸 추가
  - 메인 창의 `window.location.href` 기준으로 절대 URL(`new URL('neis-autofill-extension.zip', window.location.href).href`)을 계산
  - **중요**: Document Picture-in-Picture 미니 창(`about:blank`) 안에서도 상대 경로(`./`) 깨짐 없이 ZIP 다운로드가 정상 동작하도록 보장

### 1-3. 전용 설치 안내 모달 (`src/components/modals/NeisExtensionGuideModal.tsx`)
- 확장 연결 상태 배지 표시 (`연결됨 v0.1.0` / `미설치`)
- 원클릭 **[📦 확장프로그램 다운로드 (.zip)]** 버튼
- 브라우저 주소창 붙여넣기용 **[Chrome 주소 복사 (`chrome://extensions`)]** · **[Edge 주소 복사 (`edge://extensions`)]** 버튼
- **5단계 번호 체크리스트**:
  1. 위 버튼으로 `.zip` 파일 다운로드
  2. 내려받은 파일 우클릭 → **압축 풀기**
  3. 크롬(`chrome://extensions`) 또는 엣지(`edge://extensions`) 주소창에 붙여넣고 이동
  4. 우측 상단(엣지는 좌측) **개발자 모드** 켜기 → **[압축해제된 확장 프로그램 로드]** 클릭 → 압축 푼 **`neis-autofill` 폴더(`manifest.json`이 보이는 폴더)** 선택
  5. 생기부 스튜디오와 NEIS 탭을 **새로고침(F5)** 후 미니 창 **[⚡ 자동입력]** 클릭
- 흔한 실수 방지 팁(압축 파일 `.zip` 그대로 선택 금지, `manifest.json` 위치 안내) 및 개인정보 안전 고지(메모리 전용, 외부 전송 없음, 저장 버튼 자동 클릭 금지)
- **[연결 다시 확인]** 버튼으로 새로고침 전/후 연결 상태 즉시 재확인

### 1-4. UI 진입점 2곳 통합
- **본 화면 빠른 복사 상단 바 (`src/components/common/QuickCopyList.tsx`)**
  - `[미니 창 띄우기]` 버튼 옆에 `[자동입력 설치]`(미설치 시) / `[자동입력 연결됨]`(설치 시) 버튼 추가 → 클릭 시 `NeisExtensionGuideModal` 오픈
- **미니 복사 창 (`src/components/common/PipQuickCopyPortal.tsx`)**
  - 확장 미설치 상태에서 `[⚡ 자동입력]` 클릭 시 뜨는 안내 카드 업그레이드:
    - 원클릭 **[📦 ZIP 다운로드]** (`getNeisExtensionZipUrl()` 절대 URL 사용)
    - **[크롬 주소 복사]** / **[엣지 주소 복사]** 버튼 (`pipWindow.document` 기반 클립보드 복사)
    - 5단계 핵심 요약 체크리스트

### 1-5. 검증 항목
- `npm run pack:extension` 실행 후 `public/neis-autofill-extension.zip` 내부 파일 목록 검증(`neis-autofill/manifest.json` 포함)
- 단위 테스트 추가 (`NeisExtensionGuideModal`, `QuickCopyList`, `neisExtensionBridge`)
- `npm run check` (`lint`, `typecheck`, `test`, `build`) 및 `dist/neis-autofill-extension.zip` 생성 확인

---

## 2. 추후 삭제·교체 계획 (Chrome 웹 스토어 등록 완료 시)

Chrome 웹 스토어 심사를 통과해 공식 설치 URL(`https://chromewebstore.google.com/detail/...`)이 발급되면, 아래 체크리스트 순서대로 **수동 ZIP 배포 코드를 제거하고 스토어 1클릭 링크로 전환**합니다.

### 2-1. 삭제할 파일
- [ ] `scripts/pack-extension.mjs` 삭제
- [ ] `public/neis-autofill-extension.zip` 삭제
- [ ] `src/__tests__/components/NeisExtensionGuideModal.test.tsx` (모달 삭제 시 함께 삭제, 스토어 링크 유지 시 테스트만 단순화)
- [ ] 본 문서 `NEIS_EXTENSION_INSTALL_PLAN.md` 삭제 또는 `archive/`로 이동

### 2-2. 수정·정리할 파일
- [ ] **`package.json`**
  - `"pack:extension"` 스크립트 제거
  - `"build"`를 기존 `"tsc -b && vite build"`로 복원
- [ ] **`vite.config.ts`**
  - `workbox.navigateFallbackDenylist: [/\.zip$/i]` 제거 (다른 `.zip` 정적 다운로드가 없다면 원복)
- [ ] **`src/utils/neisExtensionBridge.ts`**
  - `getNeisExtensionZipUrl()` 제거 → 필요 시 `NEIS_EXTENSION_STORE_URL` 상수로 교체
- [ ] **`src/components/modals/NeisExtensionGuideModal.tsx`**
  - 선택 A (권장 — 깔끔한 스토어 링크 전환): 5단계 수동 압축해제 안내·개발자 모드 안내·주소 복사 버튼을 모두 제거하고, **"Chrome 웹 스토어에서 1클릭 설치"** 버튼 + 개인정보 안내만 남긴 경량 안내로 축소
  - 선택 B (완전 삭제): 모달 컴포넌트 자체를 삭제하고, 미설치 버튼 클릭 시 스토어 URL을 새 탭(`target="_blank" rel="noopener noreferrer"`)으로 바로 열기
- [ ] **`src/components/common/QuickCopyList.tsx`**
  - 선택 B 적용 시 `NeisExtensionGuideModal` import 및 상태 제거, 버튼 클릭 시 스토어 링크 바로 열기로 단순화
- [ ] **`src/components/common/PipQuickCopyPortal.tsx`**
  - `showExtGuide` 영역의 ZIP 다운로드 / 크롬·엣지 주소 복사 / 5단계 수동 안내를 제거하고, **`[Chrome 웹 스토어에서 설치]`** 1줄 링크로 교체

### 2-3. 정리 후 최종 확인
- [ ] `npm run check` 전체 통과 확인 (`lint`, `typecheck`, `test`, `build`)
- [ ] `dist/` 안에 `neis-autofill-extension.zip`이 더 이상 포함되지 않는지 확인
- [ ] 실제 배포 URL에서 확장 미설치 상태로 클릭 시 Chrome 웹 스토어 페이지가 정상 열리는지 확인
