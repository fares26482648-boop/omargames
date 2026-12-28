import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { GameItem, Language } from '../types/game';
import { UI_COPY } from '../lib/i18n';
import { GameCard } from './GameCard';

const MAX_SHELF_ITEMS = 14;

interface GameShelfProps {
  id?: string;
  title: string;
  games: GameItem[];
  lang: Language;
  favoritesSet: Set<string>;
  isGameLocked?: (slug: string) => boolean;
  onSelect: (game: GameItem) => void;
  onToggleFavorite: (slug: string) => void;
  onViewAll?: () => void;
  priorityCount?: number;
}

export const GameShelf: React.FC<GameShelfProps> = React.memo(({
  id,
  title,
  games,
  lang,
  favoritesSet,
  isGameLocked,
  onSelect,
  onToggleFavorite,
  onViewAll,
  priorityCount = 0,
}) => {
  const t = UI_COPY[lang];
  const scrollRef = useRef<HTMLDivElement>(null);

  if (games.length === 0) return null;

  const visibleGames = onViewAll ? games.slice(0, MAX_SHELF_ITEMS) : games;

  const scrollShelf = (direction: 'prev' | 'next') => {
    const el = scrollRef.current;
    if (!el) return;
    const isRtl = lang === 'ar';
    const step = Math.max(el.clientWidth * 0.72, 280);
    const delta = direction === 'next' ? (isRtl ? -step : step) : (isRtl ? step : -step);
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <section id={id} className="shelf-enter shelf-section space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-baseline gap-3">
            <h2 className="truncate text-xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)] sm:text-2xl">
              {title}
            </h2>
            <span className="shrink-0 font-mono text-xs tabular-nums text-sky-300/80">
              {games.length}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="h-0.5 w-14 rounded-full bg-gradient-to-r from-sky-400 to-purple-500/70"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border border-sky-400/20 bg-sky-500/10 px-3.5 text-xs font-semibold text-sky-200 backdrop-blur-md transition-colors hover:border-sky-400/50 hover:bg-sky-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:text-sm"
            >
              {t.viewAll}
            </button>
          )}
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              aria-label={lang === 'ar' ? 'السابق' : 'Previous'}
              onClick={() => scrollShelf('prev')}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300/18 bg-[#0b1226]/75 text-slate-100 backdrop-blur-md transition-all hover:scale-105 hover:border-sky-400/50 hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {lang === 'ar' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <button
              type="button"
              aria-label={lang === 'ar' ? 'التالي' : 'Next'}
              onClick={() => scrollShelf('next')}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300/18 bg-[#0b1226]/75 text-slate-100 backdrop-blur-md transition-all hover:scale-105 hover:border-sky-400/50 hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {lang === 'ar' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="shelf-scroll flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 pt-1"
      >
        {visibleGames.map((game, idx) => (
          <div
            key={game.slug}
            className="w-[242px] shrink-0 snap-start sm:w-[272px] lg:w-[288px]"
          >
            <GameCard
              game={game}
              lang={lang}
              isFavorite={favoritesSet.has(game.slug)}
              isLocked={isGameLocked ? isGameLocked(game.slug) : false}
              onSelect={onSelect}
              onToggleFavorite={onToggleFavorite}
              priority={idx < priorityCount}
            />
          </div>
        ))}
      </div>
    </section>
  );
});

GameShelf.displayName = 'GameShelf';
