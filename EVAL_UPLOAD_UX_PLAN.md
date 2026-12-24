# 교과평가 NEIS 파일 업로드 안내·오류 대응 UX 구현 계획서

본 문서는 `교과평가` 탭의 **`NEIS - 교과평가 - 교과별 평가 파일 업로드`** 기능에서 사용자가 가장 자주 겪는 두 가지 진입 장벽을 **선제 안내 + 오류 시 즉시 해결** 흐름으로 제거하기 위한 구현 계획입니다.

---

## 해결하려는 문제

1. **파일 형식 제한 인지 누락 (`.xls`)**
   - 현재 `<input accept=".xlsx,.csv,.docx,.hwpx">`가 구형 `.xls` 파일을 파일 선택창에서 숨겨, NEIS에서 `.xls`로 내려받은 교사가 파일을 고르지도 못하고 원인을 알기 어렵습니다.
2. **성취 수준 표기명 불일치**
   - 파일 안의 등급 텍스트(예: `우수/보통/미흡`)와 앱 상단의 성취 수준 표기명(예: `상/중/하`)이 다르면 자동 인식에 실패하고, 현재는 사라지는 토스트 오류만 표시됩니다.
3. **기존 `사용법` 모달 활용도 저하**
   - [EvalUploadGuideModal.tsx](src/components/workspaces/subject/EvalUploadGuideModal.tsx)에 이미 핵심 안내가 들어 있지만, 사용자가 `사용법` 버튼을 누르지 않고 업로드 버튼을 바로 클릭하면 보지 못합니다.

---

## 구현 범위 (완성도 최상: 1~4번 통합)

| 번호 | 개선 항목 | 핵심 동작 | 대상 파일 |
| --- | --- | --- | --- |
| **1** | 업로드 버튼 아래 **동적 1줄 안내** | 지원 확장자(`.xlsx·.csv·.hwpx·.docx`, `.xls` 변환 안내)와 현재 설정된 인식 기준(`매우잘함 · 잘함 · 보통 · 노력요함` 등)을 버튼 바로 아래에 실시간 표시 | `EvalItemCard.tsx` |
| **2** | **최초 1회 가이드 모달 자동 노출** | 업로드 버튼을 처음 누를 때 `EvalUploadGuideModal`을 자동으로 먼저 표시하고, `다음부터 바로 파일 선택창 열기` 체크박스로 `localStorage`에 1회 기록 (이후 바로 파일 선택창 오픈) | `EvalUploadGuideModal.tsx`, `EvalItemCard.tsx` |
| **3** | **`.xls` 선택 허용 + 3단계 변환 안내 모달** | `<input accept>`에 `.xls`를 포함해 선택 가능하게 두고, `.xls` 선택 즉시 `EvalUploadIssueModal`에서 Excel `다른 이름으로 저장 → .xlsx` 3단계 가이드 및 `변환한 파일 다시 선택` 버튼 제공 | `EvalItemCard.tsx`, `useSubjectActions.ts`, `EvalUploadIssueModal.tsx` |
| **4** | **표기명 불일치 자동 감지 + 원클릭 변경·재분석** | 파일 내 평가 열 후보에서 반복되는 등급 텍스트(2~5종)를 자동 감지하고, 교육과정 흔한 순서(상위 → 하위)로 정렬해 제안. 사용자가 라벨을 확인·수정 후 **`이 표기명으로 변경하고 다시 읽기`**를 누르면 메모리에 보관된 정제(PII 제거) 테이블로 재선택 없이 즉시 `UploadPreviewModal` 오픈 | `evalLevelDetect.ts`, `fileParser.ts`, `useSubjectActions.ts`, `EvalUploadIssueModal.tsx`, `SubjectWorkspace.tsx` |

---

## 설계 원칙

- **파일당 500줄 이하 유지**: `fileParser.ts`(기존 384줄)가 비대해지지 않도록 표기명 후보 감지 로직은 [src/utils/evalLevelDetect.ts](src/utils/evalLevelDetect.ts)로 분리합니다.
- **오탐 방지**: `성별`(`남`/`여`), `O`/`X`, `예`/`아니오`, 학년·반·비고·출결 등 비평가 열과 숫자·긴 문장·성취기준 코드를 후보에서 제외합니다.
- **개인정보 보호 유지**: 재분석 시에도 PII 제거(`sanitizePersonalInfoFromTables`)가 끝난 `sanitizedTables`만 메모리에 보관하며, 원본 파일/이름 열은 절대 유지하지 않습니다.
- **기존 테스트 호환**: `사용법` 버튼의 `aria-label="평가표 불러오기 사용법"`과 모달 제목 `평가표 불러오기 사용 방법`을 유지해 기존 E2E 스모크 테스트(`e2e/studio-smoke.spec.ts`)가 그대로 통과하도록 합니다.
- **네이티브 `<dialog>` 및 디자인 토큰 준수**: 신규 모달도 기존 [ModalDialog.tsx](src/components/common/ModalDialog.tsx)와 라이트/다크 토큰을 그대로 사용합니다.

---

## 모듈별 상세 설계

### 1. `src/utils/fileParser.ts` (최소 수정)
- `findStudentNoCol`, `matchLevelId`를 `export`로 공개해 `evalLevelDetect.ts`와 로직 중복을 없앱니다.
- `extractTablesFromFile`의 `.xls` 분기에서는 기존과 동일하게 에러를 발생시키되, `useSubjectActions.ts`에서 확장자를 선별해 `xls-unsupported` 전용 모달로 연결합니다.

### 2. `src/utils/evalLevelDetect.ts` (신규)
- 타입:
  - `LevelCandidateSuggestion`: `{ mode: LevelMode; labels: string[]; sampleCount: number; matchedColumns: number; matchedHeaders: string[]; rawUniqueCount: number }`
- 함수:
  - `detectRatingCandidates(tables, levelDef)`: 비번호 열 중 2~5종의 짧은 비숫자 토큰이 반복(3개 셀 이상, 열 채움률 80% 이상)되는 후보를 추출하고 알려진 척도 순서로 정렬.
    - 지원 알려진 순서: `매우잘함/잘함/보통/노력요함`, `아주잘함/잘함/보통/노력요함`, `매우우수/우수/보통/미흡`, `우수/보통/미흡`, `상/중/하`, `수/우/미/양/가`, `A/B/C/D/E` 등
  - `buildLevelPatchFromSuggestion(mode, labels, currentNames)`: 선택된 `mode`와 `labels`를 기준으로 중복 없이 `levelNames` 패치 생성 (3/4/5단계 빈 슬롯은 기본값 보충).

### 3. `src/components/workspaces/subject/EvalUploadGuideModal.tsx` (수정)
- `EVAL_UPLOAD_GUIDE_SEEN_KEY = 'vibehong_eval_upload_guide_seen_v1'` 상수 및 `isEvalUploadGuideSeen()`, `setEvalUploadGuideSeen(seen)` 유틸 export.
- `mode?: 'onboarding' | 'manual'` prop 추가:
  - `'onboarding'`: 최초 업로드 버튼 클릭 시 노출. 하단에 `다음부터 바로 파일 선택창 열기 (다시 보지 않기)` 체크박스(기본 체크) 표시.
  - 확인(`파일 선택하여 불러오기`) 클릭 시 `setEvalUploadGuideSeen(dontShowAgain)` 저장 후 즉시 `onPickFile()` 호출(사용자 제스처 안에서 파일 선택창 오픈 보장).

### 4. `src/components/workspaces/subject/EvalUploadIssueModal.tsx` (신규)
- Discriminated union prop `issue: EvalUploadIssueState | null`:
  - `kind: 'xls-unsupported'`: 파일명, 사유, Excel 3단계 `.xlsx` 변환 가이드, `변환한 파일 다시 선택` 버튼.
  - `kind: 'level-mismatch'`: 파일명, 현재 설정 표기명 vs 감지된 후보 비교 카드, 단계(3/4/5) 표시 및 각 슬롯 라벨 직접 편집 인풋, 중복 검증, `이 표기명으로 변경하고 다시 읽기` 버튼. (성취기준·평가내용이 일부 인식된 경우 `성취기준·평가 내용만 불러오기` 보조 버튼 제공.)

### 5. `src/components/workspaces/subject/EvalItemCard.tsx` (수정)
- `<input accept=".xlsx,.xls,.csv,.docx,.hwpx" />`로 `.xls` 선택 허용.
- 업로드 버튼 클릭 시 `isEvalUploadGuideSeen()`이 `false`이면 `EvalUploadGuideModal`을 `onboarding` 모드로 먼저 오픈.
- 업로드 버튼 아래에 동적 1줄 안내 표시:
  - `.xlsx·.csv·.hwpx·.docx 지원 (.xls는 변환 안내) · 현재 인식 기준: {labels.join(' · ')}`

### 6. `src/hooks/useSubjectActions.ts` & `SubjectWorkspace.tsx` (수정)
- `handleUploadEvalFile`:
  - `.xls` 확장자 즉시 `uploadIssue = { kind: 'xls-unsupported', fileName, itemId }` 설정 (불필요한 파싱/토스트 방지).
  - 일반 파일은 `extractTablesFromFile` → `sanitizePersonalInfoFromTables` → `analyzeEvalTables` 순으로 실행.
  - `ratingCols.length === 0`일 때 `detectRatingCandidates`를 실행해 후보가 있으면 `uploadIssue = { kind: 'level-mismatch', ... }` 설정 (메모리에 `sanitizedTables`, `curriculum`, `standards`, `topics`, `missingNumbers`, `strippedItems` 보관).
- `applyDetectedLevelsAndReparse(itemId, mode, labels)`:
  - `setLevelMode(mode)` + `setLevelNames(nextNames)` 적용 후 보관 중인 `sanitizedTables`로 즉시 재분석 → `UploadPreviewModal` 오픈.
- `SubjectWorkspace.tsx`에서 `EvalUploadIssueModal`을 lazy load로 렌더링.

---

## 검증 계획

1. **단위 테스트 (`src/__tests__/evalLevelDetect.test.ts`)**
   - 3단계(`우수/보통/미흡`), 4단계(`아주잘함/잘함/보통/노력요함`), 5단계(`수/우/미/양/가`) 및 순서 섞인 표에서의 정렬 검증
   - `성별`(`남/여`), `O/X`, `비고` 등 비평가 열 오탐 제외 검증
   - 일부 등급 결손(예: 2종만 등장) 시 제안 및 `buildLevelPatchFromSuggestion` 중복 방지 검증
   - 이미 현재 `levelDef`와 일치하는 경우 미스매치 미발생 검증
2. **전체 정적·빌드 검증**
   - `npm run lint`
   - `npm run typecheck`
   - `npm test`
   - `npm run build`
3. **E2E / 브라우저 점검 범위 확인**
   - `e2e/studio-smoke.spec.ts`의 기존 `사용법` 모달 시나리오와 호환성 유지

---

## 추후 확장 아이디어 (범위 외)

- 현재 `종합일람표` 파서(`src/utils/summaryParser/xlsExtractor.ts`)가 지원하는 HTML/XML 기반 `.xls` 자동 파싱을 교과평가 업로더에도 연결하면, NEIS `.xls` 중 일부 형식은 Excel 재저장 없이 바로 읽을 수 있습니다.

---

## 추가 구현: 수행평가 계획 과목별 자동 발췌 안내 UX (1·2·4번)

### 목표
사용자가 전체 학년·전 과목이 담긴 **수행평가 계획 파일**을 따로 편집해 자르지 않고 그대로 업로드해도, 브라우저 안에서 **현재 과목 내용만 자동 발췌해 AI에 전달(다른 과목은 미전송)**한다는 점을 업로드 전·중·후 세 시점에 명확히 안내합니다.

### 구현 항목

| 번호 | 시점 | 안내 방식 | 대상 파일 |
| --- | --- | --- | --- |
| **1** | **업로드 전** | `EvalItemCard` 업로드 버튼 아래에 동적 1줄 안심 안내 추가 (`전체 계획표를 그대로 올려도 '{현재 과목}' 내용만 자동 발췌해 AI에 전달`) | `src/components/workspaces/subject/EvalItemCard.tsx` |
| **2** | **업로드 직후** | `PerformancePlanModal`에 `전체 계획표(감지 N개 과목 · M줄)` → **`{과목}만 자동 발췌(K줄)`** → `AI 참고자료로 전달` 1줄 흐름 바 및 `다른 과목 내용은 AI로 전송되지 않습니다` 안내 표시 | `src/components/workspaces/subject/PerformancePlanModal.tsx` |
| **4** | **적용 후** | `EvalItem.performancePlanMeta`에 발췌 메타데이터(`matchedLineCount`, `totalLineCount`, `detectedSubjectCount`)를 저장하고, 카드 내 참고자료 박스에 **`다른 과목 제외됨 · 발췌 N줄`** 배지 표시 | `src/types/domain.ts`, `src/hooks/usePerformancePlanUpload.ts`, `src/components/workspaces/subject/EvalItemCard.tsx` |

### 설계 유의사항
- 별도의 사전 온보딩 모달(3번)은 `NEIS` 업로드 가이드와 중복되어 피로도가 높아지므로 의도적으로 제외하고, **1줄 안내 + 확인 모달 + 카드 배지** 조합을 사용합니다.
- 실제 동작과 일치하도록 *"AI가 전체 파일을 읽는다"*가 아닌 ***"브라우저에서 현재 과목만 발췌해 전달하고 다른 과목은 미전송"***으로 정확히 표기합니다.
- `performancePlanMeta`는 선택적(optional) 필드로 두어 기존 저장 스냅샷·프로젝트 슬롯과 100% 하위 호환됩니다.

