import React, { useEffect, useState } from 'react';
import { Heart, Play } from 'lucide-react';
import type { GameItem, Language } from '../types/game';
import { getCategoryLabel, UI_COPY } from '../lib/i18n';

interface HeroSpotlightProps {
  games: GameItem[];
  lang: Language;
  favoritesSet: Set<string>;
  onSelect: (game: GameItem) => void;
  onToggleFavorite: (slug: string) => void;
}

export const HeroSpotlight: React.FC<HeroSpotlightProps> = ({
  games,
  lang,
  favoritesSet,
  onSelect,
  onToggleFavorite,
}) => {
  const t = UI_COPY[lang];
  const featuredList = games.slice(0, 5);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (featuredList.length <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % featuredList.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [featuredList.length]);

  const current = featuredList[activeIndex] || featuredList[0];
  if (!current) return null;

  const isFav = favoritesSet.has(current.slug);

  return (
    <section className="relative overflow-hidden rounded-[28px] border border-sky-300/20 glass-panel shadow-[0_32px_80px_-24px_rgba(0,0,0,0.85)]">
      {/* Live ambient cover-matched aura bleeding softly behind the hero content */}
      <img
        key={`aura-${current.slug}`}
        src={current.coverImage}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-20 blur-[68px] transition-opacity duration-700"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#050814]/88 via-[#070d20]/62 to-purple-950/32"
      />

      {/* Top razor specular highlight edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/55 to-transparent"
      />

      <div className="relative z-10 grid items-stretch lg:grid-cols-12">
        {/* Copy Zone */}
        <div
          key={`copy-${current.slug}`}
          className="hero-text-enter order-2 flex flex-col justify-between gap-6 p-6 sm:p-8 lg:order-1 lg:col-span-6 lg:p-11"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <span>{t.featuredLabel}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-200">{getCategoryLabel(current.category, lang)}</span>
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
              className={`line-clamp-3 max-w-xl text-sm leading-relaxed text-slate-200/90 sm:text-base ${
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
                className="btn-cinematic flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 px-8 text-sm font-bold text-white shadow-[0_12px_36px_-10px_rgba(56,189,248,0.65)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 sm:text-base"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>{t.playNow}</span>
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

            {/* Animated spotlight switcher with live timer progress fill */}
            {featuredList.length > 1 && (
              <div className="flex items-center gap-2" role="tablist" aria-label={t.sectionPopular}>
                {featuredList.map((item, idx) => {
                  const selected = idx === activeIndex;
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
                      {selected && (
                        <span
                          key={`prog-${activeIndex}`}
                          className="progress-bar-run absolute inset-0 rounded-full bg-gradient-to-r from-sky-400 to-purple-500"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Real Original Artwork Zone with smooth ken-burns reveal */}
        <div
          onClick={() => onSelect(current)}
          className="group relative order-1 aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#0a1124] lg:order-2 lg:col-span-6 lg:aspect-auto lg:min-h-[395px]"
        >
          <img
            key={`img-${current.slug}`}
            src={current.coverImage}
            alt={current.name}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            className="hero-image-enter h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div
            className={`pointer-events-none absolute inset-0 ${
              lang === 'ar'
                ? 'bg-gradient-to-t from-[#070d20]/90 via-transparent to-transparent lg:bg-gradient-to-l lg:from-[#070d20]/95 lg:via-[#070d20]/28 lg:to-transparent'
                : 'bg-gradient-to-t from-[#070d20]/90 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#070d20]/95 lg:via-[#070d20]/28 lg:to-transparent'
            }`}
          />
          {/* Subtle glowing play cue on hero hover */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-sky-400/95 to-purple-600/95 text-white shadow-[0_0_40px_rgba(56,189,248,0.75)] backdrop-blur-sm">
              <Play className="h-7 w-7 fill-current ms-1" />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
