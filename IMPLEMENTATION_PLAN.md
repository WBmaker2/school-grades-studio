# vibehong 생기부 스튜디오 고도화 구현 계획서

본 문서는 단일 HTML 프로토타입(`vibehong.html`) 기반의 **vibehong 생기부 스튜디오**를 실무 배포·운영이 가능한 **Vite + React + TypeScript** 모듈 아키텍처로 전환하고, AI 품질·교사 실무 워크플로우·UI/UX 전반을 고도화하기 위한 단계별 구현 계획입니다.

---

## 핵심 아키텍처 원칙

1. **파일당 500줄 이하 제한**: 모든 소스 파일(`src/**/*.ts`, `src/**/*.tsx`, `src/**/*.css`)은 단일 책임 원칙(SRP)에 따라 모듈화하며, 개별 파일 코드 길이를 **500줄 미만**으로 엄격히 제한합니다.
2. **무중단 로컬 우선(Local-First) 및 보안**: API 키와 작업 데이터는 브라우저 `localStorage`에만 보관하며, 외부 백엔드 없이 Vercel / Cloudflare Pages / GitHub Pages 정적 배포가 가능하도록 설계합니다.
3. **클린 디자인 토큰 & 접근성**: `!important` 다크 모드 오버라이드를 전면 제거하고, `color-scheme` + CSS 커스텀 프로퍼티(`--bg-*`, `--text-*`, `--border-*`) + Tailwind v4 `dark:` 클래스 체계 및 네이티브 `<dialog>` 모달을 적용합니다.

---

## 단계별 구현 로드맵

### Phase 1. 기술 구조 및 배포 관점 (④ 우선 해결)
- **프로젝트 스캐폴딩**: Vite + React 19 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`) 구성
- **의존성 패키지화**: CDN/UMD 스크립트(`@babel/standalone`, `tailwindcss`, `lucide`, `xlsx`, `jszip`)를 npm 정식 패키지로 전환
  - `@google/genai` (공식 최신 Gemini SDK, Interactions API)
  - `lucide-react`, `xlsx`, `jszip`
- **빌드 & 배포 최적화**: `vite.config.ts`에서 `vendor-react`, `vendor-xlsx`, `vendor-genai`, `vendor-icons` 청크 분리 구성 (초기 로딩 속도 개선 및 Cloudflare Pages / Vercel 즉시 배포 대응)
- **모듈화된 폴더 구조 설계**:

```text
school-grades-studio/
├── index.html                  # FOUC 방지 테마 초기화 + Pretendard 폰트
├── vite.config.ts              # 청크 분리 및 빌드 최적화
├── package.json
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── index.css               # CSS 변수 디자인 토큰 + 다크모드 (@custom-variant dark)
    ├── types/                  # 도메인·NEIS·UI 타입 정의
    │   ├── domain.ts
    │   └── neis.ts
    ├── data/                   # 상수, 프롬프트, NEIS 규칙, 학년별 성취기준
    │   ├── models.ts
    │   ├── prompts.ts
    │   ├── behaviorTags.ts
    │   ├── neisRules.ts
    │   └── curriculum/         # 1~2 / 3~4 / 5~6학년군 성취기준 분리
    │       ├── index.ts
    │       ├── grade12.ts
    │       ├── grade34.ts
    │       └── grade56.ts
    ├── utils/                  # 순수 비즈니스 로직 유틸리티
    │   ├── neis.ts             # UTF-8 바이트, 금지어 검사, 중복도(2-gram+도입부) 분석
    │   ├── text.ts             # 맞춤법/특수문자 정리, 임원평어, 전학생 번호, 클립보드
    │   ├── evalLevels.ts       # 3/4단계 평가수준, 청크 분할, 평가요소 헬퍼
    │   ├── exportFiles.ts      # 진짜 엑셀(.xlsx 서식/열너비/줄바꿈) & HWP 내보내기
    │   ├── fileParser.ts       # 평가표(.xlsx/.csv/.hwpx/.docx) 파싱 및 개인정보 차단
    │   └── storage.ts          # localStorage 자동 저장 및 JSON 백업/복원
    ├── services/               # Gemini API 서비스 계층
    │   ├── geminiClient.ts     # @google/genai 래퍼, 지수 백오프 재시도, 1초 연결 테스트
    │   ├── subjectGenerator.ts # 교과평가 분할 생성 · 추가 생성 · 재생성
    │   ├── behaviorGenerator.ts# 행동발달 생성 · 개별 변환 · 종합의견 재작성
    │   ├── creativeGenerator.ts# 창의체험 분할 생성 · 임원평어 생성
    │   └── toolsGenerator.ts   # 유사문장 분할 변환 · 누가기록 분해 · AI 검수 보정
    ├── hooks/                  # 커스텀 React 훅
    │   ├── useTheme.ts         # 시스템/라이트/다크 테마 동기화
    │   └── useWorkspaceStorage.ts # 500ms 디바운스 자동 저장 & 백업/복원
    └── components/
        ├── common/             # 로고, 네이티브 모달, 토스트, 진행률바, NeisMetaBar, QuickCopyList
        ├── layout/             # 컴팩트 헤더, 학년 선택 화면, 하단 상태바
        ├── modals/             # API 키/모델 테스트, 백업/배포, 업로드 미리보기, 임원평어, 확인 모달
        └── workspaces/         # 4대 핵심 워크스페이스 (subject, behavior, creative, tools)
```

---

### Phase 2. 핵심 로직 — AI 품질·안정성 (①)
1. **대량 생성 자동 분할 요청(Chunking) 및 실시간 진행률 표시**
   - `AI_CHUNK_SIZE = 12` 단위로 교과평가·창의체험·유사문장 요청을 자동 분할.
   - 이전 청크와 어휘·도입부가 겹치지 않도록 회차별 다양성 힌트 주입.
   - `ProgressOverlay` 컴포넌트로 실시간 진행률(`12 / 30명 생성 중 · 40%`) 표시.
2. **나이스(NEIS) 바이트 계산기 & 기준 초과 자동 축약**
   - UTF-8 나이스 기준 계산(한글/한자 3B, 영문·숫자·공백 1B, 줄바꿈 2B).
   - 영역별 기준(교과·행발·자율/동아리/봉사 1500B, 진로활동 2100B) 실시간 배지 표시.
   - 기준 초과 시 경고 하이라이트 및 **원클릭 AI 자동 축약** 버튼 제공.
3. **금지어·기재유의어 실시간 자동 검사기 & 원클릭 순화**
   - 대학·사교육·기관명, 교외 대회·수상, 공인어학시험·자격증, 부모 직업·가정배경, 영문자, 금지 특수기호, 불필요한 주어(`학생은` 등), 외래어·상표명, 명사형 종결어미(`~함.`, `~임.`) 자동 검증.
   - 문장 카드 내 경고 배지(심각도별 error/warn) + 툴팁 상세 안내 + **유의어 순화** 버튼 제공.
4. **학급 내 문장 중복도(유사도) 검사 & 원클릭 재작성**
   - 2-gram Jaccard 유사도 + 도입부 12자 일치 여부를 실시간 계산(`analyzeDuplicates`).
   - 임계치(46%) 이상 시 `중복 주의 · N번(XX%)` 배지 및 **중복 해소(원클릭 재작성)** 버튼 제공.

---

### Phase 3. 기능 확장 — 교사 실무 워크플로우 (②)
1. **작업 내용 자동 저장 & JSON 백업/복원**
   - 500ms 디바운스로 `localStorage`에 전체 워크스페이스 상태 자동 저장 및 새로고침 시 즉시 복원.
   - 헤더 상태 표시(`자동저장 HH:mm`), JSON 백업 파일 다운로드 / 불러오기 복원 / 전체 초기화 지원.
2. **진짜 엑셀(`.xlsx`) 서식 유지 내보내기**
   - SheetJS(`xlsx`)를 활용해 번호·수준/영역·글자수·나이스 바이트·검수 상태·생기부 내용 컬럼을 구성.
   - 열 너비(`!cols`), 행 높이 및 셀 줄바꿈 서식을 적용한 `.xlsx` 파일 직접 생성 및 다운로드(HWP 내보내기 병행 지원).
3. **나이스 복붙 최적화 모드 (`QuickCopyList`)**
   - 최종 저장소에서 일반 카드 뷰 ↔ **나이스 복붙 모드** 토글 제공.
   - 행 단위 원클릭 복사 + 복사 완료 체크 상태 유지(영구 저장) + 진행 현황(`복사 완료 12/25명`) + 전체 일괄 복사 및 복사 표시 초기화 제공.
4. **API 키 1초 연결 테스트 & 최신 Gemini 모델 선택**
   - `ApiKeyModal`에서 Google AI Studio 발급 가이드, **모델 선택 드롭다운**(`gemini-4-hydrogen` / `gemini-3.8-flash` / `gemini-3.5-flash-lite`), **연결 테스트 버튼**(응답 지연 ms 포함) 제공.
   - `@google/genai` 공식 SDK를 통해 무료 API 기본 모델 **`gemini-4-hydrogen`** 적용 및 한도 초과(429/RESOURCE_EXHAUSTED) 시 **`gemini-3.8-flash`** 자동 대체 전환 지원.

---

### Phase 4. 디자인 & UI/UX 고도화 (③)
1. **4개 핵심 워크스페이스 + 2단계 스텝퍼 단순화**
   - 상단 네비게이션을 **① 교과평가 ② 행동발달 ③ 창의체험 ④ 문장 도구(유사문장·누가기록)** 4개 핵심 메뉴로 통합.
   - 각 워크스페이스 내부 상단에 `SubStepSwitch`(1. 설정 ↔ 2. 결과 · 저장소) 스텝퍼 배치.
2. **다크 모드 CSS 아키텍처 전면 개편**
   - 기존 `!important` 오버라이드 전면 제거.
   - `index.html`에 `<meta name="color-scheme" content="light dark">` + FOUC 방지 인라인 스크립트 적용.
   - `src/index.css`에 시맨틱 CSS 변수 토큰(`--bg-canvas`, `--bg-surface`, `--bg-card`, `--bg-subtle`, `--text-main`, `--border-main` 등) 및 Tailwind v4 `@custom-variant dark` 정의.
3. **모바일·반화면(Split Screen, 650~800px) 최적화**
   - 나이스 화면과 창을 반반 띄워두는 650~800px 폭에서 헤더 유틸리티·워크스페이스 탭·스텝퍼·액션 버튼이 어수선하게 줄바꿈되지 않도록 컴팩트 레이아웃과 컨테이너 반응형 스타일 적용.
   - 헤더 접기/펼치기 지원으로 작업 영역 극대화.

---

## 검증 계획
1. **파일 라인 수 전수 검사**: `src/` 하위 모든 코드 파일이 500줄 이하인지 확인.
2. **정적 타입 및 프로덕션 빌드 검증**: `npx tsc --noEmit` 및 `npm run build` 오류 0건 확인.
3. **실제 브라우저 렌더링 및 UI/UX 점검**: 로컬 개발/프리뷰 서버 구동 후 데스크톱(1280px), 반화면(720px), 다크모드, 4개 워크스페이스, 모달, NEIS 바이트/금지어/중복도 UI, 엑셀/JSON 백업 동작 확인.
