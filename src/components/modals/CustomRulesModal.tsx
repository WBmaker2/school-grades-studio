import { useState } from 'react';
import { Plus, ShieldAlert, SpellCheck2, Trash2, X } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { WarningSeverity } from '../../types/neis';
import { ModalDialog } from '../common/ModalDialog';

interface CustomRulesModalProps {
  open: boolean;
  onClose: () => void;
}

const SAMPLE_PRESETS: Array<{ keyword: string; level: WarningSeverity; tip: string }> = [
  {
    keyword: '현장체험학습, 수학여행',
    level: 'warn',
    tip: '학교 공식 교육과정 행사 명칭으로 통일해 기재하세요.',
  },
  {
    keyword: '독서왕, 다독상, 모범상',
    level: 'error',
    tip: '초등 생기부에는 교내외 수상 실적 명칭을 기재하지 않습니다.',
  },
];

const SAMPLE_CONSISTENCY_PRESETS: Array<{
  preferredTerm: string;
  variantTerms: string[];
  tip: string;
}> = [
  {
    preferredTerm: '가을 현장체험학습',
    variantTerms: ['가을 소풍', '현장 체험 학습', '가을체험학습'],
    tip: '동학년 협의된 공식 행사 명칭(가을 현장체험학습)으로 통일합니다.',
  },
  {
    preferredTerm: '학급자치회',
    variantTerms: ['학급 자치회', '학급 회의회', '어린이회'],
    tip: '임원 활동 기재 시 공식 기구명(학급자치회)으로 통일합니다.',
  },
];

export function CustomRulesModal({ open, onClose }: CustomRulesModalProps) {
  const customRules = useSettingsStore((s) => s.customRules);
  const addCustomRule = useSettingsStore((s) => s.addCustomRule);
  const removeCustomRule = useSettingsStore((s) => s.removeCustomRule);

  const consistencyRules = useSettingsStore((s) => s.auditConsistencyRules);
  const addConsistencyRule = useSettingsStore((s) => s.addAuditConsistencyRule);
  const removeConsistencyRule = useSettingsStore((s) => s.removeAuditConsistencyRule);

  const [tab, setTab] = useState<'forbidden' | 'consistency'>('forbidden');

  const [keyword, setKeyword] = useState('');
  const [level, setLevel] = useState<WarningSeverity>('warn');
  const [tip, setTip] = useState('');

  const [preferredTerm, setPreferredTerm] = useState('');
  const [variantsRaw, setVariantsRaw] = useState('');
  const [consistencyTip, setConsistencyTip] = useState('');

  const handleAddForbidden = () => {
    if (!keyword.trim()) return;
    addCustomRule({
      keyword: keyword.trim(),
      level,
      tip: tip.trim() || '학교·교사 맞춤 기재 유의 표현입니다.',
    });
    setKeyword('');
    setTip('');
  };

  const handleAddConsistency = () => {
    const preferred = preferredTerm.trim();
    const variants = variantsRaw
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== preferred);
    if (!preferred || variants.length === 0) return;
    addConsistencyRule({
      preferredTerm: preferred,
      variantTerms: variants,
      tip: consistencyTip.trim() || `동학년 권장 표기 '${preferred}'(으)로 통일하세요.`,
    });
    setPreferredTerm('');
    setVariantsRaw('');
    setConsistencyTip('');
  };

  return (
    <ModalDialog open={open} onClose={onClose} titleId="custom-rules-title" maxWidthClass="max-w-lg">
      <div className="space-y-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h1
              id="custom-rules-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <ShieldAlert size={18} className="text-amber-500" />
              <span>학교·동학년 커스텀 검수 사전</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              금지어 사전과 종합일람표 표기 통일 규칙은 동학년 프리셋 공유 코드로 함께 나눌 수 있습니다.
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

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('forbidden')}
            className={`py-2 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'forbidden'
                ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-200 shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ShieldAlert size={13} />
            <span>금지어·유의어 ({customRules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('consistency')}
            className={`py-2 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'consistency'
                ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-200 shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <SpellCheck2 size={13} />
            <span>표기 통일 규칙 ({consistencyRules.length})</span>
          </button>
        </div>

        {tab === 'forbidden' ? (
          <>
            <div className="surface-subtle border rounded-2xl p-3.5 space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddForbidden();
                  }}
                  placeholder="금지·유의 단어 (쉼표로 여러 개 입력)"
                  className="surface-input flex-1 px-3 py-2 text-xs border rounded-xl min-w-0"
                />
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as WarningSeverity)}
                  className="surface-input px-2.5 py-2 text-xs font-bold border rounded-xl cursor-pointer"
                  aria-label="경고 수준"
                >
                  <option value="warn">주의 (황색)</option>
                  <option value="error">금지 (적색)</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tip}
                  onChange={(e) => setTip(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddForbidden();
                  }}
                  placeholder="안내 문구 (예: '학교 공식 명칭 사용 권장')"
                  className="surface-input flex-1 px-3 py-2 text-xs border rounded-xl min-w-0"
                />
                <button
                  type="button"
                  onClick={handleAddForbidden}
                  disabled={!keyword.trim()}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus size={13} />
                  <span>등록</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-slate-400">빠른 예시 추가:</span>
                {SAMPLE_PRESETS.map((sample) => (
                  <button
                    key={sample.keyword}
                    type="button"
                    onClick={() => addCustomRule(sample)}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                  >
                    + {sample.keyword.split(',')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
              {customRules.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">
                  아직 등록된 커스텀 금지어가 없습니다.
                </p>
              ) : (
                customRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="surface-card border rounded-xl p-3 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            rule.level === 'error'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200'
                          }`}
                        >
                          {rule.level === 'error' ? '금지' : '주의'}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-100 break-all">
                          {rule.keyword}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{rule.tip}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCustomRule(rule.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer flex-shrink-0"
                      title="삭제"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <>
            <div className="surface-subtle border rounded-2xl p-3.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={preferredTerm}
                  onChange={(e) => setPreferredTerm(e.target.value)}
                  placeholder="권장 공식 표기 (예: 가을 현장체험학습)"
                  className="surface-input px-3 py-2 text-xs border rounded-xl"
                />
                <input
                  type="text"
                  value={variantsRaw}
                  onChange={(e) => setVariantsRaw(e.target.value)}
                  placeholder="바꿀 비통일 표기 (쉼표 구분: 가을 소풍, 현장 체험 학습)"
                  className="surface-input px-3 py-2 text-xs border rounded-xl"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={consistencyTip}
                  onChange={(e) => setConsistencyTip(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddConsistency();
                  }}
                  placeholder="안내 문구 (선택)"
                  className="surface-input flex-1 px-3 py-2 text-xs border rounded-xl min-w-0"
                />
                <button
                  type="button"
                  onClick={handleAddConsistency}
                  disabled={!preferredTerm.trim() || !variantsRaw.trim()}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus size={13} />
                  <span>등록</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-slate-400">빠른 예시 추가:</span>
                {SAMPLE_CONSISTENCY_PRESETS.map((sample) => (
                  <button
                    key={sample.preferredTerm}
                    type="button"
                    onClick={() => addConsistencyRule(sample)}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-400 cursor-pointer"
                  >
                    + {sample.preferredTerm}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
              {consistencyRules.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">
                  등록된 표기 통일 규칙이 없습니다. 동학년에서 통일할 행사명·기구명을 추가해 보세요.
                </p>
              ) : (
                consistencyRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="surface-card border rounded-xl p-3 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-200">
                          권장
                        </span>
                        <span className="font-extrabold text-slate-800 dark:text-slate-100">
                          {rule.preferredTerm}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          ← {rule.variantTerms.join(', ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{rule.tip}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeConsistencyRule(rule.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer flex-shrink-0"
                      title="삭제"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            완료
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
