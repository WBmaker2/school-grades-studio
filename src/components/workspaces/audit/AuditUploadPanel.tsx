import { useRef, useState } from 'react';
import {
  ClipboardPaste,
  FileSpreadsheet,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

interface AuditUploadPanelProps {
  isParsing: boolean;
  onUploadFile: (file: File) => void;
  onPasteImport: (rawText: string, defaultArea: string) => boolean;
  onLoadDemo: () => void;
}

const ACCEPTED_EXTENSIONS = '.xlsx,.xls,.pdf,.hwpx,.docx,.csv';

export function AuditUploadPanel({
  isParsing,
  onUploadFile,
  onPasteImport,
  onLoadDemo,
}: AuditUploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteArea, setPasteArea] = useState('행동특성 및 종합의견');

  const handleFileList = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    onUploadFile(file);
  };

  return (
    <div className="space-y-5">
      {/* 개인정보 보호 최우선 안내 카드 */}
      <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/35 p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center flex-shrink-0 mt-0.5">
          <ShieldCheck size={18} />
        </div>
        <div className="space-y-1 text-xs leading-relaxed text-teal-950 dark:text-teal-100">
          <p className="font-extrabold text-sm">
            개인정보 자동 보호 · 학생 성명 열 로드 즉시 완전 폐기
          </p>
          <p className="opacity-90">
            업로드한 NEIS 종합일람표의 <strong>성명·주민등록번호·생년월일·연락처·주소·보호자 열과 원본 표는 파일을 읽는 즉시 브라우저에서 완전히 폐기</strong>되며, 오직 <strong>학생 번호 기준</strong>으로만 검수합니다. 익명화된 검수 진행 상태는 새로고침 이어하기를 위해 현재 브라우저(IndexedDB)에만 임시저장되며, <strong>공용 PC 보안 모드</strong> 또는 상단 <strong>[임시저장 끄기]</strong> 시 탭을 닫으면 자동 소멸됩니다.
          </p>
          <p className="text-[11px] opacity-80">
            1단계 로컬 검수(2칸 띄어쓰기·문장부호·금지어·바이트·중복·오탈자)는 API 키 없이 100% 브라우저 오프라인으로 즉시 실행됩니다.
          </p>
        </div>
      </div>

      {/* 파일 업로드 vs 직접 붙여넣기 전환 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setPasteMode(false)}
            className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              !pasteMode
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Upload size={13} />
            <span>파일 업로드 (.xlsx · .pdf · .hwpx)</span>
          </button>
          <button
            type="button"
            onClick={() => setPasteMode(true)}
            className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              pasteMode
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ClipboardPaste size={13} />
            <span>표·텍스트 직접 붙여넣기</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onLoadDemo}
          disabled={isParsing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800 transition-colors cursor-pointer"
        >
          <Sparkles size={14} />
          <span>API 키 없이 샘플 종합일람표로 체험하기</span>
        </button>
      </div>

      {!pasteMode ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFileList(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all cursor-pointer space-y-4 ${
            isDragging
              ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40'
              : 'border-slate-300 dark:border-slate-700 hover:border-teal-400 dark:hover:border-teal-500 surface-subtle'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            aria-label="NEIS 종합일람표 파일 선택"
            className="hidden"
            onChange={(e) => {
              handleFileList(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="w-12 h-12 rounded-2xl bg-teal-100 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 mx-auto flex items-center justify-center">
            {isParsing ? <Loader2 size={24} className="animate-spin" /> : <FileSpreadsheet size={24} />}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {isParsing
                ? '종합일람표를 분석하고 개인정보 열을 제거하는 중...'
                : 'NEIS 종합일람표 파일을 여기에 놓거나 클릭하여 선택하세요'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              지원 형식: <strong>엑셀(.xlsx · .xls HTML/XML) · PDF(.pdf) · 한글(.hwpx) · 워드(.docx) · CSV(.csv)</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              ✓ 2칸 이상 띄어쓰기 시각화
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              ✓ 마침표·쉼표 공백 오류
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              ✓ NEIS 금지어·바이트·종결어미
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              ✓ 과목 오붙여넣기·중복·AI 문법 검수
            </span>
          </div>

          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            NEIS에서 저장한 HTML/XML 형식 <code>.xls</code>는 바로 지원하며, 구형 바이너리 <code>.xls</code>는 <code>.xlsx</code>로, <code>.hwp</code>는 한글에서 <code>.hwpx</code> 또는 <code>.pdf</code>로 저장 후 업로드해주세요.
          </p>
        </div>
      ) : (
        <div className="surface-subtle rounded-2xl border p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              <FileText size={15} className="text-teal-600" />
              <span>엑셀·한글·NEIS에서 표 또는 문장을 복사해 붙여넣으세요</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 dark:text-slate-400">단일 텍스트 영역명:</span>
              <select
                value={pasteArea}
                onChange={(e) => setPasteArea(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="행동특성 및 종합의견">행동특성 및 종합의견</option>
                <option value="국어">국어</option>
                <option value="수학">수학</option>
                <option value="사회">사회</option>
                <option value="과학">과학</option>
                <option value="자율활동">자율활동</option>
                <option value="동아리활동">동아리활동</option>
                <option value="진로활동">진로활동 (2100B)</option>
                <option value="교과학습발달상황">교과학습발달상황</option>
              </select>
            </div>
          </div>

          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={8}
            placeholder={
              '예1) 엑셀 표 전체를 복사해 그대로 붙여넣기 (번호/성명/국어/수학... — 성명 열은 자동 폐기됩니다)\n예2) 1번 글의 중심 내용을  정확히 파악하고 발표함.\n     2번 분수의 덧셈 원리를 이해하고 설명함 .'
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs leading-relaxed font-mono"
          />

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              탭으로 구분된 표를 붙여넣으면 과목·영역 열을 자동 인식하고 성명 열은 즉시 제거합니다.
            </p>
            <button
              type="button"
              disabled={isParsing || !pasteText.trim()}
              onClick={() => {
                const ok = onPasteImport(pasteText, pasteArea);
                if (ok) setPasteText('');
              }}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              붙여넣기 검수 시작
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
