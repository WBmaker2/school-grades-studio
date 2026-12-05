import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Loader2, Search, Star, Trash2, Upload } from 'lucide-react';
import { loadCurriculumForGrade } from '../../../data/curriculum/loader';
import type { EvalItem, GradeCurriculumMap, GradeLevel, LevelDef } from '../../../types/domain';
import { sumLevelCounts } from '../../../utils/evalLevels';
import { loadFavoriteStandards, saveFavoriteStandards } from '../../../utils/storage';

interface EvalItemCardProps {
  item: EvalItem;
  index: number;
  total: number;
  gradeLevel: GradeLevel;
  levelDef: LevelDef;
  isParsing: boolean;
  onChange: (patch: Partial<EvalItem>) => void;
  onRemove: () => void;
  onUploadFile: (file: File) => void;
}

export function EvalItemCard({
  item,
  index,
  total,
  gradeLevel,
  levelDef,
  isParsing,
  onChange,
  onRemove,
  onUploadFile,
}: EvalItemCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showStandardPicker, setShowStandardPicker] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteStandards());
  const [curriculum, setCurriculum] = useState<GradeCurriculumMap>({});

  useEffect(() => {
    let mounted = true;
    loadCurriculumForGrade(gradeLevel).then((data) => {
      if (mounted) setCurriculum(data);
    });
    return () => {
      mounted = false;
    };
  }, [gradeLevel]);

  const subjects = Object.keys(curriculum);
  const currentSubject = subjects.includes(item.subject) ? item.subject : subjects[0] || '국어';
  const allGradeStandards = useMemo(() => Object.values(curriculum).flat(), [curriculum]);
  const standards = onlyFavorites
    ? allGradeStandards.filter((s) => favorites.includes(s.code))
    : curriculum[currentSubject] || [];

  const filteredStandards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? standards.filter(
          (s) => s.code.toLowerCase().includes(q) || s.text.toLowerCase().includes(q),
        )
      : standards;
    return [...list].sort((a, b) => Number(favorites.includes(b.code)) - Number(favorites.includes(a.code)));
  }, [standards, searchQuery, favorites]);

  const selectedLines = useMemo(
    () => item.achievementStandard.split('\n').map((s) => s.trim()).filter(Boolean),
    [item.achievementStandard],
  );

  const toggleStandard = (line: string) => {
    const next = selectedLines.includes(line)
      ? selectedLines.filter((l) => l !== line)
      : [...selectedLines, line];
    onChange({ achievementStandard: next.join('\n') });
  };

  const toggleFavorite = (code: string) => {
    setFavorites((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
      saveFavoriteStandards(next);
      return next;
    });
  };

  const totalStudents = sumLevelCounts(item.counts, levelDef);

  return (
    <div className="surface-card rounded-2xl border p-4 sm:p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-700/80">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-xs font-extrabold">
            평가요소 {index + 1}
          </span>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            총 {totalStudents}명
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={isParsing}
            className="px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="엑셀·한글(hwpx)·워드(docx) 평가표 자동 인식 (개인정보 자동 차단)"
          >
            {isParsing ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            <span>평가표 불러오기</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv,.docx,.hwpx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (fileRef.current) fileRef.current.value = '';
              if (file) onUploadFile(file);
            }}
          />
          {total > 1 && (
            <button
              type="button"
              onClick={onRemove}
              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
              title="평가요소 삭제"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* 성취기준 선택 영역 */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <BookOpen size={14} className="text-indigo-500" />
            <span>성취기준 선택 ({gradeLevel}학년군 교육과정)</span>
          </label>
          <button
            type="button"
            onClick={() => setShowStandardPicker((v) => !v)}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
          >
            {showStandardPicker ? '검색창 닫기' : '성취기준 검색·선택'}
          </button>
        </div>

        {showStandardPicker && (
          <div className="surface-subtle p-3 rounded-xl border space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setOnlyFavorites((v) => !v)}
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
                    onChange({ subject: subj });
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
            </div>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="코드 또는 키워드 검색 (예: 분수, 토론, 실험)"
                className="surface-input w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs"
              />
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
              {filteredStandards.map((s) => {
                const line = `[${s.code}] ${s.text}`;
                const checked = selectedLines.includes(line);
                const isFav = favorites.includes(s.code);
                return (
                  <div
                    key={s.code}
                    className={`flex items-start gap-2 p-2 rounded-lg text-xs border transition-colors ${
                      checked
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-100'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStandard(line)}
                      className="mt-0.5 accent-indigo-600 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => toggleStandard(line)}
                      className="flex-1 text-left leading-snug cursor-pointer"
                    >
                      <strong className="text-indigo-600 dark:text-indigo-400 mr-1">[{s.code}]</strong>
                      {s.text}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(s.code)}
                      className={`p-0.5 cursor-pointer flex-shrink-0 ${
                        isFav ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                      }`}
                      title={isFav ? '즐겨찾기 해제' : '즐겨찾기 등록'}
                    >
                      <Star size={13} fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })}
              {filteredStandards.length === 0 && (
                <p className="text-center text-xs text-slate-400 py-4">
                  {onlyFavorites ? '즐겨찾기한 성취기준이 없습니다. 별(★)을 눌러 등록하세요.' : '검색 결과가 없습니다.'}
                </p>
              )}
            </div>
          </div>
        )}

        <textarea
          value={item.achievementStandard}
          onChange={(e) => onChange({ achievementStandard: e.target.value })}
          rows={2}
          placeholder="선택된 성취기준이 표시되거나 직접 붙여넣을 수 있습니다."
          className="surface-input w-full p-3 border rounded-xl text-xs sm:text-sm leading-relaxed resize-y"
        />
      </div>

      {/* 세부 평가내용 */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
          평가 과제 · 수업 관찰 내용
        </label>
        <textarea
          value={item.topic}
          onChange={(e) => onChange({ topic: e.target.value })}
          rows={2}
          placeholder="예: 분모가 같은 분수의 덧셈 원리를 그림으로 설명하고 실생활 문제를 해결하는 수행평가"
          className="surface-input w-full p-3 border rounded-xl text-xs sm:text-sm leading-relaxed resize-y"
        />
      </div>

      {/* 수준별 인원 & 지정 번호 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            수준별 인원 배정 및 번호 지정
          </span>
          <span className="text-[11px] text-slate-400">번호를 비워두면 앞 번호부터 차례로 배치</span>
        </div>
        <div
          className={`grid grid-cols-2 ${
            levelDef.ids.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'
          } gap-2.5`}
        >
          {levelDef.ids.map((lvl) => (
            <div key={lvl} className="surface-subtle p-3 rounded-xl border space-y-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                  {levelDef.labels[lvl]}
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={item.counts[lvl] ?? 0}
                    onChange={(e) =>
                      onChange({
                        counts: {
                          ...item.counts,
                          [lvl]: Math.max(0, parseInt(e.target.value, 10) || 0),
                        },
                      })
                    }
                    className="surface-input w-14 text-center py-1 px-1.5 border rounded-lg text-xs font-bold"
                    aria-label={`${levelDef.labels[lvl]} 인원수`}
                  />
                  <span className="text-[11px] text-slate-500">명</span>
                </div>
              </div>
              <input
                type="text"
                value={item.specificPositions[lvl] || ''}
                onChange={(e) =>
                  onChange({
                    specificPositions: {
                      ...item.specificPositions,
                      [lvl]: e.target.value,
                    },
                  })
                }
                placeholder="지정 번호 (예: 1, 4, 9)"
                className="surface-input w-full px-2.5 py-1.5 border rounded-lg text-[11px]"
                aria-label={`${levelDef.labels[lvl]} 지정 학생 번호`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
