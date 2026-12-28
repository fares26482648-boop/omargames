import React, { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import type { GameCategory, Language } from '../types/game';
import { CATEGORY_LABELS, UI_COPY } from '../lib/i18n';

export type FilterKey = 'all' | 'direct' | 'playstation' | 'popular' | 'gta' | 'realistic' | GameCategory;

interface SearchBarAndFiltersProps {
  query: string;
  selectedFilter: FilterKey;
  lang: Language;
  totalCount: number;
  onQueryChange: (value: string) => void;
  onFilterChange: (filter: FilterKey) => void;
  showFilters?: boolean;
}

const FILTER_ORDER: FilterKey[] = [
  'all',
  'direct',
  'playstation',
  'realistic',
  'gta',
  'popular',
  'racing',
  'adventure',
  'action',
  'arcade',
  'puzzle',
  'sports',
  'shooting',
  'casual',
];

export const SearchBarAndFilters: React.FC<SearchBarAndFiltersProps> = ({
  query,
  selectedFilter,
  lang,
  totalCount,
  onQueryChange,
  onFilterChange,
  showFilters = true,
}) => {
  const t = UI_COPY[lang];

  const filterLabels = useMemo(() => {
    const map: Record<FilterKey, string> = {
      all: t.allCategories,
      direct: t.directFilter,
      playstation: t.playstationFilter,
      realistic: t.realisticFilter,
      gta: t.gtaFilter,
      popular: t.popularOnly,
      racing: CATEGORY_LABELS.racing[lang],
      action: CATEGORY_LABELS.action[lang],
      adventure: CATEGORY_LABELS.adventure[lang],
      arcade: CATEGORY_LABELS.arcade[lang],
      puzzle: CATEGORY_LABELS.puzzle[lang],
      sports: CATEGORY_LABELS.sports[lang],
      shooting: CATEGORY_LABELS.shooting[lang],
      casual: CATEGORY_LABELS.casual[lang],
    };
    return map;
  }, [lang, t]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-2xl">
          <Search className="pointer-events-none absolute top-1/2 start-4 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="h-12.5 w-full rounded-2xl border border-slate-300/20 bg-[#0a1124]/72 ps-11 pe-11 text-sm text-white placeholder:text-slate-300/65 backdrop-blur-xl shadow-[0_12px_32px_-18px_rgba(0,0,0,0.8)] transition-all focus:border-sky-400/65 focus:bg-[#0d1630]/88 focus:outline-none focus:ring-2 focus:ring-sky-500/30 sm:text-[15px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label={t.clearSearch}
              className="absolute top-1/2 end-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="shrink-0 text-xs font-medium text-slate-300/85 tabular-nums sm:text-sm">
          {t.totalLibrary(totalCount)}
        </p>
      </div>

      {showFilters && (
        <div className="shelf-scroll flex items-center gap-2 overflow-x-auto pb-1">
          {FILTER_ORDER.map((key) => {
            const active = selectedFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onFilterChange(key)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-4 text-xs font-semibold backdrop-blur-md transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:text-sm ${
                  active
                    ? 'btn-cinematic bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 text-white shadow-[0_0_24px_-6px_rgba(56,189,248,0.65)]'
                    : 'border border-slate-300/18 bg-[#0b1226]/68 text-slate-200 hover:border-sky-400/45 hover:bg-[#121d3b]/80 hover:text-white'
                }`}
              >
                {filterLabels[key]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
