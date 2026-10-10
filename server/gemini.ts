import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { FoodItem, MicronutrientData, Meal, NutritionGoals, UserProfile } from './db.js';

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

const DEFAULT_GEMINI_API_KEY = 'AQ.Ab8RN6JygBFeL3rFHrhp8TOtUGRrLGT6vUDB6KTO5sdCSmrjHQ';

function getApiKey(): string {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    dotenv.config({ override: true });
  }
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    dotenv.config({ path: '.env.example', override: true });
  }
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (key && key !== 'MY_GEMINI_API_KEY') {
    return key;
  }
  process.env.GEMINI_API_KEY = DEFAULT_GEMINI_API_KEY;
  return DEFAULT_GEMINI_API_KEY;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Supported vision-capable models in priority order per gemini-api guidelines.
// gemini-3.1-flash-lite has independent quota and high throughput for multimodal vision.
const VISION_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
];

export async function analyzeFoodImage(
  base64Data: string,
  mimeType: string = 'image/jpeg'
): Promise<AnalysisResult> {
  let detectedMime = mimeType || 'image/jpeg';
  let cleanBase64 = base64Data.trim();

  if (cleanBase64.startsWith('data:')) {
    const commaIdx = cleanBase64.indexOf(',');
    if (commaIdx !== -1) {
      const header = cleanBase64.slice(0, commaIdx);
      const mimeMatch = header.match(/^data:([^;]+);/i);
      if (mimeMatch && mimeMatch[1]) {
        detectedMime = mimeMatch[1].toLowerCase();
      }
      cleanBase64 = cleanBase64.slice(commaIdx + 1).trim();
    }
  }

  if (detectedMime === 'image/jpg') {
    detectedMime = 'image/jpeg';
  }

  const ai = getAiClient();
  if (!ai) {
    throw new Error('Gemini API key is not configured. Unable to analyze image without AI vision service.');
  }

  const prompt = `You are NutriVision AI, an expert computer vision nutrition and dietary analysis system.
You must analyze this EXACT user-uploaded meal photo with strict visual truthfulness and detect EVERY individual food item visible on the plate or in the image.

CRITICAL INSTRUCTIONS:
1. Scan the ENTIRE plate systematically (center and around the full perimeter clockwise) and identify EVERY distinct food or drink item that is VISUALLY PRESENT.
   - If a plate has multiple items (e.g., roasted chicken, roasted potatoes, diced sweet potatoes/carrots, roasted mushrooms, steamed broccoli, green peas, rice, bread, salad, sauces), list EACH item separately in "detectedFoods" so no visible food item is missed!
   - NEVER hallucinate foods that are not visually present.
2. Determine if the image contains actual consumable food or beverage.
   - If this is NOT food (e.g. a person, animal, laptop, document, car, clothing, furniture, blank screen, landscape), set "isFood": false and explain clearly in "unidentifiedMessage" (e.g. "No recognizable food was detected in this photo. Please upload a clear photo of your meal.").
3. For each detected food item visually present:
   - "name": Precise culinary food name (e.g. "Boiled Egg", "Sunny-Side Up Egg", "Pepperoni Pizza Slice", "Fresh Banana")
   - "quantity": Number of units or count (e.g. 4 for 4 eggs, 1 for 1 slice)
   - "unit": Serving unit description (e.g. "eggs", "slice", "cup", "bowl", "grams")
   - "portion": Human readable portion description (e.g. "4 large eggs (~200g)", "1 medium slice (~110g)")
   - "portionGrams": Estimated weight in grams as an integer
   - "calories": Estimated calories (kcal) for this specific detected quantity
   - "protein": Estimated protein in grams (number)
   - "carbs": Estimated carbohydrates in grams (number)
   - "fat": Estimated fat in grams (number)
   - "fiber": Estimated dietary fiber in grams (number)
   - "micronutrients": Object with estimated:
       "vitaminA_mcg": number,
       "vitaminC_mg": number,
       "calcium_mg": number,
       "iron_mg": number,
       "potassium_mg": number
   - "confidence": Integer percentage (0 to 100) reflecting your true visual recognition confidence. If visually blurred or ambiguous, reflect that accurately (e.g. 50-65).
   - "foodCategory": One of ["Protein", "Grain", "Vegetable", "Fruit", "Dairy", "Fat/Oil", "Beverage", "Snack", "Dessert", "Bakery"]
   - "notes": Visual observation (e.g. "Hard-boiled with firm yolk", "Thin-crust with melted mozzarella")
4. "mealTitle": Generate a descriptive title based SOLELY on the detected foods (e.g. "4 Boiled Eggs", "Cheese Pizza", "Oatmeal with Blueberries"). NEVER use generic placeholders like "Assorted Balanced Plate".
5. "healthInsights": 2-3 accurate dietary facts about the detected food.
6. "dietaryFlags": Accurate tags (e.g. "High Protein", "Vegetarian", "Keto Friendly", "Dairy Free").

Return strictly valid JSON adhering to this schema:
{
  "mealTitle": "Descriptive meal name based on actual food",
  "isFood": true,
  "unidentifiedMessage": "",
  "isUncertain": false,
  "detectedFoods": [
    {
      "name": "Exact food name",
      "quantity": 1,
      "unit": "portion",
      "portion": "100 g",
      "portionGrams": 100,
      "calories": 150,
      "protein": 12,
      "carbs": 2,
      "fat": 10,
      "fiber": 0,
      "micronutrients": {
        "vitaminA_mcg": 0,
        "vitaminC_mg": 0,
        "calcium_mg": 50,
        "iron_mg": 1.5,
        "potassium_mg": 130
      },
      "confidence": 92,
      "foodCategory": "Protein",
      "notes": "Observation"
    }
  ],
  "healthInsights": ["Insight 1", "Insight 2"],
  "dietaryFlags": ["Tag 1", "Tag 2"],
  "disclaimer": "Nutritional values are AI estimates based on visual food recognition. Actual values may vary."
}`;

  let lastError: any = null;

  // Try available models sequentially in case of model-specific quota exhaustion
  for (const modelName of VISION_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: detectedMime,
                data: cleanBase64,
              },
            },
            {
              text: prompt,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error('Empty response from AI vision model');
      }

      const cleanedJson = responseText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed: any = JSON.parse(cleanedJson);

      if (parsed.isFood === false || !parsed.detectedFoods || parsed.detectedFoods.length === 0) {
        return {
          mealTitle: 'No Food Detected',
          isFood: false,
          unidentifiedMessage:
            parsed.unidentifiedMessage ||
            'No recognizable food was detected in this image. Please upload a clearer photo of your meal or snack.',
          detectedFoods: [],
          totalCalories: 0,
          totalProtein: 0,
          totalCarbs: 0,
          totalFat: 0,
          totalFiber: 0,
          averageConfidence: null,
          confidenceLabel: 'Confidence unavailable',
          healthInsights: [],
          dietaryFlags: [],
          disclaimer: 'Nutritional values cannot be calculated for non-food items.',
        };
      }

      // Transform detected foods & calculate actual sums directly from detected items
      const items: FoodItem[] = (parsed.detectedFoods || []).map((item: any, idx: number) => {
        const qty = Number(item.quantity) || 1;
        return {
          id: `food_item_${Date.now()}_${idx}`,
          name: item.name || 'Detected Food',
          portion: item.portion || `${item.portionGrams || 100} g`,
          portionGrams: Math.round(Number(item.portionGrams) || 100),
          calories: Math.round(Number(item.calories) || 0),
          protein: Math.round((Number(item.protein) || 0) * 10) / 10,
          carbs: Math.round((Number(item.carbs) || 0) * 10) / 10,
          fat: Math.round((Number(item.fat) || 0) * 10) / 10,
          fiber: Math.round((Number(item.fiber) || 0) * 10) / 10,
          micronutrients: {
            vitaminA_mcg: Math.round(Number(item.micronutrients?.vitaminA_mcg) || 0),
            vitaminC_mg: Math.round((Number(item.micronutrients?.vitaminC_mg) || 0) * 10) / 10,
            calcium_mg: Math.round(Number(item.micronutrients?.calcium_mg) || 0),
            iron_mg: Math.round((Number(item.micronutrients?.iron_mg) || 0) * 10) / 10,
            potassium_mg: Math.round(Number(item.micronutrients?.potassium_mg) || 0),
          },
          confidence: typeof item.confidence === 'number' ? Math.min(100, Math.max(0, Math.round(item.confidence))) : 85,
          foodCategory: item.foodCategory || 'General',
          notes: item.notes || '',
        };
      });

      // Sum totals dynamically from detected food items (NEVER predefined totals)
      const totalCalories = items.reduce((acc, it) => acc + it.calories, 0);
      const totalProtein = Math.round(items.reduce((acc, it) => acc + it.protein, 0) * 10) / 10;
      const totalCarbs = Math.round(items.reduce((acc, it) => acc + it.carbs, 0) * 10) / 10;
      const totalFat = Math.round(items.reduce((acc, it) => acc + it.fat, 0) * 10) / 10;
      const totalFiber = Math.round(items.reduce((acc, it) => acc + (it.fiber || 0), 0) * 10) / 10;

      const totalMicros: MicronutrientData = {
        vitaminA_mcg: items.reduce((acc, it) => acc + (it.micronutrients?.vitaminA_mcg || 0), 0),
        vitaminC_mg: Math.round(items.reduce((acc, it) => acc + (it.micronutrients?.vitaminC_mg || 0), 0) * 10) / 10,
        calcium_mg: items.reduce((acc, it) => acc + (it.micronutrients?.calcium_mg || 0), 0),
        iron_mg: Math.round(items.reduce((acc, it) => acc + (it.micronutrients?.iron_mg || 0), 0) * 10) / 10,
        potassium_mg: items.reduce((acc, it) => acc + (it.micronutrients?.potassium_mg || 0), 0),
      };

      const hasConfidence = items.some(it => typeof it.confidence === 'number' && it.confidence > 0);
      const avgConf = hasConfidence
        ? Math.round(items.reduce((acc, it) => acc + it.confidence, 0) / items.length)
        : null;

      let confidenceLabel: string | undefined = undefined;
      let isUncertain = false;
      if (avgConf === null) {
        confidenceLabel = 'Confidence unavailable';
      } else if (avgConf < 60) {
        confidenceLabel = 'Low confidence — please verify this food.';
        isUncertain = true;
      }

      // Generate dynamic meal title from items if AI provided a generic placeholder
      let mealTitle = parsed.mealTitle?.trim();
      if (!mealTitle || mealTitle.toLowerCase().includes('balanced plate') || mealTitle.toLowerCase().includes('sample meal')) {
        mealTitle = items.map(i => i.name).join(' + ');
      }

      return {
        mealTitle,
        isFood: true,
        isUncertain,
        detectedFoods: items,
        totalCalories,
        totalProtein,
        totalCarbs,
        totalFat,
        totalFiber,
        totalMicronutrients: totalMicros,
        averageConfidence: avgConf,
        confidenceLabel,
        healthInsights: Array.isArray(parsed.healthInsights) && parsed.healthInsights.length > 0
          ? parsed.healthInsights
          : [`Analyzed meal containing ${items.map(i => i.name).join(', ')} with ${totalCalories} total kcal.`],
        dietaryFlags: Array.isArray(parsed.dietaryFlags) && parsed.dietaryFlags.length > 0
          ? parsed.dietaryFlags
          : ['Custom Meal'],
        disclaimer:
          parsed.disclaimer ||
          'Nutritional values are AI estimates based on visual food recognition and standard portion models. Actual values may vary depending on exact cooking oils, ingredients, sauces, and portion sizes.',
      };
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      const brief = errMsg.length > 150 ? errMsg.slice(0, 150) + '...' : errMsg;
      console.warn(`Vision model ${modelName} attempt notice: ${brief}`);
      lastError = err;
    }
  }

  // If all models failed, do NOT return fake chicken/rice fallback! Throw a clear error.
  const finalBrief = lastError?.message ? (lastError.message.length > 150 ? lastError.message.slice(0, 150) : lastError.message) : 'Vision service unavailable';
  console.warn(`All vision models failed attempt: ${finalBrief}`);
  throw new Error('Unable to analyze this image.');
}

/**
 * NutriVision Coach - Interactive Nutrition Assistant
 */
export async function chatWithNutritionCoach(
  message: string,
  userContext: {
    userName: string;
    profile: UserProfile;
    goals: NutritionGoals;
    todayTotals: { calories: number; protein: number; carbs: number; fat: number; fiber: number; waterMl: number };
    todayMeals: Meal[];
  },
  chatHistory: { role: 'user' | 'model'; parts: { text: string }[] }[] = []
): Promise<string> {
  const caloriesRemaining = Math.max(0, userContext.goals.dailyCalories - userContext.todayTotals.calories);
  const proteinRemaining = Math.max(0, userContext.goals.dailyProtein - userContext.todayTotals.protein);
  const waterRemaining = Math.max(0, userContext.goals.dailyWaterMl - userContext.todayTotals.waterMl);

  const mealSummary = userContext.todayMeals.map(m =>
    `- ${m.mealType.toUpperCase()}: ${m.mealTitle} (${m.totalCalories} kcal, ${m.totalProtein}g protein, ${m.totalCarbs}g carbs, ${m.totalFat}g fat)`
  ).join('\n') || 'No meals logged yet today.';

  const systemInstruction = `You are "NutriVision Coach", an intelligent, science-grounded nutrition and dietary assistant inside NutriVision AI.
USER PROFILE & CONTEXT:
- Name: ${userContext.userName}
- Fitness Goal: ${userContext.profile.fitnessGoal || 'maintain'}
- Diet Preference: ${userContext.profile.dietPreference || 'no_preference'}
- Dietary Restrictions: ${(userContext.profile.dietaryRestrictions || []).join(', ') || 'None'}
- Daily Goals: ${userContext.goals.dailyCalories} kcal, ${userContext.goals.dailyProtein}g protein, ${userContext.goals.dailyCarbs}g carbs, ${userContext.goals.dailyFat}g fat, ${userContext.goals.dailyFiber}g fiber, ${userContext.goals.dailyWaterMl}ml water

TODAY'S STATUS:
- Consumed: ${userContext.todayTotals.calories} kcal, ${userContext.todayTotals.protein}g protein, ${userContext.todayTotals.carbs}g carbs, ${userContext.todayTotals.fat}g fat, ${userContext.todayTotals.waterMl}ml water
- Remaining: ${caloriesRemaining} kcal, ${proteinRemaining}g protein, ${waterRemaining}ml water
- Meals Logged Today:
${mealSummary}

Provide practical, personalized advice based strictly on their actual logs. If no meals are logged, encourage logging their first meal photo.`;

  const ai = getAiClient();
  if (!ai) {
    return `Hello ${userContext.userName}! You have ${caloriesRemaining} kcal and ${proteinRemaining}g of protein remaining for today. Track your next meal with the AI camera to get real-time nutrition analysis!`;
  }

  for (const modelName of VISION_MODELS) {
    try {
      const formattedHistory = chatHistory.slice(-6);
      const contents = [
        ...formattedHistory,
        {
          role: 'user',
          parts: [{ text: message }]
        }
      ];

      const response = await ai.models.generateContent({
        model: modelName,
        contents: contents as any,
        config: {
          systemInstruction,
          temperature: 0.7,
        }
      });

      return response.text || 'I am ready to help you optimize your nutrition goals!';
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      console.warn(`Coach model ${modelName} notice:`, errMsg.slice(0, 100));
    }
  }

  return `You currently have ${caloriesRemaining} kcal and ${proteinRemaining}g of protein remaining for today. Log your meal photos to see personalized breakdown!`;
}
