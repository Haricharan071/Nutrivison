import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Scale,
  Flame,
  Zap,
  Droplet,
  Activity,
  Calendar,
  Sparkles,
  Plus,
  Trash2,
  Award,
  CheckCircle,
  Clock,
  Dumbbell
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AIInsight, WeightEntry } from '../types';
import { formatWeight } from '../utils/units';

export const ProgressPage: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [progressData, setProgressData] = useState<any>(null);
  const [insights, setInsights] = useState<AIInsight[]>([]);
  
  // Weight Modal
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [newWeight, setNewWeight] = useState<string>('');
  const [weightNotes, setWeightNotes] = useState('');
  const [weightLoading, setWeightLoading] = useState(false);

  // Exercise Modal
  const [exerciseModalOpen, setExerciseModalOpen] = useState(false);
  const [exerciseType, setExerciseType] = useState('running');
  const [exerciseMins, setExerciseMins] = useState(30);
  const [exerciseNotes, setExerciseNotes] = useState('');
  const [exerciseLoading, setExerciseLoading] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [progRes, insRes] = await Promise.all([
        api.tracking.getProgress(),
        api.tracking.getInsights(),
      ]);
      setProgressData(progRes);
      setInsights(insRes.insights || []);
    } catch (err) {
      console.error('Failed to load progress data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAddWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWeight || Number(newWeight) <= 0) return;
    setWeightLoading(true);
    try {
      await api.tracking.addWeight(Number(newWeight), undefined, weightNotes);
      setNewWeight('');
      setWeightNotes('');
      setWeightModalOpen(false);
      fetchData();
    } catch (err) {
      console.error('Error logging weight:', err);
    } finally {
      setWeightLoading(false);
    }
  };

  const handleAddExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    setExerciseLoading(true);
    try {
      await api.tracking.addExercise({
        type: exerciseType,
        durationMinutes: exerciseMins,
        notes: exerciseNotes,
      });
      setExerciseModalOpen(false);
      fetchData();
    } catch (err) {
      console.error('Error logging exercise:', err);
    } finally {
      setExerciseLoading(false);
    }
  };

  const handleDeleteWeight = async (id: string) => {
    if (!confirm('Delete this weight entry?')) return;
    try {
      await api.tracking.deleteWeight(id);
      fetchData();
    } catch (err) {
      console.error('Error deleting weight:', err);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-20 text-center text-xs text-slate-400">
        <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <span>Loading progress analytics & historical charts...</span>
      </div>
    );
  }

  const past14Days = progressData?.past14Days || [];
  const weightHistory = progressData?.weightHistory || [];
  const weightUnit = (user?.settings?.units?.weight || 'kg') as 'kg' | 'lb';
  const latestWeight = weightHistory.length
    ? weightHistory[weightHistory.length - 1].weightKg
    : (user?.profile?.currentWeightKg || user?.profile?.weightKg || null);
  const targetWeight = user?.profile?.targetWeightKg || null;
  const heightM = user?.profile?.heightCm ? user.profile.heightCm / 100 : null;
  const bmi = latestWeight && heightM ? Math.round((latestWeight / (heightM * heightM)) * 10) / 10 : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Consistency & Body Composition</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
            Progress & Analytics
          </h1>
          <p className="text-xs text-slate-400">
            Track weight trends, caloric consistency, and macro averages over time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setWeightModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
          >
            <Scale className="w-4 h-4 text-emerald-400" />
            <span>Log Weight</span>
          </button>
          <button
            onClick={() => setExerciseModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
          >
            <Dumbbell className="w-4 h-4 text-slate-950" />
            <span>Log Exercise</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">Avg Daily Intake</span>
          <p className="text-2xl font-black text-white mt-1">{progressData?.avgCalories || 0}</p>
          <span className="text-[11px] text-slate-400">kcal / active day</span>
        </div>

        <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-indigo-400 block">Avg Protein</span>
          <p className="text-2xl font-black text-indigo-400 mt-1">{progressData?.avgProtein || 0}g</p>
          <span className="text-[11px] text-slate-400">daily average</span>
        </div>

        <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-teal-400 block">Current Weight</span>
          <p className="text-2xl font-black text-white mt-1">
            {latestWeight ? formatWeight(latestWeight, weightUnit) : 'Not set'}
          </p>
          <span className="text-[11px] text-slate-400">
            Target: {targetWeight ? formatWeight(targetWeight, weightUnit) : 'Not set'}
          </span>
        </div>

        <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-emerald-400 block">Goal Adherence</span>
          <p className="text-2xl font-black text-emerald-400 mt-1">{progressData?.goalAchievement || 85}%</p>
          <span className="text-[11px] text-slate-400">
            BMI: {bmi ? `${bmi} (${bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese'})` : '—'}
          </span>
        </div>
      </div>

      {/* AI Insights Section */}
      {insights.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>AI Nutrition Insights</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {insights.map((ins) => (
              <div
                key={ins.id}
                className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-colors space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-white">{ins.title}</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    {ins.category}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{ins.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 14-Day Calorie & Macro Chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">14-Day Caloric History</h3>
            <p className="text-xs text-slate-400">Bar height indicates calories logged. Green line is your daily target.</p>
          </div>
          <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-xl border border-emerald-500/30">
            Target: {user?.goals.dailyCalories || 2000} kcal
          </span>
        </div>

        <div className="pt-4">
          <div className="grid grid-cols-14 gap-1.5 sm:gap-2 items-end h-48 border-b border-slate-800 pb-2">
            {past14Days.map((day: any) => {
              const maxCal = Math.max((user?.goals.dailyCalories || 2000) * 1.2, 2500);
              const heightPct = Math.min(100, Math.round((day.calories / maxCal) * 100));

              return (
                <div key={day.date} className="flex flex-col items-center gap-1.5 h-full justify-end group">
                  <span className="text-[9px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity font-mono">
                    {day.calories}
                  </span>
                  <div className="w-full max-w-[28px] bg-slate-950 rounded-t-lg overflow-hidden h-full flex items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-500 ${
                        day.calories >= (user?.goals.dailyCalories || 2000) * 0.9
                          ? 'bg-emerald-500'
                          : day.calories > 0
                          ? 'bg-teal-500'
                          : 'bg-slate-800/40'
                      }`}
                      style={{ height: `${Math.max(3, heightPct)}%` }}
                    />
                  </div>
                  <span className="text-[9px] text-slate-400 truncate max-w-[28px]">
                    {day.label.split(',')[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Weight History Log Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-400" />
              <span>Weight History Log</span>
            </h3>
            <p className="text-xs text-slate-400">Regular weigh-ins tracked chronologically.</p>
          </div>
          <button
            onClick={() => setWeightModalOpen(true)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Weight</span>
          </button>
        </div>

        <div className="space-y-2">
          {weightHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No weight entries recorded yet.</p>
          ) : (
            weightHistory.slice().reverse().map((entry: WeightEntry) => (
              <div
                key={entry.id}
                className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-white text-sm">{entry.weightKg} kg</span>
                  <span className="text-slate-400 ml-3">
                    {new Date(entry.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                  {entry.notes && <p className="text-[11px] text-slate-500 mt-0.5">{entry.notes}</p>}
                </div>
                <button
                  onClick={() => handleDeleteWeight(entry.id)}
                  className="text-slate-500 hover:text-rose-400 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Weight Modal */}
      {weightModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white">Log Weight Check-In</h3>
            <form onSubmit={handleAddWeight} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  placeholder="e.g. 73.5"
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Notes (optional)</label>
                <input
                  type="text"
                  placeholder="Morning weigh-in, post workout..."
                  value={weightNotes}
                  onChange={(e) => setWeightNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWeightModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 text-xs font-semibold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={weightLoading}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-xs font-bold text-slate-950"
                >
                  {weightLoading ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Exercise Modal */}
      {exerciseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white">Log Exercise Session</h3>
            <form onSubmit={handleAddExercise} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Activity Type</label>
                <select
                  value={exerciseType}
                  onChange={(e) => setExerciseType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white capitalize"
                >
                  <option value="running">Running</option>
                  <option value="walking">Walking</option>
                  <option value="gym">Gym / Strength Training</option>
                  <option value="cycling">Cycling</option>
                  <option value="swimming">Swimming</option>
                  <option value="yoga">Yoga</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Duration (minutes)</label>
                <input
                  type="number"
                  min="5"
                  max="300"
                  value={exerciseMins}
                  onChange={(e) => setExerciseMins(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Chest & triceps, outdoor jog..."
                  value={exerciseNotes}
                  onChange={(e) => setExerciseNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExerciseModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 text-xs font-semibold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={exerciseLoading}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-xs font-bold text-slate-950"
                >
                  {exerciseLoading ? 'Saving...' : 'Log Exercise'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
