import { Router, Response } from 'express';
import { db } from '../db.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';

export const dashboardRouter = Router();

// GET /api/dashboard
dashboardRouter.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = req.user.id;
    const goals = req.user.goals;
    const todayDateStr = new Date().toISOString().split('T')[0];

    // Get today's meals
    const todayMeals = db.getMealsByUserId(userId, 'today');
    const allRecentMeals = db.getMealsByUserId(userId, 'this_week');

    // Aggregate today's macros & micros
    const todayTotals = todayMeals.reduce(
      (acc, meal) => {
        acc.calories += meal.totalCalories;
        acc.protein += meal.totalProtein;
        acc.carbs += meal.totalCarbs;
        acc.fat += meal.totalFat;
        acc.fiber += meal.totalFiber || 0;

        if (meal.totalMicronutrients) {
          acc.micronutrients.vitaminA_mcg += meal.totalMicronutrients.vitaminA_mcg || 0;
          acc.micronutrients.vitaminC_mg += meal.totalMicronutrients.vitaminC_mg || 0;
          acc.micronutrients.calcium_mg += meal.totalMicronutrients.calcium_mg || 0;
          acc.micronutrients.iron_mg += meal.totalMicronutrients.iron_mg || 0;
          acc.micronutrients.potassium_mg += meal.totalMicronutrients.potassium_mg || 0;
        }
        return acc;
      },
      {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        fiber: 0,
        micronutrients: {
          vitaminA_mcg: 0,
          vitaminC_mg: 0,
          calcium_mg: 0,
          iron_mg: 0,
          potassium_mg: 0,
        }
      }
    );

    todayTotals.protein = Math.round(todayTotals.protein * 10) / 10;
    todayTotals.carbs = Math.round(todayTotals.carbs * 10) / 10;
    todayTotals.fat = Math.round(todayTotals.fat * 10) / 10;
    todayTotals.fiber = Math.round(todayTotals.fiber * 10) / 10;
    todayTotals.micronutrients.vitaminC_mg = Math.round(todayTotals.micronutrients.vitaminC_mg * 10) / 10;
    todayTotals.micronutrients.iron_mg = Math.round(todayTotals.micronutrients.iron_mg * 10) / 10;

    // Water data
    const todayWaterEntries = db.getWaterEntries(userId, todayDateStr);
    const waterConsumedMl = todayWaterEntries.reduce((sum, w) => sum + w.amountMl, 0);
    const waterTargetMl = goals.dailyWaterMl || 2500;

    // Exercise data
    const todayExerciseEntries = db.getExerciseEntries(userId, todayDateStr);
    const exerciseCaloriesBurned = todayExerciseEntries.reduce((sum, e) => sum + e.caloriesBurned, 0);
    const exerciseDurationMinutes = todayExerciseEntries.reduce((sum, e) => sum + e.durationMinutes, 0);

    // Weight data
    const weightEntries = db.getWeightEntries(userId);
    const currentWeight = weightEntries.length
      ? weightEntries[weightEntries.length - 1].weightKg
      : (req.user.profile?.currentWeightKg || req.user.profile?.weightKg || null);
    const targetWeight = req.user.profile?.targetWeightKg || null;
    const heightM = req.user.profile?.heightCm ? req.user.profile.heightCm / 100 : null;
    const bmi = currentWeight && heightM ? Math.round((currentWeight / (heightM * heightM)) * 10) / 10 : null;

    // Meal type breakdown for today
    const mealBreakdown = {
      breakfast: { calories: 0, protein: 0, count: 0, meals: [] as any[] },
      lunch: { calories: 0, protein: 0, count: 0, meals: [] as any[] },
      dinner: { calories: 0, protein: 0, count: 0, meals: [] as any[] },
      snack: { calories: 0, protein: 0, count: 0, meals: [] as any[] },
    };

    todayMeals.forEach(meal => {
      const type = (meal.mealType || 'snack').toLowerCase() as keyof typeof mealBreakdown;
      if (mealBreakdown[type]) {
        mealBreakdown[type].calories += meal.totalCalories;
        mealBreakdown[type].protein += meal.totalProtein;
        mealBreakdown[type].count += 1;
        mealBreakdown[type].meals.push({
          id: meal.id,
          title: meal.mealTitle,
          calories: meal.totalCalories,
          protein: meal.totalProtein,
          foodsCount: meal.detectedFoods?.length || 0,
          foods: (meal.detectedFoods || []).map(f => f.name),
        });
      }
    });

    // 7-day trend
    const now = new Date();
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });

      const dayMeals = allRecentMeals.filter(m => m.date.startsWith(dateStr));
      const dayCalories = dayMeals.reduce((sum, m) => sum + m.totalCalories, 0);
      const dayProtein = Math.round(dayMeals.reduce((sum, m) => sum + m.totalProtein, 0));

      last7Days.push({
        date: dateStr,
        day: dayLabel,
        calories: dayCalories,
        protein: dayProtein,
        mealCount: dayMeals.length,
      });
    }

    // Macro percentage
    const totalGrams = todayTotals.protein * 4 + todayTotals.carbs * 4 + todayTotals.fat * 9;
    const macroDistribution = totalGrams > 0
      ? {
          proteinPercent: Math.round(((todayTotals.protein * 4) / totalGrams) * 100),
          carbsPercent: Math.round(((todayTotals.carbs * 4) / totalGrams) * 100),
          fatPercent: Math.round(((todayTotals.fat * 9) / totalGrams) * 100),
        }
      : { proteinPercent: 30, carbsPercent: 45, fatPercent: 25 };

    res.json({
      todayTotals,
      goals,
      progress: {
        caloriesPercent: Math.min(100, Math.round((todayTotals.calories / (goals.dailyCalories || 2000)) * 100)),
        proteinPercent: Math.min(100, Math.round((todayTotals.protein / (goals.dailyProtein || 120)) * 100)),
        carbsPercent: Math.min(100, Math.round((todayTotals.carbs / (goals.dailyCarbs || 250)) * 100)),
        fatPercent: Math.min(100, Math.round((todayTotals.fat / (goals.dailyFat || 65)) * 100)),
        fiberPercent: Math.min(100, Math.round((todayTotals.fiber / (goals.dailyFiber || 28)) * 100)),
        waterPercent: Math.min(100, Math.round((waterConsumedMl / waterTargetMl) * 100)),
      },
      caloriesRemaining: Math.max(0, goals.dailyCalories - todayTotals.calories + exerciseCaloriesBurned),
      water: {
        consumedMl: waterConsumedMl,
        targetMl: waterTargetMl,
        remainingMl: Math.max(0, waterTargetMl - waterConsumedMl),
      },
      exercise: {
        caloriesBurned: exerciseCaloriesBurned,
        durationMinutes: exerciseDurationMinutes,
      },
      weight: {
        currentKg: currentWeight,
        targetKg: targetWeight,
        bmi,
      },
      mealBreakdown,
      last7Days,
      macroDistribution,
      todayMealCount: todayMeals.length,
      recentMeals: allRecentMeals.slice(0, 4),
    });
  } catch (error: any) {
    console.error('Error generating dashboard data:', error);
    res.status(500).json({ error: 'Internal server error generating dashboard.' });
  }
});
