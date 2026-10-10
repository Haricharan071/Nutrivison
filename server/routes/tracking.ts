import { Router, Response } from 'express';
import { db, WeightEntry, WaterEntry, ExerciseEntry } from '../db.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { chatWithNutritionCoach } from '../gemini.js';

export const trackingRouter = Router();

// ================= WEIGHT TRACKING =================
// GET /api/weight - Get user weight history
trackingRouter.get('/weight', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const entries = db.getWeightEntries(req.user.id);
    const currentWeight = entries.length ? entries[entries.length - 1].weightKg : req.user.profile.currentWeightKg || 70;
    const targetWeight = req.user.profile.targetWeightKg || currentWeight;
    const heightM = (req.user.profile.heightCm || 175) / 100;
    const bmi = Math.round((currentWeight / (heightM * heightM)) * 10) / 10;

    let bmiCategory = 'Normal weight';
    if (bmi < 18.5) bmiCategory = 'Underweight';
    else if (bmi >= 25 && bmi < 30) bmiCategory = 'Overweight';
    else if (bmi >= 30) bmiCategory = 'Obesity';

    res.json({
      entries,
      currentWeight,
      targetWeight,
      bmi,
      bmiCategory,
    });
  } catch (err: any) {
    console.error('Error fetching weight history:', err);
    res.status(500).json({ error: 'Failed to fetch weight history' });
  }
});

// POST /api/weight - Add weight entry
trackingRouter.post('/weight', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const { weightKg, date, notes } = req.body;

    if (!weightKg || Number(weightKg) <= 0) {
      return res.status(400).json({ error: 'Valid weight in kg is required' });
    }

    const newEntry: WeightEntry = {
      id: `wt_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      userId: req.user.id,
      weightKg: Number(weightKg),
      date: date ? new Date(date).toISOString() : new Date().toISOString(),
      notes: notes || '',
    };

    const saved = db.addWeightEntry(newEntry);

    // Update current weight in user profile
    db.updateUser(req.user.id, {
      profile: {
        ...req.user.profile,
        currentWeightKg: Number(weightKg),
        weightKg: Number(weightKg),
      }
    });

    res.status(201).json({ message: 'Weight logged successfully', entry: saved });
  } catch (err: any) {
    console.error('Error adding weight:', err);
    res.status(500).json({ error: 'Failed to log weight' });
  }
});

// PUT /api/weight/:id - Edit weight entry
trackingRouter.put('/weight/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const { weightKg, notes } = req.body;
    const updated = db.updateWeightEntry(req.params.id, req.user.id, Number(weightKg), notes);
    if (!updated) return res.status(404).json({ error: 'Entry not found' });
    res.json({ message: 'Weight updated', entry: updated });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update weight' });
  }
});

// DELETE /api/weight/:id - Delete weight entry
trackingRouter.delete('/weight/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const deleted = db.deleteWeightEntry(req.params.id, req.user.id);
    if (!deleted) return res.status(404).json({ error: 'Entry not found' });
    res.json({ message: 'Weight entry deleted' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete weight entry' });
  }
});

// ================= WATER TRACKING =================
// GET /api/water - Get water entries
trackingRouter.get('/water', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];
    const entries = db.getWaterEntries(req.user.id, dateStr);
    const totalMl = entries.reduce((sum, e) => sum + e.amountMl, 0);
    const targetMl = req.user.goals.dailyWaterMl || 2500;
    const percentage = Math.min(100, Math.round((totalMl / targetMl) * 100));

    res.json({
      entries,
      totalMl,
      targetMl,
      percentage,
      remainingMl: Math.max(0, targetMl - totalMl),
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch water data' });
  }
});

// POST /api/water - Add water entry
trackingRouter.post('/water', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const { amountMl, date } = req.body;
    const amount = Number(amountMl) || 250;

    const newEntry: WaterEntry = {
      id: `water_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      userId: req.user.id,
      amountMl: amount,
      date: date ? new Date(date).toISOString() : new Date().toISOString(),
    };

    db.addWaterEntry(newEntry);
    res.status(201).json({ message: `Added ${amount}ml water`, entry: newEntry });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to log water' });
  }
});

// DELETE /api/water - Remove water
trackingRouter.delete('/water', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];
    const amount = Number(req.query.amount) || 250;
    const success = db.removeWaterEntry(req.user.id, dateStr, amount);
    res.json({ success, message: `Removed ${amount}ml water` });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to adjust water' });
  }
});

// ================= EXERCISE TRACKING =================
// GET /api/exercise - Get exercise entries
trackingRouter.get('/exercise', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const dateStr = req.query.date as string | undefined;
    const entries = db.getExerciseEntries(req.user.id, dateStr);
    const totalMinutes = entries.reduce((sum, e) => sum + e.durationMinutes, 0);
    const totalCaloriesBurned = entries.reduce((sum, e) => sum + e.caloriesBurned, 0);

    res.json({ entries, totalMinutes, totalCaloriesBurned });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch exercise entries' });
  }
});

// POST /api/exercise - Log exercise
trackingRouter.post('/exercise', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const { type, durationMinutes, caloriesBurned, date, notes } = req.body;

    const duration = Number(durationMinutes) || 30;
    // Standard calorie burn calculation per minute if not provided
    const ratePerMin: Record<string, number> = {
      running: 11,
      cycling: 9,
      gym: 7,
      swimming: 10,
      walking: 4.5,
      yoga: 4,
      other: 6,
    };
    const rate = ratePerMin[type] || 6;
    const burned = caloriesBurned ? Number(caloriesBurned) : Math.round(duration * rate);

    const newEntry: ExerciseEntry = {
      id: `ex_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      userId: req.user.id,
      type: type || 'walking',
      durationMinutes: duration,
      caloriesBurned: burned,
      date: date ? new Date(date).toISOString() : new Date().toISOString(),
      notes: notes || '',
    };

    const saved = db.addExerciseEntry(newEntry);
    res.status(201).json({ message: 'Exercise logged', entry: saved });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to log exercise' });
  }
});

// DELETE /api/exercise/:id - Delete exercise
trackingRouter.delete('/exercise/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const deleted = db.deleteExerciseEntry(req.params.id, req.user.id);
    if (!deleted) return res.status(404).json({ error: 'Entry not found' });
    res.json({ message: 'Exercise deleted' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete exercise' });
  }
});

// ================= AI NUTRITION COACH =================
// POST /api/coach/chat - NutriVision Coach Assistant
trackingRouter.post('/coach/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const { message, history } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message cannot be empty' });
    }

    const todayDate = new Date().toISOString().split('T')[0];
    const todayMeals = db.getMealsByUserId(req.user.id, 'today');
    const todayWater = db.getWaterEntries(req.user.id, todayDate);
    const waterMl = todayWater.reduce((sum, w) => sum + w.amountMl, 0);

    const todayTotals = todayMeals.reduce(
      (acc, m) => {
        acc.calories += m.totalCalories;
        acc.protein += m.totalProtein;
        acc.carbs += m.totalCarbs;
        acc.fat += m.totalFat;
        acc.fiber += m.totalFiber || 0;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, waterMl }
    );

    todayTotals.protein = Math.round(todayTotals.protein * 10) / 10;
    todayTotals.carbs = Math.round(todayTotals.carbs * 10) / 10;
    todayTotals.fat = Math.round(todayTotals.fat * 10) / 10;
    todayTotals.fiber = Math.round(todayTotals.fiber * 10) / 10;

    const reply = await chatWithNutritionCoach(
      message.trim(),
      {
        userName: req.user.name,
        profile: req.user.profile,
        goals: req.user.goals,
        todayTotals,
        todayMeals,
      },
      history || []
    );

    res.json({ reply });
  } catch (err: any) {
    console.error('Coach route error:', err);
    res.status(500).json({ error: 'Nutrition Coach error' });
  }
});

// ================= AI INSIGHTS & PROGRESS =================
// GET /api/insights - Personalized dynamic non-medical insights
trackingRouter.get('/insights', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const todayMeals = db.getMealsByUserId(req.user.id, 'today');
    const weekMeals = db.getMealsByUserId(req.user.id, 'this_week');
    const goals = req.user.goals;
    const todayDate = new Date().toISOString().split('T')[0];
    const todayWater = db.getWaterEntries(req.user.id, todayDate).reduce((sum, w) => sum + w.amountMl, 0);

    const todayCalories = todayMeals.reduce((sum, m) => sum + m.totalCalories, 0);
    const todayProtein = Math.round(todayMeals.reduce((sum, m) => sum + m.totalProtein, 0));
    const todayFiber = Math.round(todayMeals.reduce((sum, m) => sum + (m.totalFiber || 0), 0));

    const insights = [];

    // Protein insight
    const proteinDiff = goals.dailyProtein - todayProtein;
    if (proteinDiff > 20) {
      insights.push({
        id: 'ins_protein',
        category: 'protein',
        title: `${proteinDiff}g Protein Remaining Today`,
        description: `You've reached ${todayProtein}g of your ${goals.dailyProtein}g goal. Try adding high-protein Greek yogurt, eggs, or a lean protein portion to your next meal.`,
        action: 'View High Protein Foods',
      });
    } else {
      insights.push({
        id: 'ins_protein_good',
        category: 'protein',
        title: 'Protein Target on Track! 🎯',
        description: `Great job! You've logged ${todayProtein}g protein out of your ${goals.dailyProtein}g goal.`,
      });
    }

    // Hydration insight
    const waterDiff = (goals.dailyWaterMl || 2500) - todayWater;
    if (waterDiff > 500) {
      insights.push({
        id: 'ins_water',
        category: 'water',
        title: 'Hydration Check 💧',
        description: `You have consumed ${todayWater}ml today. Aim for ${waterDiff}ml more to hit your optimal hydration target of ${goals.dailyWaterMl || 2500}ml.`,
        action: 'Log Water',
      });
    }

    // Fiber insight
    if (todayFiber < (goals.dailyFiber || 28) - 10) {
      insights.push({
        id: 'ins_fiber',
        category: 'balance',
        title: 'Boost Dietary Fiber 🥦',
        description: `You've logged ${todayFiber}g fiber today. Incorporating oats, berries, chia seeds, or leafy greens will support digestive wellness and gut health.`,
      });
    }

    // Consistency insight
    const uniqueDays = new Set(weekMeals.map(m => m.date.split('T')[0])).size;
    insights.push({
      id: 'ins_consistency',
      category: 'consistency',
      title: `${uniqueDays}/7 Days Logged This Week 📅`,
      description: uniqueDays >= 4
        ? 'Excellent logging consistency! Consistent tracking is the strongest predictor of long-term body composition goals.'
        : 'Keep building momentum! Tracking every meal helps identify hidden calories and macro gaps.',
    });

    res.json({ insights });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to generate insights' });
  }
});

// GET /api/progress - Comprehensive progress analytics
trackingRouter.get('/progress', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const allMeals = db.getMealsByUserId(req.user.id, 'all');
    const weightEntries = db.getWeightEntries(req.user.id);
    const goals = req.user.goals;

    // Daily breakdown for past 14 days
    const now = new Date();
    const past14Days = [];
    let totalCals = 0;
    let totalProt = 0;
    let daysWithMeals = 0;

    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });

      const dayMeals = allMeals.filter(m => m.date.startsWith(dateStr));
      const cals = dayMeals.reduce((sum, m) => sum + m.totalCalories, 0);
      const prot = Math.round(dayMeals.reduce((sum, m) => sum + m.totalProtein, 0));
      const carbs = Math.round(dayMeals.reduce((sum, m) => sum + m.totalCarbs, 0));
      const fat = Math.round(dayMeals.reduce((sum, m) => sum + m.totalFat, 0));

      if (dayMeals.length > 0) {
        totalCals += cals;
        totalProt += prot;
        daysWithMeals++;
      }

      past14Days.push({
        date: dateStr,
        label: dayLabel,
        calories: cals,
        protein: prot,
        carbs,
        fat,
        mealCount: dayMeals.length,
      });
    }

    const avgCalories = daysWithMeals > 0 ? Math.round(totalCals / daysWithMeals) : 0;
    const avgProtein = daysWithMeals > 0 ? Math.round(totalProt / daysWithMeals) : 0;
    const goalAchievement = goals.dailyCalories > 0 && avgCalories > 0
      ? Math.min(100, Math.round(100 - (Math.abs(avgCalories - goals.dailyCalories) / goals.dailyCalories) * 100))
      : 0;

    res.json({
      past14Days,
      avgCalories,
      avgProtein,
      goalAchievement,
      totalMealsLogged: allMeals.length,
      weightHistory: weightEntries,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch progress metrics' });
  }
});
