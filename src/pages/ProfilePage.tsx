import React, { useState, useEffect, useRef } from 'react';
import {
  User as UserIcon,
  Target,
  Sparkles,
  Calculator,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Activity,
  Flame,
  Zap,
  Save,
  Moon,
  Sun,
  Laptop,
  Bell,
  Sliders,
  LogOut,
  Camera,
  Edit2,
  X,
  Upload,
  Trash2,
  UserCheck,
  Check,
  RotateCcw,
  Scale
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { UserProfile, NutritionGoals } from '../types';
import { GuestNoticeModal } from '../components/GuestNoticeModal';
import { AuthModal } from '../components/AuthModal';
import { formatWeight, formatHeight, formatWater, kgToLb, lbToKg, cmToFtIn, ftInToCm } from '../utils/units';

interface ProfilePageProps {
  openAuth: () => void;
  setActiveTab: (tab: string) => void;
  openOnboarding?: () => void;
}

const DIETARY_OPTIONS = [
  'Vegetarian',
  'Vegan',
  'Pescatarian',
  'Keto',
  'Paleo',
  'Low Carb',
  'High Protein',
  'Gluten-Free',
  'Dairy-Free',
  'Halal',
  'Kosher',
];

const RESTRICTION_OPTIONS = [
  'Peanuts',
  'Tree Nuts',
  'Dairy / Lactose',
  'Eggs',
  'Soy',
  'Wheat / Gluten',
  'Fish',
  'Shellfish',
  'Sesame',
];

export const ProfilePage: React.FC<ProfilePageProps> = ({
  openAuth,
  setActiveTab,
  openOnboarding,
}) => {
  const { user, isGuest, refreshUser, logout, updateUserLocally } = useAuth();

  // Mode: Viewing vs Editing (Requirement 3, 4, 5)
  const [isEditing, setIsEditing] = useState<boolean>(false);

  // Form State
  const [name, setName] = useState<string>('');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | 'prefer_not_to_say'>('prefer_not_to_say');
  const [age, setAge] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('');
  const [heightCm, setHeightCm] = useState<string>('');
  const [weightKg, setWeightKg] = useState<string>('');
  const [targetWeightKg, setTargetWeightKg] = useState<string>('');
  const [activityLevel, setActivityLevel] = useState<'sedentary' | 'light' | 'moderate' | 'very_active' | 'extra_active'>('moderate');
  const [fitnessGoal, setFitnessGoal] = useState<'lose_weight' | 'maintain' | 'gain_weight' | 'build_muscle' | 'improve_fitness'>('maintain');
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>([]);
  const [dietaryRestrictions, setDietaryRestrictions] = useState<string[]>([]);

  // Imperial unit inputs for editing if user preferences are imperial
  const weightUnit = user?.settings?.units?.weight || 'kg';
  const heightUnit = user?.settings?.units?.height || 'cm';
  const waterUnit = user?.settings?.units?.water || 'ml';

  const [weightInput, setWeightInput] = useState<string>('');
  const [targetWeightInput, setTargetWeightInput] = useState<string>('');
  const [heightFt, setHeightFt] = useState<string>('');
  const [heightIn, setHeightIn] = useState<string>('');

  // Daily Nutrition Goals editing (Requirement 1 & 3)
  const [dailyCaloriesInput, setDailyCaloriesInput] = useState<string>('');
  const [dailyProteinInput, setDailyProteinInput] = useState<string>('');
  const [goalsMode, setGoalsMode] = useState<'auto' | 'custom'>('auto');

  // Saving & Feedback states
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Profile photo state
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modals
  const [guestLogoutModalOpen, setGuestLogoutModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);

  // Populate form with authenticated user's real information (Requirement 2 & 5)
  const populateFromUser = () => {
    if (!user) return;
    setName(user.name || (isGuest ? 'Guest User' : ''));
    const p = user.profile || {};
    const g = user.goals || {};
    setGender(p.gender || 'prefer_not_to_say');
    setAge(p.age ? String(p.age) : '');
    setDateOfBirth(p.dateOfBirth || '');
    setHeightCm(p.heightCm ? String(p.heightCm) : '');
    setWeightKg(p.currentWeightKg || p.weightKg ? String(p.currentWeightKg || p.weightKg) : '');
    setTargetWeightKg(p.targetWeightKg ? String(p.targetWeightKg) : '');
    setActivityLevel(p.activityLevel || 'moderate');
    setFitnessGoal(p.fitnessGoal || 'maintain');
    setDietaryPreferences(p.dietaryPreferences || (p.dietPreference && p.dietPreference !== 'no_preference' ? [p.dietPreference] : []));
    setDietaryRestrictions(p.dietaryRestrictions || []);
    setDailyCaloriesInput(g.dailyCalories ? String(g.dailyCalories) : '');
    setDailyProteinInput(g.dailyProtein ? String(g.dailyProtein) : '');
    setGoalsMode(user.settings?.nutrition?.targetMode === 'custom' ? 'custom' : 'auto');

    // Set unit-converted inputs
    const currentWeight = p.currentWeightKg || p.weightKg;
    if (currentWeight) {
      setWeightInput(weightUnit === 'lb' ? String(kgToLb(currentWeight)) : String(currentWeight));
    } else {
      setWeightInput('');
    }

    if (p.targetWeightKg) {
      setTargetWeightInput(weightUnit === 'lb' ? String(kgToLb(p.targetWeightKg)) : String(p.targetWeightKg));
    } else {
      setTargetWeightInput('');
    }

    if (p.heightCm) {
      if (heightUnit === 'ft_in') {
        const { ft, in: inches } = cmToFtIn(p.heightCm);
        setHeightFt(String(ft));
        setHeightIn(String(inches));
      } else {
        setHeightFt('');
        setHeightIn('');
      }
    } else {
      setHeightFt('');
      setHeightIn('');
    }
  };

  useEffect(() => {
    populateFromUser();
  }, [user, weightUnit, heightUnit]);

  // Cancel edit (Requirement 5): Discard unsaved changes and restore previously saved values
  const handleCancel = () => {
    populateFromUser();
    setIsEditing(false);
    setErrorMessage(null);
  };

  // Form Validation & Save (Requirement 4 & 6)
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    // Validation
    if (!name.trim()) {
      setErrorMessage('Name cannot be blank.');
      return;
    }

    let parsedAge: number | undefined = undefined;
    if (age.trim()) {
      parsedAge = Number(age);
      if (isNaN(parsedAge) || parsedAge < 1 || parsedAge > 120) {
        setErrorMessage('Age must be a valid positive number between 1 and 120.');
        return;
      }
    }

    let parsedHeight: number | undefined = undefined;
    if (heightUnit === 'ft_in') {
      const ft = Number(heightFt);
      const inc = Number(heightIn);
      if (!isNaN(ft) && ft > 0) {
        parsedHeight = ftInToCm(ft, isNaN(inc) ? 0 : inc);
      }
    } else if (heightCm.trim()) {
      parsedHeight = Number(heightCm);
      if (isNaN(parsedHeight) || parsedHeight < 50 || parsedHeight > 300) {
        setErrorMessage('Height must be a valid number between 50 cm and 300 cm.');
        return;
      }
    }

    let parsedWeight: number | undefined = undefined;
    if (weightInput.trim()) {
      const rawW = Number(weightInput);
      if (isNaN(rawW) || rawW <= 0) {
        setErrorMessage('Weight must be a positive number.');
        return;
      }
      parsedWeight = weightUnit === 'lb' ? lbToKg(rawW) : rawW;
    }

    let parsedTargetWeight: number | undefined = undefined;
    if (targetWeightInput.trim()) {
      const rawTW = Number(targetWeightInput);
      if (isNaN(rawTW) || rawTW <= 0) {
        setErrorMessage('Target weight must be a positive number.');
        return;
      }
      parsedTargetWeight = weightUnit === 'lb' ? lbToKg(rawTW) : rawTW;
    }

    let parsedCustomCalories: number | undefined = undefined;
    let parsedCustomProtein: number | undefined = undefined;

    if (goalsMode === 'custom') {
      if (dailyCaloriesInput.trim()) {
        const cal = Number(dailyCaloriesInput);
        if (isNaN(cal) || cal < 500 || cal > 8000) {
          setErrorMessage('Daily calorie goal must be a number between 500 and 8000 kcal.');
          return;
        }
        parsedCustomCalories = cal;
      }
      if (dailyProteinInput.trim()) {
        const pro = Number(dailyProteinInput);
        if (isNaN(pro) || pro < 10 || pro > 500) {
          setErrorMessage('Daily protein goal must be a number between 10 and 500 grams.');
          return;
        }
        parsedCustomProtein = pro;
      }
    }

    setIsSaving(true);

    try {
      const updatedProfile: Partial<UserProfile> = {
        gender,
        age: parsedAge,
        dateOfBirth: dateOfBirth || undefined,
        heightCm: parsedHeight,
        currentWeightKg: parsedWeight,
        weightKg: parsedWeight,
        targetWeightKg: parsedTargetWeight,
        activityLevel,
        fitnessGoal,
        dietaryPreferences,
        dietaryRestrictions,
      };

      const customGoalsPayload = goalsMode === 'custom' && (parsedCustomCalories || parsedCustomProtein) ? {
        dailyCalories: parsedCustomCalories,
        dailyProtein: parsedCustomProtein,
      } : undefined;

      const res = await api.profile.update({
        name: name.trim(),
        profile: updatedProfile,
        customGoals: customGoalsPayload,
        autoCalculateGoals: goalsMode === 'auto',
      });

      // Update global context synchronously
      updateUserLocally(res.user);
      setIsEditing(false);

      if (res.recalculated) {
        setSuccessMessage('Profile and nutrition targets updated successfully based on your new information ✓');
      } else {
        setSuccessMessage('Profile and custom goals updated successfully ✓');
      }

      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to update your profile. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Profile Photo Upload & Remove (Requirement 7)
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select a valid image file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('Image size exceeds 5MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      setIsUploadingPhoto(true);
      try {
        const res = await api.profile.uploadPhoto(base64);
        updateUserLocally(res.user);
        setSuccessMessage('Profile picture updated successfully ✓');
        setTimeout(() => setSuccessMessage(null), 3000);
      } catch (err: any) {
        setErrorMessage(err.message || 'Failed to upload profile picture.');
      } finally {
        setIsUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = async () => {
    setIsUploadingPhoto(true);
    try {
      const res = await api.profile.removePhoto();
      updateUserLocally(res.user);
      setSuccessMessage('Profile picture removed.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to remove profile picture.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
          <UserIcon className="w-8 h-8" />
        </div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">
          Sign In to Access Your Profile
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Configure body measurements, metabolic targets, diet preferences, and tracking goals.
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

  const p = user.profile || {};
  const g = user.goals || { dailyCalories: 2000, dailyProtein: 120, dailyCarbs: 250, dailyFat: 65, dailyFiber: 28, dailyWaterMl: 2500 };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn pb-24 md:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <UserIcon className="w-3.5 h-3.5" />
            <span>Nutritional Health Profile</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            {isGuest ? 'Guest User' : user.name || 'Your Profile'}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Manage your personal metrics, dietary targets, and metabolic goals.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isEditing ? (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
            >
              Cancel
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors border border-slate-300 dark:border-slate-700 flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </div>

      {/* Guest Mode Banner */}
      {isGuest && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-500/15 via-emerald-500/15 to-teal-500/15 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg shadow-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-500 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                  Guest Mode Active
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 font-bold border border-amber-500/30">
                  {user.id}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 font-medium">
                You're using NutriVision AI as a guest. Your data is temporary.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConvertModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 transition-all shrink-0 active:scale-95"
          >
            <UserCheck className="w-4 h-4" />
            <span>Create Account & Save My Data</span>
          </button>
        </div>
      )}

      {/* Alert Messages */}
      {successMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          <span className="font-semibold">{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* PROFILE PHOTO & IDENTITY CARD (Requirement 7) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-center gap-5">
          {/* Avatar Picture */}
          <div className="relative group">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-slate-950 font-black text-2xl shadow-md border-2 border-slate-200 dark:border-slate-800">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name || 'User avatar'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{user.name ? user.name.slice(0, 2).toUpperCase() : 'US'}</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-1.5 -right-1.5 p-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:scale-105 transition-all shadow-md"
              title="Upload new profile picture"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
          </div>

          <div className="flex-1 text-center sm:text-left space-y-1">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {isGuest ? 'Guest User' : user.name || 'NutriVision Member'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {user.email}
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Primary Goal: {(p.fitnessGoal || 'maintain').replace('_', ' ').toUpperCase()}
              </span>
              {user.avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  disabled={isUploadingPhoto}
                  className="text-[10px] text-rose-500 hover:underline flex items-center gap-1 font-semibold"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove Photo</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* VIEWING MODE (Requirement 2 & 35) */}
      {!isEditing ? (
        <div className="space-y-6">
          {/* Body Measurements Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Scale className="w-4 h-4 text-emerald-500" />
                <span>Body Stats & Measurements</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="text-xs text-emerald-600 dark:text-emerald-400 font-bold hover:underline flex items-center gap-1"
              >
                <Edit2 className="w-3 h-3" />
                <span>Edit</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Current Weight</span>
                <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                  {formatWeight(p.currentWeightKg || p.weightKg, weightUnit as any)}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Target Weight</span>
                <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                  {formatWeight(p.targetWeightKg, weightUnit as any)}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Height</span>
                <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                  {formatHeight(p.heightCm, heightUnit as any)}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Age / Gender</span>
                <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block capitalize">
                  {p.age ? `${p.age} yrs` : 'Not set'} • {p.gender && p.gender !== 'prefer_not_to_say' ? p.gender : 'Not set'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Physical Activity</span>
                <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block capitalize">
                  {p.activityLevel ? p.activityLevel.replace('_', ' ') : 'Not set'}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Primary Fitness Goal</span>
                <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block capitalize">
                  {p.fitnessGoal ? p.fitnessGoal.replace('_', ' ') : 'Not set'}
                </span>
              </div>
            </div>
          </div>

          {/* Caloric & Macronutrient Targets Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-500" />
                <span>Calorie & Macronutrient Targets</span>
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="text-xs text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
              >
                Customize Targets
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400 block">
                  Daily Calories
                </span>
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                  {g.dailyCalories || 2000}
                </span>
                <span className="text-[10px] text-slate-500">kcal</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20">
                <span className="text-[10px] uppercase font-bold text-indigo-600 dark:text-indigo-400 block">
                  Protein
                </span>
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                  {g.dailyProtein || 120}g
                </span>
                <span className="text-[10px] text-slate-500">grams/day</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400 block">
                  Carbs
                </span>
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                  {g.dailyCarbs || 220}g
                </span>
                <span className="text-[10px] text-slate-500">grams/day</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/20">
                <span className="text-[10px] uppercase font-bold text-teal-600 dark:text-teal-400 block">
                  Fat
                </span>
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                  {g.dailyFat || 65}g
                </span>
                <span className="text-[10px] text-slate-500">grams/day</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 col-span-2 sm:col-span-1">
                <span className="text-[10px] uppercase font-bold text-cyan-600 dark:text-cyan-400 block">
                  Daily Water
                </span>
                <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1 block">
                  {formatWater(g.dailyWaterMl || 2500, waterUnit as any)}
                </span>
                <span className="text-[10px] text-slate-500">hydration goal</span>
              </div>
            </div>
          </div>

          {/* Dietary Preferences & Restrictions Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-500" />
              <span>Dietary Preferences & Allergens</span>
            </h2>

            <div className="space-y-3 text-xs">
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Dietary Preferences:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {p.dietaryPreferences && p.dietaryPreferences.length > 0 ? (
                    p.dietaryPreferences.map((d) => (
                      <span
                        key={d}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/20"
                      >
                        {d}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 italic">Not set</span>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Dietary Restrictions / Allergens:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {p.dietaryRestrictions && p.dietaryRestrictions.length > 0 ? (
                    p.dietaryRestrictions.map((r) => (
                      <span
                        key={r}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold border border-rose-500/20"
                      >
                        {r}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 italic">None specified</span>
                  )}
                </div>
              </div>
            </div>

            {openOnboarding && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={openOnboarding}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
                >
                  Rerun Metabolic Onboarding Wizard
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* EDITING MODE FORM (Requirement 3, 4, 5, 6) */
        <form onSubmit={handleSave} className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Edit2 className="w-4 h-4 text-emerald-500" />
              <span>Edit Personal Information</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                  placeholder="Enter your name"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Biological Gender
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Age (years)
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                  placeholder="Enter age (e.g. 21)"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Height input with unit awareness */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Height ({heightUnit === 'ft_in' ? 'ft/in' : 'cm'})
                </label>
                {heightUnit === 'ft_in' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={heightFt}
                      onChange={(e) => setHeightFt(e.target.value)}
                      placeholder="Feet"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium"
                    />
                    <input
                      type="number"
                      min={0}
                      max={11}
                      value={heightIn}
                      onChange={(e) => setHeightIn(e.target.value)}
                      placeholder="Inches"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium"
                    />
                  </div>
                ) : (
                  <input
                    type="number"
                    min={50}
                    max={250}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="Enter height (e.g. 175)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                  />
                )}
              </div>

              {/* Weight inputs with unit awareness */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Current Weight ({weightUnit})
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={20}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder={weightUnit === 'lb' ? 'Enter weight (lbs)' : 'Enter weight (kg)'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Target Weight ({weightUnit})
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={20}
                  value={targetWeightInput}
                  onChange={(e) => setTargetWeightInput(e.target.value)}
                  placeholder={weightUnit === 'lb' ? 'Enter target weight (lbs)' : 'Enter target weight (kg)'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Activity Level
                </label>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                >
                  <option value="sedentary">Sedentary (desk job, minimal movement)</option>
                  <option value="light">Lightly Active (1-3 days light exercise)</option>
                  <option value="moderate">Moderately Active (3-5 days moderate exercise)</option>
                  <option value="very_active">Very Active (6-7 days intense sports/gym)</option>
                  <option value="extra_active">Extra Active (heavy physical job or athlete)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Fitness & Body Composition Goal
                </label>
                <select
                  value={fitnessGoal}
                  onChange={(e) => setFitnessGoal(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                >
                  <option value="lose_weight">Lose Weight (Caloric deficit)</option>
                  <option value="maintain">Maintain Current Weight & Energy</option>
                  <option value="build_muscle">Build Muscle / Hypertrophy (Higher protein surplus)</option>
                  <option value="gain_weight">Gain Weight (Caloric surplus)</option>
                  <option value="improve_fitness">Improve Endurance & Metabolic Fitness</option>
                </select>
              </div>
            </div>

            {/* Daily Nutrition Goals (Requirement 1 & 3) */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-500" />
                    <span>Daily Calorie & Protein Goals</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Use scientific Mifflin-St Jeor calibration or enter custom targets.
                  </p>
                </div>

                <div className="flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setGoalsMode('auto')}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] transition-all ${
                      goalsMode === 'auto'
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Auto-Calculate
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoalsMode('custom')}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] transition-all ${
                      goalsMode === 'custom'
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Custom Goals
                  </button>
                </div>
              </div>

              {goalsMode === 'custom' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 animate-fadeIn">
                  <div>
                    <label className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 block mb-1">
                      Daily Calorie Target (kcal)
                    </label>
                    <input
                      type="number"
                      min={800}
                      max={8000}
                      value={dailyCaloriesInput}
                      onChange={(e) => setDailyCaloriesInput(e.target.value)}
                      placeholder="Enter daily calorie goal (e.g. 2200)"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 block mb-1">
                      Daily Protein Target (grams)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={500}
                      value={dailyProteinInput}
                      onChange={(e) => setDailyProteinInput(e.target.value)}
                      placeholder="Enter daily protein goal (e.g. 130)"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-xl font-medium">
                  ✓ NutriVision AI will automatically calibrate daily calories and protein based on your age, weight, height, activity level, and target.
                </p>
              )}
            </div>

            {/* Dietary Preferences Select */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Dietary Preferences (multi-select)
              </label>
              <div className="flex flex-wrap gap-2">
                {DIETARY_OPTIONS.map((opt) => {
                  const selected = dietaryPreferences.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        if (selected) {
                          setDietaryPreferences(dietaryPreferences.filter((d) => d !== opt));
                        } else {
                          setDietaryPreferences([...dietaryPreferences, opt]);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        selected
                          ? 'bg-emerald-500 text-slate-950 border-emerald-500 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dietary Restrictions Select */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Dietary Restrictions / Allergens
              </label>
              <div className="flex flex-wrap gap-2">
                {RESTRICTION_OPTIONS.map((opt) => {
                  const selected = dietaryRestrictions.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        if (selected) {
                          setDietaryRestrictions(dietaryRestrictions.filter((r) => r !== opt));
                        } else {
                          setDietaryRestrictions([...dietaryRestrictions, opt]);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        selected
                          ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Form Actions: Save & Cancel (Requirement 4 & 5) */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-md shadow-emerald-500/20 transition-all active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving Changes...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        </form>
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
    </div>
  );
};
