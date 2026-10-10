import React, { useState, useEffect } from 'react';
import {
  History,
  Calendar as CalendarIcon,
  Search,
  Trash2,
  ChevronRight,
  Flame,
  Zap,
  Camera,
  X,
  Layers,
  ChevronLeft,
  Filter
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Meal } from '../types';

interface HistoryPageProps {
  setActiveTab: (tab: string) => void;
  openAuth: () => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  setActiveTab,
  openAuth,
}) => {
  const { user, quickDemoLogin } = useAuth();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [filterMode, setFilterMode] = useState<'date' | 'all' | 'this_week' | 'this_month'>('date');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);

  const fetchMeals = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      if (filterMode === 'date') {
        const res = await api.meals.getMeals(undefined, selectedDate);
        setMeals(res.meals || []);
      } else {
        const res = await api.meals.getMeals(filterMode === 'all' ? undefined : (filterMode as any));
        setMeals(res.meals || []);
      }
    } catch (err) {
      console.error('Failed to load meal history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMeals();
  }, [user, selectedDate, filterMode]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this meal record?')) return;
    try {
      await api.meals.deleteMeal(id);
      setMeals(meals.filter((m) => m.id !== id));
      if (selectedMeal?.id === id) setSelectedMeal(null);
    } catch (err) {
      console.error('Failed to delete meal:', err);
    }
  };

  const handlePrevDay = () => {
    const cur = new Date(selectedDate);
    cur.setDate(cur.getDate() - 1);
    setSelectedDate(cur.toISOString().split('T')[0]);
    setFilterMode('date');
  };

  const handleNextDay = () => {
    const cur = new Date(selectedDate);
    cur.setDate(cur.getDate() + 1);
    setSelectedDate(cur.toISOString().split('T')[0]);
    setFilterMode('date');
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-teal-500/10 border border-teal-500/30 text-teal-400 flex items-center justify-center mx-auto">
          <History className="w-8 h-8" />
        </div>
        <h2 className="text-3xl font-extrabold text-white">Sign In to View Meal History</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Review your previous food logs, macro distributions, and calendar entries.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            onClick={quickDemoLogin}
            className="px-6 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25"
          >
            Load Demo Meal History
          </button>
        </div>
      </div>
    );
  }

  const filteredMeals = meals.filter((meal) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      meal.mealTitle.toLowerCase().includes(q) ||
      meal.detectedFoods?.some((f) => f.name.toLowerCase().includes(q)) ||
      meal.mealType?.toLowerCase().includes(q)
    );
  });

  // Calculate day totals
  const dayCalories = filteredMeals.reduce((sum, m) => sum + m.totalCalories, 0);
  const dayProtein = Math.round(filteredMeals.reduce((sum, m) => sum + m.totalProtein, 0) * 10) / 10;
  const dayCarbs = Math.round(filteredMeals.reduce((sum, m) => sum + m.totalCarbs, 0) * 10) / 10;
  const dayFat = Math.round(filteredMeals.reduce((sum, m) => sum + m.totalFat, 0) * 10) / 10;
  const dayFiber = Math.round(filteredMeals.reduce((sum, m) => sum + (m.totalFiber || 0), 0) * 10) / 10;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn pb-24 md:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
            <History className="w-3.5 h-3.5" />
            <span>Calendar & Food Diary</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">Meal History</h1>
          <p className="text-xs text-slate-400">Select any date to inspect historical nutrition records and fiber intake.</p>
        </div>

        <button
          onClick={() => setActiveTab('analyze')}
          className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg self-start sm:self-center"
        >
          <Camera className="w-4 h-4 text-slate-950" />
          <span>Log Meal</span>
        </button>
      </div>

      {/* Date Picker Bar & Filter Row */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Calendar Nav */}
        <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-start">
          <button
            onClick={handlePrevDay}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white"
            title="Previous Day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-2xl px-3 py-1.5">
            <CalendarIcon className="w-4 h-4 text-emerald-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setFilterMode('date');
              }}
              className="bg-transparent text-xs font-bold text-white focus:outline-none"
            />
          </div>

          <button
            onClick={handleNextDay}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white"
            title="Next Day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* View Range Pills */}
        <div className="flex gap-1.5 overflow-x-auto w-full md:w-auto">
          <button
            onClick={() => setFilterMode('date')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterMode === 'date' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-400 border border-slate-800'
            }`}
          >
            Selected Date
          </button>
          <button
            onClick={() => setFilterMode('this_week')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterMode === 'this_week' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-400 border border-slate-800'
            }`}
          >
            This Week
          </button>
          <button
            onClick={() => setFilterMode('this_month')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterMode === 'this_month' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-400 border border-slate-800'
            }`}
          >
            This Month
          </button>
          <button
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterMode === 'all' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-400 border border-slate-800'
            }`}
          >
            All Time
          </button>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search meal or food..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Daily Summary Ribbon if filtering by date */}
      {filterMode === 'date' && filteredMeals.length > 0 && (
        <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block">Total Day Intake</span>
            <span className="text-lg font-black text-white">{dayCalories} <span className="text-xs font-normal text-slate-400">kcal</span></span>
          </div>

          <div className="flex flex-wrap gap-4 text-slate-300 font-medium">
            <span>Protein: <strong className="text-indigo-400">{dayProtein}g</strong></span>
            <span>Carbs: <strong className="text-amber-400">{dayCarbs}g</strong></span>
            <span>Fat: <strong className="text-teal-400">{dayFat}g</strong></span>
            <span>Fiber: <strong className="text-emerald-400">{dayFiber}g</strong></span>
          </div>
        </div>
      )}

      {/* Meals Grid */}
      {loading ? (
        <div className="py-20 text-center text-xs text-slate-400">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <span>Loading historical meals...</span>
        </div>
      ) : filteredMeals.length === 0 ? (
        <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <History className="w-6 h-6 text-emerald-400" />
          </div>
          <h3 className="text-base font-bold text-white">No Meals Logged for this Date</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Scan a food photo or search our catalog to log your breakfast, lunch, or dinner.
          </p>
          <button
            onClick={() => setActiveTab('analyze')}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs inline-flex items-center gap-2"
          >
            <Camera className="w-4 h-4" />
            <span>Scan Meal</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMeals.map((meal) => (
            <div
              key={meal.id}
              onClick={() => setSelectedMeal(meal)}
              className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-3xl overflow-hidden shadow-lg transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col justify-between"
            >
              {meal.image ? (
                <div className="relative aspect-[16/10] bg-slate-950 overflow-hidden">
                  <img src={meal.image} alt={meal.mealTitle} className="w-full h-full object-cover" />
                  <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md px-2 py-0.5 rounded-lg border border-slate-800 text-[10px] font-bold text-white uppercase">
                    {meal.mealType}
                  </div>
                  <div className="absolute bottom-3 right-3 bg-slate-950/90 px-2.5 py-1 rounded-xl border border-emerald-500/40 text-emerald-400 font-black text-xs">
                    {meal.totalCalories} kcal
                  </div>
                </div>
              ) : (
                <div className="p-4 pb-0 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-emerald-400">
                    {meal.mealType}
                  </span>
                  <span className="text-xs font-black text-emerald-400">{meal.totalCalories} kcal</span>
                </div>
              )}

              <div className="p-4 space-y-2.5">
                <div>
                  <h3 className="text-sm font-bold text-white truncate">{meal.mealTitle}</h3>
                  <span className="text-[11px] text-slate-400">
                    {new Date(meal.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {meal.detectedFoods?.length || 0} items
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-300">
                  <div className="flex gap-2">
                    <span>P: <strong className="text-indigo-400">{meal.totalProtein}g</strong></span>
                    <span>C: <strong className="text-amber-400">{meal.totalCarbs}g</strong></span>
                    <span>F: <strong className="text-teal-400">{meal.totalFat}g</strong></span>
                    {meal.totalFiber !== undefined && (
                      <span>Fib: <strong className="text-emerald-400">{meal.totalFiber}g</strong></span>
                    )}
                  </div>
                  <button
                    onClick={(e) => handleDelete(meal.id, e)}
                    className="text-slate-500 hover:text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Meal Detail Modal */}
      {selectedMeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <button onClick={() => setSelectedMeal(null)} className="absolute top-5 right-5 text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3">
              {selectedMeal.image && (
                <img src={selectedMeal.image} alt={selectedMeal.mealTitle} className="w-16 h-16 rounded-xl object-cover" />
              )}
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                  {selectedMeal.mealType}
                </span>
                <h3 className="text-lg font-black text-white mt-1">{selectedMeal.mealTitle}</h3>
                <span className="text-xs text-slate-400">{new Date(selectedMeal.date).toLocaleString()}</span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Calories</span>
                <strong className="text-white text-sm">{selectedMeal.totalCalories} kcal</strong>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-indigo-400 block">Protein</span>
                <strong className="text-indigo-400 text-sm">{selectedMeal.totalProtein}g</strong>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-amber-400 block">Carbs</span>
                <strong className="text-amber-400 text-sm">{selectedMeal.totalCarbs}g</strong>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-teal-400 block">Fat</span>
                <strong className="text-teal-400 text-sm">{selectedMeal.totalFat}g</strong>
              </div>
            </div>

            {/* Food items */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-white">Foods Breakdown:</h4>
              {selectedMeal.detectedFoods?.map((f, idx) => (
                <div key={idx} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-white">{f.name}</span>
                    <span className="text-slate-400 ml-2">({f.portion})</span>
                  </div>
                  <span className="font-bold text-emerald-400">{f.calories} kcal</span>
                </div>
              ))}
            </div>

            <button
              onClick={() => setSelectedMeal(null)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
