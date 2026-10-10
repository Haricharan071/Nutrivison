import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

export interface UserProfile {
  age?: number;
  dateOfBirth?: string;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  heightCm?: number;
  startingWeightKg?: number;
  currentWeightKg?: number;
  weightKg?: number; // alias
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

export interface Recipe {
  id: string;
  userId: string;
  name: string;
  servings: number;
  ingredients: {
    name: string;
    quantity: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  }[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFiber: number;
  caloriesPerServing: number;
  proteinPerServing: number;
  carbsPerServing: number;
  fatPerServing: number;
  fiberPerServing: number;
  createdAt: string;
}

export interface MicronutrientData {
  vitaminA_mcg?: number; // Vitamin A in mcg
  vitaminC_mg?: number;  // Vitamin C in mg
  calcium_mg?: number;   // Calcium in mg
  iron_mg?: number;      // Iron in mg
  potassium_mg?: number; // Potassium in mg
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
  theme: 'system' | 'light' | 'dark';
  units: {
    weight: 'kg' | 'lb';
    height: 'cm' | 'ft_in';
    water: 'ml' | 'oz';
  };
  language: string;
  notifications: {
    mealReminders: boolean;
    waterReminders: boolean;
    dailySummary: boolean;
    weeklyProgress: boolean;
  };
  nutrition: {
    targetMode: 'recommended' | 'custom';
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
  passwordHash: string;
  avatarUrl?: string;
  googleId?: string;
  isGuest?: boolean;
  guestSessionId?: string;
  profile: UserProfile;
  goals: NutritionGoals;
  settings?: UserSettings;
  createdAt: string;
}

export interface FoodItem {
  id: string;
  name: string;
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
  date: string; // ISO date string
  image: string; // Base64 data URL or placeholder URL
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
  userId: string;
  title: string;
  category: 'calories' | 'protein' | 'water' | 'consistency' | 'balance';
  description: string;
  actionRecommendation?: string;
  date: string;
}

interface DatabaseSchema {
  users: User[];
  meals: Meal[];
  weightEntries: WeightEntry[];
  waterEntries: WaterEntry[];
  exerciseEntries: ExerciseEntry[];
  foodCatalog: DatabaseFood[];
  recipes: Recipe[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Built-in standard food catalog for instant search and barcode matching
const DEFAULT_FOOD_CATALOG: DatabaseFood[] = [
  {
    id: 'food_paneer',
    name: 'Paneer (Fresh Cottage Cheese)',
    brand: 'Amul',
    category: 'Dairy',
    portion: '100g',
    portionGrams: 100,
    calories: 265,
    protein: 18.3,
    carbs: 3.4,
    fat: 20.8,
    fiber: 0,
    barcode: '890126201015',
    micronutrients: { calcium_mg: 480, potassium_mg: 95, vitaminA_mcg: 65, vitaminC_mg: 0, iron_mg: 0.2 }
  },
  {
    id: 'food_milk',
    name: 'Whole Cow Milk',
    brand: 'Organic Valley',
    category: 'Dairy',
    portion: '1 cup (244ml)',
    portionGrams: 244,
    calories: 149,
    protein: 7.7,
    carbs: 11.7,
    fat: 8.0,
    fiber: 0,
    barcode: '093966000010',
    micronutrients: { calcium_mg: 276, potassium_mg: 322, vitaminA_mcg: 112, vitaminC_mg: 0, iron_mg: 0.1 }
  },
  {
    id: 'food_biryani',
    name: 'Chicken Biryani (Spiced Basmati & Chicken)',
    brand: 'Homemade / Restaurant',
    category: 'Prepared Meals',
    portion: '1 plate (350g)',
    portionGrams: 350,
    calories: 580,
    protein: 28,
    carbs: 65,
    fat: 22,
    fiber: 4,
    barcode: '890103001019',
    micronutrients: { iron_mg: 2.8, calcium_mg: 45, potassium_mg: 420, vitaminA_mcg: 40, vitaminC_mg: 8 }
  },
  {
    id: 'food_1',
    name: 'Greek Yogurt (Plain 0% Fat)',
    brand: 'Chobani',
    category: 'Dairy',
    portion: '1 cup (170g)',
    portionGrams: 170,
    calories: 100,
    protein: 18,
    carbs: 6,
    fat: 0.7,
    fiber: 0,
    barcode: '089470001004',
    micronutrients: { calcium_mg: 200, potassium_mg: 240, vitaminA_mcg: 10, vitaminC_mg: 0, iron_mg: 0.1 }
  },
  {
    id: 'food_2',
    name: 'Oatmeal (Rolled Oats)',
    brand: 'Quaker',
    category: 'Grains',
    portion: '1/2 cup dry (40g)',
    portionGrams: 40,
    calories: 150,
    protein: 5,
    carbs: 27,
    fat: 3,
    fiber: 4,
    barcode: '030000010302',
    micronutrients: { iron_mg: 1.8, calcium_mg: 20, potassium_mg: 140, vitaminA_mcg: 0, vitaminC_mg: 0 }
  },
  {
    id: 'food_3',
    name: 'Chicken Breast (Skinless Boneless)',
    brand: 'Fresh Farm',
    category: 'Poultry',
    portion: '100g cooked',
    portionGrams: 100,
    calories: 165,
    protein: 31,
    carbs: 0,
    fat: 3.6,
    fiber: 0,
    barcode: '021000001010',
    micronutrients: { iron_mg: 1.0, potassium_mg: 256, calcium_mg: 15, vitaminA_mcg: 5, vitaminC_mg: 0 }
  },
  {
    id: 'food_4',
    name: 'Almond Milk (Unsweetened)',
    brand: 'Almond Breeze',
    category: 'Dairy Alternative',
    portion: '1 cup (240ml)',
    portionGrams: 240,
    calories: 30,
    protein: 1,
    carbs: 1,
    fat: 2.5,
    fiber: 1,
    barcode: '041570054238',
    micronutrients: { calcium_mg: 450, potassium_mg: 170, vitaminA_mcg: 150, vitaminC_mg: 0, iron_mg: 0.7 }
  },
  {
    id: 'food_5',
    name: 'Whey Protein Powder (Vanilla)',
    brand: 'Optimum Nutrition',
    category: 'Supplements',
    portion: '1 scoop (30g)',
    portionGrams: 30,
    calories: 120,
    protein: 24,
    carbs: 3,
    fat: 1.5,
    fiber: 0,
    barcode: '748927028669',
    micronutrients: { calcium_mg: 140, iron_mg: 0.7, potassium_mg: 160, vitaminA_mcg: 0, vitaminC_mg: 0 }
  },
  {
    id: 'food_6',
    name: 'Avocado (Hass Medium)',
    brand: 'Fresh Produce',
    category: 'Fruits',
    portion: '1/2 fruit (100g)',
    portionGrams: 100,
    calories: 160,
    protein: 2,
    carbs: 8.5,
    fat: 14.7,
    fiber: 6.7,
    barcode: '049000006346',
    micronutrients: { potassium_mg: 485, vitaminC_mg: 10, iron_mg: 0.6, calcium_mg: 12, vitaminA_mcg: 7 }
  },
  {
    id: 'food_7',
    name: 'Brown Jasmine Rice',
    brand: 'Dynasty',
    category: 'Grains',
    portion: '1 cup cooked (195g)',
    portionGrams: 195,
    calories: 218,
    protein: 4.5,
    carbs: 45.8,
    fat: 1.6,
    fiber: 3.5,
    barcode: '011110038334',
    micronutrients: { iron_mg: 0.8, potassium_mg: 84, calcium_mg: 20, vitaminA_mcg: 0, vitaminC_mg: 0 }
  },
  {
    id: 'food_8',
    name: 'Atlantic Salmon Fillet',
    brand: 'Kirkland',
    category: 'Seafood',
    portion: '150g fillet',
    portionGrams: 150,
    calories: 312,
    protein: 34,
    carbs: 0,
    fat: 18,
    fiber: 0,
    barcode: '078742351864',
    micronutrients: { potassium_mg: 580, calcium_mg: 18, iron_mg: 0.9, vitaminA_mcg: 60, vitaminC_mg: 4 }
  },
  {
    id: 'food_9',
    name: 'Steamed Broccoli Florets',
    brand: 'Green Giant',
    category: 'Vegetables',
    portion: '1 cup (150g)',
    portionGrams: 150,
    calories: 55,
    protein: 3.7,
    carbs: 11,
    fat: 0.6,
    fiber: 5.1,
    barcode: '045300001018',
    micronutrients: { vitaminC_mg: 89, vitaminA_mcg: 62, calcium_mg: 62, iron_mg: 1.0, potassium_mg: 457 }
  },
  {
    id: 'food_10',
    name: 'Large Whole Egg',
    brand: 'Vital Farms',
    category: 'Poultry',
    portion: '1 egg (50g)',
    portionGrams: 50,
    calories: 72,
    protein: 6.3,
    carbs: 0.4,
    fat: 4.8,
    fiber: 0,
    barcode: '852300002015',
    micronutrients: { vitaminA_mcg: 80, calcium_mg: 28, iron_mg: 0.9, potassium_mg: 69, vitaminC_mg: 0 }
  },
  {
    id: 'food_boiled_egg',
    name: 'Boiled Egg (Hard-Boiled)',
    brand: 'Standard USDA',
    category: 'Eggs & Poultry',
    portion: '1 egg (50g)',
    portionGrams: 50,
    calories: 78,
    protein: 6.3,
    carbs: 0.6,
    fat: 5.3,
    fiber: 0,
    barcode: '028400001050',
    micronutrients: { vitaminA_mcg: 84, calcium_mg: 25, iron_mg: 0.6, potassium_mg: 63, vitaminC_mg: 0 }
  },
  {
    id: 'food_fried_egg',
    name: 'Fried Egg (Sunny-Side Up)',
    brand: 'Standard Kitchen',
    category: 'Eggs & Poultry',
    portion: '1 egg (46g)',
    portionGrams: 46,
    calories: 90,
    protein: 6.3,
    carbs: 0.4,
    fat: 7.0,
    fiber: 0,
    micronutrients: { vitaminA_mcg: 89, calcium_mg: 28, iron_mg: 0.9, potassium_mg: 70, vitaminC_mg: 0 }
  },
  {
    id: 'food_scrambled_egg',
    name: 'Scrambled Eggs',
    brand: 'Standard Kitchen',
    category: 'Eggs & Poultry',
    portion: '2 eggs (100g)',
    portionGrams: 100,
    calories: 182,
    protein: 12.2,
    carbs: 1.6,
    fat: 14.1,
    fiber: 0,
    micronutrients: { vitaminA_mcg: 170, calcium_mg: 66, iron_mg: 1.5, potassium_mg: 150, vitaminC_mg: 0 }
  },
  {
    id: 'food_omelette',
    name: 'Egg Omelette',
    brand: 'Standard Kitchen',
    category: 'Eggs & Poultry',
    portion: '1 omelette (120g)',
    portionGrams: 120,
    calories: 190,
    protein: 13.0,
    carbs: 2.0,
    fat: 14.5,
    fiber: 0.3,
    micronutrients: { vitaminA_mcg: 180, calcium_mg: 70, iron_mg: 1.6, potassium_mg: 160, vitaminC_mg: 2 }
  },
  {
    id: 'food_egg_white',
    name: 'Egg White (Cooked)',
    brand: 'Standard USDA',
    category: 'Eggs & Poultry',
    portion: '1 large white (33g)',
    portionGrams: 33,
    calories: 17,
    protein: 3.6,
    carbs: 0.2,
    fat: 0.1,
    fiber: 0,
    micronutrients: { potassium_mg: 54, calcium_mg: 2, iron_mg: 0.1, vitaminA_mcg: 0, vitaminC_mg: 0 }
  },
  {
    id: 'food_pizza_cheese',
    name: 'Cheese Pizza',
    brand: 'Pizzeria Style',
    category: 'Prepared Meals',
    portion: '1 slice (107g)',
    portionGrams: 107,
    calories: 285,
    protein: 12.2,
    carbs: 35.6,
    fat: 10.4,
    fiber: 2.3,
    micronutrients: { calcium_mg: 210, iron_mg: 2.5, potassium_mg: 180, vitaminA_mcg: 90, vitaminC_mg: 1.5 }
  },
  {
    id: 'food_pizza_pepperoni',
    name: 'Pepperoni Pizza',
    brand: 'Pizzeria Style',
    category: 'Prepared Meals',
    portion: '1 slice (115g)',
    portionGrams: 115,
    calories: 313,
    protein: 13.5,
    carbs: 32.4,
    fat: 14.8,
    fiber: 2.1,
    micronutrients: { calcium_mg: 190, iron_mg: 2.3, potassium_mg: 210, vitaminA_mcg: 80, vitaminC_mg: 2.0 }
  },
  {
    id: 'food_11',
    name: 'Natural Creamy Peanut Butter',
    brand: 'Jif',
    category: 'Spreads',
    portion: '2 tbsp (32g)',
    portionGrams: 32,
    calories: 190,
    protein: 8,
    carbs: 7,
    fat: 16,
    fiber: 2,
    barcode: '051500255162',
    micronutrients: { potassium_mg: 208, calcium_mg: 17, iron_mg: 0.6, vitaminA_mcg: 0, vitaminC_mg: 0 }
  },
  {
    id: 'food_12',
    name: 'Raw Banana',
    brand: 'Chiquita',
    category: 'Fruits',
    portion: '1 medium (118g)',
    portionGrams: 118,
    calories: 105,
    protein: 1.3,
    carbs: 27,
    fat: 0.3,
    fiber: 3.1,
    barcode: '040110000014',
    micronutrients: { potassium_mg: 422, vitaminC_mg: 10.3, calcium_mg: 6, iron_mg: 0.3, vitaminA_mcg: 4 }
  }
];

// Generate seed meals for initial demo
function generateSeedMeals(demoUserId: string): Meal[] {
  const now = new Date();

  const todayBreakfastDate = new Date(now);
  todayBreakfastDate.setHours(8, 30, 0, 0);

  const todayLunchDate = new Date(now);
  todayLunchDate.setHours(13, 15, 0, 0);

  const yesterdayDinnerDate = new Date(now);
  yesterdayDinnerDate.setDate(yesterdayDinnerDate.getDate() - 1);
  yesterdayDinnerDate.setHours(19, 45, 0, 0);

  return [
    {
      id: 'meal_seed_1',
      userId: demoUserId,
      mealTitle: 'Avocado Toast & Poached Eggs',
      mealType: 'breakfast',
      date: todayBreakfastDate.toISOString(),
      image: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?w=800&auto=format&fit=crop&q=80',
      detectedFoods: [
        {
          id: 'item_1',
          name: 'Whole Grain Sourdough Toast',
          portion: '2 slices (80g)',
          portionGrams: 80,
          calories: 190,
          protein: 8,
          carbs: 36,
          fat: 2,
          fiber: 4,
          micronutrients: { iron_mg: 1.8, calcium_mg: 30, potassium_mg: 110, vitaminA_mcg: 0, vitaminC_mg: 0 },
          confidence: 94,
          foodCategory: 'Grain',
          notes: 'Toasted artisan sourdough'
        },
        {
          id: 'item_2',
          name: 'Poached Eggs',
          portion: '2 large eggs (100g)',
          portionGrams: 100,
          calories: 144,
          protein: 13,
          carbs: 1,
          fat: 10,
          fiber: 0,
          micronutrients: { vitaminA_mcg: 160, calcium_mg: 56, iron_mg: 1.8, potassium_mg: 138, vitaminC_mg: 0 },
          confidence: 96,
          foodCategory: 'Protein',
          notes: 'Soft poached'
        },
        {
          id: 'item_3',
          name: 'Fresh Avocado Mash',
          portion: '1/2 medium avocado (75g)',
          portionGrams: 75,
          calories: 120,
          protein: 2,
          carbs: 6,
          fat: 11,
          fiber: 5,
          micronutrients: { potassium_mg: 360, vitaminC_mg: 7.5, calcium_mg: 9, iron_mg: 0.45, vitaminA_mcg: 5 },
          confidence: 91,
          foodCategory: 'Fat/Fruit',
          notes: 'Mashed with lemon & chili flakes'
        }
      ],
      totalCalories: 454,
      totalProtein: 23,
      totalCarbs: 43,
      totalFat: 23,
      totalFiber: 9,
      totalMicronutrients: { vitaminA_mcg: 165, vitaminC_mg: 7.5, calcium_mg: 95, iron_mg: 4.05, potassium_mg: 608 },
      averageConfidence: 94,
      healthInsights: [
        'Balanced breakfast rich in monounsaturated healthy fats and complete proteins.',
        'High satiety index to keep energy stable throughout the morning.'
      ],
      dietaryFlags: ['High Protein', 'Rich in Fiber', 'Heart Healthy'],
      notes: 'Morning fuel after 30 min cardio',
      createdAt: todayBreakfastDate.toISOString()
    },
    {
      id: 'meal_seed_2',
      userId: demoUserId,
      mealTitle: 'Grilled Herb Chicken Bowl with Quinoa',
      mealType: 'lunch',
      date: todayLunchDate.toISOString(),
      image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&auto=format&fit=crop&q=80',
      detectedFoods: [
        {
          id: 'item_4',
          name: 'Grilled Herb Chicken Breast',
          portion: '160g',
          portionGrams: 160,
          calories: 265,
          protein: 48,
          carbs: 0,
          fat: 6,
          fiber: 0,
          micronutrients: { iron_mg: 1.6, potassium_mg: 410, calcium_mg: 24, vitaminA_mcg: 8, vitaminC_mg: 0 },
          confidence: 95,
          foodCategory: 'Protein',
          notes: 'Skinless breast seasoned with rosemary & olive oil'
        },
        {
          id: 'item_5',
          name: 'Steamed Tricolor Quinoa',
          portion: '1 cup cooked (185g)',
          portionGrams: 185,
          calories: 222,
          protein: 8,
          carbs: 39,
          fat: 4,
          fiber: 5,
          micronutrients: { iron_mg: 2.8, potassium_mg: 318, calcium_mg: 31, vitaminA_mcg: 0, vitaminC_mg: 0 },
          confidence: 90,
          foodCategory: 'Grain',
          notes: 'Fluffy whole grain'
        },
        {
          id: 'item_6',
          name: 'Roasted Broccoli & Cherry Tomatoes',
          portion: '150g',
          portionGrams: 150,
          calories: 68,
          protein: 4,
          carbs: 11,
          fat: 2,
          fiber: 4,
          micronutrients: { vitaminC_mg: 75, vitaminA_mcg: 90, calcium_mg: 55, iron_mg: 1.1, potassium_mg: 420 },
          confidence: 93,
          foodCategory: 'Vegetable',
          notes: 'Tossed with light olive oil spray'
        }
      ],
      totalCalories: 555,
      totalProtein: 60,
      totalCarbs: 50,
      totalFat: 12,
      totalFiber: 9,
      totalMicronutrients: { vitaminA_mcg: 98, vitaminC_mg: 75, calcium_mg: 110, iron_mg: 5.5, potassium_mg: 1148 },
      averageConfidence: 93,
      healthInsights: [
        'Excellent lean protein density supporting muscle recovery.',
        'Low glycemic index complex carbohydrates from whole quinoa.'
      ],
      dietaryFlags: ['High Protein', 'Gluten-Free', 'High Micronutrients'],
      notes: 'Post-workout lunch bowl',
      createdAt: todayLunchDate.toISOString()
    }
  ];
}

class Database {
  private data: DatabaseSchema = {
    users: [],
    meals: [],
    weightEntries: [],
    waterEntries: [],
    exerciseEntries: [],
    foodCatalog: [],
    recipes: []
  };

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(DB_FILE)) {
        const fileContent = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(fileContent);
        this.data = {
          users: parsed.users || [],
          meals: parsed.meals || [],
          weightEntries: parsed.weightEntries || [],
          waterEntries: parsed.waterEntries || [],
          exerciseEntries: parsed.exerciseEntries || [],
          foodCatalog: parsed.foodCatalog?.length ? parsed.foodCatalog : DEFAULT_FOOD_CATALOG,
          recipes: parsed.recipes || []
        };
        this.ensureTestUser();
      } else {
        this.seedInitialData();
        this.ensureTestUser();
        this.save();
      }
    } catch (err) {
      console.error('Error loading database, initializing fresh:', err);
      this.seedInitialData();
      this.ensureTestUser();
      this.save();
    }
  }

  private ensureTestUser(): void {
    const testEmail = 'testemail@gmail.com';
    const existing = this.data.users.find(u => u.email.toLowerCase() === testEmail);
    if (!existing) {
      const testPasswordHash = bcrypt.hashSync('123456@test', 10);
      const testUser: User = {
        id: 'usr_test_account',
        name: 'Test User',
        email: testEmail,
        passwordHash: testPasswordHash,
        profile: {
          age: 25,
          gender: 'male',
          heightCm: 175,
          weightKg: 70,
          currentWeightKg: 70,
          targetWeightKg: 68,
          activityLevel: 'moderate',
          fitnessGoal: 'maintain',
          dietPreference: 'no_preference',
          dietaryRestrictions: [],
          preferredUnits: 'metric',
          waterTargetMl: 2500,
          onboardingCompleted: true
        },
        goals: {
          dailyCalories: 2200,
          dailyProtein: 130,
          dailyCarbs: 240,
          dailyFat: 65,
          dailyFiber: 30,
          dailyWaterMl: 2500
        },
        settings: { ...DEFAULT_USER_SETTINGS },
        createdAt: new Date().toISOString()
      };
      this.data.users.push(testUser);
      this.save();
    }
  }

  private seedInitialData(): void {
    const demoPasswordHash = bcrypt.hashSync('demo123', 10);
    const demoUser: User = {
      id: 'usr_demo_101',
      name: 'Alex Rivera',
      email: 'demo@nutrivision.ai',
      passwordHash: demoPasswordHash,
      profile: {
        age: 26,
        gender: 'male',
        heightCm: 178,
        weightKg: 74,
        currentWeightKg: 74,
        targetWeightKg: 72,
        activityLevel: 'moderate',
        fitnessGoal: 'build_muscle',
        dietPreference: 'no_preference',
        dietaryRestrictions: [],
        preferredUnits: 'metric',
        waterTargetMl: 2800,
        onboardingCompleted: true
      },
      goals: {
        dailyCalories: 2200,
        dailyProtein: 140,
        dailyCarbs: 230,
        dailyFat: 65,
        dailyFiber: 30,
        dailyWaterMl: 2800
      },
      createdAt: new Date().toISOString()
    };

    const initialMeals = generateSeedMeals(demoUser.id);

    // Initial weight logs
    const now = new Date();
    const weightEntries: WeightEntry[] = [
      {
        id: 'wt_1',
        userId: demoUser.id,
        weightKg: 75.2,
        date: new Date(now.getTime() - 14 * 86400000).toISOString(),
        notes: 'Initial check-in'
      },
      {
        id: 'wt_2',
        userId: demoUser.id,
        weightKg: 74.8,
        date: new Date(now.getTime() - 7 * 86400000).toISOString(),
        notes: 'Mid-week weigh-in'
      },
      {
        id: 'wt_3',
        userId: demoUser.id,
        weightKg: 74.0,
        date: now.toISOString(),
        notes: 'Morning weigh-in'
      }
    ];

    // Initial water logs for today
    const waterEntries: WaterEntry[] = [
      { id: 'water_1', userId: demoUser.id, amountMl: 500, date: now.toISOString() },
      { id: 'water_2', userId: demoUser.id, amountMl: 750, date: now.toISOString() },
      { id: 'water_3', userId: demoUser.id, amountMl: 500, date: now.toISOString() }
    ];

    // Initial exercise log for today
    const exerciseEntries: ExerciseEntry[] = [
      {
        id: 'ex_1',
        userId: demoUser.id,
        type: 'running',
        durationMinutes: 30,
        caloriesBurned: 290,
        date: now.toISOString(),
        notes: 'Morning outdoor jogging'
      }
    ];

    this.data = {
      users: [demoUser],
      meals: [],
      weightEntries: [],
      waterEntries: [],
      exerciseEntries: [],
      foodCatalog: DEFAULT_FOOD_CATALOG,
      recipes: []
    };
  }

  public seedDemoDataForUser(userId: string): { mealsCount: number } {
    const initialMeals = generateSeedMeals(userId);
    this.data.meals.push(...initialMeals);

    const now = new Date();
    this.data.weightEntries.push(
      { id: `wt_${Date.now()}_1`, userId, weightKg: 75.2, date: new Date(now.getTime() - 14 * 86400000).toISOString(), notes: 'Initial check-in' },
      { id: `wt_${Date.now()}_2`, userId, weightKg: 74.8, date: new Date(now.getTime() - 7 * 86400000).toISOString(), notes: 'Mid-week weigh-in' },
      { id: `wt_${Date.now()}_3`, userId, weightKg: 74.0, date: now.toISOString(), notes: 'Morning weigh-in' }
    );

    this.data.waterEntries.push(
      { id: `w_${Date.now()}_1`, userId, amountMl: 500, date: now.toISOString() },
      { id: `w_${Date.now()}_2`, userId, amountMl: 750, date: now.toISOString() },
      { id: `w_${Date.now()}_3`, userId, amountMl: 500, date: now.toISOString() }
    );

    this.data.exerciseEntries.push(
      { id: `ex_${Date.now()}_1`, userId, type: 'running', durationMinutes: 30, caloriesBurned: 290, date: now.toISOString(), notes: 'Morning outdoor jogging' }
    );

    this.save();
    return { mealsCount: initialMeals.length };
  }

  private save(): void {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to write database file:', err);
    }
  }

  // --- Users ---
  public findUserById(id: string): User | undefined {
    return this.data.users.find(u => u.id === id);
  }

  public findUserByEmail(email: string): User | undefined {
    return this.data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  }

  public createUser(user: User): User {
    this.data.users.push(user);
    this.save();
    return user;
  }

  public updateUser(id: string, updates: Partial<User>): User | undefined {
    const index = this.data.users.findIndex(u => u.id === id);
    if (index === -1) return undefined;
    this.data.users[index] = { ...this.data.users[index], ...updates };
    this.save();
    return this.data.users[index];
  }

  public updateUserSettings(userId: string, updates: Partial<UserSettings>): UserSettings {
    const user = this.findUserById(userId);
    const current = user?.settings || { ...DEFAULT_USER_SETTINGS };
    const updated: UserSettings = {
      ...current,
      ...updates,
      units: {
        ...current.units,
        ...(updates.units || {}),
      },
      notifications: {
        ...current.notifications,
        ...(updates.notifications || {}),
      },
      nutrition: {
        ...current.nutrition,
        ...(updates.nutrition || {}),
      },
    };
    if (user) {
      user.settings = updated;
      this.save();
    }
    return updated;
  }

  public deleteUser(userId: string): boolean {
    const index = this.data.users.findIndex(u => u.id === userId);
    if (index === -1) return false;
    this.data.users.splice(index, 1);
    this.data.meals = this.data.meals.filter(m => m.userId !== userId);
    this.data.weightEntries = this.data.weightEntries.filter(w => w.userId !== userId);
    this.data.waterEntries = this.data.waterEntries.filter(w => w.userId !== userId);
    this.data.exerciseEntries = this.data.exerciseEntries.filter(e => e.userId !== userId);
    this.save();
    return true;
  }

  public clearUserData(userId: string): boolean {
    const user = this.findUserById(userId);
    if (!user) return false;
    this.data.meals = this.data.meals.filter(m => m.userId !== userId);
    this.data.weightEntries = this.data.weightEntries.filter(w => w.userId !== userId);
    this.data.waterEntries = this.data.waterEntries.filter(w => w.userId !== userId);
    this.data.exerciseEntries = this.data.exerciseEntries.filter(e => e.userId !== userId);
    if (user.isGuest) {
      user.profile = {
        preferredUnits: 'metric',
        onboardingCompleted: true,
      };
      user.goals = {
        dailyCalories: 2000,
        dailyProtein: 120,
        dailyCarbs: 250,
        dailyFat: 65,
        dailyFiber: 28,
        dailyWaterMl: 2500,
      };
      user.settings = { ...DEFAULT_USER_SETTINGS };
    }
    this.save();
    return true;
  }

  public deleteGuestSession(userId: string): boolean {
    const user = this.findUserById(userId);
    if (!user || !user.isGuest) return false;
    this.data.users = this.data.users.filter(u => u.id !== userId);
    this.data.meals = this.data.meals.filter(m => m.userId !== userId);
    this.data.weightEntries = this.data.weightEntries.filter(w => w.userId !== userId);
    this.data.waterEntries = this.data.waterEntries.filter(w => w.userId !== userId);
    this.data.exerciseEntries = this.data.exerciseEntries.filter(e => e.userId !== userId);
    this.save();
    return true;
  }

  // --- Meals ---
  public getMealsByUserId(userId: string, filter?: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'all', dateStr?: string): Meal[] {
    let meals = this.data.meals.filter(m => m.userId === userId);

    if (dateStr) {
      // Filter by specific day (YYYY-MM-DD)
      meals = meals.filter(m => m.date.startsWith(dateStr));
    } else if (filter && filter !== 'all') {
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfYesterday = new Date(startOfToday);
      startOfYesterday.setDate(startOfYesterday.getDate() - 1);
      const startOfWeek = new Date(startOfToday);
      startOfWeek.setDate(startOfWeek.getDate() - 7);
      const startOfMonth = new Date(startOfToday);
      startOfMonth.setDate(startOfMonth.getDate() - 30);

      meals = meals.filter(m => {
        const mealDate = new Date(m.date);
        if (filter === 'today') {
          return mealDate >= startOfToday;
        } else if (filter === 'yesterday') {
          return mealDate >= startOfYesterday && mealDate < startOfToday;
        } else if (filter === 'this_week') {
          return mealDate >= startOfWeek;
        } else if (filter === 'this_month') {
          return mealDate >= startOfMonth;
        }
        return true;
      });
    }

    return meals.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  public getMealById(id: string, userId: string): Meal | undefined {
    return this.data.meals.find(m => m.id === id && m.userId === userId);
  }

  public createMeal(meal: Meal): Meal {
    this.data.meals.unshift(meal);
    this.save();
    return meal;
  }

  public updateMeal(id: string, userId: string, updates: Partial<Meal>): Meal | undefined {
    const index = this.data.meals.findIndex(m => m.id === id && m.userId === userId);
    if (index === -1) return undefined;
    this.data.meals[index] = { ...this.data.meals[index], ...updates };
    this.save();
    return this.data.meals[index];
  }

  public deleteMeal(id: string, userId: string): boolean {
    const initialLen = this.data.meals.length;
    this.data.meals = this.data.meals.filter(m => !(m.id === id && m.userId === userId));
    const deleted = this.data.meals.length < initialLen;
    if (deleted) this.save();
    return deleted;
  }

  // --- Weight History ---
  public getWeightEntries(userId: string): WeightEntry[] {
    return this.data.weightEntries
      .filter(w => w.userId === userId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }

  public addWeightEntry(entry: WeightEntry): WeightEntry {
    this.data.weightEntries.push(entry);
    this.save();
    return entry;
  }

  public updateWeightEntry(id: string, userId: string, weightKg: number, notes?: string): WeightEntry | undefined {
    const index = this.data.weightEntries.findIndex(w => w.id === id && w.userId === userId);
    if (index === -1) return undefined;
    this.data.weightEntries[index] = {
      ...this.data.weightEntries[index],
      weightKg,
      notes: notes !== undefined ? notes : this.data.weightEntries[index].notes
    };
    this.save();
    return this.data.weightEntries[index];
  }

  public deleteWeightEntry(id: string, userId: string): boolean {
    const lenBefore = this.data.weightEntries.length;
    this.data.weightEntries = this.data.weightEntries.filter(w => !(w.id === id && w.userId === userId));
    const deleted = this.data.weightEntries.length < lenBefore;
    if (deleted) this.save();
    return deleted;
  }

  // --- Water Tracking ---
  public getWaterEntries(userId: string, dateStr?: string): WaterEntry[] {
    let entries = this.data.waterEntries.filter(w => w.userId === userId);
    if (dateStr) {
      entries = entries.filter(w => w.date.startsWith(dateStr));
    }
    return entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  public addWaterEntry(entry: WaterEntry): WaterEntry {
    this.data.waterEntries.push(entry);
    this.save();
    return entry;
  }

  public removeWaterEntry(userId: string, dateStr: string, amountMl: number = 250): boolean {
    const index = this.data.waterEntries.findIndex(w => w.userId === userId && w.date.startsWith(dateStr));
    if (index !== -1) {
      if (this.data.waterEntries[index].amountMl <= amountMl) {
        this.data.waterEntries.splice(index, 1);
      } else {
        this.data.waterEntries[index].amountMl -= amountMl;
      }
      this.save();
      return true;
    }
    return false;
  }

  // --- Exercise Tracking ---
  public getExerciseEntries(userId: string, dateStr?: string): ExerciseEntry[] {
    let entries = this.data.exerciseEntries.filter(e => e.userId === userId);
    if (dateStr) {
      entries = entries.filter(e => e.date.startsWith(dateStr));
    }
    return entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  public addExerciseEntry(entry: ExerciseEntry): ExerciseEntry {
    this.data.exerciseEntries.push(entry);
    this.save();
    return entry;
  }

  public deleteExerciseEntry(id: string, userId: string): boolean {
    const lenBefore = this.data.exerciseEntries.length;
    this.data.exerciseEntries = this.data.exerciseEntries.filter(e => !(e.id === id && e.userId === userId));
    const deleted = this.data.exerciseEntries.length < lenBefore;
    if (deleted) this.save();
    return deleted;
  }

  // --- Searchable Food Catalog & Barcodes ---
  public searchFoodCatalog(query: string, category?: string): DatabaseFood[] {
    const q = query.toLowerCase().trim();
    return this.data.foodCatalog.filter(food => {
      const matchesQ = !q ||
        food.name.toLowerCase().includes(q) ||
        (food.brand && food.brand.toLowerCase().includes(q)) ||
        (food.barcode && food.barcode.includes(q));
      const matchesCat = !category || category === 'All' || food.category.toLowerCase() === category.toLowerCase();
      return matchesQ && matchesCat;
    });
  }

  public findFoodByBarcode(barcode: string): DatabaseFood | undefined {
    return this.data.foodCatalog.find(food => food.barcode === barcode.trim());
  }

  public addFoodToCatalog(food: DatabaseFood): DatabaseFood {
    this.data.foodCatalog.unshift(food);
    this.save();
    return food;
  }

  // --- Custom Recipes ---
  public getRecipes(userId: string): Recipe[] {
    return (this.data.recipes || []).filter(r => r.userId === userId);
  }

  public createRecipe(recipe: Recipe): Recipe {
    if (!this.data.recipes) this.data.recipes = [];
    this.data.recipes.unshift(recipe);
    this.save();
    return recipe;
  }

  public deleteRecipe(id: string, userId: string): boolean {
    if (!this.data.recipes) return false;
    const lenBefore = this.data.recipes.length;
    this.data.recipes = this.data.recipes.filter(r => !(r.id === id && r.userId === userId));
    const deleted = this.data.recipes.length < lenBefore;
    if (deleted) this.save();
    return deleted;
  }
}

export const db = new Database();
