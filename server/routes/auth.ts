import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db, User, UserProfile, NutritionGoals, DEFAULT_USER_SETTINGS } from '../db.js';
import { generateToken, requireAuth, AuthenticatedRequest } from '../middleware/auth.js';

export const authRouter = Router();

// Calculate scientific nutrition & hydration targets based on onboarding profile
export function calculateTargets(profile: UserProfile): NutritionGoals {
  const age = profile.age || 25;
  const weight = profile.currentWeightKg || profile.weightKg || 70;
  const height = profile.heightCm || 175;
  const gender = profile.gender || 'male';
  const activity = profile.activityLevel || 'moderate';
  const goal = profile.fitnessGoal || 'maintain';
  const pace = profile.pace || 'moderate';
  const focus = profile.nutritionFocus || [];

  // Mifflin-St Jeor BMR equation
  let bmr = 10 * weight + 6.25 * height - 5 * age;
  if (gender === 'male') {
    bmr += 5;
  } else if (gender === 'female') {
    bmr -= 161;
  } else {
    bmr -= 78;
  }

  const activityMultipliers: Record<string, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very_active: 1.725,
    extra_active: 1.9,
  };

  const multiplier = activityMultipliers[activity] || 1.55;
  let tdee = Math.round(bmr * multiplier);

  // Goal & Pace adjustments
  let targetCalories = tdee;
  let proteinPerKg = 1.6;

  if (goal === 'lose_weight') {
    let deficit = 500;
    if (pace === 'slow') deficit = 250;
    else if (pace === 'faster') deficit = 700;
    const safetyFloor = gender === 'female' ? 1200 : 1400;
    targetCalories = Math.max(safetyFloor, tdee - deficit);
    proteinPerKg = 1.9; // Preserves lean muscle mass in a deficit
  } else if (goal === 'gain_weight') {
    let surplus = 400;
    if (pace === 'slow') surplus = 250;
    else if (pace === 'faster') surplus = 600;
    targetCalories = tdee + surplus;
    proteinPerKg = 1.7;
  } else if (goal === 'build_muscle') {
    targetCalories = tdee + 300;
    proteinPerKg = 2.1; // Higher protein for hypertrophy
  } else if (goal === 'improve_fitness') {
    targetCalories = tdee - 100;
    proteinPerKg = 1.8;
  }

  // Adjust for high protein preferences or focus
  if (focus.includes('Protein') || profile.dietaryPreferences?.includes('High Protein')) {
    proteinPerKg = Math.max(proteinPerKg, 2.2);
  }

  const dailyProtein = Math.round(weight * proteinPerKg);
  // 1g protein = 4 kcal, 1g fat = 9 kcal, 1g carb = 4 kcal
  const proteinKcal = dailyProtein * 4;

  let fatRatio = 0.28;
  if (profile.dietaryPreferences?.includes('Low Carb')) {
    fatRatio = 0.40;
  }
  const fatKcal = Math.round(targetCalories * fatRatio);
  const dailyFat = Math.round(fatKcal / 9);

  const carbsKcal = Math.max(0, targetCalories - proteinKcal - fatKcal);
  const dailyCarbs = Math.round(carbsKcal / 4);

  // Fiber: ~14g per 1,000 kcal
  const dailyFiber = Math.max(25, Math.round((targetCalories / 1000) * 14));

  // Water: ~35ml per kg of body weight + activity boost
  let dailyWaterMl = Math.max(2000, Math.round((weight * 35) / 100) * 100);
  if (activity === 'very_active' || activity === 'extra_active') {
    dailyWaterMl += 500;
  }

  return {
    dailyCalories: Math.round(targetCalories),
    dailyProtein,
    dailyCarbs,
    dailyFat,
    dailyFiber,
    dailyWaterMl,
  };
}

export function sanitizeUser(user: User) {
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

// POST /api/auth/register
authRouter.post('/register', async (req, res: Response) => {
  try {
    const { name, email, password, profile, goals } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = db.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const initialProfile: UserProfile = {
      ...(profile || {}),
      dietaryPreferences: profile?.dietaryPreferences || [],
      dietaryRestrictions: profile?.dietaryRestrictions || [],
      preferredUnits: profile?.preferredUnits || 'metric',
      onboardingCompleted: profile && (profile.age || profile.heightCm || profile.currentWeightKg) ? true : false,
    };

    const calculatedGoals = goals || (initialProfile.currentWeightKg && initialProfile.heightCm
      ? calculateTargets(initialProfile)
      : {
          dailyCalories: 2000,
          dailyProtein: 120,
          dailyCarbs: 250,
          dailyFat: 65,
          dailyFiber: 28,
          dailyWaterMl: 2500,
        });

    const newUser: User = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      profile: initialProfile,
      goals: calculatedGoals,
      settings: { ...DEFAULT_USER_SETTINGS },
      createdAt: new Date().toISOString(),
    };

    db.createUser(newUser);
    const token = generateToken(newUser);

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user: sanitizeUser(newUser),
    });
  } catch (error: any) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error during registration.' });
  }
});

// POST /api/auth/login
authRouter.post('/login', async (req, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = db.findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = generateToken(user);
    res.json({
      message: 'Login successful',
      token,
      user: sanitizeUser(user),
    });
  } catch (error: any) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error during login.' });
  }
});

// POST /api/auth/google - Continue with Google login
authRouter.post('/google', async (req, res: Response) => {
  try {
    const { email, name, googleId, avatarUrl } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Google email is required.' });
    }

    let user = db.findUserByEmail(email);

    if (!user) {
      // First-time Google user - create account and mark onboarding as needed
      const placeholderHash = await bcrypt.hash(`google_${Math.random()}`, 10);
      const initialProfile: UserProfile = {
        dietaryPreferences: [],
        dietaryRestrictions: [],
        preferredUnits: 'metric',
        onboardingCompleted: false, // prompts onboarding flow
      };

      const calculatedGoals: NutritionGoals = {
        dailyCalories: 2000,
        dailyProtein: 120,
        dailyCarbs: 250,
        dailyFat: 65,
        dailyFiber: 28,
        dailyWaterMl: 2500,
      };

      user = {
        id: `usr_g_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        name: name || email.split('@')[0],
        email: email.toLowerCase(),
        passwordHash: placeholderHash,
        googleId: googleId || `g_${Date.now()}`,
        avatarUrl: avatarUrl || '',
        profile: initialProfile,
        goals: calculatedGoals,
        settings: { ...DEFAULT_USER_SETTINGS },
        createdAt: new Date().toISOString(),
      };

      db.createUser(user);
    }

    const token = generateToken(user);
    res.json({
      message: 'Google login successful',
      token,
      user: sanitizeUser(user),
    });
  } catch (error: any) {
    console.error('Google auth error:', error);
    res.status(500).json({ error: 'Google authentication failed.' });
  }
});

// POST /api/auth/guest - Create temporary guest session
authRouter.post('/guest', async (_req, res: Response) => {
  try {
    const randomHex = Math.random().toString(36).substring(2, 10).toUpperCase();
    const guestId = `guest_${randomHex}`;
    const guestSessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const guestEmail = `${guestId.toLowerCase()}@guest.nutrivision.ai`;

    const initialProfile: UserProfile = {
      dietaryPreferences: [],
      dietaryRestrictions: [],
      preferredUnits: 'metric',
      onboardingCompleted: false,
    };

    const calculatedGoals: NutritionGoals = {
      dailyCalories: 2000,
      dailyProtein: 120,
      dailyCarbs: 250,
      dailyFat: 65,
      dailyFiber: 28,
      dailyWaterMl: 2500,
    };

    const guestUser: User = {
      id: guestId,
      name: 'Guest User',
      email: guestEmail,
      passwordHash: 'guest_ephemeral_token',
      isGuest: true,
      guestSessionId,
      profile: initialProfile,
      goals: calculatedGoals,
      settings: { ...DEFAULT_USER_SETTINGS },
      createdAt: new Date().toISOString(),
    };

    db.createUser(guestUser);

    const token = generateToken(guestUser);

    res.status(201).json({
      message: 'Guest session created successfully',
      token,
      guestId,
      sessionId: guestSessionId,
      user: sanitizeUser(guestUser),
    });
  } catch (error: any) {
    console.error('Guest creation error:', error);
    res.status(500).json({ error: 'Failed to create guest session.' });
  }
});

// POST /api/auth/convert-guest - Upgrade guest to permanent user and preserve all data
authRouter.post('/convert-guest', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!req.user.isGuest) {
      return res.status(400).json({ error: 'Current account is already a permanent account.' });
    }

    const { name, email, password, googleId } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'A valid email address is required to create your permanent account.' });
    }

    // Check if email already belongs to another user
    const existing = db.findUserByEmail(email);
    if (existing && existing.id !== req.user.id) {
      return res.status(409).json({ error: 'An account with this email already exists. Please choose another email.' });
    }

    let passwordHash = req.user.passwordHash;
    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      passwordHash = await bcrypt.hash(password, 10);
    } else if (googleId) {
      passwordHash = await bcrypt.hash(`google_${Date.now()}`, 10);
    }

    // Convert the guest user record into a permanent account
    // This preserves the exact user.id so all meals, weights, water entries, and targets stay 100% intact!
    const updatedUser = db.updateUser(req.user.id, {
      name: name?.trim() || req.user.name || 'NutriVision Member',
      email: email.trim().toLowerCase(),
      passwordHash,
      googleId: googleId || undefined,
      isGuest: false,
      guestSessionId: undefined,
    });

    if (!updatedUser) {
      return res.status(404).json({ error: 'Guest user not found.' });
    }

    const token = generateToken(updatedUser);

    res.json({
      message: 'Account successfully converted! All your guest data and history have been saved.',
      token,
      user: sanitizeUser(updatedUser),
    });
  } catch (error: any) {
    console.error('Convert guest error:', error);
    res.status(500).json({ error: 'Failed to convert guest account.' });
  }
});

// POST /api/auth/guest-logout - End guest session with optional data discard
authRouter.post('/guest-logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.user && req.user.isGuest) {
      const discardData = req.body.discardData !== false;
      if (discardData) {
        db.deleteGuestSession(req.user.id);
      }
    }
    res.json({ message: 'Guest session ended successfully' });
  } catch (error: any) {
    console.error('Guest logout error:', error);
    res.status(500).json({ error: 'Failed to terminate guest session.' });
  }
});

// POST /api/auth/onboarding - Complete First-Time Onboarding
authRouter.post('/onboarding', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const {
      name,
      gender,
      age,
      dateOfBirth,
      heightCm,
      currentWeightKg,
      targetWeightKg,
      fitnessGoal,
      pace,
      activityLevel,
      dietPreference,
      dietaryPreferences,
      dietaryRestrictions,
      nutritionFocus,
      preferredUnits,
    } = req.body;

    const updatedProfile: UserProfile = {
      ...req.user.profile,
      gender: gender !== undefined ? gender : (req.user.profile?.gender || 'prefer_not_to_say'),
      age: age ? Number(age) : req.user.profile?.age,
      dateOfBirth: dateOfBirth || req.user.profile?.dateOfBirth,
      heightCm: heightCm ? Number(heightCm) : req.user.profile?.heightCm,
      startingWeightKg: currentWeightKg ? Number(currentWeightKg) : (req.user.profile?.currentWeightKg || req.user.profile?.weightKg),
      currentWeightKg: currentWeightKg ? Number(currentWeightKg) : (req.user.profile?.currentWeightKg || req.user.profile?.weightKg),
      weightKg: currentWeightKg ? Number(currentWeightKg) : (req.user.profile?.currentWeightKg || req.user.profile?.weightKg),
      targetWeightKg: targetWeightKg ? Number(targetWeightKg) : req.user.profile?.targetWeightKg,
      fitnessGoal: fitnessGoal || req.user.profile?.fitnessGoal || 'maintain',
      pace: pace || req.user.profile?.pace || 'moderate',
      activityLevel: activityLevel || req.user.profile?.activityLevel || 'moderate',
      dietPreference: dietPreference || req.user.profile?.dietPreference || 'no_preference',
      dietaryPreferences: Array.isArray(dietaryPreferences) ? dietaryPreferences : (dietPreference ? [dietPreference] : (req.user.profile?.dietaryPreferences || [])),
      dietaryRestrictions: Array.isArray(dietaryRestrictions) ? dietaryRestrictions : (req.user.profile?.dietaryRestrictions || []),
      nutritionFocus: Array.isArray(nutritionFocus) ? nutritionFocus : (req.user.profile?.nutritionFocus || ['Calories', 'Protein']),
      preferredUnits: preferredUnits || req.user.profile?.preferredUnits || 'metric',
      onboardingCompleted: true,
    };

    const newGoals = calculateTargets(updatedProfile);

    // Also record initial weight entry in WeightHistory
    if (updatedProfile.currentWeightKg) {
      db.addWeightEntry({
        id: `wt_onboard_${Date.now()}`,
        userId: req.user.id,
        weightKg: updatedProfile.currentWeightKg,
        date: new Date().toISOString(),
        notes: 'Initial weight recorded during onboarding',
      });
    }

    if (preferredUnits) {
      db.updateUserSettings(req.user.id, {
        units: {
          weight: preferredUnits === 'imperial' ? 'lb' : 'kg',
          height: preferredUnits === 'imperial' ? 'ft_in' : 'cm',
          water: preferredUnits === 'imperial' ? 'oz' : 'ml',
        },
      });
    }

    const updatedUser = db.updateUser(req.user.id, {
      name: name ? name.trim() : req.user.name,
      profile: updatedProfile,
      goals: newGoals,
    });

    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      message: 'Onboarding completed successfully',
      user: sanitizeUser(updatedUser),
    });
  } catch (error: any) {
    console.error('Onboarding error:', error);
    res.status(500).json({ error: 'Failed to complete onboarding.' });
  }
});

// GET /api/auth/me
authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.json({ user: sanitizeUser(req.user) });
});

// GET /api/profile
authRouter.get('/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.json({
    profile: req.user.profile,
    goals: req.user.goals,
    name: req.user.name,
    email: req.user.email,
  });
});

// PUT /api/profile
authRouter.put('/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { name, profile, customGoals, autoCalculateGoals } = req.body;
  const updatedProfile: UserProfile = {
    ...req.user.profile,
    ...(profile || {}),
  };

  if (profile?.currentWeightKg && profile.currentWeightKg !== req.user.profile.currentWeightKg) {
    // Log new weight check-in
    db.addWeightEntry({
      id: `wt_${Date.now()}`,
      userId: req.user.id,
      weightKg: Number(profile.currentWeightKg),
      date: new Date().toISOString(),
      notes: 'Profile weight update',
    });
  }

  let updatedGoals: NutritionGoals = req.user.goals;
  if (autoCalculateGoals) {
    updatedGoals = calculateTargets(updatedProfile);
  } else if (customGoals) {
    updatedGoals = {
      ...req.user.goals,
      ...customGoals,
    };
  }

  const updatedUser = db.updateUser(req.user.id, {
    name: name ? name.trim() : req.user.name,
    profile: updatedProfile,
    goals: updatedGoals,
  });

  if (!updatedUser) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    message: 'Profile updated successfully',
    user: sanitizeUser(updatedUser),
  });
});
