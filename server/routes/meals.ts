import { Router, Response } from 'express';
import { db, Meal, FoodItem, MicronutrientData } from '../db.js';
import { requireAuth, optionalAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { analyzeFoodImage } from '../gemini.js';

export const mealsRouter = Router();

// POST /api/food/analyze or /api/analyze - AI Food Recognition
const handleFoodAnalyze = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { image, mimeType } = req.body;

    if (!image) {
      return res.status(400).json({ error: 'Please upload or capture an image to analyze.' });
    }

    const analysis = await analyzeFoodImage(image, mimeType || 'image/jpeg');
    res.json(analysis);
  } catch (error: any) {
    const errorMsg = error?.message || 'Unable to analyze this image.';
    console.warn('Image analysis route encountered issue:', errorMsg.slice(0, 150));
    res.status(500).json({
      error: errorMsg,
      details: errorMsg,
    });
  }
};

mealsRouter.post('/food/analyze', optionalAuth, handleFoodAnalyze);
mealsRouter.post('/analyze', optionalAuth, handleFoodAnalyze);

// POST /api/demo/seed - Explicitly populate sample demo data ONLY when user requests it for presentation
mealsRouter.post('/demo/seed', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const result = db.seedDemoDataForUser(req.user.id);
    res.json({
      message: 'Demo presentation data loaded successfully.',
      ...result,
    });
  } catch (err: any) {
    console.error('Error seeding demo data:', err);
    res.status(500).json({ error: 'Failed to seed demo data' });
  }
});

// GET /api/food/search - Searchable Food Database
mealsRouter.get('/food/search', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const q = (req.query.q as string) || '';
    const category = (req.query.category as string) || 'All';
    const results = db.searchFoodCatalog(q, category);
    res.json({ results, count: results.length });
  } catch (err: any) {
    console.error('Error in food search:', err);
    res.status(500).json({ error: 'Failed to search foods' });
  }
});

// GET /api/food/barcode/:code - Barcode Lookup with Fallback
mealsRouter.get('/food/barcode/:code', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const barcode = req.params.code;
    const food = db.findFoodByBarcode(barcode);

    if (food) {
      return res.json({ found: true, food });
    }

    return res.status(404).json({
      found: false,
      message: `Barcode ${barcode} not found in database. You can manually enter food details or scan a photo.`,
    });
  } catch (err: any) {
    console.error('Barcode lookup error:', err);
    res.status(500).json({ error: 'Barcode lookup failed' });
  }
});

// GET /api/food/recent - Recently & Frequently Eaten Foods
mealsRouter.get('/food/recent', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const userMeals = db.getMealsByUserId(req.user.id, 'all');
    const foodFreqMap = new Map<string, { count: number; item: FoodItem }>();

    userMeals.forEach(meal => {
      (meal.detectedFoods || []).forEach(food => {
        const key = food.name.toLowerCase().trim();
        const existing = foodFreqMap.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          foodFreqMap.set(key, { count: 1, item: food });
        }
      });
    });

    const frequent = Array.from(foodFreqMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map(entry => entry.item);

    const recentItems: FoodItem[] = [];
    const seenNames = new Set<string>();

    for (const meal of userMeals) {
      for (const food of meal.detectedFoods || []) {
        const key = food.name.toLowerCase().trim();
        if (!seenNames.has(key)) {
          seenNames.add(key);
          recentItems.push(food);
          if (recentItems.length >= 8) break;
        }
      }
      if (recentItems.length >= 8) break;
    }

    res.json({ frequent, recent: recentItems });
  } catch (err: any) {
    console.error('Error fetching recent foods:', err);
    res.status(500).json({ error: 'Failed to fetch recent foods' });
  }
});

// POST /api/meals - Save Meal to Database
mealsRouter.post('/meals', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const {
      mealTitle,
      mealType,
      date,
      image,
      detectedFoods,
      totalCalories,
      totalProtein,
      totalCarbs,
      totalFat,
      totalFiber,
      totalMicronutrients,
      averageConfidence,
      healthInsights,
      dietaryFlags,
      notes,
    } = req.body;

    if (!detectedFoods || !Array.isArray(detectedFoods) || detectedFoods.length === 0) {
      return res.status(400).json({ error: 'A meal must contain at least one food item.' });
    }

    const computedCalories = detectedFoods.reduce((acc, it) => acc + (Number(it.calories) || 0), 0);
    const computedProtein = Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.protein) || 0), 0) * 10) / 10;
    const computedCarbs = Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.carbs) || 0), 0) * 10) / 10;
    const computedFat = Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.fat) || 0), 0) * 10) / 10;
    const computedFiber = Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.fiber) || 0), 0) * 10) / 10;

    const computedMicros: MicronutrientData = {
      vitaminA_mcg: Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.micronutrients?.vitaminA_mcg) || 0), 0)),
      vitaminC_mg: Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.micronutrients?.vitaminC_mg) || 0), 0) * 10) / 10,
      calcium_mg: Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.micronutrients?.calcium_mg) || 0), 0)),
      iron_mg: Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.micronutrients?.iron_mg) || 0), 0) * 10) / 10,
      potassium_mg: Math.round(detectedFoods.reduce((acc, it) => acc + (Number(it.micronutrients?.potassium_mg) || 0), 0)),
    };

    const computedAvgConf = Math.round(
      detectedFoods.reduce((acc, it) => acc + (Number(it.confidence) || 80), 0) / detectedFoods.length
    );

    const newMeal: Meal = {
      id: `meal_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      userId: req.user.id,
      mealTitle: mealTitle?.trim() || 'Logged Meal',
      mealType: mealType || 'lunch',
      date: date ? new Date(date).toISOString() : new Date().toISOString(),
      image: image || '',
      detectedFoods: detectedFoods.map((f: any, idx: number) => ({
        id: f.id || `item_${Date.now()}_${idx}`,
        name: f.name || 'Food Item',
        portion: f.portion || `${f.portionGrams || 100} g`,
        portionGrams: Number(f.portionGrams) || 100,
        calories: Math.round(Number(f.calories) || 0),
        protein: Math.round((Number(f.protein) || 0) * 10) / 10,
        carbs: Math.round((Number(f.carbs) || 0) * 10) / 10,
        fat: Math.round((Number(f.fat) || 0) * 10) / 10,
        fiber: Math.round((Number(f.fiber) || 0) * 10) / 10,
        micronutrients: {
          vitaminA_mcg: Math.round(Number(f.micronutrients?.vitaminA_mcg) || 0),
          vitaminC_mg: Math.round((Number(f.micronutrients?.vitaminC_mg) || 0) * 10) / 10,
          calcium_mg: Math.round(Number(f.micronutrients?.calcium_mg) || 0),
          iron_mg: Math.round((Number(f.micronutrients?.iron_mg) || 0) * 10) / 10,
          potassium_mg: Math.round(Number(f.micronutrients?.potassium_mg) || 0),
        },
        confidence: Math.round(Number(f.confidence) || 85),
        foodCategory: f.foodCategory || 'General',
        notes: f.notes || '',
      })),
      totalCalories: totalCalories !== undefined ? Number(totalCalories) : computedCalories,
      totalProtein: totalProtein !== undefined ? Number(totalProtein) : computedProtein,
      totalCarbs: totalCarbs !== undefined ? Number(totalCarbs) : computedCarbs,
      totalFat: totalFat !== undefined ? Number(totalFat) : computedFat,
      totalFiber: totalFiber !== undefined ? Number(totalFiber) : computedFiber,
      totalMicronutrients: totalMicronutrients || computedMicros,
      averageConfidence: averageConfidence !== undefined ? Number(averageConfidence) : computedAvgConf,
      healthInsights: Array.isArray(healthInsights) ? healthInsights : [],
      dietaryFlags: Array.isArray(dietaryFlags) ? dietaryFlags : [],
      notes: notes || '',
      createdAt: new Date().toISOString(),
    };

    const savedMeal = db.createMeal(newMeal);
    res.status(201).json({
      message: 'Meal saved successfully',
      meal: savedMeal,
    });
  } catch (error: any) {
    console.error('Error saving meal:', error);
    res.status(500).json({ error: 'Internal server error while saving meal.' });
  }
});

// GET /api/meals - List user's meals with filter or specific date
mealsRouter.get('/meals', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const filter = req.query.filter as 'today' | 'yesterday' | 'this_week' | 'this_month' | 'all' | undefined;
    const dateStr = req.query.date as string | undefined;

    const meals = db.getMealsByUserId(req.user.id, filter, dateStr);
    res.json({ meals, count: meals.length });
  } catch (error: any) {
    console.error('Error fetching meals:', error);
    res.status(500).json({ error: 'Internal server error fetching meals.' });
  }
});

// GET /api/meals/:id
mealsRouter.get('/meals/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const meal = db.getMealById(req.params.id, req.user.id);
    if (!meal) {
      return res.status(404).json({ error: 'Meal not found' });
    }

    res.json({ meal });
  } catch (error: any) {
    console.error('Error fetching meal:', error);
    res.status(500).json({ error: 'Internal server error fetching meal.' });
  }
});

// PUT /api/meals/:id - Update meal
mealsRouter.put('/meals/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { mealTitle, mealType, detectedFoods, notes } = req.body;
    const existing = db.getMealById(req.params.id, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Meal not found' });
    }

    const updatedFoods: FoodItem[] = (detectedFoods || existing.detectedFoods).map((f: any, idx: number) => ({
      id: f.id || `item_${Date.now()}_${idx}`,
      name: f.name || 'Food Item',
      portion: f.portion || `${f.portionGrams || 100} g`,
      portionGrams: Number(f.portionGrams) || 100,
      calories: Math.round(Number(f.calories) || 0),
      protein: Math.round((Number(f.protein) || 0) * 10) / 10,
      carbs: Math.round((Number(f.carbs) || 0) * 10) / 10,
      fat: Math.round((Number(f.fat) || 0) * 10) / 10,
      fiber: Math.round((Number(f.fiber) || 0) * 10) / 10,
      micronutrients: f.micronutrients || {},
      confidence: Math.round(Number(f.confidence) || 90),
      foodCategory: f.foodCategory || 'General',
      notes: f.notes || '',
    }));

    const computedCalories = updatedFoods.reduce((acc, it) => acc + it.calories, 0);
    const computedProtein = Math.round(updatedFoods.reduce((acc, it) => acc + it.protein, 0) * 10) / 10;
    const computedCarbs = Math.round(updatedFoods.reduce((acc, it) => acc + it.carbs, 0) * 10) / 10;
    const computedFat = Math.round(updatedFoods.reduce((acc, it) => acc + it.fat, 0) * 10) / 10;
    const computedFiber = Math.round(updatedFoods.reduce((acc, it) => acc + (it.fiber || 0), 0) * 10) / 10;

    const updated = db.updateMeal(req.params.id, req.user.id, {
      mealTitle: mealTitle ? mealTitle.trim() : existing.mealTitle,
      mealType: mealType || existing.mealType,
      detectedFoods: updatedFoods,
      totalCalories: computedCalories,
      totalProtein: computedProtein,
      totalCarbs: computedCarbs,
      totalFat: computedFat,
      totalFiber: computedFiber,
      notes: notes !== undefined ? notes : existing.notes,
    });

    res.json({
      message: 'Meal updated successfully',
      meal: updated,
    });
  } catch (error: any) {
    console.error('Error updating meal:', error);
    res.status(500).json({ error: 'Internal server error updating meal.' });
  }
});

// DELETE /api/meals/:id
mealsRouter.delete('/meals/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const success = db.deleteMeal(req.params.id, req.user.id);
    if (!success) {
      return res.status(404).json({ error: 'Meal not found or already deleted' });
    }

    res.json({ message: 'Meal deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting meal:', error);
    res.status(500).json({ error: 'Internal server error deleting meal.' });
  }
});
