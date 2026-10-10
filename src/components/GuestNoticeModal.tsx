import React from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Sparkles,
  AlertTriangle,
  UserCheck,
  LogOut,
  X,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Trash2
} from 'lucide-react';

interface GuestNoticeModalProps {
  isOpen: boolean;
  type: 'info' | 'logout';
  onClose: () => void;
  onOpenConvert: () => void;
}

export const GuestNoticeModal: React.FC<GuestNoticeModalProps> = ({
  isOpen,
  type,
  onClose,
  onOpenConvert,
}) => {
  const { user, logout } = useAuth();

  if (!isOpen) return null;

  const handleConfirmLogout = () => {
    logout(true);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-7 text-slate-100 overflow-hidden">
        {/* Glow */}
        <div className="absolute -top-20 -right-20 w-44 h-44 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {type === 'info' ? (
          /* INFO MODAL: Clicking "Guest Mode" */
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mb-1 shadow-lg shadow-amber-500/10">
              <Sparkles className="w-6 h-6" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-black text-white tracking-tight">Guest Mode Active</h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                  {user?.id}
                </span>
              </div>
              <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                You're using NutriVision AI as a guest. Your data is temporary.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs text-slate-300">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Full access to all AI food scanning & macro features</span>
              </div>
              <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Personalized targets, hydration, & weight tracking</span>
              </div>
              <div className="flex items-center gap-2 text-amber-400 font-semibold">
                <AlertTriangle className="w-4 h-4" />
                <span>Data is stored temporarily in this browser session</span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConvert();
                }}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-[0.99] transition-all"
              >
                <UserCheck className="w-4 h-4" />
                <span>Create Account & Save My Data</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold text-xs transition-colors"
              >
                Continue Exploring as Guest
              </button>
            </div>
          </div>
        ) : (
          /* LOGOUT WARNING MODAL */
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mb-1 shadow-lg shadow-rose-500/10">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-xl font-black text-white tracking-tight">End Guest Session?</h3>
              <p className="text-sm text-slate-300 mt-1.5 leading-relaxed font-semibold">
                "Your guest session data may no longer be available after logout."
              </p>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              If you end your session without creating a permanent account, all logged meals, weight logs, and personal targets will be permanently deleted.
            </p>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConvert();
                }}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-[0.99] transition-all"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Create Account & Save My Data</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmLogout}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Log Out & Discard Session Data</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 px-4 rounded-xl text-slate-400 hover:text-white text-xs font-semibold transition-colors"
              >
                Cancel / Keep Using Guest Mode
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
