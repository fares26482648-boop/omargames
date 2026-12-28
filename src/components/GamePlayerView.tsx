import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  Lock,
  Maximize,
  Minimize,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { GameItem, Language } from '../types/game';
import { getCategoryLabel, UI_COPY } from '../lib/i18n';
import { GameShelf } from './GameShelf';

interface GamePlayerViewProps {
  game: GameItem;
  relatedGames: GameItem[];
  lang: Language;
  isFavorite: boolean;
  isLocked?: boolean;
  subscriptionPriceEgp?: number;
  favoritesSet: Set<string>;
  onBack: () => void;
  onSelectGame: (game: GameItem) => void;
  onToggleFavorite: (slug: string) => void;
  onLaunchStarted: (slug: string) => void;
  onRequestSubscribe?: () => void;
  isGameLocked?: (slug: string) => boolean;
}

export const GamePlayerView: React.FC<GamePlayerViewProps> = ({
  game,
  relatedGames,
  lang,
  isFavorite,
  isLocked = false,
  subscriptionPriceEgp = 30,
  favoritesSet,
  onBack,
  onSelectGame,
  onToggleFavorite,
  onLaunchStarted,
  onRequestSubscribe,
  isGameLocked,
}) => {
  const t = UI_COPY[lang];
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [frameError, setFrameError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  // Reset player state when switching games
  useEffect(() => {
    setIsPlaying(false);
    setFrameLoaded(false);
    setFrameError(false);
    setFocusMode(false);
    setCoverFailed(false);
    setFrameKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [game.slug]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focusMode && !document.fullscreenElement) {
        setFocusMode(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [focusMode]);

  // Safety timeout: reveal live WebGL/WASM canvas even if nested assets keep onLoad pending
  useEffect(() => {
    if (!isPlaying || frameLoaded) return;
    const timer = window.setTimeout(() => {
      setFrameLoaded(true);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [isPlaying, frameLoaded, frameKey]);

  const handleStartGame = () => {
    if (isLocked && onRequestSubscribe) {
      onRequestSubscribe();
      return;
    }
    setIsPlaying(true);
    setFrameLoaded(false);
    setFrameError(false);
    setFocusMode(true);
    onLaunchStarted(game.slug);
  };

  const handleReloadGame = () => {
    setFrameLoaded(false);
    setFrameError(false);
    setFrameKey((k) => k + 1);
  };

  const toggleFullscreen = async () => {
    const el = playerContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback: focus mode fills the browser viewport even if fullscreen API is blocked in an iframe
      setFocusMode((prev) => !prev);
    }
  };

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  const isExpanded = isPlaying && focusMode;
  const isGamepadPort =
    game.edition === 'Browser Port' || game.edition === 'WebGL Port' || Boolean(game.isPlayStation);
  const controlBadgeLabel = game.externalOnly
    ? t.hostRestrictedLabel
    : isGamepadPort
    ? lang === 'ar'
      ? 'يد تحكم / كيبورد'
      : 'Gamepad / Keyboard'
    : t.verifiedEmbed;

  return (
    <div className={isExpanded ? 'fixed inset-0 z-50 flex flex-col bg-[#03050a]' : 'mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 lg:px-8'}>
      {/* Top Player Control Bar */}
      <div
        className={`flex items-center justify-between gap-3 ${
          isExpanded
            ? 'h-12 shrink-0 border-b border-slate-400/12 bg-[#05070e]/95 px-3 sm:px-5'
            : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement && document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
              }
              onBack();
            }}
            className="flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-400/18 bg-[#0c1224] px-3.5 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:text-sm"
          >
            <BackIcon className="h-4 w-4" />
            <span>{t.backToLibrary}</span>
          </button>

          {isExpanded && (
            <h2 dir="ltr" className="hidden truncate text-sm font-bold text-white sm:block">
              {game.name}
            </h2>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isPlaying && (
            <>
              <button
                type="button"
                onClick={handleReloadGame}
                title={t.reloadGame}
                aria-label={t.reloadGame}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-400/18 bg-[#0c1224] text-slate-200 transition-colors hover:border-sky-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setFocusMode((prev) => !prev)}
                className="flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-400/18 bg-[#0c1224] px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {focusMode ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                <span className="hidden sm:inline">{focusMode ? t.exitFocus : t.focusMode}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => onToggleFavorite(game.slug)}
            aria-label={isFavorite ? t.removeFavorite : t.addFavorite}
            aria-pressed={isFavorite}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              isFavorite
                ? 'border-rose-400/40 bg-rose-500/15 text-rose-400'
                : 'border-slate-400/18 bg-[#0c1224] text-slate-200 hover:border-slate-300/40 hover:text-white'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          {isPlaying && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              <span className="hidden sm:inline">{isFullscreen ? t.exitFullscreen : t.fullscreen}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Embedded Game Stage */}
      <div
        ref={playerContainerRef}
        className={`relative overflow-hidden bg-[#060913] ${
          isExpanded
            ? 'flex-1 w-full rounded-none border-0'
            : 'aspect-[16/10] w-full rounded-[28px] border border-sky-300/22 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.9),0_0_50px_-20px_rgba(56,189,248,0.28)] sm:aspect-[16/9]'
        }`}
      >
        {!isPlaying ? (
          /* Pre-launch cover stage with big clear Play button */
          <div className="relative h-full w-full">
            {!coverFailed ? (
              <img
                src={game.coverImage}
                alt={game.name}
                referrerPolicy="no-referrer"
                onError={() => setCoverFailed(true)}
                className="hero-image-enter h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-[#0e1733] via-[#131736] to-[#21113b]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#04060d]/95 via-[#04060d]/52 to-[#04060d]/25" />

            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 p-6 text-center">
              <div className="hero-text-enter space-y-2 max-w-2xl">
                <p className={`text-xs font-semibold sm:text-sm ${isGamepadPort ? 'text-amber-300' : 'text-sky-300'}`}>
                  {game.platform ? `${game.platform} · ` : ''}
                  {getCategoryLabel(game.category, lang)} · {controlBadgeLabel}
                </p>
                <h1
                  dir="ltr"
                  className="text-balance text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.75)] sm:text-4xl lg:text-5xl"
                >
                  {game.name}
                </h1>
              </div>

              {isLocked ? (
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="btn-cinematic flex min-h-[58px] items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-8 text-base font-bold text-white shadow-[0_14px_45px_-8px_rgba(245,158,11,0.7)] transition-transform duration-150 hover:scale-[1.04] active:scale-[0.97] sm:text-lg"
                >
                  <Crown className="h-6 w-6" />
                  <span>
                    {lang === 'ar'
                      ? `اشترك لفتح اللعبة (${subscriptionPriceEgp} جنيه / أسبوع)`
                      : `Subscribe to Play (${subscriptionPriceEgp} EGP / week)`}
                  </span>
                </button>
              ) : game.externalOnly ? (
                <div className="flex flex-col items-center gap-3">
                  <a
                    href={game.embedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onLaunchStarted(game.slug)}
                    className="btn-cinematic flex min-h-[58px] items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 px-8 text-base font-bold text-white shadow-[0_14px_45px_-8px_rgba(56,189,248,0.75)] transition-transform duration-150 hover:scale-[1.04] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 sm:text-lg"
                  >
                    <ExternalLink className="h-5 w-5" />
                    <span>{t.openHostDirect}</span>
                  </a>
                  <p className="max-w-md text-xs font-medium text-amber-200/90">
                    {t.externalOnly}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="btn-cinematic flex min-h-[58px] items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 px-10 text-base font-bold text-white shadow-[0_14px_45px_-8px_rgba(56,189,248,0.75)] transition-transform duration-150 hover:scale-[1.04] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 sm:text-lg"
                >
                  <Play className="h-6 w-6 fill-current" />
                  <span>{t.playNow}</span>
                </button>
              )}
              {isLocked && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-200">
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'ar'
                      ? 'هذه اللعبة متاحة للمشتركين في الباقة الأسبوعية'
                      : 'Available with the weekly pass'}
                  </span>
                </p>
              )}
            </div>
          </div>
        ) : (
          /* Embedded live HTML5 game frame running strictly inside the app with popups blocked */
          <div className="relative h-full w-full bg-black">
            {!frameLoaded && !frameError && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#05070e]">
                <div className="h-12 w-12 animate-spin rounded-full border-3 border-sky-400/25 border-t-sky-400" />
                <p className="text-sm font-medium text-slate-300">{t.loadingFrame}</p>
              </div>
            )}

            {frameError ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#05070e] p-6 text-center">
                <h3 className="text-lg font-bold text-white">{t.frameErrorTitle}</h3>
                <p className="max-w-md text-sm text-slate-400">{t.frameErrorDesc}</p>
                <button
                  type="button"
                  onClick={handleReloadGame}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-5 text-sm font-semibold text-white hover:bg-sky-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.reloadGame}</span>
                </button>
              </div>
            ) : (
              <iframe
                key={`${game.embedUrl}-${frameKey}`}
                src={game.embedUrl}
                title={game.name}
                allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope; clipboard-write; cross-origin-isolated; screen-wake-lock"
                allowFullScreen
                loading="eager"
                referrerPolicy="no-referrer-when-downgrade"
                sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-modals allow-downloads allow-orientation-lock allow-storage-access-by-user-activation"
                onLoad={() => setFrameLoaded(true)}
                onError={() => setFrameError(true)}
                className="h-full w-full touch-manipulation border-0 bg-black"
              />
            )}
          </div>
        )}
      </div>

      {/* Game Info & Related Games (hidden automatically when distraction-free mode is active during gameplay) */}
      {!isExpanded && (
        <>
          <section className="grid gap-6 border-b border-slate-400/12 pb-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-400 sm:text-sm">
                <span className="text-sky-300">{getCategoryLabel(game.category, lang)}</span>
                <span aria-hidden="true">·</span>
                <span>{game.genre}</span>
                {game.edition && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr">{game.edition}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className={`inline-flex items-center gap-1 ${isGamepadPort ? 'text-amber-300' : 'text-emerald-300'}`}>
                  <ShieldCheck className="h-4 w-4" />
                  {controlBadgeLabel}
                </span>
              </div>
              <h2
                dir="ltr"
                className={`text-2xl font-bold text-white sm:text-3xl ${
                  lang === 'ar' ? 'text-right' : 'text-left'
                }`}
              >
                {game.name}
              </h2>
              <p
                dir="ltr"
                className={`max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base ${
                  lang === 'ar' ? 'text-right' : 'text-left'
                }`}
              >
                {game.description}
              </p>
              <p className="text-xs text-slate-400">
                {(lang === 'ar' ? game.embedNoteAr : game.embedNoteEn) || t.embedNotice}
              </p>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-300/16 glass-panel p-5 lg:col-span-4">
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-400">{t.categoryLabel}</dt>
                  <dd className="font-semibold text-white">{getCategoryLabel(game.category, lang)}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-400">{t.genreLabel}</dt>
                  <dd dir="ltr" className="truncate font-semibold text-slate-200">{game.genre}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-400">{t.sourceLabel}</dt>
                  <dd dir="ltr" className="truncate font-semibold text-sky-300">{t.brand}</dd>
                </div>
              </dl>

              {!isPlaying && !isLocked && game.externalOnly && (
                <div className="space-y-2">
                  <a
                    href={game.embedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onLaunchStarted(game.slug)}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 text-sm font-bold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                  >
                    <ExternalLink className="h-4.5 w-4.5" />
                    <span>{t.openHostDirect}</span>
                  </a>
                  {game.sourceUrl.includes('tabplaygames.com') && (
                    <a
                      href={game.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-slate-400/20 bg-[#0c1224] text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400/40 hover:text-white"
                    >
                      <span>{t.openOnSource}</span>
                    </a>
                  )}
                </div>
              )}

              {!isPlaying && !game.externalOnly && (
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 text-sm font-bold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  <Play className="h-4.5 w-4.5 fill-current" />
                  <span>{t.playNow}</span>
                </button>
              )}
            </div>
          </section>

          <GameShelf
            title={t.relatedGames}
            games={relatedGames}
            lang={lang}
            favoritesSet={favoritesSet}
            isGameLocked={isGameLocked}
            onSelect={onSelectGame}
            onToggleFavorite={onToggleFavorite}
          />
        </>
      )}
    </div>
  );
};
