import React, { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Gamepad2, Heart, RefreshCw, SearchX, X } from 'lucide-react';
import type { GameItem, GamesCatalogResponse, Language, SyncLibraryResponse } from './types/game';
import { CATEGORY_LABELS, UI_COPY } from './lib/i18n';
import {
  loadFavorites,
  loadLanguage,
  loadRecent,
  pushRecent,
  saveFavorites,
  saveLanguage,
} from './lib/storage';
import { Header, type NavTab } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { HeroSpotlight } from './components/HeroSpotlight';
import { SearchBarAndFilters, type FilterKey } from './components/SearchBarAndFilters';
import { GameShelf } from './components/GameShelf';
import { GameCard } from './components/GameCard';
import { GamePlayerView } from './components/GamePlayerView';
import { CinematicBackdrop } from './components/CinematicBackdrop';
import { SubscriptionModal } from './components/SubscriptionModal';
import { useAuth } from './lib/AuthContext';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

const PAGE_BATCH_SIZE = 20;

function resolveLocalAssetUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/covers/') || url.startsWith('/src/assets/')) {
    return `${import.meta.env.BASE_URL}${url.slice(1)}`;
  }
  return url;
}

function normalizeCatalogAssets(data: GamesCatalogResponse): GamesCatalogResponse {
  return {
    ...data,
    games: Array.isArray(data.games)
      ? data.games.map((g) => ({
          ...g,
          coverImage: resolveLocalAssetUrl(g.coverImage),
          thumbnailImage: resolveLocalAssetUrl(g.thumbnailImage),
        }))
      : [],
  };
}

// Static hosting (GitHub Pages) has no API server, so fall back to the bundled catalog file.
async function loadCatalog(): Promise<GamesCatalogResponse> {
  if (import.meta.env.BASE_URL === '/') {
    try {
      const res = await fetch('/api/games');
      if (res.ok) return normalizeCatalogAssets((await res.json()) as GamesCatalogResponse);
    } catch {
      // no server available
    }
  }
  const res = await fetch(`${import.meta.env.BASE_URL}games.json`);
  if (!res.ok) throw new Error('HTTP error');
  return normalizeCatalogAssets((await res.json()) as GamesCatalogResponse);
}

export default function App() {
  const {
    user,
    profile,
    authError,
    clearAuthError,
    isAdmin,
    hasActiveSubscription,
    appConfig,
    gameOverrides,
    customGames,
    syncLibraryArrays,
  } = useAuth();
  const [showSubscribeModal, setShowSubscribeModal] = useState(false);
  const [lang, setLang] = useState<Language>(() => loadLanguage());
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [games, setGames] = useState<GameItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');

  const [query, setQuery] = useState<string>('');
  const [selectedFilter, setSelectedFilter] = useState<FilterKey>('all');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_BATCH_SIZE);

  const [selectedGame, setSelectedGame] = useState<GameItem | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [recentSlugs, setRecentSlugs] = useState<string[]>(() => loadRecent());

  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncToast, setSyncToast] = useState<{ ok: boolean; text: string; durationMs?: number } | null>(null);

  const favoritesRef = useRef<string[]>(favorites);
  const recentRef = useRef<string[]>(recentSlugs);
  const hydratedUidRef = useRef<string | null>(null);
  favoritesRef.current = favorites;
  recentRef.current = recentSlugs;

  const deferredQuery = useDeferredValue(query);
  const t = UI_COPY[lang];

  // Sync document lang & direction for proper Arabic RTL / English LTR layout
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    saveLanguage(lang);
  }, [lang]);

  // Load catalog once on mount (language toggle must NOT re-fetch all 262 games)
  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await loadCatalog();
      setGames(Array.isArray(data.games) ? data.games : []);
      setUpdatedAt(data.updatedAt || '');
    } catch {
      setLoadError('CATALOG_LOAD_FAILED');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  // Reset progressive batch count when filters/search change
  useEffect(() => {
    setVisibleCount(PAGE_BATCH_SIZE);
  }, [deferredQuery, selectedFilter, activeTab]);

  // Auto-dismiss sync toast
  useEffect(() => {
    if (!syncToast) return;
    const id = window.setTimeout(() => setSyncToast(null), syncToast.durationMs ?? 5000);
    return () => window.clearTimeout(id);
  }, [syncToast]);

  // Hydrate cloud favorites/recent once per signed-in user
  useEffect(() => {
    if (!profile) {
      hydratedUidRef.current = null;
      return;
    }
    if (hydratedUidRef.current === profile.uid) return;
    hydratedUidRef.current = profile.uid;

    if (Array.isArray(profile.favorites) && profile.favorites.length > 0) {
      setFavorites((prev) => {
        const merged = [...new Set([...profile.favorites, ...prev])].slice(0, 100);
        saveFavorites(merged);
        return merged;
      });
    }
    if (Array.isArray(profile.recentSlugs) && profile.recentSlugs.length > 0) {
      setRecentSlugs((prev) => [...new Set([...profile.recentSlugs, ...prev])].slice(0, 40));
    }
  }, [profile]);

  // Surface Google Sign-In errors via toast (keep visible longer so domain instructions can be read)
  useEffect(() => {
    if (!authError) return;
    setSyncToast({ ok: false, text: authError, durationMs: 12000 });
    clearAuthError();
  }, [authError, clearAuthError]);

  // Merge Firestore customGames + gameOverrides with built-in catalog
  const effectiveGames = useMemo<GameItem[]>(() => {
    const mappedCustom: GameItem[] = customGames
      .filter((cg) => !cg.hidden)
      .map((cg) => ({
        id: cg.slug,
        slug: cg.slug,
        name: cg.name,
        description: cg.description,
        category: cg.category,
        genre: cg.genre,
        tags: [cg.category, cg.genre.toLowerCase(), ...(cg.isGta ? ['gta'] : [])],
        coverImage: cg.coverImage,
        thumbnailImage: cg.coverImage,
        embedUrl: cg.embedUrl,
        sourceUrl: 'https://tabplay.io',
        embedAllowed: true,
        dataSource: 'Omar Game Emulator',
        isPopular: cg.isPopular,
        isGta: cg.isGta,
        isRealistic: cg.isRealistic,
        edition: cg.isFree ? 'Free' : 'VIP',
        lastVerifiedAt: '',
      }));

    const existingSlugs = new Set(mappedCustom.map((g) => g.slug));
    const mergedBase = games
      .filter((g) => !existingSlugs.has(g.slug))
      .map((g) => {
        const ov = gameOverrides[g.slug];
        if (!ov) return g;
        return {
          ...g,
          name: ov.customName ? ov.customName : g.name,
          isPopular: ov.isPopular,
          isGta: ov.isGta,
          isRealistic: ov.isRealistic,
        };
      })
      .filter((g) => !(gameOverrides[g.slug]?.hidden));

    return [...mappedCustom, ...mergedBase];
  }, [customGames, gameOverrides, games]);

  const freeSlugSet = useMemo(() => {
    const set = new Set<string>();
    effectiveGames.slice(0, Math.max(0, appConfig.freeGamesCount)).forEach((g) => set.add(g.slug));
    for (const cg of customGames) {
      if (cg.isFree) set.add(cg.slug);
    }
    for (const [slug, ov] of Object.entries(gameOverrides)) {
      if (ov.isFree) set.add(slug);
    }
    return set;
  }, [appConfig.freeGamesCount, customGames, effectiveGames, gameOverrides]);

  const isGameLocked = useCallback(
    (slug: string) => {
      if (!appConfig.subscriptionRequired) return false;
      if (isAdmin || hasActiveSubscription) return false;
      if (freeSlugSet.has(slug)) return false;
      return true;
    },
    [appConfig.subscriptionRequired, freeSlugSet, hasActiveSubscription, isAdmin]
  );

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const gamesBySlug = useMemo(() => {
    const map = new Map<string, GameItem>();
    for (const g of effectiveGames) map.set(g.slug, g);
    return map;
  }, [effectiveGames]);

  const toggleFavorite = useCallback(
    (slug: string) => {
      const prev = favoritesRef.current;
      const next = prev.includes(slug) ? prev.filter((item) => item !== slug) : [slug, ...prev];
      favoritesRef.current = next;
      saveFavorites(next);
      setFavorites(next);
      if (user) void syncLibraryArrays(next, recentRef.current);
    },
    [syncLibraryArrays, user]
  );

  const handleLaunchStarted = useCallback(
    (slug: string) => {
      const next = pushRecent(recentRef.current, slug);
      recentRef.current = next;
      setRecentSlugs(next);
      if (user) void syncLibraryArrays(favoritesRef.current, next);
    },
    [syncLibraryArrays, user]
  );

  const handleSelectGame = useCallback((game: GameItem) => {
    setSelectedGame(game);
  }, []);

  const handleBackFromGame = useCallback(() => {
    setSelectedGame(null);
  }, []);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const handleOpenSubscribe = useCallback(() => {
    setShowSubscribeModal(true);
  }, []);

  const handleCloseSubscribe = useCallback(() => {
    setShowSubscribeModal(false);
  }, []);

  const handleSelectTab = useCallback((tab: NavTab) => {
    setSelectedGame(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleResetHome = useCallback(() => {
    setSelectedGame(null);
    setActiveTab('home');
    setQuery('');
    setSelectedFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleViewCategory = useCallback((filter: FilterKey) => {
    setSelectedGame(null);
    setSelectedFilter(filter);
    setQuery('');
    setActiveTab('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSyncLibrary = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/sync-library', { method: 'POST' });
      if (res.status === 404 || res.status === 405) {
        const catalog = await loadCatalog();
        setGames(catalog.games);
        setUpdatedAt(catalog.updatedAt);
        setSyncToast({
          ok: true,
          text: lang === 'ar' ? 'المكتبة محدثة لآخر نسخة منشورة.' : 'Library matches the latest published version.',
        });
        return;
      }
      const data = (await res.json()) as SyncLibraryResponse;
      if (data.ok && Array.isArray(data.games)) {
        setGames(data.games);
        setUpdatedAt(data.updatedAt);
      }
      setSyncToast({ ok: Boolean(data.ok), text: data.message });
    } catch {
      setSyncToast({
        ok: false,
        text:
          lang === 'ar'
            ? 'تعذر الاتصال بخدمة التحديث حاليًا.'
            : 'Unable to reach library sync service right now.',
      });
    } finally {
      setSyncing(false);
    }
  }, [lang, syncing]);

  // Derived shelves
  const directGames = useMemo(
    () => effectiveGames.filter((g) => !g.externalOnly),
    [effectiveGames]
  );
  const playstationGames = useMemo(
    () =>
      effectiveGames.filter(
        (g) => g.isPlayStation || g.platform === 'PS1' || g.platform === 'PS2' || g.platform === 'PSP'
      ),
    [effectiveGames]
  );
  const gtaGames = useMemo(
    () => effectiveGames.filter((g) => g.isGta || /gta|grand theft auto/i.test(g.name)),
    [effectiveGames]
  );
  const realisticGames = useMemo(
    () => effectiveGames.filter((g) => g.isRealistic),
    [effectiveGames]
  );
  const popularGames = useMemo(() => effectiveGames.filter((g) => g.isPopular), [effectiveGames]);
  const racingGames = useMemo(() => effectiveGames.filter((g) => g.category === 'racing'), [effectiveGames]);
  const adventureGames = useMemo(() => effectiveGames.filter((g) => g.category === 'adventure'), [effectiveGames]);
  const actionGames = useMemo(() => effectiveGames.filter((g) => g.category === 'action'), [effectiveGames]);
  const classicGames = useMemo(() => effectiveGames.filter((g) => g.category === 'arcade'), [effectiveGames]);

  const favoriteGames = useMemo(
    () => favorites.map((slug) => gamesBySlug.get(slug)).filter((g): g is GameItem => Boolean(g)),
    [favorites, gamesBySlug]
  );

  const recentGames = useMemo(
    () => recentSlugs.map((slug) => gamesBySlug.get(slug)).filter((g): g is GameItem => Boolean(g)),
    [recentSlugs, gamesBySlug]
  );

  // Instant search & category filtering (supports both Arabic & English category names)
  const filteredGames = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return effectiveGames.filter((game) => {
      if (selectedFilter === 'popular' && !game.isPopular) return false;
      if (selectedFilter === 'direct' && game.externalOnly) return false;
      if (
        selectedFilter === 'playstation' &&
        !game.isPlayStation &&
        game.platform !== 'PS1' &&
        game.platform !== 'PS2' &&
        game.platform !== 'PSP'
      ) {
        return false;
      }
      if (selectedFilter === 'gta' && !game.isGta && !/gta|grand theft auto/i.test(game.name)) {
        return false;
      }
      if (selectedFilter === 'realistic' && !game.isRealistic) {
        return false;
      }
      if (
        selectedFilter !== 'all' &&
        selectedFilter !== 'direct' &&
        selectedFilter !== 'playstation' &&
        selectedFilter !== 'popular' &&
        selectedFilter !== 'gta' &&
        selectedFilter !== 'realistic' &&
        game.category !== selectedFilter
      ) {
        return false;
      }
      if (!q) return true;

      const catMeta = CATEGORY_LABELS[game.category];
      const matchesCategoryKeyword =
        catMeta?.ar.toLowerCase().includes(q) ||
        catMeta?.en.toLowerCase().includes(q) ||
        catMeta?.keywords.some((k) => k.toLowerCase().includes(q));
      const isPsQuery = ['بلايستيشن', 'بليشتيشن', 'بليستيشن', 'سوني', 'playstation', 'ps1', 'ps2', 'psp', 'psx'].some((k) =>
        q.includes(k)
      );
      const matchesPs =
        isPsQuery &&
        Boolean(game.isPlayStation || game.platform === 'PS1' || game.platform === 'PS2' || game.platform === 'PSP');
      const isCrashQuery = ['كراش', 'crash', 'باش', 'bash'].some((k) => q.includes(k));
      const matchesCrash = isCrashQuery && /crash/i.test(game.name);
      const isGtaQuery = ['جتا', 'جاتا', 'جراند', 'فايس', 'فايس سيتي', 'gta', 'vice'].some((k) =>
        q.includes(k)
      );
      const matchesGta = isGtaQuery && (game.isGta || /gta|grand theft auto/i.test(game.name));
      const isPesQuery = ['بيس', 'pes', 'فيفا', 'fifa', 'كورة', 'كرة'].some((k) => q.includes(k));
      const matchesPes = isPesQuery && /pes|pro evolution|fifa|football|soccer/i.test(game.name);
      const isFormulaQuery = ['فورمولا', 'formula', 'f1'].some((k) => q.includes(k));
      const matchesFormula = isFormulaQuery && /formula|f1/i.test(game.name);
      const isRealisticQuery = ['واقعية', 'واقعي', 'عالم مفتوح', 'realistic', 'open world', 'محاكي'].some((k) =>
        q.includes(k)
      );
      const matchesRealistic = isRealisticQuery && Boolean(game.isRealistic);
      const isSubwayQuery = ['سابوي', 'صب واي', 'subway', 'سبواي', 'قطار'].some((k) =>
        q.includes(k)
      );
      const matchesSubway = isSubwayQuery && /subway|bus escape runner/i.test(game.name);
      const isZombieQuery = ['زومبي', 'zombie', 'بلاك اوبس', 'كول اوف ديوتي'].some((k) =>
        q.includes(k)
      );
      const matchesZombie = isZombieQuery && /zombie|black ops|call of duty|dead city/i.test(game.name);
      const isGrannyQuery = ['جراني', 'جرانيت', 'جده', 'جدة', 'الجدة', 'الجده', 'granny', 'رعب', 'horror'].some((k) =>
        q.includes(k)
      );
      const matchesGranny = isGrannyQuery && /granny|horror|maze/i.test(game.name);

      return (
        matchesPs ||
        matchesCrash ||
        matchesGta ||
        matchesPes ||
        matchesFormula ||
        matchesRealistic ||
        matchesSubway ||
        matchesZombie ||
        matchesGranny ||
        game.name.toLowerCase().includes(q) ||
        game.genre.toLowerCase().includes(q) ||
        game.category.toLowerCase().includes(q) ||
        (game.platform?.toLowerCase().includes(q) ?? false) ||
        game.description.toLowerCase().includes(q) ||
        game.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        matchesCategoryKeyword
      );
    });
  }, [deferredQuery, effectiveGames, selectedFilter]);

  const relatedGames = useMemo(() => {
    if (!selectedGame) return [];
    const sameCat = effectiveGames.filter(
      (g) => g.slug !== selectedGame.slug && g.category === selectedGame.category
    );
    const others = effectiveGames.filter(
      (g) => g.slug !== selectedGame.slug && g.category !== selectedGame.category && g.isPopular
    );
    return [...sameCat, ...others].slice(0, 10);
  }, [effectiveGames, selectedGame]);

  const isFiltering = deferredQuery.trim().length > 0 || selectedFilter !== 'all';

  const formattedDate = useMemo(() => {
    if (!updatedAt) return '';
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(updatedAt));
    } catch {
      return '';
    }
  }, [lang, updatedAt]);

  return (
    <div className="relative flex min-h-screen flex-col pb-20 md:pb-8">
      <CinematicBackdrop paused={Boolean(selectedGame)} />
      <Header
        activeTab={activeTab}
        lang={lang}
        syncing={syncing}
        onSelectTab={handleSelectTab}
        onToggleLang={handleToggleLang}
        onSync={handleSyncLibrary}
        onResetHome={handleResetHome}
        onOpenSubscribe={handleOpenSubscribe}
      />

      {appConfig.announcementText && !selectedGame && (
        <div className="border-b border-amber-400/25 bg-gradient-to-r from-amber-500/15 via-orange-500/15 to-amber-500/15 px-4 py-2 text-center text-xs font-semibold text-amber-100">
          {appConfig.announcementText}
        </div>
      )}

      {/* Dismissible notification toast */}
      {syncToast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6">
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex w-full max-w-lg items-start justify-between gap-3 rounded-2xl border border-slate-400/22 bg-[#0d152a]/96 px-4 py-3 text-start text-xs font-medium leading-relaxed text-white shadow-2xl backdrop-blur-xl sm:text-sm"
          >
            <span className={syncToast.ok ? 'text-sky-300' : 'text-amber-200'}>{syncToast.text}</span>
            <button
              type="button"
              onClick={() => setSyncToast(null)}
              aria-label={lang === 'ar' ? 'إغلاق الإشعار' : 'Dismiss notification'}
              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {profile?.banned && !isAdmin ? (
          <div className="mx-auto max-w-lg px-6 py-24 text-center">
            <h1 className="text-2xl font-bold text-rose-400">
              {lang === 'ar' ? 'تم إيقاف هذا الحساب' : 'Account Suspended'}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {lang === 'ar'
                ? 'تم حظر حسابك من قِبل الإدارة. يرجى التواصل مع الدعم.'
                : 'Your account has been suspended by an administrator.'}
            </p>
          </div>
        ) : appConfig.maintenanceMode && !isAdmin && activeTab !== 'admin' ? (
          <div className="mx-auto max-w-lg px-6 py-24 text-center">
            <h1 className="text-2xl font-bold text-sky-300">
              {lang === 'ar' ? 'التطبيق في وضع الصيانة حاليًا' : 'Maintenance Mode'}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {lang === 'ar'
                ? 'نعمل على تحديث وتحسين Omar Game Emulator وسنعود خلال لحظات.'
                : 'We are updating Omar Game Emulator and will be back shortly.'}
            </p>
          </div>
        ) : activeTab === 'admin' ? (
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-28">
                <div className="h-10 w-10 animate-spin rounded-full border-3 border-sky-400/25 border-t-sky-400" />
              </div>
            }
          >
            <AdminDashboard
              games={effectiveGames}
              lang={lang}
              onClose={() => setActiveTab('home')}
            />
          </Suspense>
        ) : selectedGame ? (
          <GamePlayerView
            game={selectedGame}
            relatedGames={relatedGames}
            lang={lang}
            isFavorite={favoritesSet.has(selectedGame.slug)}
            isLocked={isGameLocked(selectedGame.slug)}
            subscriptionPriceEgp={appConfig.subscriptionPriceEgp}
            favoritesSet={favoritesSet}
            isGameLocked={isGameLocked}
            onBack={handleBackFromGame}
            onSelectGame={handleSelectGame}
            onToggleFavorite={toggleFavorite}
            onLaunchStarted={handleLaunchStarted}
            onRequestSubscribe={handleOpenSubscribe}
          />
        ) : (
          <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            {/* Loading State */}
            {loading ? (
              <div className="space-y-8">
                <div className="h-[340px] w-full animate-pulse rounded-3xl bg-[#0d1427]" />
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div key={idx} className="space-y-2.5">
                      <div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#0d1427]" />
                      <div className="h-4 w-3/4 animate-pulse rounded bg-[#0d1427]" />
                    </div>
                  ))}
                </div>
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-slate-400/15 bg-[#0b1122] px-6 py-20 text-center">
                <Gamepad2 className="h-12 w-12 text-sky-400/70" />
                <p className="max-w-md text-base font-medium text-slate-200">
                  {lang === 'ar'
                    ? 'تعذر تحميل مكتبة الألعاب حاليًا. يرجى المحاولة مرة أخرى.'
                    : 'Unable to load the games library right now. Please try again.'}
                </p>
                <button
                  type="button"
                  onClick={() => void fetchCatalog()}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-6 text-sm font-semibold text-white hover:bg-sky-400"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</span>
                </button>
              </div>
            ) : (
              <>
                {/* Search bar always available at top of catalog */}
                {activeTab !== 'favorites' && activeTab !== 'recent' && (
                  <SearchBarAndFilters
                    query={query}
                    selectedFilter={selectedFilter}
                    lang={lang}
                    totalCount={effectiveGames.length}
                    onQueryChange={setQuery}
                    onFilterChange={setSelectedFilter}
                    showFilters={activeTab === 'all' || isFiltering}
                  />
                )}

                {/* HOME VIEW */}
                {activeTab === 'home' && !isFiltering && (
                  <div className="space-y-12">
                    <HeroSpotlight
                      games={popularGames.length > 0 ? popularGames : effectiveGames}
                      lang={lang}
                      favoritesSet={favoritesSet}
                      isGameLocked={isGameLocked}
                      onSelect={handleSelectGame}
                      onToggleFavorite={toggleFavorite}
                    />

                    {/* Quiet unboxed library overview row derived directly from live catalog */}
                    <div className="grid grid-cols-2 gap-4 border-y border-slate-300/12 py-4 sm:grid-cols-4">
                      <div>
                        <p className="text-2xl font-extrabold tabular-nums text-white">{effectiveGames.length}</p>
                        <p className="text-xs text-slate-400">
                          {lang === 'ar' ? 'إجمالي الألعاب المتاحة' : 'Playable games'}
                        </p>
                      </div>
                      <div>
                        <p className="text-2xl font-extrabold tabular-nums text-sky-300">{popularGames.length}</p>
                        <p className="text-xs text-slate-400">
                          {lang === 'ar' ? 'ألعاب رائجة' : 'Popular picks'}
                        </p>
                      </div>
                      <div>
                        <p className="text-2xl font-extrabold tabular-nums text-purple-300">{realisticGames.length}</p>
                        <p className="text-xs text-slate-400">
                          {lang === 'ar' ? 'واقعية وعالم مفتوح' : 'Realistic & open-world'}
                        </p>
                      </div>
                      <div>
                        <p className="text-2xl font-extrabold tabular-nums text-emerald-300">
                          {appConfig.subscriptionRequired && !hasActiveSubscription && !isAdmin
                            ? Math.min(freeSlugSet.size, effectiveGames.length)
                            : effectiveGames.length}
                        </p>
                        <p className="text-xs text-slate-400">
                          {appConfig.subscriptionRequired && !hasActiveSubscription && !isAdmin
                            ? lang === 'ar'
                              ? 'ألعاب مجانية متاحة الآن'
                              : 'Free games right now'
                            : lang === 'ar'
                            ? 'متاحة للتشغيل الآن'
                            : 'Ready to play now'}
                        </p>
                      </div>
                    </div>

                    {/* Quick interactive category filter buttons */}
                    <div className="shelf-scroll flex items-center gap-2 overflow-x-auto pb-1">
                      {(
                        [
                          { key: 'direct', label: t.directFilter },
                          { key: 'playstation', label: t.playstationFilter },
                          { key: 'realistic', label: t.realisticFilter },
                          { key: 'gta', label: t.gtaFilter },
                          { key: 'popular', label: t.popularOnly },
                          { key: 'racing', label: CATEGORY_LABELS.racing[lang] },
                          { key: 'adventure', label: CATEGORY_LABELS.adventure[lang] },
                          { key: 'action', label: CATEGORY_LABELS.action[lang] },
                          { key: 'arcade', label: CATEGORY_LABELS.arcade[lang] },
                          { key: 'puzzle', label: CATEGORY_LABELS.puzzle[lang] },
                          { key: 'sports', label: CATEGORY_LABELS.sports[lang] },
                          { key: 'shooting', label: CATEGORY_LABELS.shooting[lang] },
                          { key: 'casual', label: CATEGORY_LABELS.casual[lang] },
                        ] as Array<{ key: FilterKey; label: string }>
                      ).map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleViewCategory(item.key)}
                          className="min-h-[42px] shrink-0 whitespace-nowrap rounded-xl border border-slate-300/16 bg-[#0b1226]/72 px-4 text-xs font-semibold text-slate-100 backdrop-blur-md transition-all duration-150 hover:border-sky-400/50 hover:bg-[#142040]/88 hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:text-sm"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    {directGames.length > 0 && (
                      <GameShelf
                        id="direct"
                        title={t.sectionDirect}
                        games={directGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('direct')}
                        priorityCount={6}
                      />
                    )}

                    {playstationGames.length > 0 && (
                      <GameShelf
                        id="playstation"
                        title={t.sectionPlayStation}
                        games={playstationGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('playstation')}
                        priorityCount={6}
                      />
                    )}

                    {realisticGames.length > 0 && (
                      <GameShelf
                        id="realistic"
                        title={t.sectionRealistic}
                        games={realisticGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('realistic')}
                        priorityCount={4}
                      />
                    )}

                    {gtaGames.length > 0 && (
                      <GameShelf
                        id="gta"
                        title={t.sectionGta}
                        games={gtaGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('gta')}
                        priorityCount={4}
                      />
                    )}

                    {recentGames.length > 0 && (
                      <GameShelf
                        id="recent"
                        title={t.sectionRecent}
                        games={recentGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleSelectTab('recent')}
                      />
                    )}

                    {favoriteGames.length > 0 && (
                      <GameShelf
                        id="favorites"
                        title={t.sectionFavorites}
                        games={favoriteGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleSelectTab('favorites')}
                      />
                    )}

                    <GameShelf
                      id="popular"
                      title={t.sectionPopular}
                      games={popularGames}
                      lang={lang}
                      favoritesSet={favoritesSet}
                      isGameLocked={isGameLocked}
                      onSelect={handleSelectGame}
                      onToggleFavorite={toggleFavorite}
                      onViewAll={() => handleViewCategory('popular')}
                      priorityCount={4}
                    />

                    {racingGames.length > 0 && (
                      <GameShelf
                        id="racing"
                        title={t.sectionRacing}
                        games={racingGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('racing')}
                        priorityCount={2}
                      />
                    )}

                    {adventureGames.length > 0 && (
                      <GameShelf
                        id="adventure"
                        title={t.sectionAdventure}
                        games={adventureGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('adventure')}
                      />
                    )}

                    {actionGames.length > 0 && (
                      <GameShelf
                        id="action"
                        title={t.sectionAction}
                        games={actionGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('action')}
                      />
                    )}

                    {classicGames.length > 0 && (
                      <GameShelf
                        id="classic"
                        title={t.sectionClassic}
                        games={classicGames}
                        lang={lang}
                        favoritesSet={favoritesSet}
                        isGameLocked={isGameLocked}
                        onSelect={handleSelectGame}
                        onToggleFavorite={toggleFavorite}
                        onViewAll={() => handleViewCategory('arcade')}
                      />
                    )}

                    {/* All Games Progressive Grid */}
                    <section id="all-games" className="space-y-5">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-baseline gap-3">
                          <h2 className="text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
                            {t.sectionAll}
                          </h2>
                          <span className="font-mono text-xs tabular-nums text-slate-400">
                            {effectiveGames.length}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {t.showingCount(Math.min(visibleCount, effectiveGames.length), effectiveGames.length)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                        {effectiveGames.slice(0, visibleCount).map((game) => (
                          <GameCard
                            key={game.slug}
                            game={game}
                            lang={lang}
                            isFavorite={favoritesSet.has(game.slug)}
                            isLocked={isGameLocked(game.slug)}
                            onSelect={handleSelectGame}
                            onToggleFavorite={toggleFavorite}
                          />
                        ))}
                      </div>

                      {visibleCount < effectiveGames.length && (
                        <div className="flex justify-center pt-2">
                          <button
                            type="button"
                            onClick={() => setVisibleCount((prev) => prev + PAGE_BATCH_SIZE)}
                            className="min-h-[48px] rounded-2xl border border-sky-400/35 bg-[#0d1427] px-8 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-500/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                          >
                            {t.loadMore}
                          </button>
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* ALL GAMES / SEARCH RESULTS VIEW */}
                {(activeTab === 'all' || (activeTab === 'home' && isFiltering)) && (
                  <section className="space-y-6">
                    <div className="flex items-center justify-between gap-4">
                      <h1 className="text-2xl font-bold text-white sm:text-3xl">
                        {selectedFilter === 'popular'
                          ? t.sectionPopular
                          : selectedFilter === 'direct'
                          ? t.sectionDirect
                          : selectedFilter === 'playstation'
                          ? t.sectionPlayStation
                          : selectedFilter === 'realistic'
                          ? t.sectionRealistic
                          : selectedFilter === 'gta'
                          ? t.sectionGta
                          : selectedFilter === 'all'
                          ? t.sectionAll
                          : CATEGORY_LABELS[selectedFilter][lang]}
                      </h1>
                      <span className="text-xs font-medium text-slate-400 tabular-nums sm:text-sm">
                        {t.showingCount(Math.min(visibleCount, filteredGames.length), filteredGames.length)}
                      </span>
                    </div>

                    {filteredGames.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-slate-400/14 bg-[#0b1122] px-6 py-20 text-center">
                        <SearchX className="h-12 w-12 text-slate-500" />
                        <div className="space-y-1">
                          <h2 className="text-lg font-bold text-white">{t.noResultsTitle}</h2>
                          <p className="text-sm text-slate-400">{t.noResultsDesc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery('');
                            setSelectedFilter('all');
                          }}
                          className="min-h-[44px] rounded-xl bg-sky-500/20 px-6 text-sm font-semibold text-sky-200 hover:bg-sky-500/30"
                        >
                          {t.resetFilters}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                          {filteredGames.slice(0, visibleCount).map((game, idx) => (
                            <GameCard
                              key={game.slug}
                              game={game}
                              lang={lang}
                              isFavorite={favoritesSet.has(game.slug)}
                              isLocked={isGameLocked(game.slug)}
                              onSelect={handleSelectGame}
                              onToggleFavorite={toggleFavorite}
                              priority={idx < 8}
                            />
                          ))}
                        </div>

                        {visibleCount < filteredGames.length && (
                          <div className="flex justify-center pt-2">
                            <button
                              type="button"
                              onClick={() => setVisibleCount((prev) => prev + PAGE_BATCH_SIZE)}
                              className="min-h-[48px] rounded-2xl border border-sky-400/35 bg-[#0d1427] px-8 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-500/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            >
                              {t.loadMore}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </section>
                )}

                {/* FAVORITES VIEW */}
                {activeTab === 'favorites' && (
                  <section className="space-y-6">
                    <div className="flex items-baseline gap-3">
                      <h1 className="text-2xl font-bold text-white sm:text-3xl">
                        {t.sectionFavorites}
                      </h1>
                      <span className="font-mono text-sm tabular-nums text-slate-400">
                        {favoriteGames.length}
                      </span>
                    </div>

                    {favoriteGames.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-slate-400/14 bg-[#0b1122] px-6 py-20 text-center">
                        <Heart className="h-12 w-12 text-rose-400/60" />
                        <div className="space-y-1 max-w-md">
                          <h2 className="text-lg font-bold text-white">{t.emptyFavoritesTitle}</h2>
                          <p className="text-sm text-slate-400">{t.emptyFavoritesDesc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('all')}
                          className="min-h-[44px] rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 px-6 text-sm font-semibold text-white"
                        >
                          {t.sectionAll}
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                        {favoriteGames.map((game) => (
                          <GameCard
                            key={game.slug}
                            game={game}
                            lang={lang}
                            isFavorite
                            isLocked={isGameLocked(game.slug)}
                            onSelect={handleSelectGame}
                            onToggleFavorite={toggleFavorite}
                            priority
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* RECENTLY PLAYED VIEW */}
                {activeTab === 'recent' && (
                  <section className="space-y-6">
                    <div className="flex items-baseline gap-3">
                      <h1 className="text-2xl font-bold text-white sm:text-3xl">
                        {t.sectionRecent}
                      </h1>
                      <span className="font-mono text-sm tabular-nums text-slate-400">
                        {recentGames.length}
                      </span>
                    </div>

                    {recentGames.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-slate-400/14 bg-[#0b1122] px-6 py-20 text-center">
                        <Clock className="h-12 w-12 text-sky-400/60" />
                        <div className="space-y-1 max-w-md">
                          <h2 className="text-lg font-bold text-white">{t.emptyRecentTitle}</h2>
                          <p className="text-sm text-slate-400">{t.emptyRecentDesc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('home')}
                          className="min-h-[44px] rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 px-6 text-sm font-semibold text-white"
                        >
                          {t.navHome}
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                        {recentGames.map((game) => (
                          <GameCard
                            key={game.slug}
                            game={game}
                            lang={lang}
                            isFavorite={favoritesSet.has(game.slug)}
                            isLocked={isGameLocked(game.slug)}
                            onSelect={handleSelectGame}
                            onToggleFavorite={toggleFavorite}
                            priority
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {!selectedGame && (
        <footer className="mt-12 border-t border-sky-300/12 bg-[#04060d]/55 py-6 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-center text-xs text-slate-400 sm:flex-row sm:px-6 sm:text-start lg:px-8">
            <p>{t.footerNote}</p>
            {formattedDate && (
              <p className="shrink-0 tabular-nums">
                {t.lastUpdate}: {formattedDate}
              </p>
            )}
          </div>
        </footer>
      )}

      {!selectedGame && (
        <BottomNav activeTab={activeTab} lang={lang} onSelectTab={handleSelectTab} />
      )}

      <SubscriptionModal
        open={showSubscribeModal}
        lang={lang}
        lockedGameName={selectedGame && isGameLocked(selectedGame.slug) ? selectedGame.name : undefined}
        onClose={handleCloseSubscribe}
      />
    </div>
  );
}
