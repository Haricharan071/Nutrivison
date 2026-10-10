import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Camera,
  Sparkles,
  AlertCircle,
  CheckCircle,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  Flame,
  Zap,
  Info,
  Layers,
  ArrowRight,
  ShieldAlert,
  Save,
  Check,
  X,
  Utensils,
  RotateCcw,
  Search,
  Scale
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AnalysisResult, FoodItem, MicronutrientData, DatabaseFood } from '../types';

interface AnalyzePageProps {
  setActiveTab: (tab: string) => void;
  openAuth: () => void;
}

export const AnalyzePage: React.FC<AnalyzePageProps> = ({
  setActiveTab,
  openAuth,
}) => {
  const { user } = useAuth();

  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [mealType, setMealType] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('lunch');
  const [mealTitle, setMealTitle] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisStep, setAnalysisStep] = useState<string>('');
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [editableItems, setEditableItems] = useState<FoodItem[]>([]);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Manual Add Food Modal
  const [showAddFoodModal, setShowAddFoodModal] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<DatabaseFood[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [customFoodName, setCustomFoodName] = useState<string>('');
  const [customCalories, setCustomCalories] = useState<number>(100);
  const [customProtein, setCustomProtein] = useState<number>(10);
  const [customCarbs, setCustomCarbs] = useState<number>(10);
  const [customFat, setCustomFat] = useState<number>(2);
  const [customGrams, setCustomGrams] = useState<number>(100);

  // Camera state
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Search food catalog when modal opens or query changes
  useEffect(() => {
    if (!showAddFoodModal) return;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await api.meals.searchFood(searchQuery);
        setSearchResults(res.results || []);
      } catch (err) {
        console.warn('Search foods error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, showAddFoodModal]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.match(/image\/(jpeg|jpg|png|webp)/i)) {
      setErrorMessage('Please select a valid image file (JPG, JPEG, PNG, or WEBP).');
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setErrorMessage('Image size exceeds 20MB. Please select a smaller photo.');
      return;
    }

    setMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
      setAnalysisResult(null);
      setEditableItems([]);
      setSaveSuccess(false);
      setErrorMessage(null);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setMimeType(file.type);
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedImage(reader.result as string);
        setAnalysisResult(null);
        setEditableItems([]);
        setSaveSuccess(false);
        setErrorMessage(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const startCamera = async () => {
    try {
      setErrorMessage(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      mediaStreamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setErrorMessage('Unable to access camera. Please allow camera permissions or upload a photo.');
      setCameraActive(false);
    }
  };

  const captureCameraPhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setSelectedImage(dataUrl);
      setMimeType('image/jpeg');
      setAnalysisResult(null);
      setEditableItems([]);
      setSaveSuccess(false);
      setErrorMessage(null);
      stopCamera();
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setCameraActive(false);
  };

  // Perform AI Food Analysis on the exact uploaded image
  const executeAnalysis = async (imageToAnalyze: string, isRegenerate: boolean = false) => {
    setIsAnalyzing(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    setAnalysisStep('Uploading image...');
    const t1 = setTimeout(() => setAnalysisStep('Identifying foods...'), 600);
    const t2 = setTimeout(() => setAnalysisStep('Estimating portions...'), 1200);
    const t3 = setTimeout(() => setAnalysisStep('Calculating nutrition...'), 1800);
    const t4 = setTimeout(() => setAnalysisStep('Preparing your results...'), 2400);

    try {
      const result = await api.meals.analyzeImage(imageToAnalyze, mimeType);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);

      if (!result.isFood) {
        setErrorMessage(
          result.unidentifiedMessage ||
            'Unable to analyze this image.'
        );
        setAnalysisResult(null);
        setEditableItems([]);
      } else {
        setAnalysisResult(result);
        setMealTitle(result.mealTitle || 'Analyzed Meal');
        setEditableItems(
          result.detectedFoods.map((f, i) => ({
            ...f,
            id: f.id || `item_${Date.now()}_${i}`,
            quantity: f.quantity || 1,
            unit: f.unit || 'portion',
          }))
        );
      }
    } catch (err: any) {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      if (isRegenerate) {
        setErrorMessage('Unable to regenerate analysis. Please try again.');
      } else {
        setErrorMessage(
          err.message?.includes('Unable to analyze')
            ? 'Unable to analyze this image.'
            : (err.message || 'Unable to analyze this image.')
        );
      }
      setAnalysisResult(null);
      setEditableItems([]);
    } finally {
      setIsAnalyzing(false);
      setAnalysisStep('');
    }
  };

  const handleAnalyze = () => {
    if (!selectedImage) {
      setErrorMessage('Please select or capture a photo first.');
      return;
    }
    executeAnalysis(selectedImage, false);
  };

  const handleRegenerate = () => {
    if (!selectedImage) return;
    executeAnalysis(selectedImage, true);
  };

  // Clear button: resets everything back to initial state
  const handleClear = () => {
    setSelectedImage(null);
    setAnalysisResult(null);
    setEditableItems([]);
    setMealTitle('');
    setErrorMessage(null);
    setSaveSuccess(false);
    setIsEditing(false);
    stopCamera();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Dynamic totals calculated directly from detected foods
  const currentTotalCalories = editableItems.reduce(
    (acc, it) => acc + (Number(it.calories) || 0),
    0
  );
  const currentTotalProtein =
    Math.round(editableItems.reduce((acc, it) => acc + (Number(it.protein) || 0), 0) * 10) / 10;
  const currentTotalCarbs =
    Math.round(editableItems.reduce((acc, it) => acc + (Number(it.carbs) || 0), 0) * 10) / 10;
  const currentTotalFat =
    Math.round(editableItems.reduce((acc, it) => acc + (Number(it.fat) || 0), 0) * 10) / 10;
  const currentTotalFiber =
    Math.round(editableItems.reduce((acc, it) => acc + (Number(it.fiber) || 0), 0) * 10) / 10;

  // Handle editing detected food items with proportional macro recalculation
  const handleItemQuantityChange = (index: number, newQty: number) => {
    if (newQty <= 0) return;
    const updated = [...editableItems];
    const item = updated[index];
    const prevQty = item.quantity || 1;
    const ratio = newQty / prevQty;

    updated[index] = {
      ...item,
      quantity: newQty,
      portionGrams: Math.round((item.portionGrams || 100) * ratio),
      portion: `${newQty} ${item.unit || 'serving'} (~${Math.round((item.portionGrams || 100) * ratio)}g)`,
      calories: Math.round(item.calories * ratio),
      protein: Math.round(item.protein * ratio * 10) / 10,
      carbs: Math.round(item.carbs * ratio * 10) / 10,
      fat: Math.round(item.fat * ratio * 10) / 10,
      fiber: Math.round((item.fiber || 0) * ratio * 10) / 10,
    };
    setEditableItems(updated);
  };

  const handleItemGramsChange = (index: number, newGrams: number) => {
    if (newGrams <= 0) return;
    const updated = [...editableItems];
    const item = updated[index];
    const prevGrams = item.portionGrams || 100;
    const ratio = newGrams / prevGrams;

    updated[index] = {
      ...item,
      portionGrams: Math.round(newGrams),
      portion: `${item.quantity || 1} ${item.unit || 'serving'} (~${Math.round(newGrams)}g)`,
      calories: Math.round(item.calories * ratio),
      protein: Math.round(item.protein * ratio * 10) / 10,
      carbs: Math.round(item.carbs * ratio * 10) / 10,
      fat: Math.round(item.fat * ratio * 10) / 10,
      fiber: Math.round((item.fiber || 0) * ratio * 10) / 10,
    };
    setEditableItems(updated);
  };

  const handleItemFieldChange = (index: number, field: keyof FoodItem, value: any) => {
    const updated = [...editableItems];
    updated[index] = {
      ...updated[index],
      [field]: value,
    };
    setEditableItems(updated);
  };

  const handleRemoveItem = (index: number) => {
    setEditableItems(editableItems.filter((_, idx) => idx !== index));
  };

  // Add food from catalog
  const handleAddCatalogFood = (food: DatabaseFood) => {
    const newItem: FoodItem = {
      id: `food_add_${Date.now()}_${Math.random()}`,
      name: food.name,
      quantity: 1,
      unit: food.portion,
      portion: food.portion,
      portionGrams: food.portionGrams,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      fiber: food.fiber || 0,
      confidence: 100,
      foodCategory: food.category,
      notes: 'Manually added from database',
    };
    setEditableItems([...editableItems, newItem]);
    setShowAddFoodModal(false);
  };

  // Add custom food
  const handleAddCustomFood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customFoodName.trim()) return;

    const newItem: FoodItem = {
      id: `food_custom_${Date.now()}`,
      name: customFoodName.trim(),
      quantity: 1,
      unit: `${customGrams}g`,
      portion: `${customGrams}g`,
      portionGrams: customGrams,
      calories: Math.round(customCalories),
      protein: Math.round(customProtein * 10) / 10,
      carbs: Math.round(customCarbs * 10) / 10,
      fat: Math.round(customFat * 10) / 10,
      fiber: 0,
      confidence: 100,
      foodCategory: 'Custom',
      notes: 'Manually added',
    };
    setEditableItems([...editableItems, newItem]);
    setCustomFoodName('');
    setShowAddFoodModal(false);
  };

  const handleSaveMeal = async () => {
    if (!user) {
      openAuth();
      return;
    }

    if (editableItems.length === 0) {
      setErrorMessage('Meal must have at least one food item.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      await api.meals.saveMeal({
        mealTitle: mealTitle || 'Logged Meal',
        mealType,
        date: new Date().toISOString(),
        image: selectedImage || '',
        detectedFoods: editableItems,
        totalCalories: currentTotalCalories,
        totalProtein: currentTotalProtein,
        totalCarbs: currentTotalCarbs,
        totalFat: currentTotalFat,
        totalFiber: currentTotalFiber,
        averageConfidence: analysisResult?.averageConfidence || 92,
        healthInsights: analysisResult?.healthInsights || [],
        dietaryFlags: analysisResult?.dietaryFlags || [],
      });

      setSaveSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save meal.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-24 md:pb-8">
      {/* Top Header */}
      <div className="text-center max-w-2xl mx-auto space-y-1">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
          <Camera className="w-3.5 h-3.5" />
          <span>Multimodal Vision Food Recognition</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          AI Food & Nutrition Scanner
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Upload or capture a real photo of your food. NutriVision AI estimates calories, macros, and portion sizes based solely on visible items.
        </p>
      </div>

      {/* Error State Banner */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-500" />
            <span className="font-semibold">{errorMessage}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!selectedImage || isAnalyzing}
              className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-500 transition-colors shadow-sm"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
            >
              Upload Another Image
            </button>
          </div>
        </div>
      )}

      {/* Success Notification */}
      {saveSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
            <div>
              <p className="font-bold text-slate-900 dark:text-white">Meal logged successfully!</p>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                Calories and macros have been recorded to your daily nutrition totals.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors shadow-sm"
          >
            View Dashboard
          </button>
        </div>
      )}

      {/* MAIN INPUT AREA (Upload & Camera) */}
      {!analysisResult && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          {/* Active Camera View */}
          {cameraActive && (
            <div className="space-y-4">
              <div className="relative rounded-2xl overflow-hidden bg-slate-950 max-h-[420px] flex items-center justify-center">
                <video ref={videoRef} autoPlay playsInline className="w-full h-auto object-cover" />
                <div className="absolute inset-0 pointer-events-none border-2 border-emerald-500/50 rounded-2xl m-6 border-dashed" />
              </div>

              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={captureCameraPhoto}
                  className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-95 transition-all"
                >
                  <Camera className="w-4 h-4" />
                  <span>Snap Photo</span>
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-5 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel Camera
                </button>
              </div>
            </div>
          )}

          {/* Upload Dropzone / Image Preview */}
          {!cameraActive && (
            <div>
              {selectedImage ? (
                <div className="space-y-4">
                  <div className="relative rounded-3xl overflow-hidden bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-96 flex items-center justify-center">
                    <img
                      src={selectedImage}
                      alt="Uploaded food photo"
                      className="w-full h-auto max-h-96 object-contain"
                    />
                    <button
                      type="button"
                      onClick={handleClear}
                      className="absolute top-4 right-4 p-2 rounded-xl bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-bold backdrop-blur-md transition-all shadow-md"
                      title="Clear photo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleClear}
                        className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Clear</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1.5 transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Different Photo</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleAnalyze}
                      disabled={isAnalyzing}
                      className="py-3 px-8 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 hover:from-emerald-400 hover:to-cyan-300 text-slate-950 font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-95 transition-all"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Analyze Meal Photo</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-3xl p-8 sm:p-12 text-center transition-all bg-slate-50/50 dark:bg-slate-950/40"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4">
                    <Upload className="w-8 h-8" />
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
                    Upload Your Food Photo
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-6">
                    Drag and drop your meal photo here, or use your device camera for instant nutrition recognition.
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-xs hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors shadow-sm"
                    >
                      Browse Files
                    </button>

                    <button
                      type="button"
                      onClick={startCamera}
                      className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Take Photo</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Loading Animation while analyzing */}
          {isAnalyzing && (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-3 animate-fadeIn">
              <div className="w-10 h-10 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white text-sm">
                  Analyzing your meal...
                </p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono mt-1">
                  {analysisStep}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* RESULT PAGE (When food is analyzed) */}
      {analysisResult && (
        <div className="space-y-6 animate-fadeIn">
          {/* Meal Analysis Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                  MEAL ANALYSIS
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-0.5">
                  {mealTitle}
                </h2>
                <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>Detected: {editableItems.length} items</span>
                  <span>•</span>
                  {analysisResult.averageConfidence !== null ? (
                    analysisResult.averageConfidence < 60 ? (
                      <span className="font-mono text-amber-500 font-semibold">
                        Low confidence — please verify this food.
                      </span>
                    ) : (
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                        AI Confidence: {analysisResult.averageConfidence}%
                      </span>
                    )
                  ) : (
                    <span className="text-slate-400 italic">Confidence unavailable</span>
                  )}
                </div>
              </div>

              {/* Actions Header */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(!isEditing)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                    isEditing
                      ? 'bg-emerald-500 text-slate-950 border-emerald-500 shadow-sm'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>{isEditing ? 'Done Editing' : 'Edit Items'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowAddFoodModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-500" />
                  <span>+ Add Food</span>
                </button>

                <button
                  type="button"
                  onClick={handleRegenerate}
                  disabled={isAnalyzing}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors"
                  title="Re-run analysis on the exact same uploaded image"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                  <span>Regenerate</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-500 dark:text-slate-400 hover:text-rose-500 font-bold text-xs transition-colors"
                  title="Clear analysis and image"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              </div>
            </div>

            {/* Low Confidence or Uncertain Warning */}
            {(analysisResult.isUncertain || (analysisResult.averageConfidence !== null && analysisResult.averageConfidence < 60)) && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
                <span>
                  Food identification is uncertain. Please verify the detected items.
                </span>
              </div>
            )}

            {/* Image Preview & Detected Foods Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Actual Uploaded Image */}
              {selectedImage && (
                <div className="lg:col-span-5">
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 aspect-video lg:aspect-square flex items-center justify-center">
                    <img
                      src={selectedImage}
                      alt="Analyzed food"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="mt-2 text-center text-[11px] text-slate-400">
                    Actual uploaded image analyzed by vision AI
                  </div>
                </div>
              )}

              {/* Detected Foods Table / Cards */}
              <div className={selectedImage ? 'lg:col-span-7 space-y-3' : 'lg:col-span-12 space-y-3'}>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Detected Foods
                  </h3>
                  {isEditing && (
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      Edit quantities or names inline
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  {editableItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800/80 transition-all hover:border-slate-300 dark:hover:border-slate-700"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <div className="space-y-2 mb-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[10px] font-semibold text-slate-500 uppercase">Food Name</label>
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) => handleItemFieldChange(idx, 'name', e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                                    placeholder="Food item name"
                                  />
                                </div>
                                <div className="grid grid-cols-3 gap-1.5">
                                  <div>
                                    <label className="text-[10px] font-semibold text-slate-500 uppercase">Quantity</label>
                                    <input
                                      type="number"
                                      min={0.1}
                                      step={0.5}
                                      value={item.quantity || 1}
                                      onChange={(e) =>
                                        handleItemQuantityChange(idx, Number(e.target.value))
                                      }
                                      className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                                      title="Changing quantity automatically recalculates calories, protein, carbs, fat, and fiber"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] font-semibold text-slate-500 uppercase">Serving Unit</label>
                                    <input
                                      type="text"
                                      value={item.unit || 'serving'}
                                      onChange={(e) => handleItemFieldChange(idx, 'unit', e.target.value)}
                                      className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                                      placeholder="e.g. eggs"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] font-semibold text-slate-500 uppercase">Weight (g)</label>
                                    <input
                                      type="number"
                                      min={1}
                                      value={item.portionGrams || 100}
                                      onChange={(e) =>
                                        handleItemGramsChange(idx, Number(e.target.value))
                                      }
                                      className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                                      title="Changing weight automatically recalculates calories, protein, carbs, fat, and fiber"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-slate-900 dark:text-white">
                                {item.name}
                              </span>
                              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {item.portion}
                              </span>
                            </div>
                          )}

                          {/* Nutrition stats for this food item */}
                          <div className="flex flex-wrap items-center gap-3 text-xs mt-1 text-slate-600 dark:text-slate-400 font-mono">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {item.calories} kcal
                            </span>
                            <span>•</span>
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {item.protein}g protein
                            </span>
                            <span>•</span>
                            <span className="text-amber-600 dark:text-amber-400">
                              {item.carbs}g carbs
                            </span>
                            <span>•</span>
                            <span className="text-teal-600 dark:text-teal-400">
                              {item.fat}g fat
                            </span>
                            {item.fiber !== undefined && item.fiber > 0 && (
                              <>
                                <span>•</span>
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {item.fiber}g fiber
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Delete button when editing */}
                        {isEditing && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Delete food item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* TOTAL NUTRITION (Strictly summed from detected items) */}
            <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  TOTAL NUTRITION
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dynamically calculated from detected items
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {/* Calories */}
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center">
                  <div className="flex items-center justify-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Calories</span>
                  </div>
                  <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {currentTotalCalories}
                  </div>
                  <span className="text-[10px] text-slate-500">kcal total</span>
                </div>

                {/* Protein */}
                <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-center">
                  <div className="flex items-center justify-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Protein</span>
                  </div>
                  <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {currentTotalProtein}
                  </div>
                  <span className="text-[10px] text-slate-500">grams</span>
                </div>

                {/* Carbs */}
                <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-center">
                  <div className="flex items-center justify-center gap-1 text-xs font-bold text-cyan-600 dark:text-cyan-400">
                    <span>🍚</span>
                    <span>Carbs</span>
                  </div>
                  <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {currentTotalCarbs}
                  </div>
                  <span className="text-[10px] text-slate-500">grams</span>
                </div>

                {/* Fat */}
                <div className="p-4 rounded-2xl bg-teal-500/10 border border-teal-500/30 text-center">
                  <div className="flex items-center justify-center gap-1 text-xs font-bold text-teal-600 dark:text-teal-400">
                    <span>🥑</span>
                    <span>Fat</span>
                  </div>
                  <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {currentTotalFat}
                  </div>
                  <span className="text-[10px] text-slate-500">grams</span>
                </div>

                {/* Fiber */}
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    <span>🌾</span>
                    <span>Fiber</span>
                  </div>
                  <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {currentTotalFiber}
                  </div>
                  <span className="text-[10px] text-slate-500">grams</span>
                </div>
              </div>
            </div>

            {/* Disclaimer and Save Button */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                Nutrition values are estimates and may vary depending on exact cooking oils, ingredients, and portion sizes.
              </p>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveMeal}
                  disabled={isSaving}
                  className="w-full sm:w-auto py-3 px-8 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 hover:from-emerald-400 hover:to-cyan-300 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-95 transition-all"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Logging Meal...' : 'Save Meal to Dashboard'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD FOOD MODAL */}
      {showAddFoodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 text-slate-900 dark:text-slate-100 overflow-hidden max-h-[85vh] flex flex-col">
            <button
              onClick={() => setShowAddFoodModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Utensils className="w-4 h-4 text-emerald-500" />
                <span>Add Food to Meal</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Search standard food items (e.g. Boiled Egg, Pizza, Banana) or add custom food.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative mb-4">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search food (e.g. Egg, Rice, Apple, Chicken)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 font-medium"
              />
            </div>

            {/* Search Results */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px] max-h-[220px]">
              {isSearching ? (
                <div className="text-center py-6 text-xs text-slate-400">Searching catalog...</div>
              ) : searchResults.length > 0 ? (
                searchResults.map((food) => (
                  <div
                    key={food.id}
                    onClick={() => handleAddCatalogFood(food)}
                    className="p-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="font-bold text-xs text-slate-900 dark:text-white">
                        {food.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {food.portion} • {food.calories} kcal • {food.protein}g P • {food.carbs}g C •{' '}
                        {food.fat}g F
                      </div>
                    </div>
                    <button
                      type="button"
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold"
                    >
                      + Add
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-6 text-xs text-slate-400">
                  No matching foods found. You can add a custom item below.
                </div>
              )}
            </div>

            {/* Add Custom Food Form */}
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <form onSubmit={handleAddCustomFood} className="space-y-3">
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Or enter custom item
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Item name (e.g. Scrambled Egg)"
                    value={customFoodName}
                    onChange={(e) => setCustomFoodName(e.target.value)}
                    className="col-span-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium"
                  />
                  <input
                    type="number"
                    placeholder="Calories (kcal)"
                    value={customCalories}
                    onChange={(e) => setCustomCalories(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                  />
                  <input
                    type="number"
                    placeholder="Protein (g)"
                    value={customProtein}
                    onChange={(e) => setCustomProtein(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                  />
                  <input
                    type="number"
                    placeholder="Carbs (g)"
                    value={customCarbs}
                    onChange={(e) => setCustomCarbs(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                  />
                  <input
                    type="number"
                    placeholder="Fat (g)"
                    value={customFat}
                    onChange={(e) => setCustomFat(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
                >
                  Add Custom Item
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
