import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import {
  NEIS_EXTENSION_ZIP_FILENAME,
  getDetectedNeisExtensionVersion,
  getNeisExtensionZipUrl,
  pingNeisExtension,
  subscribeNeisExtensionEvents,
} from '../../utils/neisExtensionBridge';
import { copyToClipboard } from '../../utils/text';
import { ModalDialog } from '../common/ModalDialog';

interface NeisExtensionGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const INSTALL_STEPS = [
  {
    step: 1,
    title: '확장프로그램 ZIP 파일 다운로드',
    desc: '아래 초록색 다운로드 버튼을 눌러 neis-autofill-extension.zip 파일을 저장합니다.',
  },
  {
    step: 2,
    title: '내려받은 ZIP 파일 압축 풀기',
    desc: '다운로드 폴더에서 ZIP 파일을 우클릭 → [압축 풀기]를 실행해 neis-autofill 폴더를 만듭니다.',
  },
  {
    step: 3,
    title: '크롬/엣지 확장프로그램 관리 화면 열기',
    desc: '새 탭 주소창에 chrome://extensions (엣지는 edge://extensions)를 붙여넣고 이동합니다.',
  },
  {
    step: 4,
    title: '개발자 모드 켜고 압축 푼 폴더 불러오기',
    desc: '개발자 모드 스위치를 켠 뒤 [압축해제된 확장 프로그램 로드]를 눌러 neis-autofill 폴더를 선택합니다.',
  },
  {
    step: 5,
    title: '새로고침 후 NEIS 1번 입력칸 클릭',
    desc: '생기부 스튜디오와 NEIS 탭을 새로고침(F5)한 뒤, 미니 창 [⚡ 자동입력] → NEIS 1번 칸을 한 번 클릭하세요.',
  },
];

export function NeisExtensionGuideModal({ open, onClose }: NeisExtensionGuideModalProps) {
  const [extVersion, setExtVersion] = useState<string | null>(() => getDetectedNeisExtensionVersion());
  const [copiedBrowser, setCopiedBrowser] = useState<'chrome' | 'edge' | null>(null);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setExtVersion(getDetectedNeisExtensionVersion());
    setCheckMsg(null);
    return subscribeNeisExtensionEvents({
      onConnected: (ver) => {
        setExtVersion(ver);
        setCheckMsg(`확장프로그램(v${ver}) 연결이 확인되었습니다!`);
      },
    });
  }, [open]);

  const handleCopyUrl = async (browser: 'chrome' | 'edge') => {
    const url = browser === 'chrome' ? 'chrome://extensions' : 'edge://extensions';
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedBrowser(browser);
      window.setTimeout(() => setCopiedBrowser((prev) => (prev === browser ? null : prev)), 2000);
    }
  };

  const handleRecheck = () => {
    const detected = getDetectedNeisExtensionVersion();
    if (detected) {
      setExtVersion(detected);
      setCheckMsg(`확장프로그램(v${detected})이 정상 연결되어 있습니다.`);
      return;
    }
    pingNeisExtension();
    setCheckMsg('아직 연결되지 않았습니다. 설치 후 이 페이지를 새로고침(F5)해 주세요.');
  };

  const zipUrl = getNeisExtensionZipUrl();

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="neis-ext-guide-title"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-300 flex items-center justify-center flex-shrink-0">
              <Zap size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1
                  id="neis-ext-guide-title"
                  className="font-extrabold text-sm text-slate-900 dark:text-white"
                >
                  NEIS 순차 자동입력 확장프로그램 설치
                </h1>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    extVersion
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {extVersion ? `연결됨 v${extVersion}` : '미설치'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                크롬·엣지 모두 지원 · 1번 평어 칸 클릭 한 번으로 마지막 번호까지 자동 입력
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="설치 안내 닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {extVersion && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 p-2.5 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 size={16} className="flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              확장프로그램이 연결되어 있습니다. <b>미니 창 띄우기 → [⚡ 자동입력]</b>을 눌러 바로
              사용해 보세요!
            </span>
          </div>
        )}

        {/* 다운로드 + 주소 복사 액션 */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2.5">
          <a
            href={zipUrl}
            download={NEIS_EXTENSION_ZIP_FILENAME}
            className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
          >
            <Download size={14} />
            <span>확장프로그램 다운로드 ({NEIS_EXTENSION_ZIP_FILENAME})</span>
          </a>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyUrl('chrome')}
              className="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              {copiedBrowser === 'chrome' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedBrowser === 'chrome' ? '복사됨!' : 'Chrome 주소 복사'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyUrl('edge')}
              className="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              {copiedBrowser === 'edge' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedBrowser === 'edge' ? '복사됨!' : 'Edge 주소 복사'}</span>
            </button>
          </div>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 text-center">
            브라우저 보안 정책상 확장 관리 주소는 클릭 이동이 불가해 주소창에 직접 붙여넣기(Ctrl+V)해야 합니다.
          </p>
        </div>

        {/* 5단계 설치 체크리스트 */}
        <ol className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {INSTALL_STEPS.map((item) => (
            <li
              key={item.step}
              className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200"
            >
              <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-extrabold text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5">
                {item.step}
              </span>
              <div className="min-w-0">
                <p className="font-bold text-slate-900 dark:text-white leading-snug">{item.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {/* 흔한 실수 방지 + 개인정보 안내 */}
        <div className="space-y-2">
          <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-2.5 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              <b>자주 하는 실수:</b> <code>.zip</code> 파일 자체를 고르면 로드되지 않습니다. 반드시
              압축을 푼 뒤, 안에 <code>manifest.json</code> 파일이 보이는 <b>neis-autofill</b>{' '}
              폴더를 선택해 주세요.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 p-2.5 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <ShieldCheck size={14} className="flex-shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <p className="leading-relaxed">
              <b>개인정보 안전 설계:</b> 평어는 메모리 전용 공간에만 잠시 보관 후 완료 즉시 삭제되며
              외부 서버로 전송되지 않습니다. NEIS [저장] 버튼은 자동으로 누르지 않습니다.
            </p>
          </div>
        </div>

        {checkMsg && (
          <p className="text-[11px] font-semibold text-center text-indigo-600 dark:text-indigo-300">
            {checkMsg}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleRecheck}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>연결 다시 확인</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white hover:bg-indigo-600 dark:hover:bg-indigo-500 text-xs font-bold cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
