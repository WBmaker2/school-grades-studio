import { useMemo, useState } from 'react';
import { Plus, Search, Star, Trash2 } from 'lucide-react';
import { getGradeGroup } from '../../../data/curriculum/loader';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import type { GradeCurriculumMap, GradeLevel } from '../../../types/domain';
import { matchKoreanQuery } from '../../../utils/hangulSearch';

interface StandardPickerPanelProps {
  gradeLevel: GradeLevel;
  curriculum: GradeCurriculumMap;
  currentSubject: string;
  selectedLines: string[];
  onSelectSubject: (subject: string) => void;
  onToggleStandard: (line: string) => void;
}

export function StandardPickerPanel({
  gradeLevel,
  curriculum,
  currentSubject,
  selectedLines,
  onSelectSubject,
  onToggleStandard,
}: StandardPickerPanelProps) {
  const favorites = useSettingsStore((s) => s.favoriteStandards);
  const toggleFavorite = useSettingsStore((s) => s.toggleFavoriteStandard);
  const customStandards = useSettingsStore((s) => s.customStandards);
  const addCustomStandard = useSettingsStore((s) => s.addCustomStandard);
  const removeCustomStandard = useSettingsStore((s) => s.removeCustomStandard);

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState<string>('전체');
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customCode, setCustomCode] = useState('');
  const [customText, setCustomText] = useState('');

  const subjects = Object.keys(curriculum);
  const gradeGroup = getGradeGroup(gradeLevel);
  const allGradeStandards = useMemo(() => Object.values(curriculum).flat(), [curriculum]);

  const baseStandards = onlyFavorites
    ? allGradeStandards.filter((s) => favorites.includes(s.code))
    : curriculum[currentSubject] || [];

  const domains = useMemo(() => {
    const set = new Set<string>();
    baseStandards.forEach((s) => {
      if (s.domain) set.add(s.domain);
    });
    return ['전체', ...set];
  }, [baseStandards]);

  const activeDomain = domains.includes(selectedDomain) ? selectedDomain : '전체';

  const filteredStandards = useMemo(() => {
    const q = searchQuery.trim();
    const byDomain =
      activeDomain === '전체'
        ? baseStandards
        : baseStandards.filter((s) => s.domain === activeDomain);
    const list = q
      ? byDomain.filter(
          (s) =>
            matchKoreanQuery(s.code, q) ||
            matchKoreanQuery(s.text, q) ||
            (s.domain ? matchKoreanQuery(s.domain, q) : false),
        )
      : byDomain;
    return [...list].sort(
      (a, b) => Number(favorites.includes(b.code)) - Number(favorites.includes(a.code)),
    );
  }, [baseStandards, activeDomain, searchQuery, favorites]);

  const handleAddCustom = () => {
    const text = customText.trim();
    if (!text) return;
    const code = customCode.trim() || `학교자율-${Date.now().toString().slice(-3)}`;
    addCustomStandard({
      gradeGroup,
      subject: currentSubject || '학교자율',
      standard: { code, domain: '학교 커스텀', text, isCustom: true },
    });
    setCustomCode('');
    setCustomText('');
    setShowAddCustom(false);
  };

  const findCustomEntryId = (code: string) =>
    customStandards.find((c) => c.gradeGroup === gradeGroup && c.standard.code === code)?.id;

  return (
    <div className="surface-subtle p-3 rounded-xl border space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setOnlyFavorites((v) => !v);
            setSelectedDomain('전체');
          }}
          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1 transition-colors ${
            onlyFavorites
              ? 'bg-amber-500 text-white'
              : 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
          }`}
        >
          <Star size={12} fill={onlyFavorites ? 'currentColor' : 'none'} />
          <span>즐겨찾기 ({favorites.length})</span>
        </button>
        {subjects.map((subj) => (
          <button
            key={subj}
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setSelectedDomain('전체');
              onSelectSubject(subj);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              !onlyFavorites && currentSubject === subj
                ? 'bg-indigo-600 text-white'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {subj}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowAddCustom((v) => !v)}
          className="ml-auto px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus size={12} />
          <span>커스텀 추가</span>
        </button>
      </div>

      {showAddCustom && (
        <div className="surface-card border rounded-xl p-2.5 space-y-2 text-xs">
          <p className="font-bold text-slate-700 dark:text-slate-200">
            학교 자율시간 · 재구성 성취기준 추가 ({currentSubject})
          </p>
          <div className="flex flex-col sm:flex-row gap-1.5">
            <input
              type="text"
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value)}
              placeholder="코드 (예: 자율01-01)"
              className="surface-input sm:w-32 px-2.5 py-1.5 border rounded-lg text-xs"
            />
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddCustom();
              }}
              placeholder="성취기준 문구를 입력하세요"
              className="surface-input flex-1 px-2.5 py-1.5 border rounded-lg text-xs"
            />
            <button
              type="button"
              onClick={handleAddCustom}
              disabled={!customText.trim()}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs disabled:opacity-45 cursor-pointer"
            >
              저장
            </button>
          </div>
        </div>
      )}

      {domains.length > 2 && (
        <div className="flex flex-wrap items-center gap-1">
          {domains.map((dom) => (
            <button
              key={dom}
              type="button"
              onClick={() => setSelectedDomain(dom)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                activeDomain === dom
                  ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200'
                  : 'text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {dom}
            </button>
          ))}
        </div>
      )}

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="코드·키워드·초성 검색 (예: 분수, ㅂㅅ, 토론, 6수01)"
          className="surface-input w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs"
        />
      </div>

      <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
        {filteredStandards.map((s) => {
          const line = `[${s.code}] ${s.text}`;
          const checked = selectedLines.includes(line);
          const isFav = favorites.includes(s.code);
          const customId = s.isCustom ? findCustomEntryId(s.code) : undefined;
          return (
            <div
              key={`${s.code}_${s.text.slice(0, 8)}`}
              className={`flex items-start gap-2 p-2 rounded-lg text-xs border transition-colors ${
                checked
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-900 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-100'
                  : 'bg-white dark:bg-slate-800/80 border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleStandard(line)}
                className="mt-0.5 accent-indigo-600 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onToggleStandard(line)}
                className="flex-1 text-left leading-snug cursor-pointer"
              >
                <strong className="text-indigo-600 dark:text-indigo-400 mr-1">[{s.code}]</strong>
                {s.domain && (
                  <span className="inline-block mr-1 px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-700 text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                    {s.domain}
                  </span>
                )}
                {s.text}
              </button>
              <div className="flex items-center gap-0.5 flex-shrink-0">
                {customId && (
                  <button
                    type="button"
                    onClick={() => removeCustomStandard(customId)}
                    className="p-0.5 text-slate-300 hover:text-rose-500 cursor-pointer"
                    title="커스텀 성취기준 삭제"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleFavorite(s.code)}
                  className={`p-0.5 cursor-pointer ${
                    isFav ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                  }`}
                  title={isFav ? '즐겨찾기 해제' : '즐겨찾기 등록'}
                >
                  <Star size={13} fill={isFav ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>
          );
        })}
        {filteredStandards.length === 0 && (
          <p className="text-center text-xs text-slate-400 py-4">
            {onlyFavorites
              ? '즐겨찾기한 성취기준이 없습니다. 별(★)을 눌러 등록하세요.'
              : '검색 결과가 없습니다. 초성(예: ㅂㅅ)이나 다른 키워드로 검색해보세요.'}
          </p>
        )}
      </div>
    </div>
  );
}
