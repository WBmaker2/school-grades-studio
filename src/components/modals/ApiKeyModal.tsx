import { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, Loader2, Lock, ShieldCheck, Wifi, X } from 'lucide-react';
import { AVAILABLE_MODELS, FIXED_MODEL_ID } from '../../data/models';
import { testGeminiConnection } from '../../services/geminiClient';
import type { ApiKeyStorageMode } from '../../types/domain';
import type { ApiTestStatus } from '../../types/neis';
import { ModalDialog } from '../common/ModalDialog';

interface ApiKeyModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  storageMode: ApiKeyStorageMode;
  onSaveKey: (key: string, mode: ApiKeyStorageMode) => void;
}

export function ApiKeyModal({
  open,
  onClose,
  apiKey,
  storageMode,
  onSaveKey,
}: ApiKeyModalProps) {
  const [draft, setDraft] = useState(apiKey);
  const [modeDraft, setModeDraft] = useState<ApiKeyStorageMode>(storageMode);
  const [testStatus, setTestStatus] = useState<ApiTestStatus>({ state: 'idle', message: '' });

  useEffect(() => {
    if (open) {
      setDraft(apiKey);
      setModeDraft(storageMode);
      setTestStatus({ state: 'idle', message: '' });
    }
  }, [open, apiKey, storageMode]);

  const fixedModelInfo = AVAILABLE_MODELS[0];

  const handleTest = async () => {
    setTestStatus({ state: 'testing', message: `${FIXED_MODEL_ID} 모델 연결 확인 중...` });
    try {
      const res = await testGeminiConnection({ apiKey: draft || apiKey, model: FIXED_MODEL_ID });
      setTestStatus({ state: res.ok ? 'success' : 'error', message: res.message });
    } catch (err) {
      setTestStatus({
        state: 'error',
        message: `연결 실패: ${err instanceof Error ? err.message : '알 수 없는 오류'}`,
      });
    }
  };

  const handleSave = () => {
    onSaveKey(draft.trim(), modeDraft);
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={onClose} titleId="apikey-modal-title" maxWidthClass="max-w-lg">
      <div className="space-y-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h1
              id="apikey-modal-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <KeyRound size={18} className="text-indigo-600 dark:text-indigo-400" />
              <span>Gemini API 키 설정</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Google AI Studio 키를 입력하고 바로 연결을 검증하세요.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="모달 닫기"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/70 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
              1분 만에 무료 API 키 발급받기
            </span>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              <span>Google AI Studio 열기</span>
              <ExternalLink size={12} />
            </a>
          </div>
          <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-decimal list-inside">
            <li>Google AI Studio에서 본인 구글 계정으로 로그인합니다.</li>
            <li>
              <strong>Create API key</strong> 버튼으로 키를 발급받아 복사합니다.
            </li>
            <li>
              아래에 붙여넣고 <strong>연결 테스트</strong> 후 저장하면 바로 생성할 수 있습니다.
            </li>
          </ol>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-indigo-200/60 dark:border-indigo-800/60">
            <ShieldCheck size={14} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
            <span>API 키는 외부 서버에 저장되지 않으며 현재 브라우저에만 보관됩니다.</span>
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200">사용 중인 Gemini 모델</div>
          <div className="px-3.5 py-2.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 space-y-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Gemini 3.5 Flash-Lite
                <span className="ml-1.5 text-xs font-mono font-medium text-slate-500 dark:text-slate-400">
                  ({FIXED_MODEL_ID})
                </span>
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                무료 일 500회 · 분당 15회
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {fixedModelInfo.description}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="gemini-key-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            Gemini API 키 입력
          </label>
          <div className="flex gap-2">
            <input
              id="gemini-key-input"
              type="password"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setTestStatus({ state: 'idle', message: '' });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
              placeholder="AIzaSy... 로 시작하는 API 키"
              className="surface-input flex-1 p-2.5 text-sm border rounded-xl min-w-0"
              autoComplete="off"
              autoFocus
            />
            <button
              type="button"
              onClick={handleTest}
              disabled={testStatus.state === 'testing'}
              className="px-3.5 py-2 rounded-xl font-bold text-xs bg-slate-900 dark:bg-indigo-600 text-white hover:bg-indigo-600 dark:hover:bg-indigo-500 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {testStatus.state === 'testing' ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Wifi size={13} />
              )}
              <span>연결 테스트</span>
            </button>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 cursor-pointer">
            <input
              type="checkbox"
              checked={modeDraft === 'session'}
              onChange={(e) => setModeDraft(e.target.checked ? 'session' : 'local')}
              className="mt-0.5 accent-indigo-600 rounded cursor-pointer"
            />
            <span className="text-xs leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-100 inline-flex items-center gap-1">
                <Lock size={12} className="text-indigo-500" />
                공용 PC 보안 모드 (브라우저를 닫으면 API 키 자동 삭제)
              </strong>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                교무실·컴퓨터실 등 공용 PC에서는 이 옵션을 켜두면 탭/브라우저 종료 시 API 키가 남지 않습니다.
              </span>
            </span>
          </label>

          {testStatus.state !== 'idle' && (
            <div
              className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
                testStatus.state === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                  : testStatus.state === 'error'
                    ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
                    : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
              }`}
            >
              {testStatus.message}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setDraft('');
              onSaveKey('', modeDraft);
              onClose();
            }}
            className="px-3.5 py-2 rounded-xl font-semibold text-xs text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60 cursor-pointer"
          >
            키 삭제
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl font-semibold text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
            >
              저장하기
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
