import React from 'react';
import {
  Crown,
  Download,
  Gamepad2,
  Globe,
  LogIn,
  LogOut,
  RefreshCw,
  Shield,
} from 'lucide-react';
import type { Language } from '../types/game';
import { UI_COPY } from '../lib/i18n';
import { useAuth } from '../lib/AuthContext';

export type NavTab = 'home' | 'all' | 'favorites' | 'recent' | 'admin';

interface HeaderProps {
  activeTab: NavTab;
  lang: Language;
  syncing: boolean;
  onSelectTab: (tab: NavTab) => void;
  onToggleLang: () => void;
  onSync: () => void;
  onResetHome: () => void;
  onOpenSubscribe: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  lang,
  syncing,
  onSelectTab,
  onToggleLang,
  onSync,
  onResetHome,
  onOpenSubscribe,
}) => {
  const t = UI_COPY[lang];
  const {
    user,
    profile,
    isAdmin,
    hasActiveSubscription,
    appConfig,
    authLoading,
    signInWithGoogle,
    signOutUser,
  } = useAuth();
  const isAr = lang === 'ar';

  const navItems: Array<{ key: NavTab; label: string }> = [
    { key: 'home', label: t.navHome },
    { key: 'all', label: t.navAll },
    { key: 'favorites', label: t.navFavorites },
    { key: 'recent', label: t.navRecent },
  ];

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-sky-300/14 bg-[#04060d]/72 backdrop-blur-2xl sm:h-16">
      {/* Subtle bottom glowing specular edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-sky-400/40 to-transparent"
      />
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:gap-5 sm:px-6 lg:px-8">
        {/* Zone 1: Clean single-line brand wordmark */}
        <button
          type="button"
          onClick={onResetHome}
          className="group flex min-w-0 shrink items-center gap-2 whitespace-nowrap rounded-lg text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-500 text-white shadow-[0_0_20px_rgba(56,189,248,0.4)] transition-transform duration-200 group-hover:scale-105">
            <Gamepad2 className="h-4.5 w-4.5" />
          </span>
          <span
            dir="ltr"
            className="hidden max-w-[180px] truncate text-sm font-extrabold tracking-tight text-white sm:block sm:text-base lg:max-w-none"
          >
            {t.brand}
          </span>
        </button>

        {/* Zone 2: Primary navigation links (desktop/tablet) */}
        <nav
          aria-label={isAr ? 'التنقل الرئيسي' : 'Primary navigation'}
          className="hidden items-center gap-5 lg:flex"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`relative shrink-0 whitespace-nowrap rounded py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  isActive ? 'text-white' : 'text-slate-300/80 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-sky-400 to-purple-500 shadow-[0_0_12px_rgba(56,189,248,0.85)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Subscription, Admin, Auth, Lang & Sync */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenSubscribe}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold transition-transform hover:scale-[1.02] sm:h-10 sm:px-3 ${
              hasActiveSubscription
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-400/40 bg-gradient-to-r from-amber-500/25 to-orange-500/25 text-amber-200'
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {hasActiveSubscription
                ? isAr
                  ? 'VIP نشط'
                  : 'VIP Active'
                : isAr
                ? `${appConfig.subscriptionPriceEgp} ج/أسبوع`
                : `${appConfig.subscriptionPriceEgp} EGP/wk`}
            </span>
          </button>

          {!window.matchMedia('(display-mode: standalone)').matches && (
            <a
              href={`${import.meta.env.BASE_URL}download/index.html`}
              title={isAr ? 'تنزيل التطبيق' : 'Get the app'}
              aria-label={isAr ? 'تنزيل التطبيق' : 'Get the app'}
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/25 sm:h-10 sm:px-3"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{isAr ? 'نزّل التطبيق' : 'Get App'}</span>
            </a>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              title={isAr ? 'لوحة التحكم' : 'Admin Panel'}
              className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold transition-colors sm:h-10 sm:px-3 ${
                activeTab === 'admin'
                  ? 'border-purple-400 bg-purple-500/25 text-white'
                  : 'border-purple-400/30 bg-purple-500/12 text-purple-200 hover:bg-purple-500/25'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{isAr ? 'الإدارة' : 'Admin'}</span>
            </button>
          )}

          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authLoading}
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300/20 bg-white/10 px-2.5 text-xs font-bold text-white backdrop-blur-md transition-colors hover:border-sky-400/50 hover:bg-white/15 disabled:opacity-60 sm:h-10 sm:px-3"
            >
              <LogIn className="h-3.5 w-3.5 text-sky-300" />
              <span className="hidden sm:inline">{isAr ? 'دخول جوجل' : 'Sign In'}</span>
            </button>
          ) : (
            <div className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-300/18 bg-[#0b1226]/80 ps-1.5 pe-1 sm:h-10">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={profile?.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="h-6.5 w-6.5 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-6.5 w-6.5 items-center justify-center rounded-lg bg-sky-500/25 text-[11px] font-bold text-sky-200">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => void signOutUser()}
                title={isAr ? 'تسجيل الخروج' : 'Sign Out'}
                aria-label={isAr ? 'تسجيل الخروج' : 'Sign Out'}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-rose-500/20 hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.langLabel}
            className="flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-300/18 bg-[#0b1226]/75 px-2.5 text-xs font-semibold text-slate-100 backdrop-blur-md transition-colors hover:border-sky-400/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:h-10"
          >
            <Globe className="h-3.5 w-3.5 text-sky-300" />
            <span className="hidden sm:inline">{t.langSwitch}</span>
          </button>

          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            title={t.navSync}
            aria-label={t.navSync}
            className="btn-cinematic flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-600 text-white shadow-[0_0_20px_-4px_rgba(56,189,248,0.5)] transition-transform duration-150 hover:scale-[1.02] active:scale-95 disabled:opacity-60 sm:h-10 sm:w-10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
    </header>
  );
};
