import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Heart, Lock, Play } from 'lucide-react';
import type { GameItem, Language } from '../types/game';
import { getCategoryLabel, UI_COPY } from '../lib/i18n';

interface GameCardProps {
  game: GameItem;
  lang: Language;
  isFavorite: boolean;
  isLocked?: boolean;
  onSelect: (game: GameItem) => void;
  onToggleFavorite: (slug: string) => void;
  priority?: boolean;
  compact?: boolean;
}

export const GameCard: React.FC<GameCardProps> = React.memo(({
  game,
  lang,
  isFavorite,
  isLocked = false,
  onSelect,
  onToggleFavorite,
  priority = false,
  compact = false,
}) => {
  const t = UI_COPY[lang];
  const cardRef = useRef<HTMLDivElement>(null);
  const imgContainerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const [shouldLoad, setShouldLoad] = useState(priority);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
  }, [game.coverImage]);

  useEffect(() => {
    if (priority || shouldLoad) return;
    const node = imgContainerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '260px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [priority, shouldLoad]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Zero-re-render 3D tilt via direct style mutation inside requestAnimationFrame
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = (clientX - rect.left) / rect.width;
      const y = (clientY - rect.top) / rect.height;
      const rx = ((0.5 - y) * 7.5).toFixed(2);
      const ry = ((x - 0.5) * 8.5).toFixed(2);
      el.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
      el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    });
  };

  const resetTilt = () => {
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = '';
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(game);
    }
  };

  return (
    <div className="card-3d-stage h-full">
      <div
        ref={cardRef}
        role="button"
        tabIndex={0}
        onClick={() => onSelect(game)}
        onKeyDown={handleCardKeyDown}
        onMouseMove={handleMouseMove}
        onMouseLeave={resetTilt}
        className="card-3d group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/12 bg-[#0a1124]/88 shadow-[0_12px_32px_-18px_rgba(0,0,0,0.85)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {/* Dynamic cursor-tracking specular glass glare */}
        <div
          aria-hidden="true"
          className="card-3d-glare pointer-events-none absolute inset-0 z-20 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />

        {/* Original 4:3 game artwork container */}
        <div
          ref={imgContainerRef}
          className="relative aspect-[4/3] w-full overflow-hidden bg-[#0c142a]"
        >
          {shouldLoad && !imgFailed ? (
            <img
              src={game.coverImage}
              alt={game.name}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover transition-[transform,opacity,filter] duration-300 ease-out group-hover:scale-107 group-hover:brightness-108 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ) : null}

          {(!imgLoaded || imgFailed) && (
            <div
              className={`absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0e1733] via-[#131736] to-[#21113b] text-slate-400 ${
                !imgFailed && shouldLoad ? 'animate-pulse' : ''
              }`}
            >
              <Gamepad2 className="h-8 w-8 text-sky-400/55" />
              {imgFailed && (
                <span className="max-w-[85%] truncate text-xs font-medium text-slate-300">
                  {game.name}
                </span>
              )}
            </div>
          )}

          {/* Measured bottom scrim for depth & contrast */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b18]/92 via-[#070b18]/16 to-transparent opacity-85 transition-opacity duration-200 group-hover:opacity-95" />

          {/* Hover play/lock trigger */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-all duration-200 group-hover:opacity-100">
            <span
              className={`flex h-12 w-12 scale-90 items-center justify-center rounded-full text-white transition-transform duration-200 group-hover:scale-100 ${
                isLocked
                  ? 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-[0_0_24px_rgba(245,158,11,0.6)]'
                  : 'bg-gradient-to-br from-sky-400 to-purple-500 shadow-[0_0_26px_rgba(56,189,248,0.65)]'
              }`}
            >
              {isLocked ? (
                <Lock className="h-5 w-5" />
              ) : (
                <Play className="ms-0.5 h-5 w-5 fill-current" />
              )}
            </span>
          </div>

          {/* Quiet VIP lock cue when game requires subscription */}
          {isLocked && (
            <div
              aria-label={lang === 'ar' ? 'يتطلب اشتراك' : 'Requires subscription'}
              className="pointer-events-none absolute start-2.5 top-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-xl bg-[#050812]/80 text-amber-300 shadow-lg backdrop-blur-md"
            >
              <Lock className="h-3.5 w-3.5" />
            </div>
          )}

          {/* Favorite button (44x44 ergonomic hitbox) */}
          <button
            type="button"
            aria-label={isFavorite ? t.removeFavorite : t.addFavorite}
            aria-pressed={isFavorite}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(game.slug);
            }}
            className={`absolute end-1.5 top-1.5 z-30 flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              isFavorite
                ? 'bg-[#050812]/82 text-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.35)] backdrop-blur-md'
                : 'bg-[#050812]/52 text-slate-200/85 backdrop-blur-md hover:bg-[#050812]/82 hover:text-white'
            }`}
          >
            <Heart className={`h-4.5 w-4.5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Clean card copy with zero-pill unboxed metadata */}
        <div className={`relative z-10 flex flex-1 flex-col justify-between ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}>
          <div className="space-y-1">
            <h3
              dir="ltr"
              className={`truncate font-bold tracking-tight text-slate-50 transition-colors group-hover:text-sky-200 ${
                lang === 'ar' ? 'text-right' : 'text-left'
              } ${compact ? 'text-sm' : 'text-[15px]'}`}
            >
              {game.name}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              {game.platform && (
                <>
                  <span className="shrink-0 font-semibold text-sky-300">{game.platform}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="truncate">{getCategoryLabel(game.category, lang)}</span>
              {isLocked && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 font-semibold text-amber-300/90">VIP</span>
                </>
              )}
              {!isLocked && game.isPopular && !game.platform && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 text-sky-300/85">{lang === 'ar' ? 'رائجة' : 'Popular'}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

GameCard.displayName = 'GameCard';
