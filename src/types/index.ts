export interface MicronutrientData {
  vitaminA_mcg?: number;
  vitaminC_mg?: number;
  calcium_mg?: number;
  iron_mg?: number;
  potassium_mg?: number;
}

export interface UserProfile {
  age?: number;
  dateOfBirth?: string;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  heightCm?: number;
  startingWeightKg?: number;
  currentWeightKg?: number;
  weightKg?: number;
  targetWeightKg?: number;
  activityLevel?: 'sedentary' | 'light' | 'moderate' | 'very_active' | 'extra_active';
  fitnessGoal?: 'lose_weight' | 'maintain' | 'gain_weight' | 'build_muscle' | 'improve_fitness';
  pace?: 'slow' | 'moderate' | 'faster';
  dietPreference?: 'vegetarian' | 'non_vegetarian' | 'vegan' | 'eggetarian' | 'no_preference';
  dietaryPreferences?: string[];
  dietaryRestrictions?: string[];
  nutritionFocus?: string[];
  preferredUnits?: 'metric' | 'imperial';
  waterTargetMl?: number;
  onboardingCompleted?: boolean;
}

export interface NutritionGoals {
  dailyCalories: number;
  dailyProtein: number;
  dailyCarbs: number;
  dailyFat: number;
  dailyFiber: number;
  dailyWaterMl: number;
}

export interface UserSettings {
  theme?: 'system' | 'light' | 'dark';
  units?: {
    weight?: 'kg' | 'lb';
    height?: 'cm' | 'ft_in';
    water?: 'ml' | 'oz';
  };
  language?: string;
  notifications?: {
    mealReminders?: boolean;
    waterReminders?: boolean;
    dailySummary?: boolean;
    weeklyProgress?: boolean;
  };
  nutrition?: {
    targetMode?: 'recommended' | 'custom';
    customCalories?: number;
    customProtein?: number;
    customCarbs?: number;
    customFat?: number;
    customWaterMl?: number;
  };
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'dark',
  units: {
    weight: 'kg',
    height: 'cm',
    water: 'ml',
  },
  language: 'en',
  notifications: {
    mealReminders: true,
    waterReminders: true,
    dailySummary: true,
    weeklyProgress: true,
  },
  nutrition: {
    targetMode: 'recommended',
  },
};

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  isGuest?: boolean;
  guestSessionId?: string;
  googleId?: string;
  profile: UserProfile;
  goals: NutritionGoals;
  settings?: UserSettings;
  createdAt: string;
}

export interface FoodItem {
  id: string;
  name: string;
  quantity?: number;
  unit?: string;
  portion: string;
  portionGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  micronutrients?: MicronutrientData;
  confidence: number;
  foodCategory?: string;
  barcode?: string;
  brand?: string;
  notes?: string;
}

export interface Meal {
  id: string;
  userId: string;
  mealTitle: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  date: string;
  image?: string;
  detectedFoods: FoodItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFiber: number;
  totalMicronutrients?: MicronutrientData;
  averageConfidence: number;
  healthInsights: string[];
  dietaryFlags: string[];
  notes?: string;
  createdAt: string;
}

export interface AnalysisResult {
  mealTitle: string;
  isFood: boolean;
  unidentifiedMessage?: string;
  isUncertain?: boolean;
  detectedFoods: FoodItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFiber: number;
  totalMicronutrients?: MicronutrientData;
  averageConfidence: number | null;
  confidenceLabel?: string;
  healthInsights: string[];
  dietaryFlags: string[];
  disclaimer: string;
}

export interface WeightEntry {
  id: string;
  userId: string;
  weightKg: number;
  date: string;
  notes?: string;
}

export interface WaterEntry {
  id: string;
  userId: string;
  amountMl: number;
  date: string;
}

export interface ExerciseEntry {
  id: string;
  userId: string;
  type: 'walking' | 'running' | 'gym' | 'cycling' | 'swimming' | 'yoga' | 'other';
  durationMinutes: number;
  caloriesBurned: number;
  date: string;
  notes?: string;
}

export interface DatabaseFood {
  id: string;
  name: string;
  brand?: string;
  category: string;
  portion: string;
  portionGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  barcode?: string;
  micronutrients: MicronutrientData;
}

export interface AIInsight {
  id: string;
  category: 'calories' | 'protein' | 'water' | 'consistency' | 'balance';
  title: string;
  description: string;
  action?: string;
}

export interface DayTrend {
  date: string;
  day: string;
  calories: number;
  protein: number;
  mealCount: number;
}

export interface DashboardData {
  todayTotals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    micronutrients: MicronutrientData;
  };
  goals: NutritionGoals;
  progress: {
    caloriesPercent: number;
    proteinPercent: number;
    carbsPercent: number;
    fatPercent: number;
    fiberPercent: number;
    waterPercent: number;
  };
  caloriesRemaining: number;
  water: {
    consumedMl: number;
    targetMl: number;
    remainingMl: number;
  };
  exercise: {
    caloriesBurned: number;
    durationMinutes: number;
  };
  weight: {
    currentKg: number;
    targetKg: number;
    bmi: number;
  };
  mealBreakdown: {
    breakfast: { calories: number; protein: number; count: number; meals: any[] };
    lunch: { calories: number; protein: number; count: number; meals: any[] };
    dinner: { calories: number; protein: number; count: number; meals: any[] };
    snack: { calories: number; protein: number; count: number; meals: any[] };
  };
  last7Days: DayTrend[];
  macroDistribution: {
    proteinPercent: number;
    carbsPercent: number;
    fatPercent: number;
  };
  todayMealCount: number;
  recentMeals: Meal[];
}
