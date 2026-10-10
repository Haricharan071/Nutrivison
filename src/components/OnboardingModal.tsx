import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Check,
  Scale,
  Activity,
  Flame,
  Utensils,
  ShieldCheck,
  Zap,
  Target,
  Heart,
  Droplets,
  AlertCircle,
  HelpCircle,
  X,
  User as UserIcon,
  Lock,
  Mail,
  CheckCircle2,
  Calendar,
  Layers,
  ChevronRight
} from 'lucide-react';

interface OnboardingModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  onComplete?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen = true,
  onClose,
  onComplete,
}) => {
  const { user, login, register, googleLogin, quickDemoLogin, continueAsGuest, completeOnboarding } = useAuth();

  // If user is already authenticated, start at Step 3 (or Step 1 if they specifically launched welcome)
  // If not authenticated, start at Step 1 (Welcome) -> Step 2 (Auth) -> Step 3 (Basic info)...
  const [step, setStep] = useState<number>(user ? 3 : 1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Step 2: Auth Form state
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');

  // Step 3: Basic Info
  const [name, setName] = useState(user?.name || '');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | 'prefer_not_to_say'>(user?.profile?.gender || 'prefer_not_to_say');
  const [age, setAge] = useState<number | string>(user?.profile?.age ? user.profile.age : '');
  const [dateOfBirth, setDateOfBirth] = useState<string>(user?.profile?.dateOfBirth || '');
  const [preferredUnits, setPreferredUnits] = useState<'metric' | 'imperial'>(user?.settings?.units?.weight === 'lb' ? 'imperial' : 'metric');

  // Step 4: Body Measurements
  const [heightCm, setHeightCm] = useState<number | string>(user?.profile?.heightCm ? user.profile.heightCm : '');
  const [heightFt, setHeightFt] = useState<number | string>('');
  const [heightIn, setHeightIn] = useState<number | string>('');

  const [currentWeightKg, setCurrentWeightKg] = useState<number | string>(user?.profile?.currentWeightKg || user?.profile?.weightKg || '');
  const [currentWeightLb, setCurrentWeightLb] = useState<number | string>('');

  const [targetWeightKg, setTargetWeightKg] = useState<number | string>(user?.profile?.targetWeightKg || '');
  const [targetWeightLb, setTargetWeightLb] = useState<number | string>('');

  // Step 5: Activity Level
  const [activityLevel, setActivityLevel] = useState<'sedentary' | 'light' | 'moderate' | 'very_active' | 'extra_active'>('moderate');

  // Step 6: Primary Goal
  const [fitnessGoal, setFitnessGoal] = useState<'lose_weight' | 'maintain' | 'gain_weight' | 'build_muscle' | 'improve_fitness'>('lose_weight');

  // Step 7: Desired Pace
  const [pace, setPace] = useState<'slow' | 'moderate' | 'faster'>('moderate');

  // Step 8: Dietary Preferences (multi-select)
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>(['No preference']);
  const [customDiet, setCustomDiet] = useState('');

  // Step 9: Dietary Restrictions (multi-select + optional)
  const [dietaryRestrictions, setDietaryRestrictions] = useState<string[]>([]);
  const [customRestriction, setCustomRestriction] = useState('');

  // Step 10: Nutrition Focus (multi-select)
  const [nutritionFocus, setNutritionFocus] = useState<string[]>(['Calories', 'Protein', 'Water']);

  // Sync state if user changes or modal opens
  useEffect(() => {
    if (user) {
      setName(user.name || '');
      const p = user.profile || {};
      setGender(p.gender || 'prefer_not_to_say');
      setAge(p.age ? p.age : '');
      setDateOfBirth(p.dateOfBirth || '');
      setPreferredUnits(user.settings?.units?.weight === 'lb' ? 'imperial' : 'metric');
      setHeightCm(p.heightCm ? p.heightCm : '');
      setCurrentWeightKg(p.currentWeightKg || p.weightKg || '');
      setTargetWeightKg(p.targetWeightKg ? p.targetWeightKg : '');
      setActivityLevel(p.activityLevel || 'moderate');
      setFitnessGoal(p.fitnessGoal || 'lose_weight');
      setPace(p.pace || 'moderate');
      setDietaryPreferences(p.dietaryPreferences?.length ? p.dietaryPreferences : ['No preference']);
      setDietaryRestrictions(p.dietaryRestrictions || []);
      setNutritionFocus(p.nutritionFocus || ['Calories', 'Protein', 'Water']);
    }
  }, [user, isOpen]);

  // Keep imperial / metric values synchronized
  const handleUnitToggle = (unit: 'metric' | 'imperial') => {
    if (unit === preferredUnits) return;
    setPreferredUnits(unit);
    const numH = Number(heightCm) || 0;
    const numCW = Number(currentWeightKg) || 0;
    const numTW = Number(targetWeightKg) || 0;
    if (unit === 'imperial') {
      if (numH > 0) {
        const totalInches = Math.round(numH / 2.54);
        setHeightFt(Math.floor(totalInches / 12));
        setHeightIn(totalInches % 12);
      }
      if (numCW > 0) setCurrentWeightLb(Math.round(numCW * 2.20462));
      if (numTW > 0) setTargetWeightLb(Math.round(numTW * 2.20462));
    } else {
      const cm = Math.round(Number(heightFt || 0) * 30.48 + Number(heightIn || 0) * 2.54);
      if (currentWeightLb) setCurrentWeightKg(Math.round(Number(currentWeightLb) / 2.20462));
      if (targetWeightLb) setTargetWeightKg(Math.round(Number(targetWeightLb) / 2.20462));
      if (numH > 0) setHeightCm(cm);
    }
  };

  // Real-time BMI Calculation
  const activeWeightKg = preferredUnits === 'metric' ? (Number(currentWeightKg) || 70) : Math.round((Number(currentWeightLb) || 154) / 2.20462);
  const activeHeightCm = preferredUnits === 'metric' ? (Number(heightCm) || 170) : Math.round(Number(heightFt || 5) * 30.48 + Number(heightIn || 9) * 2.54);
  const heightMeters = activeHeightCm / 100;
  const bmi = heightMeters > 0 ? Number((activeWeightKg / (heightMeters * heightMeters)).toFixed(1)) : 22.0;

  const getBmiCategory = (val: number) => {
    if (val < 18.5) return { label: 'Underweight', color: 'text-amber-400', bg: 'bg-amber-500/20 border-amber-500/30' };
    if (val < 25.0) return { label: 'Normal weight', color: 'text-emerald-400', bg: 'bg-emerald-500/20 border-emerald-500/30' };
    if (val < 30.0) return { label: 'Overweight', color: 'text-amber-400', bg: 'bg-amber-500/20 border-amber-500/30' };
    return { label: 'Obese class', color: 'text-rose-400', bg: 'bg-rose-500/20 border-rose-500/30' };
  };
  const bmiInfo = getBmiCategory(bmi);

  // Calculate live metabolic values (Mifflin-St Jeor)
  const calcAge = Number(age) || 25;
  let bmr = 10 * activeWeightKg + 6.25 * activeHeightCm - 5 * calcAge;
  if (gender === 'male') bmr += 5;
  else if (gender === 'female') bmr -= 161;
  else bmr -= 78;

  const activityMults: Record<string, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very_active: 1.725,
    extra_active: 1.9,
  };
  const tdee = Math.round(bmr * (activityMults[activityLevel] || 1.55));

  let calculatedCalories = tdee;
  let proteinRatio = 1.6;

  if (fitnessGoal === 'lose_weight') {
    const deficit = pace === 'slow' ? 250 : pace === 'faster' ? 700 : 500;
    const floor = gender === 'female' ? 1200 : 1400;
    calculatedCalories = Math.max(floor, tdee - deficit);
    proteinRatio = 1.9;
  } else if (fitnessGoal === 'gain_weight') {
    const surplus = pace === 'slow' ? 250 : pace === 'faster' ? 600 : 400;
    calculatedCalories = tdee + surplus;
    proteinRatio = 1.7;
  } else if (fitnessGoal === 'build_muscle') {
    calculatedCalories = tdee + 300;
    proteinRatio = 2.1;
  } else if (fitnessGoal === 'improve_fitness') {
    calculatedCalories = tdee - 100;
    proteinRatio = 1.8;
  }

  if (nutritionFocus.includes('Protein') || dietaryPreferences.includes('High Protein')) {
    proteinRatio = Math.max(proteinRatio, 2.2);
  }

  const calculatedProtein = Math.round(activeWeightKg * proteinRatio);
  const proteinCals = calculatedProtein * 4;

  let fatRatio = 0.28;
  if (dietaryPreferences.includes('Low Carb')) fatRatio = 0.40;
  const fatCals = Math.round(calculatedCalories * fatRatio);
  const calculatedFat = Math.round(fatCals / 9);

  const carbCals = Math.max(0, calculatedCalories - proteinCals - fatCals);
  const calculatedCarbs = Math.round(carbCals / 4);

  let calculatedWaterMl = Math.max(2000, Math.round((activeWeightKg * 35) / 100) * 100);
  if (activityLevel === 'very_active' || activityLevel === 'extra_active') calculatedWaterMl += 500;

  // Toggle helpers
  const toggleDietPref = (pref: string) => {
    if (pref === 'No preference') {
      setDietaryPreferences(['No preference']);
      return;
    }
    const filtered = dietaryPreferences.filter((p) => p !== 'No preference');
    if (filtered.includes(pref)) {
      const next = filtered.filter((p) => p !== pref);
      setDietaryPreferences(next.length ? next : ['No preference']);
    } else {
      setDietaryPreferences([...filtered, pref]);
    }
  };

  const toggleRestriction = (resItem: string) => {
    if (dietaryRestrictions.includes(resItem)) {
      setDietaryRestrictions(dietaryRestrictions.filter((r) => r !== resItem));
    } else {
      setDietaryRestrictions([...dietaryRestrictions, resItem]);
    }
  };

  const toggleNutritionFocus = (focusItem: string) => {
    if (nutritionFocus.includes(focusItem)) {
      if (nutritionFocus.length > 1) {
        setNutritionFocus(nutritionFocus.filter((f) => f !== focusItem));
      }
    } else {
      setNutritionFocus([...nutritionFocus, focusItem]);
    }
  };

  // Navigation Handlers
  const handleNext = () => {
    if (step === 2 && !user) {
      setAuthError('Please sign in or continue with Google/Demo to proceed.');
      return;
    }
    if (step < 11) {
      setStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep((prev) => prev - 1);
    }
  };

  // Auth Handlers within Step 2
  const handleGoogleAuth = async () => {
    setAuthError(null);
    setIsSubmitting(true);
    try {
      const randomId = Math.floor(Math.random() * 10000);
      const googleEmail = authEmail.trim() ? authEmail.trim() : `google.user${randomId}@gmail.com`;
      const googleName = authName.trim() ? authName.trim() : 'Google User';
      await googleLogin(googleEmail, googleName);
      setStep(3);
    } catch (err: any) {
      setAuthError(err.message || 'Google authentication failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestAuth = async () => {
    setAuthError(null);
    setIsSubmitting(true);
    try {
      await continueAsGuest();
      setStep(3);
    } catch (err: any) {
      setAuthError(err.message || 'Failed to start guest session');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoAuth = async () => {
    setAuthError(null);
    setIsSubmitting(true);
    try {
      await quickDemoLogin();
      setStep(3);
    } catch (err: any) {
      setAuthError(err.message || 'Demo authentication failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsSubmitting(true);
    try {
      if (authMode === 'register') {
        if (!authName.trim()) {
          throw new Error('Please enter your name');
        }
        await register({
          name: authName.trim(),
          email: authEmail.trim(),
          password: authPassword,
        });
      } else {
        await login(authEmail.trim(), authPassword);
      }
      setStep(3);
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Final Step: Complete Onboarding & Save
  const handleFinish = async () => {
    setIsSubmitting(true);
    try {
      const finalHeight = preferredUnits === 'metric'
        ? (heightCm ? Number(heightCm) : undefined)
        : (heightFt ? Math.round(Number(heightFt) * 30.48 + Number(heightIn || 0) * 2.54) : undefined);
      const finalCurrentWeight = preferredUnits === 'metric'
        ? (currentWeightKg ? Number(currentWeightKg) : undefined)
        : (currentWeightLb ? Math.round(Number(currentWeightLb) / 2.20462) : undefined);
      const finalTargetWeight = preferredUnits === 'metric'
        ? (targetWeightKg ? Number(targetWeightKg) : undefined)
        : (targetWeightLb ? Math.round(Number(targetWeightLb) / 2.20462) : undefined);
      const finalAge = age ? Number(age) : undefined;

      const allRestrictions = [...dietaryRestrictions];
      if (customRestriction.trim() && !allRestrictions.includes(customRestriction.trim())) {
        allRestrictions.push(customRestriction.trim());
      }

      const allPreferences = [...dietaryPreferences];
      if (customDiet.trim() && !allPreferences.includes(customDiet.trim())) {
        allPreferences.push(customDiet.trim());
      }

      await completeOnboarding({
        name: name.trim() || user?.name || 'NutriVision Member',
        gender,
        age: finalAge,
        dateOfBirth: dateOfBirth || undefined,
        heightCm: finalHeight,
        currentWeightKg: finalCurrentWeight,
        weightKg: finalCurrentWeight,
        targetWeightKg: finalTargetWeight,
        fitnessGoal,
        pace,
        activityLevel,
        dietPreference: dietaryPreferences[0] === 'No preference' ? 'no_preference' : (dietaryPreferences[0]?.toLowerCase().replace(/\s+/g, '_') as any) || 'no_preference',
        dietaryPreferences: allPreferences,
        dietaryRestrictions: allRestrictions,
        nutritionFocus,
        preferredUnits,
      });

      if (onComplete) {
        onComplete();
      }
    } catch (err) {
      console.error('Failed to complete onboarding:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn overflow-y-auto">
      <div className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-5 sm:p-8 text-slate-100 overflow-hidden my-auto">
        {/* Glow Effects */}
        <div className="absolute -top-24 -right-24 w-52 h-52 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-52 h-52 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Optional Close Button (if dismissed from Profile or App) */}
        {onClose && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Progress Header (Steps 1 to 11) */}
        <div className="mb-6">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold mb-2">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Personalized Setup</span>
            </span>
            <span className="font-mono text-slate-400">Step {step} of 11</span>
          </div>
          <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 transition-all duration-300"
              style={{ width: `${(step / 11) * 100}%` }}
            />
          </div>
        </div>

        {/* ========================================================= */}
        {/* STEP 1: Welcome                                           */}
        {/* ========================================================= */}
        {step === 1 && (
          <div className="space-y-6 animate-fadeIn text-center sm:text-left">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-cyan-400 flex items-center justify-center shadow-lg shadow-emerald-500/25">
                <Flame className="w-9 h-9 text-slate-950 fill-slate-950" />
              </div>
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Welcome to NutriVision AI
                </h2>
                <p className="text-emerald-400 font-semibold text-sm mt-0.5">
                  "See your food. Understand your nutrition."
                </p>
              </div>
            </div>

            <p className="text-slate-300 text-sm leading-relaxed">
              Your AI-powered nutrition companion. Take or upload a meal photo, and let multimodal vision models identify your foods, estimate portion weights, and accurately model your caloric and macronutrient intake.
            </p>

            {/* Feature Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 text-left">
                <div className="text-emerald-400 mb-1 font-bold text-xs flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5" /> Photo AI Scanner
                </div>
                <p className="text-[11px] text-slate-400">Multimodal food and ingredient detection with portion estimation.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 text-left">
                <div className="text-teal-400 mb-1 font-bold text-xs flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" /> Calibrated Targets
                </div>
                <p className="text-[11px] text-slate-400">Mifflin-St Jeor metabolic model calibrated to your exact goal.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 text-left">
                <div className="text-cyan-400 mb-1 font-bold text-xs flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5" /> Complete Tracking
                </div>
                <p className="text-[11px] text-slate-400">Hydration, weight history, exercise logging, and macro balance.</p>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStep(user ? 3 : 2)}
                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-[0.99] transition-all"
              >
                <span>Let's Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 2: Sign in / Create Account                         */}
        {/* ========================================================= */}
        {step === 2 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">Connect Your Account</h2>
              <p className="text-xs text-slate-400 mt-1">
                Save your personalized nutrition profile and sync your food logs.
              </p>
            </div>

            {user ? (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center font-bold text-emerald-400">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-white">Signed in as {user.name}</p>
                    <p className="text-xs text-emerald-400/80">{user.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400"
                >
                  Continue
                </button>
              </div>
            ) : (
              <>
                {/* Continue with Google */}
                <button
                  type="button"
                  onClick={handleGoogleAuth}
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2.5 transition-all shadow-md active:scale-[0.99]"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                {/* Continue as Guest - Demo Mode */}
                <button
                  type="button"
                  onClick={handleGuestAuth}
                  disabled={isSubmitting}
                  className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/15 to-teal-500/15 hover:from-emerald-500/25 hover:to-teal-500/25 border-2 border-emerald-500/40 text-left transition-all active:scale-[0.99] group shadow-md"
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-extrabold text-xs sm:text-sm text-emerald-300 group-hover:text-emerald-200">
                      Continue as Guest
                    </span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 border border-emerald-500/40">
                      Demo mode
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    "Explore NutriVision AI without creating an account."
                  </p>
                </button>

                <div className="relative flex items-center justify-center">
                  <div className="border-t border-slate-800 w-full" />
                  <span className="bg-slate-900 px-3 text-[10px] text-slate-500 uppercase tracking-widest font-bold">
                    Or with email
                  </span>
                </div>

                {authError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                {/* Email / Password Form */}
                <form onSubmit={handleEmailAuth} className="space-y-3">
                  <div className="flex border border-slate-800 rounded-xl p-1 bg-slate-950">
                    <button
                      type="button"
                      onClick={() => setAuthMode('register')}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                        authMode === 'register' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Create Account
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode('login')}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                        authMode === 'login' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Login
                    </button>
                  </div>

                  {authMode === 'register' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">Full Name</label>
                      <input
                        type="text"
                        placeholder="Alex Morgan"
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">Email Address</label>
                    <input
                      type="email"
                      placeholder="alex@example.com"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">Password</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      required
                      minLength={6}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all shadow-md active:scale-[0.99] flex items-center justify-center gap-1.5"
                  >
                    <span>{authMode === 'register' ? 'Create Account & Continue' : 'Sign In & Continue'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 3: Basic Information                                */}
        {/* ========================================================= */}
        {step === 3 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">Basic Information</h2>
              <p className="text-xs text-slate-400 mt-1">
                Gender and age are required to calculate your resting metabolic rate (BMR).
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">What should we call you?</label>
                <input
                  type="text"
                  placeholder="Your Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">What is your gender?</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'male', label: 'Male', icon: '👨' },
                    { id: 'female', label: 'Female', icon: '👩' },
                    { id: 'prefer_not_to_say', label: 'Prefer not to say', icon: '🧑' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGender(item.id as any)}
                      className={`py-3 px-2 rounded-2xl border text-xs font-bold text-center flex flex-col items-center gap-1.5 transition-all ${
                        gender === item.id
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 shadow-md'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xl">{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Age (Years)</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 21"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Date of Birth <span className="text-[10px] text-slate-500">(Optional)</span>
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Preferred Units</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleUnitToggle('metric')}
                    className={`py-2 px-3 text-xs font-bold rounded-xl border transition-all ${
                      preferredUnits === 'metric'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    Metric (kg, cm)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUnitToggle('imperial')}
                    className={`py-2 px-3 text-xs font-bold rounded-xl border transition-all ${
                      preferredUnits === 'imperial'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    Imperial (lbs, ft/in)
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 4: Body Measurements                                */}
        {/* ========================================================= */}
        {step === 4 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">Body Measurements</h2>
              <p className="text-xs text-slate-400 mt-1">
                Enter your height and weight to calculate metabolic expenditure and BMI.
              </p>
            </div>

            <div className="space-y-4">
              {/* Height */}
              {preferredUnits === 'metric' ? (
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-semibold text-slate-300">Height (cm)</label>
                    <input
                      type="number"
                      min={50}
                      max={250}
                      placeholder="e.g. 175"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="w-24 px-2.5 py-1 text-xs rounded-lg bg-slate-950 border border-slate-800 text-emerald-400 font-mono font-bold text-right"
                    />
                  </div>
                  <input
                    type="range"
                    min={120}
                    max={225}
                    value={Number(heightCm) || 170}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="w-full accent-emerald-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>120 cm</span>
                    <span>170 cm</span>
                    <span>225 cm</span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Feet</label>
                    <input
                      type="number"
                      min={3}
                      max={7}
                      value={heightFt}
                      onChange={(e) => setHeightFt(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Inches</label>
                    <input
                      type="number"
                      min={0}
                      max={11}
                      value={heightIn}
                      onChange={(e) => setHeightIn(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
              )}

              {/* Current Weight & Target Weight */}
              <div className="grid grid-cols-2 gap-3">
                {preferredUnits === 'metric' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Current Weight (kg)</label>
                      <input
                        type="number"
                        min={20}
                        max={300}
                        step={0.5}
                        placeholder="e.g. 68"
                        value={currentWeightKg}
                        onChange={(e) => setCurrentWeightKg(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Target Weight (kg)</label>
                      <input
                        type="number"
                        min={20}
                        max={300}
                        step={0.5}
                        placeholder="e.g. 65"
                        value={targetWeightKg}
                        onChange={(e) => setTargetWeightKg(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500 font-mono"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Current Weight (lbs)</label>
                      <input
                        type="number"
                        min={40}
                        max={600}
                        placeholder="e.g. 150"
                        value={currentWeightLb}
                        onChange={(e) => setCurrentWeightLb(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Target Weight (lbs)</label>
                      <input
                        type="number"
                        min={40}
                        max={600}
                        placeholder="e.g. 145"
                        value={targetWeightLb}
                        onChange={(e) => setTargetWeightLb(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500 font-mono"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* BMI Card Indicator */}
              <div className={`p-4 rounded-2xl border ${bmiInfo.bg} flex items-center justify-between transition-all`}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-900/60 flex items-center justify-center">
                    <Scale className={`w-5 h-5 ${bmiInfo.color}`} />
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Body Mass Index</div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-mono font-black text-white">{bmi}</span>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full bg-slate-900/60 ${bmiInfo.color}`}>
                        {bmiInfo.label}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-400 max-w-[120px] hidden sm:block">
                  Standard WHO clinical classification
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 5: Activity Level                                   */}
        {/* ========================================================= */}
        {step === 5 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">How active are you?</h2>
              <p className="text-xs text-slate-400 mt-1">
                Your activity multiplier calculates your Total Daily Energy Expenditure (TDEE).
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  id: 'sedentary',
                  title: 'Sedentary',
                  subtitle: 'Little or no exercise',
                  desc: 'Desk job, mostly sitting, minimal daily movement (1.2x)',
                  icon: '🪑',
                },
                {
                  id: 'light',
                  title: 'Lightly Active',
                  subtitle: 'Exercise 1–3 days/week',
                  desc: 'Casual walking, light home chores or light gym sessions (1.375x)',
                  icon: '🚶',
                },
                {
                  id: 'moderate',
                  title: 'Moderately Active',
                  subtitle: 'Exercise 3–5 days/week',
                  desc: 'Regular weight training, cardio, or sports 3-5 days (1.55x)',
                  icon: '🏃',
                },
                {
                  id: 'very_active',
                  title: 'Very Active',
                  subtitle: 'Exercise 6–7 days/week',
                  desc: 'Hard sports training or physical labor daily (1.725x)',
                  icon: '⚡',
                },
                {
                  id: 'extra_active',
                  title: 'Extremely Active',
                  subtitle: 'Very hard training / Physical job',
                  desc: 'Competitive athlete or heavy physical occupational labor (1.9x)',
                  icon: '🔥',
                },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivityLevel(item.id as any)}
                  className={`w-full p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                    activityLevel === item.id
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 shadow-md'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span className="text-2xl mt-0.5">{item.icon}</span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-white">{item.title}</span>
                      <span className="text-[11px] font-semibold text-emerald-400">{item.subtitle}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 6: Primary Goal                                     */}
        {/* ========================================================= */}
        {step === 6 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">What is your main goal?</h2>
              <p className="text-xs text-slate-400 mt-1">
                We calibrate your caloric balance and macronutrient distribution to match.
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  id: 'lose_weight',
                  title: 'Lose Weight',
                  desc: 'Burn body fat while preserving lean muscle mass via a controlled deficit.',
                  icon: '🔥',
                },
                {
                  id: 'maintain',
                  title: 'Maintain Weight',
                  desc: 'Stay at your current weight while optimizing micronutrient density and energy.',
                  icon: '⚖️',
                },
                {
                  id: 'gain_weight',
                  title: 'Gain Weight',
                  desc: 'Healthy overall weight gain supported by a gradual caloric surplus.',
                  icon: '📈',
                },
                {
                  id: 'build_muscle',
                  title: 'Build Muscle',
                  desc: 'Hypertrophy-focused lean bulk with high protein synthesis and slight surplus.',
                  icon: '💪',
                },
                {
                  id: 'improve_fitness',
                  title: 'Improve Nutrition',
                  desc: 'Develop healthier eating habits, higher dietary fiber, and cellular hydration.',
                  icon: '🥗',
                },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFitnessGoal(item.id as any)}
                  className={`w-full p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                    fitnessGoal === item.id
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 shadow-md'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span className="text-2xl mt-0.5">{item.icon}</span>
                  <div>
                    <div className="font-bold text-sm text-white">{item.title}</div>
                    <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 7: Desired Pace                                     */}
        {/* ========================================================= */}
        {step === 7 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">Desired Pace</h2>
              <p className="text-xs text-slate-400 mt-1">
                Choose a sustainable rate of progress for your body.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  id: 'slow',
                  title: 'Slow and Steady',
                  subtitle: fitnessGoal === 'lose_weight' ? '~0.25 kg / 0.5 lb per week' : '~0.25 kg / 0.5 lb gain per week',
                  desc:
                    fitnessGoal === 'lose_weight'
                      ? 'Mild ~250 kcal deficit. Easiest to sustain long-term with zero hunger pangs.'
                      : 'Mild ~250 kcal surplus. Minimizes unwanted fat accumulation.',
                  badge: 'Easiest',
                },
                {
                  id: 'moderate',
                  title: 'Moderate (Recommended)',
                  subtitle: fitnessGoal === 'lose_weight' ? '~0.5 kg / 1.0 lb per week' : '~0.4 kg / 0.9 lb gain per week',
                  desc:
                    fitnessGoal === 'lose_weight'
                      ? 'Standard ~500 kcal deficit. Optimal clinical balance of fat loss speed and energy.'
                      : 'Lean bulk ~400 kcal surplus. Great for progressive muscle growth.',
                  badge: 'Recommended',
                },
                {
                  id: 'faster',
                  title: 'Faster',
                  subtitle: fitnessGoal === 'lose_weight' ? '~0.75 kg / 1.5 lb per week' : '~0.6 kg / 1.3 lb gain per week',
                  desc:
                    fitnessGoal === 'lose_weight'
                      ? 'Aggressive ~700 kcal deficit. Enforces medical minimum safety floors.'
                      : 'Aggressive ~600 kcal mass surplus.',
                  badge: 'Intense',
                },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPace(item.id as any)}
                  className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                    pace === item.id
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 shadow-md'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">{item.title}</span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                            item.badge === 'Recommended'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <span className="text-xs font-mono text-emerald-400 font-bold">{item.subtitle}</span>
                    </div>
                    <p className="text-xs text-slate-400">{item.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Medical safety notice */}
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>Safety First:</strong> NutriVision AI strictly enforces minimum caloric floors (1,200 kcal/day for females, 1,400 kcal/day for males) to prevent metabolic slowdown and nutritional deficiencies.
              </span>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 8: Dietary Preferences                              */}
        {/* ========================================================= */}
        {step === 8 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">Dietary Preferences</h2>
              <p className="text-xs text-slate-400 mt-1">
                Select your nutritional lifestyle (multiple selections allowed).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'No preference', label: 'No Preference', icon: '🍽️' },
                { id: 'Vegetarian', label: 'Vegetarian', icon: '🥦' },
                { id: 'Vegan', label: 'Vegan', icon: '🌱' },
                { id: 'Eggetarian', label: 'Eggetarian', icon: '🥚' },
                { id: 'High Protein', label: 'High Protein', icon: '🥩' },
                { id: 'Low Carb', label: 'Low Carb / Keto', icon: '🥑' },
                { id: 'Mediterranean', label: 'Mediterranean', icon: '🫒' },
                { id: 'Paleo', label: 'Paleo', icon: '🍖' },
              ].map((item) => {
                const isSelected = dietaryPreferences.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleDietPref(item.id)}
                    className={`p-3 rounded-2xl border text-xs font-bold text-left flex items-center justify-between transition-all ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 shadow-md'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{item.icon}</span>
                      <span>{item.label}</span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                );
              })}
            </div>

            {/* Custom Dietary Tag Input */}
            <div className="pt-1">
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Other dietary preference (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Pescatarian, Intermittent Fasting..."
                value={customDiet}
                onChange={(e) => setCustomDiet(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 9: Dietary Restrictions                             */}
        {/* ========================================================= */}
        {step === 9 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-black text-white tracking-tight">Dietary Restrictions</h2>
                <button
                  type="button"
                  onClick={() => {
                    setDietaryRestrictions([]);
                    setStep(10);
                  }}
                  className="text-xs text-emerald-400 hover:underline font-semibold"
                >
                  Skip this step
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Do you have any allergens or foods you avoid? (Optional)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'Dairy', label: 'Dairy / Lactose', icon: '🥛' },
                { id: 'Gluten', label: 'Gluten', icon: '🌾' },
                { id: 'Nuts', label: 'Tree Nuts & Peanuts', icon: '🥜' },
                { id: 'Eggs', label: 'Eggs', icon: '🥚' },
                { id: 'Seafood', label: 'Seafood & Shellfish', icon: '🦐' },
                { id: 'Soy', label: 'Soy', icon: '🫘' },
                { id: 'Low Sodium', label: 'Low Sodium', icon: '🧂' },
                { id: 'Halal', label: 'Halal', icon: '☪️' },
                { id: 'Kosher', label: 'Kosher', icon: '✡️' },
              ].map((item) => {
                const isSelected = dietaryRestrictions.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleRestriction(item.id)}
                    className={`p-3 rounded-2xl border text-xs font-bold text-left flex items-center justify-between transition-all ${
                      isSelected
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500 shadow-md'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{item.icon}</span>
                      <span>{item.label}</span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-rose-400" />}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Other food to avoid (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Sesame, Mustard, Sulfites..."
                value={customRestriction}
                onChange={(e) => setCustomRestriction(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 10: Nutrition Focus                                 */}
        {/* ========================================================= */}
        {step === 10 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">Nutrition Focus</h2>
              <p className="text-xs text-slate-400 mt-1">
                What metrics take center stage in your daily tracking? (Select all that apply)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'Calories', title: 'Calories', desc: 'Daily energy balance', icon: '🔥', color: 'text-amber-400' },
                { id: 'Protein', title: 'Protein', desc: 'Muscle synthesis & satiety', icon: '💪', color: 'text-emerald-400' },
                { id: 'Carbs', title: 'Carbs', desc: 'Endurance & cellular energy', icon: '🌾', color: 'text-cyan-400' },
                { id: 'Fat', title: 'Fat', desc: 'Hormonal & cellular health', icon: '🥑', color: 'text-purple-400' },
                { id: 'Water', title: 'Water', desc: 'Hydration & cognition', icon: '💧', color: 'text-blue-400' },
                { id: 'Weight Tracking', title: 'Weight Tracking', desc: 'Progress trajectory', icon: '⚖️', color: 'text-teal-400' },
              ].map((item) => {
                const isSelected = nutritionFocus.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleNutritionFocus(item.id)}
                    className={`p-3.5 rounded-2xl border text-left flex items-start justify-between transition-all ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 shadow-md'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xl">{item.icon}</span>
                        <span className="font-bold text-sm text-white">{item.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-400">{item.desc}</p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-emerald-400 mt-1" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 11: Summary & Calculation Results                   */}
        {/* ========================================================= */}
        {step === 11 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider mb-1">
                <Sparkles className="w-4 h-4" />
                <span>Calculated Metabolic Model</span>
              </div>
              <h2 className="text-2xl font-black text-white tracking-tight">Your Personalized Plan</h2>
              <p className="text-xs text-slate-400 mt-1">
                Calculated based on Mifflin-St Jeor BMR, activity expenditure, and your target pace.
              </p>
            </div>

            {/* Daily Calorie Target Banner */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-teal-500/10 to-slate-900 border border-emerald-500/30 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                  Daily Calorie Target
                </span>
                <div className="text-3xl font-black text-white font-mono mt-0.5">
                  {calculatedCalories.toLocaleString()}{' '}
                  <span className="text-xs font-normal text-slate-400 font-sans">kcal / day</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold text-slate-300">
                  {fitnessGoal === 'lose_weight' && (
                    <span className="text-amber-400 font-mono font-bold">
                      {calculatedCalories - tdee} kcal deficit
                    </span>
                  )}
                  {fitnessGoal === 'gain_weight' && (
                    <span className="text-cyan-400 font-mono font-bold">
                      +{calculatedCalories - tdee} kcal surplus
                    </span>
                  )}
                  {fitnessGoal === 'maintain' && (
                    <span className="text-emerald-400 font-mono font-bold">Maintenance</span>
                  )}
                  {(fitnessGoal === 'build_muscle' || fitnessGoal === 'improve_fitness') && (
                    <span className="text-teal-400 font-mono font-bold">Optimized split</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">TDEE: {tdee.toLocaleString()} kcal</div>
              </div>
            </div>

            {/* Macro Breakdown Cards */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <span className="text-[11px] font-bold text-emerald-400 flex items-center justify-center gap-1">
                  <Zap className="w-3 h-3" /> Protein
                </span>
                <div className="text-xl font-mono font-black text-white mt-1">{calculatedProtein}g</div>
                <span className="text-[10px] text-slate-500">
                  {Math.round(((calculatedProtein * 4) / calculatedCalories) * 100)}% cals
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <span className="text-[11px] font-bold text-cyan-400 flex items-center justify-center gap-1">
                  <Flame className="w-3 h-3" /> Carbs
                </span>
                <div className="text-xl font-mono font-black text-white mt-1">{calculatedCarbs}g</div>
                <span className="text-[10px] text-slate-500">
                  {Math.round(((calculatedCarbs * 4) / calculatedCalories) * 100)}% cals
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <span className="text-[11px] font-bold text-purple-400 flex items-center justify-center gap-1">
                  <Heart className="w-3 h-3" /> Fats
                </span>
                <div className="text-xl font-mono font-black text-white mt-1">{calculatedFat}g</div>
                <span className="text-[10px] text-slate-500">
                  {Math.round(((calculatedFat * 9) / calculatedCalories) * 100)}% cals
                </span>
              </div>
            </div>

            {/* Additional Metrics: Hydration & BMR */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center">
                  <Droplets className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Daily Water</div>
                  <div className="text-sm font-mono font-bold text-white">
                    {calculatedWaterMl} ml <span className="text-[10px] text-slate-500">(~{Math.round(calculatedWaterMl / 250)} glasses)</span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Resting BMR</div>
                  <div className="text-sm font-mono font-bold text-white">
                    {Math.round(bmr)} kcal/day
                  </div>
                </div>
              </div>
            </div>

            {/* Scientific Explanation Box */}
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 text-[11px] text-slate-400 leading-relaxed">
              <p>
                <strong>Scientific Methodology:</strong> Calculated via the Mifflin-St Jeor formula (Clinical Standard Error ±4%). Daily expenditure adjusted using a {activityMults[activityLevel]}x physical activity coefficient and safe {pace} pacing.
              </p>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* Navigation Action Buttons (Back & Next / Finish)          */}
        {/* ========================================================= */}
        {step > 1 && (
          <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleBack}
              disabled={isSubmitting}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            {step < 11 ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={isSubmitting || (step === 2 && !user)}
                className={`py-2.5 px-6 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-[0.99] ${
                  step === 2 && !user
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
                }`}
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                disabled={isSubmitting}
                className="py-3 px-8 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 hover:from-emerald-400 hover:to-cyan-300 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-[0.99] transition-all"
              >
                {isSubmitting ? (
                  <span>Saving Plan...</span>
                ) : (
                  <>
                    <span>Complete Setup & Launch Dashboard</span>
                    <Sparkles className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
