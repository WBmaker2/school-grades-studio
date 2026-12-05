import { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, Loader2, ShieldCheck, Wifi, X } from 'lucide-react';
import { AVAILABLE_MODELS, FALLBACK_MODEL_ID, PRIMARY_FREE_MODEL_ID } from '../../data/models';
import { testGeminiConnection } from '../../services/geminiClient';
import type { ApiTestStatus } from '../../types/neis';
import { ModalDialog } from '../common/ModalDialog';

interface ApiKeyModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  selectedModel: string;
  onSelectModel: (model: string) => void;
  onSaveKey: (key: string) => void;
}

export function ApiKeyModal({
  open,
  onClose,
  apiKey,
  selectedModel,
  onSelectModel,
  onSaveKey,
}: ApiKeyModalProps) {
  const [draft, setDraft] = useState(apiKey);
  const [testStatus, setTestStatus] = useState<ApiTestStatus>({ state: 'idle', message: '' });

  useEffect(() => {
    if (open) {
      setDraft(apiKey);
      setTestStatus({ state: 'idle', message: '' });
    }
  }, [open, apiKey]);

  const currentModelInfo = AVAILABLE_MODELS.find((m) => m.id === selectedModel);

  const handleTest = async () => {
    setTestStatus({ state: 'testing', message: `${selectedModel} 모델 연결 확인 중...` });
    try {
      const res = await testGeminiConnection({ apiKey: draft || apiKey, model: selectedModel });
      setTestStatus({ state: res.ok ? 'success' : 'error', message: res.message });
    } catch (err) {
      setTestStatus({
        state: 'error',
        message: `연결 실패: ${err instanceof Error ? err.message : '알 수 없는 오류'}`,
      });
    }
  };

  const handleSave = () => {
    onSaveKey(draft.trim());
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={onClose} titleId="apikey-modal-title" maxWidthClass="max-w-lg">
      <div className="space-y-5">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h1
              id="apikey-modal-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <KeyRound size={18} className="text-indigo-600 dark:text-indigo-400" />
              <span>Gemini API 키 · 모델 설정</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Google AI Studio 키와 원하는 모델을 선택하고 1초 만에 연결을 검증하세요.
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
          <label htmlFor="gemini-model-select" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            사용할 Gemini 모델
          </label>
          <select
            id="gemini-model-select"
            value={selectedModel}
            onChange={(e) => {
              onSelectModel(e.target.value);
              setTestStatus({ state: 'idle', message: '' });
            }}
            className="surface-input w-full p-2.5 text-sm font-semibold border rounded-xl cursor-pointer"
          >
            {AVAILABLE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          {currentModelInfo && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {currentModelInfo.description}
            </p>
          )}
          {selectedModel === PRIMARY_FREE_MODEL_ID && (
            <div className="text-[11px] font-semibold px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-800/70">
              자동 대체 활성화: 무료 API 사용 중 <strong>{PRIMARY_FREE_MODEL_ID}</strong> 한도 초과(429) 시{' '}
              <strong>{FALLBACK_MODEL_ID}</strong> 모델로 자동 전환됩니다.
            </div>
          )}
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
              onSaveKey('');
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
