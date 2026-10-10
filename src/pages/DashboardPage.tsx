import React, { useState, useEffect } from 'react';
import {
  Flame,
  Zap,
  LayoutDashboard,
  Calendar,
  Camera,
  Target,
  Plus,
  Minus,
  RefreshCw,
  TrendingUp,
  Droplet,
  Scale,
  Dumbbell,
  Search,
  Sparkles,
  ChevronRight,
  Utensils
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DashboardData, FoodItem } from '../types';
import { NutritionRing } from '../components/NutritionRing';
import { MacroBar } from '../components/MacroBar';
import { FoodSearchModal } from '../components/FoodSearchModal';
import { formatWeight } from '../utils/units';

interface DashboardPageProps {
  setActiveTab: (tab: string) => void;
  openAuth: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  setActiveTab,
  openAuth,
}) => {
  const { user, quickDemoLogin } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [waterUpdating, setWaterUpdating] = useState<boolean>(false);

  // Search modal state
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [selectedMealSlot, setSelectedMealSlot] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('lunch');

  const fetchDashboard = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      const stats = await api.dashboard.getStats();
      setData(stats);
    } catch (err: any) {
      console.error('Error fetching dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [user]);

  const handleAdjustWater = async (amount: number) => {
    if (waterUpdating) return;
    setWaterUpdating(true);
    try {
      if (amount > 0) {
        await api.tracking.addWater(amount);
      } else {
        await api.tracking.removeWater(Math.abs(amount));
      }
      await fetchDashboard();
    } catch (err) {
      console.error('Water update failed:', err);
    } finally {
      setWaterUpdating(false);
    }
  };

  const handleAddFoodFromSearch = async (item: FoodItem, mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack') => {
    try {
      await api.meals.saveMeal({
        mealTitle: item.name,
        mealType,
        date: new Date().toISOString(),
        image: '',
        detectedFoods: [item],
        totalCalories: item.calories,
        totalProtein: item.protein,
        totalCarbs: item.carbs,
        totalFat: item.fat,
        totalFiber: item.fiber || 0,
        totalMicronutrients: item.micronutrients || {},
        averageConfidence: 99,
        healthInsights: [],
        dietaryFlags: [],
      });
      await fetchDashboard();
    } catch (err) {
      console.error('Failed to add food to meal:', err);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
          <LayoutDashboard className="w-8 h-8" />
        </div>
        <h2 className="text-3xl font-extrabold text-white">
          Sign In to Access Your Dashboard
        </h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Sign in or use our one-click demo account to explore real-time nutrition targets, hydration tracking, and calorie analytics.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            onClick={quickDemoLogin}
            className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>One-Click Demo Account</span>
          </button>
          <button
            onClick={openAuth}
            className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700 transition-colors"
          >
            Sign In with Email
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-24 text-center space-y-4">
        <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-semibold text-slate-400">Loading daily nutrition metrics...</p>
      </div>
    );
  }

  const todayTotals = data?.todayTotals || { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, micronutrients: {} };
  const goals = data?.goals || user.goals || { dailyCalories: 2000, dailyProtein: 120, dailyCarbs: 250, dailyFat: 65, dailyFiber: 28, dailyWaterMl: 2500 };
  const mealBreakdown = data?.mealBreakdown || {
    breakfast: { calories: 0, protein: 0, count: 0, meals: [] },
    lunch: { calories: 0, protein: 0, count: 0, meals: [] },
    dinner: { calories: 0, protein: 0, count: 0, meals: [] },
    snack: { calories: 0, protein: 0, count: 0, meals: [] },
  };

  const caloriesRemaining = data?.caloriesRemaining !== undefined ? data.caloriesRemaining : Math.max(0, goals.dailyCalories - todayTotals.calories);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn pb-24 md:pb-8">
      {/* Top Banner & Date */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <Calendar className="w-3.5 h-3.5" />
            <span>
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
            Welcome back, {user.name} 👋
          </h1>
          <p className="text-xs text-slate-400">
            Primary Goal: <span className="text-emerald-400 font-semibold capitalize">{(user.profile?.fitnessGoal || 'maintain').replace('_', ' ')}</span>
          </p>
        </div>

        {/* Primary Action Button: SCAN FOOD */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab('analyze')}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm flex items-center gap-2 shadow-xl shadow-emerald-500/30 transition-all hover:scale-105 active:scale-95"
          >
            <Camera className="w-5 h-5 text-slate-950" />
            <span>Scan Food (AI)</span>
          </button>
        </div>
      </div>

      {/* Main Nutrition Gauges & Macro Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Caloric Intake Ring Card */}
        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col items-center justify-between text-center relative overflow-hidden">
          <div className="w-full flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-bold uppercase tracking-wider text-slate-300">Daily Calorie Target</span>
            <span className="text-emerald-400 font-bold">{goals.dailyCalories} kcal</span>
          </div>

          {/* SVG Ring */}
          <div className="my-2">
            <NutritionRing
              value={todayTotals.calories}
              max={goals.dailyCalories}
              size={170}
              strokeWidth={14}
              color="#10b981"
              label="Consumed"
              unit="kcal"
              subtext={`${caloriesRemaining} kcal remaining`}
            />
          </div>

          <div className="w-full pt-4 border-t border-slate-800 grid grid-cols-2 text-xs text-slate-300">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Consumed</span>
              <strong className="text-white text-sm">{todayTotals.calories}</strong> kcal
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-emerald-400 block">Remaining</span>
              <strong className="text-emerald-400 text-sm">{caloriesRemaining}</strong> kcal
            </div>
          </div>
        </div>

        {/* Macronutrient Tracking Card */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">Daily Macronutrients & Fiber</h3>
              <p className="text-xs text-slate-400">
                Track protein, carbohydrates, fats, and fiber against calculated goals.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-400 px-3 py-1 rounded-xl bg-slate-950 border border-slate-800">
              {data?.todayMealCount || 0} Meals Logged
            </span>
          </div>

          <div className="space-y-3.5 pt-1">
            <MacroBar
              label="Protein"
              icon="💪"
              current={todayTotals.protein}
              target={goals.dailyProtein}
              unit="g"
              colorClass="bg-gradient-to-r from-indigo-500 to-violet-400"
            />

            <MacroBar
              label="Carbohydrates"
              icon="🍚"
              current={todayTotals.carbs}
              target={goals.dailyCarbs}
              unit="g"
              colorClass="bg-gradient-to-r from-amber-500 to-orange-400"
            />

            <MacroBar
              label="Dietary Fats"
              icon="🥑"
              current={todayTotals.fat}
              target={goals.dailyFat}
              unit="g"
              colorClass="bg-gradient-to-r from-teal-500 to-emerald-400"
            />

            <MacroBar
              label="Dietary Fiber"
              icon="🥦"
              current={todayTotals.fiber || 0}
              target={goals.dailyFiber || 28}
              unit="g"
              colorClass="bg-gradient-to-r from-emerald-500 to-teal-400"
            />
          </div>

          {/* Macro Split distribution */}
          <div className="pt-3 border-t border-slate-800 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Protein Ratio</p>
              <p className="text-sm font-black text-indigo-400">{data?.macroDistribution?.proteinPercent || 30}%</p>
            </div>
            <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Carbs Ratio</p>
              <p className="text-sm font-black text-amber-400">{data?.macroDistribution?.carbsPercent || 45}%</p>
            </div>
            <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Fat Ratio</p>
              <p className="text-sm font-black text-teal-400">{data?.macroDistribution?.fatPercent || 25}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* Water, Weight, and Exercise Widgets Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* WATER TRACKING WIDGET */}
        <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                <Droplet className="w-4 h-4 fill-cyan-400 text-cyan-400" />
              </div>
              <span className="font-bold text-sm text-white">Water Tracker</span>
            </div>
            <span className="text-xs font-bold text-cyan-400">
              {data?.water?.consumedMl || 0} / {data?.water?.targetMl || 2500} ml
            </span>
          </div>

          {/* Water progress bar */}
          <div className="h-2 w-full bg-slate-950 rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.round(((data?.water?.consumedMl || 0) / (data?.water?.targetMl || 2500)) * 100))}%` }}
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-400">
              {data?.water?.remainingMl || 0}ml remaining
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleAdjustWater(-250)}
                disabled={waterUpdating}
                className="w-7 h-7 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white"
                title="Remove 250ml"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleAdjustWater(250)}
                disabled={waterUpdating}
                className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1 shadow-sm"
              >
                <Plus className="w-3 h-3" />
                <span>250ml</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdjustWater(500)}
                disabled={waterUpdating}
                className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-bold text-xs"
              >
                +500ml
              </button>
            </div>
          </div>
        </div>

        {/* WEIGHT WIDGET */}
        <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-400 flex items-center justify-center">
                <Scale className="w-4 h-4 text-teal-400" />
              </div>
              <span className="font-bold text-sm text-white">Current Weight</span>
            </div>
            <button
              onClick={() => setActiveTab('progress')}
              className="text-[11px] text-teal-400 font-semibold hover:underline"
            >
              Log Check-In
            </button>
          </div>

          {(() => {
            const weightUnit = (user?.settings?.units?.weight || 'kg') as 'kg' | 'lb';
            const curKg = data?.weight?.currentKg || user?.profile?.currentWeightKg || user?.profile?.weightKg || null;
            const tarKg = data?.weight?.targetKg || user?.profile?.targetWeightKg || null;
            const bmiVal = data?.weight?.bmi ?? (curKg && user?.profile?.heightCm ? Math.round((curKg / Math.pow(user.profile.heightCm / 100, 2)) * 10) / 10 : null);
            return (
              <>
                <div className="flex items-baseline justify-between pt-1">
                  <div>
                    <span className="text-2xl font-black text-white">
                      {curKg ? formatWeight(curKg, weightUnit) : 'Not set'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">BMI</span>
                    <span className="text-xs font-bold text-emerald-400">
                      {bmiVal
                        ? `${bmiVal} (${bmiVal < 18.5 ? 'Underweight' : bmiVal < 25 ? 'Normal' : bmiVal < 30 ? 'Overweight' : 'Obese'})`
                        : '—'}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                  <span>Target: {tarKg ? formatWeight(tarKg, weightUnit) : 'Not set'}</span>
                  <span>
                    Diff: {curKg && tarKg ? `${Math.round(Math.abs(curKg - tarKg) * 10) / 10} kg` : '—'}
                  </span>
                </div>
              </>
            );
          })()}
        </div>

        {/* EXERCISE / ACTIVITY WIDGET */}
        <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                <Dumbbell className="w-4 h-4 text-indigo-400" />
              </div>
              <span className="font-bold text-sm text-white">Exercise & Burn</span>
            </div>
            <button
              onClick={() => setActiveTab('progress')}
              className="text-[11px] text-indigo-400 font-semibold hover:underline"
            >
              + Log Workout
            </button>
          </div>

          <div className="flex items-baseline justify-between pt-1">
            <div>
              <span className="text-2xl font-black text-white">{data?.exercise?.caloriesBurned || 0}</span>
              <span className="text-xs text-slate-400 ml-1">kcal burned</span>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold text-indigo-400">{data?.exercise?.durationMinutes || 0} mins</span>
            </div>
          </div>

          <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800">
            <span>Burned calories added to daily energy allowance</span>
          </div>
        </div>
      </div>

      {/* Today's Meals Breakdown */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">Today's Meals</h3>
            <p className="text-xs text-slate-400">Click "+ Add Food" to search the database or use AI camera scan.</p>
          </div>

          <button
            onClick={() => setActiveTab('history')}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
          >
            <span>View History</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(
            [
              { id: 'breakfast', label: 'Breakfast', icon: '☀️' },
              { id: 'lunch', label: 'Lunch', icon: '🥗' },
              { id: 'dinner', label: 'Dinner', icon: '🌙' },
              { id: 'snack', label: 'Snacks', icon: '🍎' },
            ] as const
          ).map((slot) => {
            const slotData = mealBreakdown[slot.id];
            return (
              <div
                key={slot.id}
                className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-white flex items-center gap-1.5">
                      <span>{slot.icon}</span>
                      <span>{slot.label}</span>
                    </span>
                    <span className="text-xs font-black text-emerald-400">
                      {slotData.calories} kcal
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 block">
                    {slotData.protein}g protein • {slotData.count} meal{slotData.count === 1 ? '' : 's'}
                  </span>

                  {/* List of items */}
                  {slotData.meals?.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {slotData.meals.map((m: any, idx: number) => (
                        <p key={idx} className="text-[11px] text-slate-300 truncate">
                          • {m.title}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMealSlot(slot.id);
                      setSearchModalOpen(true);
                    }}
                    className="flex-1 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-300 flex items-center justify-center gap-1 border border-slate-800"
                  >
                    <Search className="w-3 h-3 text-emerald-400" />
                    <span>+ Add Food</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('analyze')}
                    className="p-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                    title="Scan photo for this meal"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Micronutrients Strip */}
      {todayTotals.micronutrients && (
        <div className="p-4 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-2">
          <span className="text-xs font-bold text-white block">Key Micronutrients Logged Today</span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Vitamin A</span>
              <strong className="text-white">{todayTotals.micronutrients.vitaminA_mcg || 0} mcg</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Vitamin C</span>
              <strong className="text-white">{todayTotals.micronutrients.vitaminC_mg || 0} mg</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Calcium</span>
              <strong className="text-white">{todayTotals.micronutrients.calcium_mg || 0} mg</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Iron</span>
              <strong className="text-white">{todayTotals.micronutrients.iron_mg || 0} mg</strong>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Potassium</span>
              <strong className="text-white">{todayTotals.micronutrients.potassium_mg || 0} mg</strong>
            </div>
          </div>
        </div>
      )}

      {/* Food Search & Barcode Modal */}
      <FoodSearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        onAddFood={handleAddFoodFromSearch}
        defaultMealType={selectedMealSlot}
      />
    </div>
  );
};
