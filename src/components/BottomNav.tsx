import React from 'react';
import { Clock, Grid2X2, Heart, Home } from 'lucide-react';
import type { Language } from '../types/game';
import { UI_COPY } from '../lib/i18n';
import type { NavTab } from './Header';

interface BottomNavProps {
  activeTab: NavTab;
  lang: Language;
  onSelectTab: (tab: NavTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, lang, onSelectTab }) => {
  const t = UI_COPY[lang];

  const items: Array<{ key: NavTab; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'home', label: t.navHome, Icon: Home },
    { key: 'all', label: t.navAll, Icon: Grid2X2 },
    { key: 'favorites', label: t.navFavorites, Icon: Heart },
    { key: 'recent', label: t.navRecent, Icon: Clock },
  ];

  return (
    <nav
      aria-label={lang === 'ar' ? 'شريط التنقل السفلي' : 'Bottom navigation'}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-sky-300/16 bg-[#04060d]/82 backdrop-blur-2xl md:hidden pb-safe"
    >
      <div className="grid h-14 grid-cols-4 items-center">
        {items.map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectTab(key)}
              className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                isActive ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-10 rounded-full bg-gradient-to-r from-sky-400 to-purple-500 shadow-[0_0_12px_rgba(56,189,248,0.8)]"
                />
              )}
              <Icon className="h-5 w-5" />
              <span className="max-w-[74px] truncate text-[10px] font-semibold tracking-tight">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
