import React, { useState, useEffect } from 'react';
import {
  Sliders,
  User as UserIcon,
  Lock,
  Moon,
  Sun,
  Laptop,
  Bell,
  Scale,
  ShieldAlert,
  Trash2,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Sparkles,
  UserCheck,
  Check,
  Info,
  Shield,
  FileText,
  Camera,
  RefreshCw,
  Globe
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';
import { UserSettings, DEFAULT_USER_SETTINGS, NutritionGoals } from '../types';
import { GuestNoticeModal } from '../components/GuestNoticeModal';
import { AuthModal } from '../components/AuthModal';

interface SettingsPageProps {
  setActiveTab: (tab: string) => void;
  openAuth: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ setActiveTab, openAuth }) => {
  const { user, isGuest, logout, updateUserLocally } = useAuth();
  const { theme, setTheme } = useTheme();

  // Settings State
  const [settings, setLocalSettings] = useState<UserSettings>(
    user?.settings || DEFAULT_USER_SETTINGS
  );
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Password Change Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Modals
  const [guestLogoutModalOpen, setGuestLogoutModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [deleteConfirmStep, setDeleteConfirmStep] = useState<0 | 1 | 2>(0);
  const [clearGuestConfirmOpen, setClearGuestConfirmOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  // Active section tab
  const [activeSection, setActiveSection] = useState<'account' | 'preferences' | 'nutrition' | 'privacy' | 'about'>('preferences');

  useEffect(() => {
    if (user?.settings) {
      setLocalSettings(user.settings);
    }
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
          <Sliders className="w-8 h-8" />
        </div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">
          Sign In to Access Settings
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Manage your units, notifications, theme, nutrition targets, and privacy preferences.
        </p>
        <button
          onClick={openAuth}
          className="px-6 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25"
        >
          Sign In
        </button>
      </div>
    );
  }

  // Handle Theme Change
  const handleThemeChange = async (newTheme: 'system' | 'light' | 'dark') => {
    setTheme(newTheme);
    const updated = {
      ...settings,
      theme: newTheme,
    };
    setLocalSettings(updated);

    try {
      const res = await api.settings.update(updated);
      updateUserLocally(res.user);
    } catch {
      // LocalStorage already updated by setTheme
    }
  };

  // Handle Preferences Save
  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      const res = await api.settings.update(settings);
      updateUserLocally(res.user);
      setSuccessMsg('Settings updated successfully ✓');
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to update settings. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Password Change
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSuccess(null);
    setPasswordError(null);

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await api.account.changePassword(currentPassword, newPassword);
      setPasswordSuccess(res.message || 'Password changed successfully ✓');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(null), 4000);
    } catch (err: any) {
      setPasswordError(err.message || 'Failed to change password. Please verify your current password.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Handle Delete Account
  const handleConfirmDeleteAccount = async () => {
    setIsDeletingAccount(true);
    try {
      await api.account.deleteAccount();
      logout(true);
      setActiveTab('landing');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete account. Please try again.');
      setDeleteConfirmStep(0);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  // Handle Clear Guest Data
  const handleClearGuestData = async () => {
    try {
      const res = await api.account.clearGuestData();
      if (res.user) {
        updateUserLocally(res.user);
      }
      setClearGuestConfirmOpen(false);
      setSuccessMsg('Guest session data has been reset.');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to clear guest data.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn pb-24 md:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Sliders className="w-3.5 h-3.5" />
            <span>Application Settings</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Settings & Preferences
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Customize units, notifications, dark/light theme, security, and nutrition targets.
          </p>
        </div>

        {/* Quick link to Profile */}
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className="self-start sm:self-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 transition-colors border border-slate-300 dark:border-slate-700"
        >
          <UserIcon className="w-3.5 h-3.5" />
          <span>View Profile</span>
        </button>
      </div>

      {/* Notifications / Alerts */}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex overflow-x-auto gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'preferences', label: 'Preferences' },
          { id: 'nutrition', label: 'Nutrition Targets' },
          { id: 'account', label: 'Account & Security' },
          { id: 'privacy', label: 'Privacy' },
          { id: 'about', label: 'About' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSection(tab.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeSection === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* =================================================== */}
      {/* SECTION 1: PREFERENCES (Theme, Units, Notifications) */}
      {/* =================================================== */}
      {activeSection === 'preferences' && (
        <div className="space-y-6">
          {/* THEME SETTINGS (Requirement 13 & 14) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-500" />
                <span>Appearance & Theme</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose light, dark, or sync with your system theme. Persists across restarts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {[
                { id: 'system', label: 'System', desc: 'Sync with OS', icon: Laptop },
                { id: 'light', label: 'Light', desc: 'Bright & crisp', icon: Sun },
                { id: 'dark', label: 'Dark', desc: 'Deep contrast', icon: Moon },
              ].map((opt) => {
                const Icon = opt.icon;
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleThemeChange(opt.id as any)}
                    className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'bg-emerald-500/10 border-emerald-500 text-slate-900 dark:text-white ring-2 ring-emerald-500/20 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <Icon className={`w-5 h-5 ${isSelected ? 'text-emerald-500' : 'text-slate-400'}`} />
                      {isSelected && <Check className="w-4 h-4 text-emerald-500 stroke-[3]" />}
                    </div>
                    <div>
                      <span className="font-bold text-sm block">{opt.label}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* UNIT SETTINGS (Requirement 15) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Scale className="w-4 h-4 text-teal-500" />
                <span>Measurement Units</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configure preferred units. Stored canonically and converted automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              {/* Weight unit */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Body Weight
                </label>
                <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const updated = {
                        ...settings,
                        units: { ...settings.units, weight: 'kg' as const },
                      };
                      setLocalSettings(updated);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      settings.units?.weight !== 'lb'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Kilograms (kg)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = {
                        ...settings,
                        units: { ...settings.units, weight: 'lb' as const },
                      };
                      setLocalSettings(updated);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      settings.units?.weight === 'lb'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Pounds (lb)
                  </button>
                </div>
              </div>

              {/* Height unit */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Height
                </label>
                <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const updated = {
                        ...settings,
                        units: { ...settings.units, height: 'cm' as const },
                      };
                      setLocalSettings(updated);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      settings.units?.height !== 'ft_in'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Centimeters (cm)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = {
                        ...settings,
                        units: { ...settings.units, height: 'ft_in' as const },
                      };
                      setLocalSettings(updated);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      settings.units?.height === 'ft_in'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Feet & Inches (ft/in)
                  </button>
                </div>
              </div>

              {/* Water unit */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Water & Liquids
                </label>
                <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const updated = {
                        ...settings,
                        units: { ...settings.units, water: 'ml' as const },
                      };
                      setLocalSettings(updated);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      settings.units?.water !== 'oz'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Milliliters (ml)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = {
                        ...settings,
                        units: { ...settings.units, water: 'oz' as const },
                      };
                      setLocalSettings(updated);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      settings.units?.water === 'oz'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Fluid Ounces (oz)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* NOTIFICATION SETTINGS (Requirement 16) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-500" />
                <span>Notification Reminders</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Toggle automated reminders and summaries. Preferences persist to your account.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              {[
                {
                  key: 'mealReminders',
                  label: 'Meal Reminders',
                  desc: 'Gentle nudges around Breakfast (8 AM), Lunch (1 PM), and Dinner (7 PM)',
                },
                {
                  key: 'waterReminders',
                  label: 'Hydration Reminders',
                  desc: 'Hourly nudges to keep your water intake on track toward your target',
                },
                {
                  key: 'dailySummary',
                  label: 'Daily Nutrition Summary',
                  desc: 'Evening overview of calorie and protein progress',
                },
                {
                  key: 'weeklyProgress',
                  label: 'Weekly Progress Digest',
                  desc: 'Sunday summary of weight change, calorie consistency, and macro averages',
                },
              ].map((item) => {
                const isChecked = Boolean(
                  (settings.notifications as any)?.[item.key] ?? true
                );
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white block">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.desc}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = {
                          ...settings,
                          notifications: {
                            ...settings.notifications,
                            [item.key]: !isChecked,
                          },
                        };
                        setLocalSettings(updated);
                      }}
                      className={`px-3 py-1.5 rounded-xl font-mono font-bold text-xs transition-all ${
                        isChecked
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isChecked ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SAVE BUTTON */}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all active:scale-95 disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* SECTION 2: NUTRITION TARGETS (Manual Override) */}
      {/* =================================================== */}
      {activeSection === 'nutrition' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                <span>Target Mode & Calorie Goals</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose whether targets are automatically calibrated via the Mifflin-St Jeor formula or custom overridden.
              </p>
            </div>

            {/* Target Mode Selector (Requirement 11) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  const updated = {
                    ...settings,
                    nutrition: {
                      ...settings.nutrition,
                      targetMode: 'recommended' as const,
                    },
                  };
                  setLocalSettings(updated);
                }}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  settings.nutrition?.targetMode !== 'custom'
                    ? 'bg-emerald-500/10 border-emerald-500 text-slate-900 dark:text-white ring-2 ring-emerald-500/20 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Recommended Mode
                  </span>
                  {settings.nutrition?.targetMode !== 'custom' && (
                    <Check className="w-4 h-4 text-emerald-500 stroke-[3]" />
                  )}
                </div>
                <p className="text-sm font-black text-slate-900 dark:text-white">
                  Formula-Calibrated
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Automatically recalibrated whenever age, height, weight, activity, or goals change.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  const updated = {
                    ...settings,
                    nutrition: {
                      ...settings.nutrition,
                      targetMode: 'custom' as const,
                      customCalories: user.goals?.dailyCalories || 2000,
                      customProtein: user.goals?.dailyProtein || 130,
                      customCarbs: user.goals?.dailyCarbs || 220,
                      customFat: user.goals?.dailyFat || 65,
                      customWaterMl: user.goals?.dailyWaterMl || 2500,
                    },
                  };
                  setLocalSettings(updated);
                }}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  settings.nutrition?.targetMode === 'custom'
                    ? 'bg-emerald-500/10 border-emerald-500 text-slate-900 dark:text-white ring-2 ring-emerald-500/20 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-xs uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Custom Override Mode
                  </span>
                  {settings.nutrition?.targetMode === 'custom' && (
                    <Check className="w-4 h-4 text-emerald-500 stroke-[3]" />
                  )}
                </div>
                <p className="text-sm font-black text-slate-900 dark:text-white">
                  Manual Custom Targets
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Locks your custom calorie and macro numbers so they are never overwritten.
                </p>
              </button>
            </div>

            {/* Custom Inputs (when Custom Mode is active) */}
            {settings.nutrition?.targetMode === 'custom' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 pt-3">
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Custom Daily Macro & Energy Targets
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-amber-500 block mb-1">
                      Calories (kcal)
                    </label>
                    <input
                      type="number"
                      min={800}
                      max={8000}
                      value={settings.nutrition?.customCalories || user.goals?.dailyCalories || 2000}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLocalSettings({
                          ...settings,
                          nutrition: {
                            ...settings.nutrition,
                            customCalories: val,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-indigo-500 block mb-1">
                      Protein (g)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={400}
                      value={settings.nutrition?.customProtein || user.goals?.dailyProtein || 120}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLocalSettings({
                          ...settings,
                          nutrition: {
                            ...settings.nutrition,
                            customProtein: val,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-amber-500 block mb-1">
                      Carbs (g)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={800}
                      value={settings.nutrition?.customCarbs || user.goals?.dailyCarbs || 220}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLocalSettings({
                          ...settings,
                          nutrition: {
                            ...settings.nutrition,
                            customCarbs: val,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-teal-500 block mb-1">
                      Fat (g)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={300}
                      value={settings.nutrition?.customFat || user.goals?.dailyFat || 65}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLocalSettings({
                          ...settings,
                          nutrition: {
                            ...settings.nutrition,
                            customFat: val,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-cyan-500 block mb-1">
                      Water (ml)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      max={10000}
                      step={100}
                      value={settings.nutrition?.customWaterMl || user.goals?.dailyWaterMl || 2500}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLocalSettings({
                          ...settings,
                          nutrition: {
                            ...settings.nutrition,
                            customWaterMl: val,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={async () => {
                  setIsSaving(true);
                  try {
                    const customGoalsPayload: Partial<NutritionGoals> | undefined =
                      settings.nutrition?.targetMode === 'custom'
                        ? {
                            dailyCalories: settings.nutrition.customCalories,
                            dailyProtein: settings.nutrition.customProtein,
                            dailyCarbs: settings.nutrition.customCarbs,
                            dailyFat: settings.nutrition.customFat,
                            dailyWaterMl: settings.nutrition.customWaterMl,
                          }
                        : undefined;

                    // Update settings & custom targets simultaneously
                    const sRes = await api.settings.update(settings);
                    const pRes = await api.profile.update({
                      customGoals: customGoalsPayload,
                      autoCalculateGoals: settings.nutrition?.targetMode !== 'custom',
                    });
                    updateUserLocally(pRes.user);
                    setSuccessMsg('Nutrition targets updated and saved ✓');
                    setTimeout(() => setSuccessMsg(null), 4000);
                  } catch (err: any) {
                    setErrorMsg(err.message || 'Failed to update nutrition targets.');
                  } finally {
                    setIsSaving(false);
                  }
                }}
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all active:scale-95 disabled:opacity-50"
              >
                {isSaving ? 'Saving Targets...' : 'Save Nutrition Targets'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* SECTION 3: ACCOUNT & SECURITY */}
      {/* =================================================== */}
      {activeSection === 'account' && (
        <div className="space-y-6">
          {/* Account Overview */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-emerald-500" />
              <span>Account Credentials</span>
            </h2>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">Email Address</span>
                <span className="text-slate-600 dark:text-slate-400 font-mono">{user.email}</span>
                {user.googleId && (
                  <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    Google Sign-In Connected
                  </span>
                )}
                {isGuest && (
                  <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    Temporary Guest Account
                  </span>
                )}
              </div>

              {isGuest && (
                <button
                  type="button"
                  onClick={() => setConvertModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-xs shadow-sm"
                >
                  Create Permanent Account
                </button>
              )}
            </div>
          </div>

          {/* Change Password (Requirement 20) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-rose-500" />
                <span>Password & Authentication</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage your login credentials.
              </p>
            </div>

            {user.googleId ? (
              <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-xs">
                This account uses Google Sign-In. Password management is handled securely through your Google Account.
              </div>
            ) : isGuest ? (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs">
                You're using NutriVision AI as a guest. Convert to a permanent account to set a password.
              </div>
            ) : (
              <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
                {passwordSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs">
                    {passwordSuccess}
                  </div>
                )}
                {passwordError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                    {passwordError}
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full max-w-md px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    placeholder="••••••••"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                      placeholder="Min 6 characters"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                      placeholder="Repeat new password"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-xs hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors shadow-sm disabled:opacity-50"
                >
                  {isChangingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            )}
          </div>

          {/* Session Logout & Danger Zone */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <LogOut className="w-4 h-4 text-slate-500" />
              <span>Session Management</span>
            </h2>

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">Sign Out</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {isGuest
                    ? 'End temporary guest session'
                    : 'Log out of your NutriVision AI account on this device'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isGuest) {
                    setGuestLogoutModalOpen(true);
                  } else {
                    logout();
                    setActiveTab('landing');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition-colors"
              >
                {isGuest ? 'End Guest Session' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* SECTION 4: PRIVACY & DATA MANAGEMENT */}
      {/* =================================================== */}
      {activeSection === 'privacy' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-500" />
                <span>Data Privacy & Control</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                You retain complete ownership and control over your nutritional and metabolic records.
              </p>
            </div>

            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <p>
                • Meal photos are analyzed strictly for visual food recognition and portion estimation via secure vision APIs.
              </p>
              <p>
                • Body statistics and calorie logs are strictly isolated to your user ID and are never shared or sold.
              </p>
            </div>

            {/* Clear Guest Data (Requirement 23) */}
            {isGuest && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-bold text-amber-800 dark:text-amber-300 block">
                    Clear Guest Session Data
                  </span>
                  <span className="text-amber-700/80 dark:text-amber-400/80 text-[11px]">
                    Reset all temporary logged meals, weight logs, and water history.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setClearGuestConfirmOpen(true)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shrink-0"
                >
                  Clear Guest Data
                </button>
              </div>
            )}

            {/* Delete Account (Requirement 22) */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-bold text-rose-700 dark:text-rose-300 block">
                    Delete Account Permanently
                  </span>
                  <span className="text-rose-600/80 dark:text-rose-400/80 text-[11px]">
                    Permanently delete your profile, meals, nutrition history, weight records, and all data.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmStep(1)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-sm transition-colors shrink-0"
                >
                  Delete Account
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* SECTION 5: ABOUT NUTRIVISION AI */}
      {/* =================================================== */}
      {activeSection === 'about' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-cyan-400 flex items-center justify-center text-slate-950 shadow-md shadow-emerald-500/20">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  NutriVision AI
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Version 2.4.0 • Science-Ground Nutritional Computing
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              NutriVision AI delivers real-time meal analysis, portion calibration, and energy tracking powered by a custom MobileNetV2 CNN computer vision backend. Daily caloric and hydration calculations use the clinical Mifflin-St Jeor metabolic model.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <span className="font-bold text-slate-900 dark:text-white block mb-0.5">Metabolic Baseline</span>
                <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                  Mifflin-St Jeor Equation for BMR with WHO Physical Activity Multipliers.
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <span className="font-bold text-slate-900 dark:text-white block mb-0.5">Vision Recognition</span>
                <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                  Visual food identification without arbitrary hardcoded items.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Guest Notice Modal */}
      <GuestNoticeModal
        isOpen={guestLogoutModalOpen}
        type="logout"
        onClose={() => setGuestLogoutModalOpen(false)}
        onOpenConvert={() => {
          setGuestLogoutModalOpen(false);
          setConvertModalOpen(true);
        }}
      />

      {/* Convert Guest Modal */}
      <AuthModal
        isOpen={convertModalOpen}
        onClose={() => setConvertModalOpen(false)}
        initialMode="convert"
      />

      {/* Clear Guest Confirmation Dialog */}
      {clearGuestConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Delete all guest data?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              This will reset all logged meals, weight check-ins, water history, and temporary preferences to a clean state.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClearGuestConfirmOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearGuestData}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
              >
                Confirm & Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Two-Step Confirmation Modal (Requirement 22) */}
      {deleteConfirmStep > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-rose-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-4 text-slate-900 dark:text-white">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>

            {deleteConfirmStep === 1 ? (
              <>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Are you sure you want to delete your account?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  This permanently deletes your profile, meals, nutrition history, weight records and other associated data. This action cannot be undone.
                </p>
                <div className="flex flex-col sm:flex-row justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmStep(0)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmStep(2)}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-sm"
                  >
                    I understand, proceed to final confirmation
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                  Final Confirmation: Delete All Data
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Please confirm that you want to delete account <span className="font-mono font-bold">{user.email}</span>. Your session will be invalidated immediately.
                </p>
                <div className="flex flex-col sm:flex-row justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmStep(0)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
                  >
                    Keep Account
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDeleteAccount}
                    disabled={isDeletingAccount}
                    className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isDeletingAccount ? 'Deleting...' : 'Permanently Delete Account'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
