import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Flame, Sparkles, User as UserIcon } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { GuestNoticeModal } from './GuestNoticeModal';
import { AuthModal } from './AuthModal';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  openAuth: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  openAuth,
}) => {
  const { user, isGuest } = useAuth();
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 w-full backdrop-blur-xl bg-white/90 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800/80 transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <div
            onClick={() => setActiveTab(user ? 'dashboard' : 'landing')}
            className="flex items-center gap-2 cursor-pointer group select-none"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-cyan-400 flex items-center justify-center shadow-md shadow-emerald-500/25 group-hover:scale-105 transition-all">
              <Flame className="w-4 h-4 text-slate-950 fill-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white group-hover:text-emerald-500 transition-colors">
                  NutriVision
                </span>
                <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  AI
                </span>
              </div>
            </div>
          </div>

          {/* Right Action buttons */}
          <div className="flex items-center gap-2">
            {/* Theme Toggle with Light, Dark, System */}
            <ThemeToggle />

            {/* Guest Mode Indicator */}
            {isGuest && (
              <button
                type="button"
                onClick={() => setGuestModalOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs font-bold transition-all shadow-sm group active:scale-95"
                title="Guest Mode active. Click to view details or save your data."
              >
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Guest Mode</span>
                <Sparkles className="w-3 h-3 text-amber-500 group-hover:rotate-12 transition-transform" />
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name || 'User'}
                    className="w-6 h-6 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-[10px] uppercase">
                    {user.name ? user.name.slice(0, 2) : (isGuest ? 'GU' : 'US')}
                  </div>
                )}
                <span className="hidden sm:inline">{isGuest ? 'Guest User' : user.name || 'User'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openAuth}
                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Guest Notice Modal */}
      <GuestNoticeModal
        isOpen={guestModalOpen}
        type="info"
        onClose={() => setGuestModalOpen(false)}
        onOpenConvert={() => setConvertModalOpen(true)}
      />

      {/* Convert Guest Account Modal */}
      <AuthModal
        isOpen={convertModalOpen}
        onClose={() => setConvertModalOpen(false)}
        initialMode="convert"
      />
    </>
  );
};
