import React, { useEffect, useState } from 'react';
import {
  Crown,
  Download,
  Gamepad2,
  Globe,
  LogOut,
  RefreshCw,
  Shield,
} from 'lucide-react';
import type { Language } from '../types/game';
import { UI_COPY } from '../lib/i18n';
import { useAuth } from '../lib/AuthContext';

export type NavTab = 'home' | 'all' | 'favorites' | 'recent' | 'admin';

export const GoogleMark: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
    />
    <path
      fill="#4285F4"
      d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.5-2.2 3.2l3.4 2.6c2-1.8 2.4-4.6 2.4-8.1z"
    />
    <path
      fill="#FBBC05"
      d="M6 14.2c-.3-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2L2.6 7.2C1.9 8.6 1.5 10.3 1.5 12s.4 3.4 1.1 4.8l3.4-2.6z"
    />
    <path
      fill="#34A853"
      d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3.4-2.6c-.9.6-2 1-3 1-2.6 0-4.9-1.8-5.7-4.2L2.9 15.9C4.5 19.2 8 21.5 12 21.5z"
    />
  </svg>
);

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
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    try {
      setIsStandalone(window.matchMedia('(display-mode: standalone)').matches);
    } catch {
      setIsStandalone(false);
    }
  }, []);

  const navItems: Array<{ key: NavTab; label: string }> = [
    { key: 'home', label: t.navHome },
    { key: 'all', label: t.navAll },
    { key: 'favorites', label: t.navFavorites },
    { key: 'recent', label: t.navRecent },
  ];

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-sky-300/14 bg-[#04060d]/78 backdrop-blur-2xl sm:h-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-sky-400/38 to-transparent"
      />
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:gap-6 sm:px-6 lg:px-8">
        {/* Zone 1: Clean single-line brand wordmark */}
        <button
          type="button"
          onClick={onResetHome}
          className="group flex min-w-0 shrink items-center gap-2.5 whitespace-nowrap rounded-lg text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-500 text-white shadow-[0_0_20px_rgba(56,189,248,0.35)] transition-transform duration-200 group-hover:scale-105">
            <Gamepad2 className="h-4.5 w-4.5" />
          </span>
          <span
            dir="ltr"
            className="hidden max-w-[180px] truncate text-sm font-extrabold tracking-tight text-white sm:block sm:text-base lg:max-w-none"
          >
            {t.brand}
          </span>
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label={isAr ? 'التنقل الرئيسي' : 'Primary navigation'}
          className="hidden items-center gap-6 lg:flex"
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
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              className={`relative flex shrink-0 items-center gap-1 whitespace-nowrap rounded py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                activeTab === 'admin' ? 'text-purple-200' : 'text-purple-300/80 hover:text-purple-200'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>{isAr ? 'الإدارة' : 'Admin'}</span>
              {activeTab === 'admin' && (
                <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-purple-400" />
              )}
            </button>
          )}
        </nav>

        {/* Zone 3: Cohesive dark-glass action controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenSubscribe}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold transition-colors sm:h-10 sm:px-3.5 ${
              hasActiveSubscription
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/22'
                : 'border-amber-400/35 bg-amber-500/14 text-amber-200 hover:bg-amber-500/24'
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

          {!isStandalone && (
            <a
              href={`${import.meta.env.BASE_URL}download/index.html`}
              title={isAr ? 'تنزيل التطبيق' : 'Get the app'}
              aria-label={isAr ? 'تنزيل التطبيق' : 'Get the app'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300/16 bg-[#0b1226]/75 text-slate-200 transition-colors hover:border-sky-400/45 hover:text-white sm:h-10 sm:w-10"
            >
              <Download className="h-4 w-4" />
            </a>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              title={isAr ? 'لوحة التحكم' : 'Admin Panel'}
              aria-label={isAr ? 'لوحة التحكم' : 'Admin Panel'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors lg:hidden sm:h-10 sm:w-10 ${
                activeTab === 'admin'
                  ? 'border-purple-400 bg-purple-500/25 text-white'
                  : 'border-purple-400/30 bg-purple-500/12 text-purple-200'
              }`}
            >
              <Shield className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.langLabel}
            className="flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-300/16 bg-[#0b1226]/75 px-2.5 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-400/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:h-10"
          >
            <Globe className="h-3.5 w-3.5 text-sky-300" />
            <span>{t.langSwitch}</span>
          </button>

          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            title={t.navSync}
            aria-label={t.navSync}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300/16 bg-[#0b1226]/75 text-slate-200 transition-colors hover:border-sky-400/45 hover:text-white disabled:opacity-60 sm:h-10 sm:w-10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin text-sky-300' : ''}`} />
          </button>

          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authLoading}
              aria-label={isAr ? 'تسجيل الدخول بحساب جوجل' : 'Sign in with Google'}
              className="btn-cinematic flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-white px-3 text-xs font-bold text-slate-900 shadow-[0_8px_24px_-8px_rgba(255,255,255,0.35)] transition-transform duration-150 hover:scale-[1.02] active:scale-95 disabled:opacity-60 sm:h-10 sm:px-3.5"
            >
              <GoogleMark className="h-4 w-4 shrink-0" />
              <span>{authLoading ? (isAr ? 'جاري...' : '...') : isAr ? 'دخول' : 'Sign In'}</span>
            </button>
          ) : (
            <div className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-300/18 bg-[#0b1226]/85 ps-1.5 pe-1 sm:h-10">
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
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
