import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Link2, Share2, ShieldCheck, Upload, X } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import {
  buildPresetShareUrl,
  buildTeacherPresetPack,
  decodePresetCode,
  downloadPresetPackFile,
  encodePresetCode,
  inspectPresetPackPii,
  type TeacherPresetPackV1,
} from '../../utils/presetShare';
import { copyToClipboard } from '../../utils/text';
import { ModalDialog } from '../common/ModalDialog';

export function PresetShareModal() {
  const open = useUiStore((s) => s.showPresetShareModal);
  const incomingCode = useUiStore((s) => s.incomingPresetCode);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const setShowLanding = useUiStore((s) => s.setShowLanding);
  const setToast = useUiStore((s) => s.setToast);

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel) ?? 5;
  const subjectData = useWorkspaceStore((s) => s.subjectData);
  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const levelMode = useWorkspaceStore((s) => s.levelMode);
  const levelNames = useWorkspaceStore((s) => s.levelNames);
  const creativeData = useWorkspaceStore((s) => s.creativeData);
  const applyPresetPack = useWorkspaceStore((s) => s.applyPresetPack);

  const customRules = useSettingsStore((s) => s.customRules);
  const auditConsistencyRules = useSettingsStore((s) => s.auditConsistencyRules);
  const customStandards = useSettingsStore((s) => s.customStandards);
  const mergeCustomRules = useSettingsStore((s) => s.mergeCustomRules);
  const mergeAuditConsistencyRules = useSettingsStore((s) => s.mergeAuditConsistencyRules);
  const mergeCustomStandards = useSettingsStore((s) => s.mergeCustomStandards);

  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [title, setTitle] = useState(`${gradeLevel}학년 동학년 평가 프리셋`);
  const [incSubject, setIncSubject] = useState(true);
  const [incStyle, setIncStyle] = useState(true);
  const [incCreative, setIncCreative] = useState(true);
  const [incRules, setIncRules] = useState(true);
  const [incConsistencyRules, setIncConsistencyRules] = useState(true);
  const [incStandards, setIncStandards] = useState(true);
  const [generatedCode, setGeneratedCode] = useState('');
  const [copiedFlag, setCopiedFlag] = useState(false);

  const [importInput, setImportInput] = useState('');
  const [decodedPack, setDecodedPack] = useState<TeacherPresetPackV1 | null>(null);
  const [decodeErr, setDecodeErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(`${gradeLevel}학년 동학년 평가 프리셋`);
    setGeneratedCode('');
    setCopiedFlag(false);
    setDecodeErr('');
    if (incomingCode) {
      setTab('import');
      setImportInput(incomingCode);
      void decodePresetCode(incomingCode)
        .then((pack) => {
          setDecodedPack(pack);
          setDecodeErr('');
        })
        .catch((err) => {
          setDecodedPack(null);
          setDecodeErr(err instanceof Error ? err.message : '공유 코드를 해석하지 못했습니다.');
        });
    } else {
      setTab('export');
      setImportInput('');
      setDecodedPack(null);
    }
  }, [open, incomingCode, gradeLevel]);

  const onClose = () => setShowPresetShareModal(false, null);

  const buildCurrentPack = (): TeacherPresetPackV1 =>
    buildTeacherPresetPack({
      title,
      gradeLevel,
      includeSubjectTemplates: incSubject,
      includeWritingStyle: incStyle,
      includeCreativeEvents: incCreative,
      includeCustomRules: incRules,
      includeAuditConsistencyRules: incConsistencyRules,
      includeCustomStandards: incStandards,
      subjectItems: subjectData.items,
      writingStyle,
      levelMode,
      levelNames,
      creativeEvents: creativeData.selectedEvents,
      customRules,
      auditConsistencyRules,
      customStandards,
    });

  const handleGenerateAndCopy = async (asLink: boolean) => {
    const pack = buildCurrentPack();
    const pii = inspectPresetPackPii(pack);
    if (pii.length > 0) {
      setToast({
        type: 'error',
        message: `프리셋에 개인정보 의심 표현(${pii.map((p) => p.category).join(', ')})이 포함되어 공유할 수 없습니다.`,
      });
      return;
    }
    const code = await encodePresetCode(pack);
    setGeneratedCode(code);
    const payload = asLink ? buildPresetShareUrl(code) : code;
    const ok = await copyToClipboard(payload);
    if (ok) {
      setCopiedFlag(true);
      setTimeout(() => setCopiedFlag(false), 2000);
      setToast({
        type: 'success',
        message: asLink
          ? '동학년 공유 링크를 복사했습니다! 메신저에 붙여넣어 전달하세요.'
          : '프리셋 공유 코드를 복사했습니다.',
      });
    }
  };

  const handleDownloadFile = () => {
    const pack = buildCurrentPack();
    const pii = inspectPresetPackPii(pack);
    if (pii.length > 0) {
      setToast({
        type: 'error',
        message: `개인정보 의심 표현(${pii.map((p) => p.category).join(', ')})을 먼저 제거해주세요.`,
      });
      return;
    }
    downloadPresetPackFile(pack);
    setToast({ type: 'success', message: '프리셋 파일(.vibehong-preset.json)을 저장했습니다.' });
  };

  const handleParseInput = async (raw: string) => {
    setImportInput(raw);
    if (!raw.trim()) {
      setDecodedPack(null);
      setDecodeErr('');
      return;
    }
    try {
      const pack = await decodePresetCode(raw);
      setDecodedPack(pack);
      setDecodeErr('');
    } catch (err) {
      setDecodedPack(null);
      setDecodeErr(err instanceof Error ? err.message : '프리셋 코드를 해석하지 못했습니다.');
    }
  };

  const handleApplyPack = (mode: 'new-slot' | 'merge') => {
    if (!decodedPack) return;
    applyPresetPack(decodedPack, mode);
    setShowLanding(false);
    if (decodedPack.customRules?.length) mergeCustomRules(decodedPack.customRules);
    if (decodedPack.auditConsistencyRules?.length) {
      mergeAuditConsistencyRules(decodedPack.auditConsistencyRules);
    }
    if (decodedPack.customStandards?.length) mergeCustomStandards(decodedPack.customStandards);
    if (window.location.hash.startsWith('#preset=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setToast({
      type: 'success',
      message:
        mode === 'new-slot'
          ? `'${decodedPack.title}' 프리셋으로 새 프로젝트 슬롯을 만들었습니다.`
          : `'${decodedPack.title}' 프리셋 설정을 현재 슬롯에 반영했습니다.`,
    });
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={onClose} titleId="preset-share-title" maxWidthClass="max-w-lg">
      <div className="space-y-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h1
              id="preset-share-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Share2 size={18} className="text-indigo-600 dark:text-indigo-400" />
              <span>동학년 협업 프리셋 공유</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              API 키와 학생별 결과는 완전히 제외하고, 평가요소 틀·문체·행사·커스텀 사전만 안전하게 나눕니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="모달 닫기"
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`py-2 rounded-lg cursor-pointer transition-colors ${
              tab === 'export'
                ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-200 shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            프리셋 공유하기
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`py-2 rounded-lg cursor-pointer transition-colors ${
              tab === 'import'
                ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-200 shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            공유받은 프리셋 불러오기
          </button>
        </div>

        {tab === 'export' ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                프리셋 이름
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="surface-input w-full px-3 py-2 text-xs border rounded-xl"
              />
            </div>

            <div className="surface-subtle border rounded-2xl p-3.5 space-y-2 text-xs">
              <p className="font-bold text-slate-700 dark:text-slate-200">포함할 항목</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  { checked: incSubject, set: setIncSubject, label: '교과 평가요소 틀 (인원 제외)' },
                  { checked: incStyle, set: setIncStyle, label: '문체 · 분량 프리셋' },
                  { checked: incCreative, set: setIncCreative, label: '자율활동 행사 선택' },
                  { checked: incRules, set: setIncRules, label: `커스텀 금지어 (${customRules.length}개)` },
                  {
                    checked: incConsistencyRules,
                    set: setIncConsistencyRules,
                    label: `표기 통일 규칙 (${auditConsistencyRules.length}개)`,
                  },
                  {
                    checked: incStandards,
                    set: setIncStandards,
                    label: `커스텀 성취기준 (${customStandards.length}개)`,
                  },
                ].map((opt) => (
                  <label key={opt.label} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="accent-indigo-600 rounded cursor-pointer"
                    />
                    <span className="text-slate-700 dark:text-slate-200">{opt.label}</span>
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1 pt-1">
                <ShieldCheck size={13} />
                <span>API 키 · 학생별 생성 결과 · 전학생 번호는 절대 포함되지 않습니다.</span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleGenerateAndCopy(true)}
                className="px-3 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedFlag ? <Check size={14} /> : <Link2 size={14} />}
                <span>공유 링크 복사</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGenerateAndCopy(false)}
                className="px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy size={14} />
                <span>코드만 복사</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="px-3 py-2.5 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download size={14} />
                <span>파일 저장</span>
              </button>
            </div>

            {generatedCode && (
              <textarea
                readOnly
                rows={2}
                value={generatedCode}
                className="surface-input w-full p-2.5 text-[11px] font-mono border rounded-xl text-slate-500"
              />
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                공유 링크 또는 코드 붙여넣기
              </span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="text-xs font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Upload size={13} />
                <span>프리셋 파일 열기</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (fileRef.current) fileRef.current.value = '';
                  if (f) await handleParseInput(await f.text());
                }}
              />
            </div>

            <textarea
              rows={3}
              value={importInput}
              onChange={(e) => void handleParseInput(e.target.value)}
              placeholder="VB1Z_... 공유 코드나 #preset=... 링크를 붙여넣으세요."
              className="surface-input w-full p-3 text-xs border rounded-xl font-mono"
            />

            {decodeErr && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{decodeErr}</p>
            )}

            {decodedPack && (
              <div className="bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-3.5 space-y-2 text-xs">
                <p className="font-extrabold text-emerald-900 dark:text-emerald-200">
                  {decodedPack.title} ({decodedPack.gradeLevel}학년)
                </p>
                <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 list-disc list-inside">
                  {decodedPack.subjectTemplates && (
                    <li>교과 평가요소 틀 {decodedPack.subjectTemplates.length}개</li>
                  )}
                  {decodedPack.writingStyle && <li>교사 문체·분량 프리셋 포함</li>}
                  {decodedPack.creativeEvents && (
                    <li>자율활동 행사 {decodedPack.creativeEvents.length}개</li>
                  )}
                  {decodedPack.customRules && (
                    <li>커스텀 금지어 {decodedPack.customRules.length}개</li>
                  )}
                  {decodedPack.customStandards && (
                    <li>커스텀 성취기준 {decodedPack.customStandards.length}개</li>
                  )}
                </ul>
                <div className="flex flex-wrap justify-end gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => handleApplyPack('merge')}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 cursor-pointer"
                  >
                    현재 슬롯에 덮어쓰기
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPack('new-slot')}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  >
                    새 슬롯으로 불러오기 (권장)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
