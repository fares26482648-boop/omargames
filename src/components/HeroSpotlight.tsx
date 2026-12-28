import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Gamepad2, Heart, Lock, Play } from 'lucide-react';
import type { GameItem, Language } from '../types/game';
import { getCategoryLabel, UI_COPY } from '../lib/i18n';

interface HeroSpotlightProps {
  games: GameItem[];
  lang: Language;
  favoritesSet: Set<string>;
  isGameLocked?: (slug: string) => boolean;
  onSelect: (game: GameItem) => void;
  onToggleFavorite: (slug: string) => void;
}

export const HeroSpotlight: React.FC<HeroSpotlightProps> = React.memo(({
  games,
  lang,
  favoritesSet,
  isGameLocked,
  onSelect,
  onToggleFavorite,
}) => {
  const t = UI_COPY[lang];
  const featuredList = games.slice(0, 5);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const safeIndex = featuredList.length > 0 ? activeIndex % featuredList.length : 0;
  const current = featuredList[safeIndex];
  const nextGame = featuredList.length > 1 ? featuredList[(safeIndex + 1) % featuredList.length] : null;

  useEffect(() => {
    setImgFailed(false);
  }, [current?.slug]);

  // Preload next slide artwork smoothly for zero-flash transitions
  useEffect(() => {
    if (!nextGame?.coverImage) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = nextGame.coverImage;
  }, [nextGame?.coverImage]);

  useEffect(() => {
    if (featuredList.length <= 1 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % featuredList.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [featuredList.length, paused]);

  if (!current) return null;

  const isFav = favoritesSet.has(current.slug);
  const locked = isGameLocked ? isGameLocked(current.slug) : false;

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + featuredList.length) % featuredList.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % featuredList.length);
  };

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="relative overflow-hidden rounded-[28px] border border-sky-300/18 glass-panel shadow-[0_28px_72px_-24px_rgba(0,0,0,0.88)]"
    >
      {/* Subtle cover-matched ambient aura */}
      {!imgFailed && (
        <img
          key={`aura-${current.slug}`}
          src={current.coverImage}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full scale-115 object-cover opacity-18 blur-[42px] transition-opacity duration-500"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#050814]/90 via-[#070d20]/64 to-purple-950/32"
      />

      {/* Top razor specular highlight edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/50 to-transparent"
      />

      <div className="relative z-10 grid items-stretch lg:grid-cols-12">
        {/* Copy Zone */}
        <div
          key={`copy-${current.slug}`}
          className="hero-text-enter order-2 flex flex-col justify-between gap-6 p-6 sm:p-8 lg:order-1 lg:col-span-6 lg:p-11"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-300">
              <span>{t.featuredLabel}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-200">{getCategoryLabel(current.category, lang)}</span>
              {locked && (
                <>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="text-amber-300">VIP</span>
                </>
              )}
            </div>

            <h1
              dir="ltr"
              className={`text-balance text-3xl font-extrabold leading-[1.12] tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.55)] sm:text-4xl lg:text-[2.85rem] ${
                lang === 'ar' ? 'text-right' : 'text-left'
              }`}
            >
              {current.name}
            </h1>

            <p
              dir="ltr"
              className={`line-clamp-3 max-w-xl text-sm leading-relaxed text-slate-200/88 sm:text-base ${
                lang === 'ar' ? 'text-right' : 'text-left'
              }`}
            >
              {current.description}
            </p>
          </div>

          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onSelect(current)}
                className={`btn-cinematic flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl px-8 text-sm font-bold text-white transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 sm:text-base ${
                  locked
                    ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 shadow-[0_12px_36px_-10px_rgba(245,158,11,0.65)] focus-visible:ring-amber-300'
                    : 'bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 shadow-[0_12px_36px_-10px_rgba(56,189,248,0.65)] focus-visible:ring-sky-300'
                }`}
              >
                {locked ? <Lock className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
                <span>{locked ? (lang === 'ar' ? 'فتح اللعبة' : 'Unlock Game') : t.playNow}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(current.slug)}
                aria-label={isFav ? t.removeFavorite : t.addFavorite}
                aria-pressed={isFav}
                className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border px-5 text-sm font-semibold backdrop-blur-md transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  isFav
                    ? 'border-rose-400/45 bg-rose-500/20 text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.28)]'
                    : 'border-slate-300/22 bg-[#0a1124]/60 text-slate-100 hover:border-sky-300/45 hover:bg-[#111b36]/80'
                }`}
              >
                <Heart className={`h-4.5 w-4.5 ${isFav ? 'fill-current text-rose-400' : ''}`} />
                <span className="hidden sm:inline">{isFav ? t.removeFavorite : t.addFavorite}</span>
              </button>
            </div>

            {/* Animated spotlight switcher with manual arrows & pause-on-hover */}
            {featuredList.length > 1 && (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2" role="tablist" aria-label={t.sectionPopular}>
                  {featuredList.map((item, idx) => {
                    const selected = idx === safeIndex;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-label={item.name}
                        onClick={() => setActiveIndex(idx)}
                        className={`relative h-2 overflow-hidden rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                          selected ? 'w-12 bg-white/20' : 'w-3 bg-white/18 hover:bg-white/35'
                        }`}
                      >
                        {selected && !paused && (
                          <span
                            key={`prog-${safeIndex}`}
                            className="progress-bar-run absolute inset-0 rounded-full bg-gradient-to-r from-sky-400 to-purple-500"
                          />
                        )}
                        {selected && paused && (
                          <span className="absolute inset-0 rounded-full bg-gradient-to-r from-sky-400 to-purple-500" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label={lang === 'ar' ? 'اللعبة السابقة' : 'Previous featured game'}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300/18 bg-[#0a1124]/70 text-slate-200 backdrop-blur-md transition-colors hover:border-sky-400/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    {lang === 'ar' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label={lang === 'ar' ? 'اللعبة التالية' : 'Next featured game'}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300/18 bg-[#0a1124]/70 text-slate-200 backdrop-blur-md transition-colors hover:border-sky-400/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    {lang === 'ar' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Real Original Artwork Zone */}
        <div
          onClick={() => onSelect(current)}
          className="group relative order-1 aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#0a1124] lg:order-2 lg:col-span-6 lg:aspect-auto lg:min-h-[400px]"
        >
          {!imgFailed ? (
            <img
              key={`img-${current.slug}`}
              src={current.coverImage}
              alt={current.name}
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="hero-image-enter h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#0e1733] via-[#131736] to-[#21113b] text-slate-300">
              <Gamepad2 className="h-12 w-12 text-sky-400/60" />
              <span className="px-6 text-center text-sm font-semibold">{current.name}</span>
            </div>
          )}
          <div
            className={`pointer-events-none absolute inset-0 ${
              lang === 'ar'
                ? 'bg-gradient-to-t from-[#070d20]/90 via-transparent to-transparent lg:bg-gradient-to-l lg:from-[#070d20]/95 lg:via-[#070d20]/28 lg:to-transparent'
                : 'bg-gradient-to-t from-[#070d20]/90 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#070d20]/95 lg:via-[#070d20]/28 lg:to-transparent'
            }`}
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <span
              className={`flex h-16 w-16 items-center justify-center rounded-full text-white backdrop-blur-sm ${
                locked
                  ? 'bg-gradient-to-br from-amber-500/95 to-rose-600/95 shadow-[0_0_40px_rgba(245,158,11,0.75)]'
                  : 'bg-gradient-to-br from-sky-400/95 to-purple-600/95 shadow-[0_0_40px_rgba(56,189,248,0.75)]'
              }`}
            >
              {locked ? <Lock className="h-7 w-7" /> : <Play className="ms-1 h-7 w-7 fill-current" />}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
});

HeroSpotlight.displayName = 'HeroSpotlight';
