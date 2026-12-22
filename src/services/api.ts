import {
  AnalysisResult,
  DashboardData,
  Meal,
  User,
  UserProfile,
  NutritionGoals,
  UserSettings,
  WeightEntry,
  WaterEntry,
  ExerciseEntry,
  DatabaseFood,
  AIInsight,
  FoodItem
} from '../types';

const TOKEN_KEY = 'nutrivision_auth_token';

// Base URL for the Python Flask backend.
// Empty string uses Vite's dev proxy (/api -> http://127.0.0.1:5000).
// Override with VITE_API_BASE_URL (e.g. "http://127.0.0.1:5000") for direct requests.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  remove: () => localStorage.removeItem(TOKEN_KEY),
};

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = tokenStorage.get();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || data.message || `Request failed with status ${response.status}`);
  }

  return data as T;
}

export const api = {
  // Auth API
  auth: {
    login: async (email: string, password: string) => {
      const res = await request<{ token: string; user: User; message: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      tokenStorage.set(res.token);
      return res;
    },

    register: async (payload: {
      name: string;
      email: string;
      password: string;
      profile?: UserProfile;
      goals?: NutritionGoals;
    }) => {
      const res = await request<{ token: string; user: User; message: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      tokenStorage.set(res.token);
      return res;
    },

    googleLogin: async (payload: { email: string; name?: string; avatarUrl?: string }) => {
      const res = await request<{ token: string; user: User; message: string }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      tokenStorage.set(res.token);
      return res;
    },

    continueAsGuest: async () => {
      const res = await request<{ token: string; user: User; guestId: string; sessionId: string; message: string }>('/api/auth/guest', {
        method: 'POST',
      });
      tokenStorage.set(res.token);
      return res;
    },

    convertGuest: async (payload: { email: string; name?: string; password?: string; googleId?: string }) => {
      const res = await request<{ token: string; user: User; message: string }>('/api/auth/convert-guest', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      tokenStorage.set(res.token);
      return res;
    },

    logoutGuest: async (discardData: boolean = true) => {
      try {
        await request<{ message: string }>('/api/auth/guest-logout', {
          method: 'POST',
          body: JSON.stringify({ discardData }),
        });
      } catch (err) {
        console.warn('Guest logout request error:', err);
      }
      tokenStorage.remove();
    },

    submitOnboarding: async (payload: Partial<UserProfile> & { name?: string }) => {
      return request<{ message: string; user: User }>('/api/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getMe: async () => {
      return request<{ user: User }>('/api/auth/me');
    },

    getProfile: async () => {
      return request<{
        user: User;
        name: string;
        email: string;
        avatarUrl?: string;
        profile: UserProfile;
        goals: NutritionGoals;
        settings?: UserSettings;
      }>('/api/profile');
    },

    updateProfile: async (data: {
      name?: string;
      profile?: Partial<UserProfile>;
      customGoals?: Partial<NutritionGoals>;
      autoCalculateGoals?: boolean;
    }) => {
      return request<{ user: User; message: string; recalculated?: boolean }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    logout: () => {
      tokenStorage.remove();
    },
  },

  // Profile API
  profile: {
    get: async () => {
      return request<{
        user: User;
        name: string;
        email: string;
        avatarUrl?: string;
        profile: UserProfile;
        goals: NutritionGoals;
        settings?: UserSettings;
      }>('/api/profile');
    },

    update: async (data: {
      name?: string;
      profile?: Partial<UserProfile>;
      customGoals?: Partial<NutritionGoals>;
      autoCalculateGoals?: boolean;
    }) => {
      return request<{ user: User; message: string; recalculated?: boolean }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    uploadPhoto: async (photo: string) => {
      return request<{ user: User; avatarUrl: string | null; message: string }>('/api/profile/photo', {
        method: 'POST',
        body: JSON.stringify({ photo }),
      });
    },

    removePhoto: async () => {
      return request<{ user: User; avatarUrl: null; message: string }>('/api/profile/photo', {
        method: 'DELETE',
      });
    },
  },

  // Settings API
  settings: {
    get: async () => {
      return request<{ settings: UserSettings }>('/api/settings');
    },

    update: async (settings: Partial<UserSettings>) => {
      return request<{ settings: UserSettings; user: User; message: string }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
    },
  },

  // Account API
  account: {
    changePassword: async (currentPassword: string, newPassword: string) => {
      return request<{ message: string }>('/api/account/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
    },

    deleteAccount: async () => {
      const res = await request<{ message: string }>('/api/account', {
        method: 'DELETE',
      });
      tokenStorage.remove();
      return res;
    },

    clearGuestData: async () => {
      return request<{ message: string; user: User | null }>('/api/account/clear-guest-data', {
        method: 'POST',
      });
    },
  },

  // Meals & Vision Analysis API (Flask + MobileNetV2 Backend)
  meals: {
    analyzeImage: async (image: string, mimeType: string = 'image/jpeg') => {
      return request<AnalysisResult>('/api/food/analyze', {
        method: 'POST',
        body: JSON.stringify({ image, mimeType }),
      });
    },

    submitFeedback: async (payload: {
      correctedLabel: string;
      predictedLabel?: string;
      confidence?: number;
      image?: string;
    }) => {
      return request<{ message: string; feedback: any; nutrition: any }>('/api/food/feedback', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    saveMeal: async (mealData: Partial<Meal>) => {
      return request<{ message: string; meal: Meal }>('/api/meals', {
        method: 'POST',
        body: JSON.stringify(mealData),
      });
    },

    getMeals: async (filter?: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'all', dateStr?: string) => {
      const params = new URLSearchParams();
      if (filter && filter !== 'all') params.append('filter', filter);
      if (dateStr) params.append('date', dateStr);
      const query = params.toString() ? `?${params.toString()}` : '';
      return request<{ meals: Meal[]; count: number }>(`/api/meals${query}`);
    },

    getMeal: async (id: string) => {
      return request<{ meal: Meal }>(`/api/meals/${id}`);
    },

    updateMeal: async (id: string, updates: Partial<Meal>) => {
      return request<{ message: string; meal: Meal }>(`/api/meals/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
    },

    deleteMeal: async (id: string) => {
      return request<{ message: string }>(`/api/meals/${id}`, {
        method: 'DELETE',
      });
    },

    searchFood: async (q: string, category?: string) => {
      const params = new URLSearchParams();
      if (q) params.append('q', q);
      if (category) params.append('category', category);
      return request<{ results: DatabaseFood[]; count: number }>(`/api/food/search?${params.toString()}`);
    },

    lookupBarcode: async (barcode: string) => {
      return request<{ found: boolean; food?: DatabaseFood; message?: string }>(`/api/food/barcode/${barcode}`);
    },

    getRecentFoods: async () => {
      return request<{ frequent: FoodItem[]; recent: FoodItem[] }>('/api/food/recent');
    },
  },

  // Dashboard API
  dashboard: {
    getStats: async () => {
      return request<DashboardData>('/api/dashboard');
    },
  },

  // Tracking API
  tracking: {
    getWeight: async () => {
      return request<{
        entries: WeightEntry[];
        currentWeight: number;
        targetWeight: number;
        bmi: number;
        bmiCategory: string;
      }>('/api/weight');
    },

    addWeight: async (weightKg: number, date?: string, notes?: string) => {
      return request<{ message: string; entry: WeightEntry }>('/api/weight', {
        method: 'POST',
        body: JSON.stringify({ weightKg, date, notes }),
      });
    },

    deleteWeight: async (id: string) => {
      return request<{ message: string }>(`/api/weight/${id}`, {
        method: 'DELETE',
      });
    },

    getWater: async (date?: string) => {
      const query = date ? `?date=${date}` : '';
      return request<{
        entries: WaterEntry[];
        totalMl: number;
        targetMl: number;
        percentage: number;
        remainingMl: number;
      }>(`/api/water${query}`);
    },

    addWater: async (amountMl: number = 250, date?: string) => {
      return request<{ message: string; entry: WaterEntry }>('/api/water', {
        method: 'POST',
        body: JSON.stringify({ amountMl, date }),
      });
    },

    removeWater: async (amountMl: number = 250, date?: string) => {
      const params = new URLSearchParams();
      if (date) params.append('date', date);
      params.append('amount', amountMl.toString());
      return request<{ success: boolean; message: string }>(`/api/water?${params.toString()}`, {
        method: 'DELETE',
      });
    },

    getExercise: async (date?: string) => {
      const query = date ? `?date=${date}` : '';
      return request<{
        entries: ExerciseEntry[];
        totalMinutes: number;
        totalCaloriesBurned: number;
      }>(`/api/exercise${query}`);
    },

    addExercise: async (data: {
      type: string;
      durationMinutes: number;
      caloriesBurned?: number;
      date?: string;
      notes?: string;
    }) => {
      return request<{ message: string; entry: ExerciseEntry }>('/api/exercise', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    deleteExercise: async (id: string) => {
      return request<{ message: string }>(`/api/exercise/${id}`, {
        method: 'DELETE',
      });
    },

    getInsights: async () => {
      return request<{ insights: AIInsight[] }>('/api/insights');
    },

    getProgress: async () => {
      return request<{
        past14Days: any[];
        avgCalories: number;
        avgProtein: number;
        goalAchievement: number;
        totalMealsLogged: number;
        weightHistory: WeightEntry[];
      }>('/api/progress');
    },
  },

  // AI Nutrition Coach API
  coach: {
    sendMessage: async (message: string, history?: any[]) => {
      return request<{ reply: string }>('/api/coach/chat', {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      });
    },
  },

  // Demo Presentation Only API
  demo: {
    seedDemoData: async () => {
      return request<{ message: string; mealsCount: number }>('/api/demo/seed', {
        method: 'POST',
      });
    },
  },
};
