import { Eye, Filter, Grid3X3, LayoutList, Search } from 'lucide-react';
import type { AuditFilterState, AuditIssueCategory } from '../../../types/audit';

interface AuditFilterBarProps {
  filters: AuditFilterState;
  areas: string[];
  showWhitespaceMarkers: boolean;
  viewMode: 'list' | 'matrix';
  totalCount: number;
  visibleCount: number;
  onChangeFilters: (patch: Partial<AuditFilterState>) => void;
  onResetFilters: () => void;
  onToggleWhitespaceMarkers: () => void;
  onChangeViewMode: (mode: 'list' | 'matrix') => void;
}

const CATEGORY_OPTIONS: Array<{ id: 'all' | AuditIssueCategory; label: string }> = [
  { id: 'all', label: '전체 유형' },
  { id: 'spacing', label: '2칸 공백·띄어쓰기' },
  { id: 'format', label: '서식·부호·줄바꿈' },
  { id: 'grammar', label: '문법·맞춤법' },
  { id: 'content', label: '내용 오류' },
  { id: 'neis', label: 'NEIS 금지어·바이트' },
  { id: 'consistency', label: '공란·중복' },
];

export function AuditFilterBar({
  filters,
  areas,
  showWhitespaceMarkers,
  viewMode,
  totalCount,
  visibleCount,
  onChangeFilters,
  onResetFilters,
  onToggleWhitespaceMarkers,
  onChangeViewMode,
}: AuditFilterBarProps) {
  const hasActiveFilter =
    filters.severity !== 'all' ||
    filters.category !== 'all' ||
    filters.area !== 'all' ||
    filters.search.trim().length > 0 ||
    filters.onlyWithIssues;

  return (
    <div className="surface-subtle border rounded-2xl p-3 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        {/* 심각도 필터 */}
        <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 font-bold">
          {(
            [
              { id: 'all', label: '전체' },
              { id: 'error', label: '필수 수정' },
              { id: 'warn', label: '확인 권장' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeFilters({ severity: opt.id })}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                filters.severity === opt.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* 유형 필터 */}
        <select
          aria-label="오류 유형 필터"
          value={filters.category}
          onChange={(e) => onChangeFilters({ category: e.target.value as AuditFilterState['category'] })}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
        >
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>

        {/* 영역(과목) 필터 */}
        <select
          aria-label="과목·영역 필터"
          value={filters.area}
          onChange={(e) => onChangeFilters({ area: e.target.value })}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold max-w-[190px]"
        >
          <option value="all">전체 영역 ({areas.length})</option>
          {areas.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </select>

        {/* 검색 */}
        <div className="relative flex-1 min-w-[160px]">
          <Search
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChangeFilters({ search: e.target.value })}
            placeholder="학생 번호(예: 3번) 또는 본문 검색"
            aria-label="학생 번호 또는 본문 검색"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
        <div className="flex flex-wrap items-center gap-3">
          {/* 보기 모드 전환 (카드 목록 ↔ 학급 매트릭스 히트맵) */}
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 font-bold">
            <button
              type="button"
              onClick={() => onChangeViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <LayoutList size={12} />
              <span>카드 목록</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('matrix')}
              aria-pressed={viewMode === 'matrix'}
              className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors ${
                viewMode === 'matrix'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Grid3X3 size={12} />
              <span>학급 매트릭스</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.onlyWithIssues}
              onChange={(e) => onChangeFilters({ onlyWithIssues: e.target.checked })}
              className="rounded accent-teal-600"
            />
            <Filter size={12} className="text-teal-600" />
            <span>오류 있는 항목만 보기</span>
          </label>

          <button
            type="button"
            onClick={onToggleWhitespaceMarkers}
            aria-pressed={showWhitespaceMarkers}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors ${
              showWhitespaceMarkers
                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Eye size={12} />
            <span>2칸 공백 마커(··) {showWhitespaceMarkers ? '켜짐' : '꺼짐'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="tabular-nums font-semibold">
            표시 {visibleCount} / 전체 {totalCount}건
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-teal-700 dark:text-teal-300 font-bold hover:underline cursor-pointer"
            >
              필터 초기화
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
