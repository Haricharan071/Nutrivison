import React, { useState, useEffect } from 'react';
import {
  Search,
  Barcode,
  X,
  Plus,
  Clock,
  Sparkles,
  Flame,
  Check,
  AlertCircle,
  Camera,
  Layers,
  ArrowRight
} from 'lucide-react';
import { api } from '../services/api';
import { DatabaseFood, FoodItem } from '../types';

interface FoodSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddFood: (foodItem: FoodItem, mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack') => void;
  defaultMealType?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
}

export const FoodSearchModal: React.FC<FoodSearchModalProps> = ({
  isOpen,
  onClose,
  onAddFood,
  defaultMealType = 'lunch',
}) => {
  const [activeTab, setActiveTab] = useState<'search' | 'barcode' | 'recent'>('search');
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchResults, setSearchResults] = useState<DatabaseFood[]>([]);
  const [recentFoods, setRecentFoods] = useState<FoodItem[]>([]);
  const [frequentFoods, setFrequentFoods] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeResult, setBarcodeResult] = useState<DatabaseFood | null>(null);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);

  // Selected item customizer
  const [selectedFood, setSelectedFood] = useState<DatabaseFood | FoodItem | null>(null);
  const [portionMultiplier, setPortionMultiplier] = useState(1);
  const [targetMealType, setTargetMealType] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>(defaultMealType);

  const categories = ['All', 'Dairy', 'Grains', 'Poultry', 'Seafood', 'Vegetables', 'Fruits', 'Supplements'];

  useEffect(() => {
    if (isOpen) {
      loadRecents();
      handleSearch('', 'All');
    }
  }, [isOpen]);

  const loadRecents = async () => {
    try {
      const res = await api.meals.getRecentFoods();
      setRecentFoods(res.recent || []);
      setFrequentFoods(res.frequent || []);
    } catch {
      // ignore
    }
  };

  const handleSearch = async (q: string, cat: string) => {
    setLoading(true);
    try {
      const res = await api.meals.searchFood(q, cat);
      setSearchResults(res.results || []);
    } catch (err) {
      console.error('Food search error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBarcodeLookup = async (code: string) => {
    if (!code.trim()) return;
    setLoading(true);
    setBarcodeError(null);
    setBarcodeResult(null);

    try {
      const res = await api.meals.lookupBarcode(code.trim());
      if (res.found && res.food) {
        setBarcodeResult(res.food);
        setSelectedFood(res.food);
      } else {
        setBarcodeError(res.message || 'Barcode not found. Try searching by name.');
      }
    } catch {
      setBarcodeError('Failed to lookup barcode. Please enter the food manually.');
    } finally {
      setLoading(false);
    }
  };

  const confirmAddFood = () => {
    if (!selectedFood) return;

    const mult = Number(portionMultiplier) || 1;
    const finalItem: FoodItem = {
      id: `food_added_${Date.now()}`,
      name: selectedFood.name,
      portion: `${Math.round((selectedFood.portionGrams || 100) * mult)}g`,
      portionGrams: Math.round((selectedFood.portionGrams || 100) * mult),
      calories: Math.round(selectedFood.calories * mult),
      protein: Math.round(selectedFood.protein * mult * 10) / 10,
      carbs: Math.round(selectedFood.carbs * mult * 10) / 10,
      fat: Math.round(selectedFood.fat * mult * 10) / 10,
      fiber: Math.round((selectedFood.fiber || 0) * mult * 10) / 10,
      micronutrients: selectedFood.micronutrients || {},
      confidence: 99,
      foodCategory: ('foodCategory' in selectedFood && selectedFood.foodCategory) || ('category' in selectedFood && selectedFood.category) || 'General',
      brand: selectedFood.brand,
    };

    onAddFood(finalItem, targetMealType);
    setSelectedFood(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-6 text-slate-100 max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <Search className="w-5 h-5 text-emerald-400" />
              <span>Food Database & Barcode</span>
            </h2>
            <p className="text-xs text-slate-400">Search verified foods, scan barcodes, or re-log recent favorites.</p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switchers */}
        <div className="flex bg-slate-950 p-1 rounded-2xl my-4 border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
              activeTab === 'search' ? 'bg-slate-800 text-emerald-400 shadow-sm' : 'text-slate-400'
            }`}
          >
            Search Catalog
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('barcode')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'barcode' ? 'bg-slate-800 text-teal-400 shadow-sm' : 'text-slate-400'
            }`}
          >
            <Barcode className="w-3.5 h-3.5" />
            <span>Barcode Scanner</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recent')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'recent' ? 'bg-slate-800 text-indigo-400 shadow-sm' : 'text-slate-400'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Recent Foods</span>
          </button>
        </div>

        {/* TAB 1: Search */}
        {activeTab === 'search' && (
          <div className="flex-1 flex flex-col overflow-hidden space-y-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                placeholder="Search by food name or brand (e.g. Oatmeal, Chobani, Salmon)..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  handleSearch(e.target.value, selectedCategory);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Categories */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    handleSearch(query, cat);
                  }}
                  className={`px-3 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap border transition-all ${
                    selectedCategory === cat
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loading ? (
                <div className="py-12 text-center text-xs text-slate-400">Searching nutrition catalog...</div>
              ) : searchResults.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No foods found matching "{query}".
                </div>
              ) : (
                searchResults.map((food) => (
                  <div
                    key={food.id}
                    onClick={() => setSelectedFood(food)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                      selectedFood?.name === food.name
                        ? 'bg-emerald-500/10 border-emerald-500'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-white">{food.name}</span>
                        {food.brand && (
                          <span className="text-[10px] text-slate-400 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800">
                            {food.brand}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">{food.portion}</span>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-black text-emerald-400">{food.calories} kcal</span>
                      <p className="text-[10px] text-slate-400">
                        {food.protein}g P | {food.carbs}g C | {food.fat}g F {food.fiber ? `| ${food.fiber}g Fib` : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Barcode */}
        {activeTab === 'barcode' && (
          <div className="flex-1 flex flex-col space-y-4 py-2">
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
              <label className="block text-xs font-semibold text-slate-300">
                Enter or Scan UPC / Barcode Number
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. 030000010302 or 089470001004"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-teal-400"
                />
                <button
                  type="button"
                  onClick={() => handleBarcodeLookup(barcodeInput)}
                  className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                >
                  <Barcode className="w-4 h-4" />
                  <span>Lookup</span>
                </button>
              </div>

              {/* Sample test barcodes for quick evaluation */}
              <div className="pt-2">
                <p className="text-[11px] text-slate-400 mb-1.5 font-semibold">Try sample barcodes in database:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Oatmeal', code: '030000010302' },
                    { label: 'Greek Yogurt', code: '089470001004' },
                    { label: 'Brown Rice', code: '011110038334' },
                    { label: 'Whey Protein', code: '748927028669' },
                    { label: 'Salmon', code: '078742351864' },
                  ].map((item) => (
                    <button
                      key={item.code}
                      onClick={() => {
                        setBarcodeInput(item.code);
                        handleBarcodeLookup(item.code);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-[10px] text-teal-300 border border-slate-700 font-mono"
                    >
                      {item.label}: {item.code}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {barcodeError && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>{barcodeError}</span>
              </div>
            )}

            {barcodeResult && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-black text-white">{barcodeResult.name}</span>
                    <p className="text-[11px] text-emerald-400 font-medium">{barcodeResult.brand || 'Verified Product'}</p>
                  </div>
                  <span className="text-sm font-black text-emerald-400">{barcodeResult.calories} kcal</span>
                </div>
                <p className="text-xs text-slate-300">
                  {barcodeResult.protein}g Protein | {barcodeResult.carbs}g Carbs | {barcodeResult.fat}g Fat | {barcodeResult.fiber}g Fiber
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Recent */}
        {activeTab === 'recent' && (
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {frequentFoods.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Frequently Eaten Foods</h4>
                <div className="space-y-1.5">
                  {frequentFoods.map((food, idx) => (
                    <div
                      key={idx}
                      onClick={() => setSelectedFood(food)}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between cursor-pointer text-xs"
                    >
                      <span className="font-bold text-white">{food.name}</span>
                      <span className="text-emerald-400 font-semibold">{food.calories} kcal</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recentFoods.length > 0 ? (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Recently Eaten</h4>
                <div className="space-y-1.5">
                  {recentFoods.map((food, idx) => (
                    <div
                      key={idx}
                      onClick={() => setSelectedFood(food)}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between cursor-pointer text-xs"
                    >
                      <span className="font-bold text-white">{food.name}</span>
                      <span className="text-emerald-400 font-semibold">{food.calories} kcal</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-8 text-center">No recent food history yet.</p>
            )}
          </div>
        )}

        {/* Portion Selector & Add Footer */}
        {selectedFood && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-3 bg-slate-950 p-4 rounded-2xl border">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white block">{selectedFood.name}</span>
                <span className="text-[11px] text-slate-400">{selectedFood.portion || '1 serving'}</span>
              </div>
              <div className="text-right">
                <span className="text-sm font-black text-emerald-400">
                  {Math.round(selectedFood.calories * portionMultiplier)} kcal
                </span>
                <p className="text-[10px] text-slate-400">
                  {Math.round(selectedFood.protein * portionMultiplier)}g P | {Math.round(selectedFood.carbs * portionMultiplier)}g C
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="text-[10px] font-semibold text-slate-400 block mb-1">Serving Multiplier</label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="10"
                  value={portionMultiplier}
                  onChange={(e) => setPortionMultiplier(Math.max(0.1, Number(e.target.value)))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-400 block mb-1">Meal Slot</label>
                <select
                  value={targetMealType}
                  onChange={(e) => setTargetMealType(e.target.value as any)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white capitalize"
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
              </div>
            </div>

            <button
              onClick={confirmAddFood}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Log Food to {targetMealType}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
