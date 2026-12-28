import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Heart, Play } from 'lucide-react';
import type { GameItem, Language } from '../types/game';
import { getCategoryLabel, UI_COPY } from '../lib/i18n';

interface GameCardProps {
  game: GameItem;
  lang: Language;
  isFavorite: boolean;
  onSelect: (game: GameItem) => void;
  onToggleFavorite: (slug: string) => void;
  priority?: boolean;
  compact?: boolean;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  lang,
  isFavorite,
  onSelect,
  onToggleFavorite,
  priority = false,
  compact = false,
}) => {
  const t = UI_COPY[lang];
  const cardRef = useRef<HTMLDivElement>(null);
  const imgContainerRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(priority);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; mx: number; my: number } | null>(null);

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
      { rootMargin: '220px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [priority, shouldLoad]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 9,
      ry: (x - 0.5) * 10,
      mx: x * 100,
      my: y * 100,
    });
  };

  const resetTilt = () => setTilt(null);

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(game);
    }
  };

  const dynamicStyle = tilt
    ? ({
        transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-5px)`,
        '--mx': `${tilt.mx}%`,
        '--my': `${tilt.my}%`,
      } as React.CSSProperties)
    : undefined;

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
        style={dynamicStyle}
        className="card-3d group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-300/15 bg-[#0a1124]/85 backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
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
              className={`h-full w-full object-cover transition-[transform,opacity,filter] duration-300 ease-out group-hover:scale-110 group-hover:brightness-110 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ) : null}

          {/* Subtle shimmer skeleton while loading OR graceful CSS fallback on error */}
          {(!imgLoaded || imgFailed) && (
            <div
              className={`absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0e1733] via-[#131736] to-[#21113b] text-slate-400 ${
                !imgFailed && shouldLoad ? 'animate-pulse' : ''
              }`}
            >
              <Gamepad2 className="h-8 w-8 text-sky-400/60" />
              {imgFailed && (
                <span className="max-w-[85%] truncate text-xs font-medium text-slate-300">
                  {game.name}
                </span>
              )}
            </div>
          )}

          {/* Measured bottom scrim for depth & contrast */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b18]/92 via-[#070b18]/18 to-transparent opacity-85 transition-opacity duration-200 group-hover:opacity-95" />

          {/* Glowing hover play trigger lifting toward viewer */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-all duration-200 group-hover:opacity-100">
            <span className="flex h-13 w-13 scale-90 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-purple-500 text-white shadow-[0_0_28px_rgba(56,189,248,0.65)] transition-transform duration-200 group-hover:scale-100">
              <Play className="h-5.5 w-5.5 fill-current ms-0.5" />
            </span>
          </div>

          {/* Favorite button (44x44 ergonomic hitbox) */}
          <button
            type="button"
            aria-label={isFavorite ? t.removeFavorite : t.addFavorite}
            aria-pressed={isFavorite}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(game.slug);
            }}
            className={`absolute top-1.5 end-1.5 z-30 flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              isFavorite
                ? 'bg-[#050812]/80 text-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.35)] backdrop-blur-md'
                : 'bg-[#050812]/50 text-slate-200/85 hover:bg-[#050812]/80 hover:text-white backdrop-blur-md'
            }`}
          >
            <Heart className={`h-5 w-5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Clean card copy with zero-pill unboxed metadata */}
        <div className={`relative z-10 flex flex-1 flex-col justify-between ${compact ? 'p-3' : 'p-4'}`}>
          <div>
            <h3
              dir="ltr"
              className={`truncate font-bold tracking-tight text-slate-50 transition-colors group-hover:text-sky-200 ${
                lang === 'ar' ? 'text-right' : 'text-left'
              } ${compact ? 'text-sm' : 'text-[15px]'}`}
            >
              {game.name}
            </h3>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
              <span className="truncate">{getCategoryLabel(game.category, lang)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
