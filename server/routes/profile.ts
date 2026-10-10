import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db, UserProfile, NutritionGoals, UserSettings, DEFAULT_USER_SETTINGS } from '../db.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { calculateTargets, sanitizeUser } from './auth.js';

export const profileRouter = Router();

// ==========================================
// 1. GET /api/profile
// Returns current authenticated user's profile and settings
// ==========================================
profileRouter.get('/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  res.json({
    user: sanitizeUser(req.user),
    name: req.user.name,
    email: req.user.email,
    avatarUrl: req.user.avatarUrl,
    profile: req.user.profile,
    goals: req.user.goals,
    settings: req.user.settings || DEFAULT_USER_SETTINGS,
  });
});

// Also alias /api/auth/profile for backward compatibility
profileRouter.get('/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  res.json({
    user: sanitizeUser(req.user),
    name: req.user.name,
    email: req.user.email,
    avatarUrl: req.user.avatarUrl,
    profile: req.user.profile,
    goals: req.user.goals,
    settings: req.user.settings || DEFAULT_USER_SETTINGS,
  });
});

// ==========================================
// 2. PUT /api/profile
// Updates authenticated user's profile with strict validation
// ==========================================
profileRouter.put('/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { name, profile, customGoals, autoCalculateGoals } = req.body;

    // Validate Name if provided
    let updatedName = req.user.name;
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Name cannot be blank.' });
      }
      if (name.trim().length > 60) {
        return res.status(400).json({ error: 'Name cannot exceed 60 characters.' });
      }
      updatedName = name.trim();
    }

    const currentProfile = req.user.profile || {};
    const inputProfile = (profile || {}) as Partial<UserProfile>;

    // Field-level validation
    if (inputProfile.age !== undefined && inputProfile.age !== null) {
      const ageNum = Number(inputProfile.age);
      if (isNaN(ageNum) || ageNum < 1 || ageNum > 120) {
        return res.status(400).json({ error: 'Age must be a valid number between 1 and 120.' });
      }
    }

    if (inputProfile.heightCm !== undefined && inputProfile.heightCm !== null) {
      const heightNum = Number(inputProfile.heightCm);
      if (isNaN(heightNum) || heightNum < 50 || heightNum > 300) {
        return res.status(400).json({ error: 'Height must be a valid number between 50 cm and 300 cm.' });
      }
    }

    if (inputProfile.currentWeightKg !== undefined && inputProfile.currentWeightKg !== null) {
      const weightNum = Number(inputProfile.currentWeightKg);
      if (isNaN(weightNum) || weightNum < 20 || weightNum > 400) {
        return res.status(400).json({ error: 'Weight must be a valid number between 20 kg and 400 kg.' });
      }
    }

    if (inputProfile.targetWeightKg !== undefined && inputProfile.targetWeightKg !== null) {
      const targetWeightNum = Number(inputProfile.targetWeightKg);
      if (isNaN(targetWeightNum) || targetWeightNum < 20 || targetWeightNum > 400) {
        return res.status(400).json({ error: 'Target weight must be a valid number between 20 kg and 400 kg.' });
      }
    }

    const updatedProfile: UserProfile = {
      ...currentProfile,
      ...inputProfile,
      age: inputProfile.age !== undefined ? (inputProfile.age ? Number(inputProfile.age) : undefined) : currentProfile.age,
      heightCm: inputProfile.heightCm !== undefined ? (inputProfile.heightCm ? Number(inputProfile.heightCm) : undefined) : currentProfile.heightCm,
      currentWeightKg: inputProfile.currentWeightKg !== undefined ? (inputProfile.currentWeightKg ? Number(inputProfile.currentWeightKg) : undefined) : currentProfile.currentWeightKg,
      weightKg: inputProfile.currentWeightKg !== undefined ? (inputProfile.currentWeightKg ? Number(inputProfile.currentWeightKg) : undefined) : currentProfile.weightKg,
      targetWeightKg: inputProfile.targetWeightKg !== undefined ? (inputProfile.targetWeightKg ? Number(inputProfile.targetWeightKg) : undefined) : currentProfile.targetWeightKg,
    };

    // If current weight changed, synchronize weight tracking database
    if (
      updatedProfile.currentWeightKg &&
      updatedProfile.currentWeightKg !== currentProfile.currentWeightKg
    ) {
      const now = new Date();
      db.addWeightEntry({
        id: `wt_${Date.now()}`,
        userId: req.user.id,
        weightKg: updatedProfile.currentWeightKg,
        date: now.toISOString(),
        notes: 'Profile weight update',
      });
    }

    // Determine target recalculation
    const userSettings = req.user.settings || DEFAULT_USER_SETTINGS;
    let updatedGoals: NutritionGoals = req.user.goals || { dailyCalories: 2000, dailyProtein: 120, dailyCarbs: 250, dailyFat: 65, dailyFiber: 28, dailyWaterMl: 2500 };
    let recalculated = false;

    if (customGoals && (customGoals.dailyCalories || customGoals.dailyProtein)) {
      const curGoals = req.user.goals || { dailyCalories: 2000, dailyProtein: 120, dailyCarbs: 250, dailyFat: 65, dailyFiber: 28, dailyWaterMl: 2500 };
      const newCal = Math.max(800, Number(customGoals.dailyCalories) || curGoals.dailyCalories);
      const newPro = Math.max(20, Number(customGoals.dailyProtein) || curGoals.dailyProtein);
      const newCarbs = Number(customGoals.dailyCarbs) || curGoals.dailyCarbs || Math.round((newCal * 0.45) / 4);
      const newFat = Number(customGoals.dailyFat) || curGoals.dailyFat || Math.round((newCal * 0.25) / 9);
      const newFiber = Number(customGoals.dailyFiber) || curGoals.dailyFiber || 28;
      const newWater = Number(customGoals.dailyWaterMl) || curGoals.dailyWaterMl || 2500;

      updatedGoals = {
        dailyCalories: newCal,
        dailyProtein: newPro,
        dailyCarbs: newCarbs,
        dailyFat: newFat,
        dailyFiber: newFiber,
        dailyWaterMl: newWater,
      };

      db.updateUserSettings(req.user.id, {
        nutrition: {
          targetMode: 'custom',
          customCalories: newCal,
          customProtein: newPro,
          customCarbs: newCarbs,
          customFat: newFat,
          customWaterMl: newWater,
        },
      });
    } else if (autoCalculateGoals || (userSettings.nutrition?.targetMode !== 'custom' && profile)) {
      updatedGoals = calculateTargets(updatedProfile);
      recalculated = true;
      db.updateUserSettings(req.user.id, {
        nutrition: {
          ...userSettings.nutrition,
          targetMode: 'recommended',
        },
      });
    }

    const updatedUser = db.updateUser(req.user.id, {
      name: updatedName,
      profile: updatedProfile,
      goals: updatedGoals,
    });

    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      message: 'Profile updated successfully',
      recalculated,
      user: sanitizeUser(updatedUser),
    });
  } catch (error: any) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: error.message || 'Unable to update your profile. Please try again.' });
  }
});

// Also alias /api/auth/profile PUT
profileRouter.put('/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  // forward to same logic
  return (profileRouter as any).handle(req, res);
});

// ==========================================
// 3. GET /api/settings
// Returns user settings
// ==========================================
profileRouter.get('/settings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  res.json({
    settings: req.user.settings || DEFAULT_USER_SETTINGS,
  });
});

// ==========================================
// 4. PUT /api/settings
// Updates user preferences (Theme, Units, Notifications, Nutrition Mode)
// ==========================================
profileRouter.put('/settings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { settings } = req.body;
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ error: 'Settings object is required.' });
    }

    const updatedSettings = db.updateUserSettings(req.user.id, settings);

    // If targetMode is custom or custom goals are provided, synchronize user.goals
    if (settings.nutrition) {
      if (settings.nutrition.targetMode === 'custom') {
        const curGoals = req.user.goals || { dailyCalories: 2000, dailyProtein: 120, dailyCarbs: 250, dailyFat: 65, dailyFiber: 28, dailyWaterMl: 2500 };
        const newGoals: NutritionGoals = {
          dailyCalories: Number(settings.nutrition.customCalories) || curGoals.dailyCalories,
          dailyProtein: Number(settings.nutrition.customProtein) || curGoals.dailyProtein,
          dailyCarbs: Number(settings.nutrition.customCarbs) || curGoals.dailyCarbs,
          dailyFat: Number(settings.nutrition.customFat) || curGoals.dailyFat,
          dailyFiber: curGoals.dailyFiber,
          dailyWaterMl: Number(settings.nutrition.customWaterMl) || curGoals.dailyWaterMl,
        };
        db.updateUser(req.user.id, { goals: newGoals });
      } else if (settings.nutrition.targetMode === 'recommended' && req.user.profile?.currentWeightKg) {
        const calculated = calculateTargets(req.user.profile);
        db.updateUser(req.user.id, { goals: calculated });
      }
    }

    const updatedUser = db.findUserById(req.user.id);

    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      message: 'Settings updated successfully',
      settings: updatedSettings,
      user: sanitizeUser(updatedUser),
    });
  } catch (error: any) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: 'Unable to update settings. Please try again.' });
  }
});

// ==========================================
// 5. POST /api/profile/photo
// Upload or replace profile picture
// ==========================================
profileRouter.post('/profile/photo', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { photo } = req.body;

    if (photo && typeof photo !== 'string') {
      return res.status(400).json({ error: 'Photo data must be a valid string.' });
    }

    // Update avatarUrl
    const updatedUser = db.updateUser(req.user.id, {
      avatarUrl: photo || undefined,
    });

    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      message: photo ? 'Profile photo updated successfully' : 'Profile photo removed successfully',
      avatarUrl: updatedUser.avatarUrl || null,
      user: sanitizeUser(updatedUser),
    });
  } catch (error: any) {
    console.error('Error saving profile photo:', error);
    res.status(500).json({ error: 'Failed to update profile photo.' });
  }
});

// DELETE /api/profile/photo
profileRouter.delete('/profile/photo', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const updatedUser = db.updateUser(req.user.id, {
    avatarUrl: undefined,
  });

  if (!updatedUser) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    message: 'Profile photo removed successfully',
    avatarUrl: null,
    user: sanitizeUser(updatedUser),
  });
});

// ==========================================
// 6. POST /api/account/change-password
// Change password for email/password accounts
// ==========================================
profileRouter.post('/account/change-password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.user.isGuest) {
    return res.status(400).json({
      error: 'Guest accounts do not have passwords. Use "Create Account & Save My Data" to create an account.',
    });
  }

  if (req.user.googleId && (!req.user.passwordHash || req.user.passwordHash.startsWith('google_'))) {
    return res.status(400).json({
      error: 'This account uses Google Sign-In and cannot have its password changed here.',
    });
  }

  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
  }

  try {
    const isMatch = await bcrypt.compare(currentPassword, req.user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    db.updateUser(req.user.id, { passwordHash: newHash });

    res.json({ message: 'Password changed successfully.' });
  } catch (error: any) {
    console.error('Password change error:', error);
    res.status(500).json({ error: 'Failed to change password. Please try again.' });
  }
});

// ==========================================
// 7. DELETE /api/account
// Delete account and all associated user data permanently
// ==========================================
profileRouter.delete('/account', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const deleted = db.deleteUser(req.user.id);
    if (!deleted) {
      return res.status(404).json({ error: 'User could not be found to delete.' });
    }

    res.json({ message: 'Account and all associated records permanently deleted.' });
  } catch (error: any) {
    console.error('Error deleting account:', error);
    res.status(500).json({ error: 'Failed to delete account. Please try again.' });
  }
});

// ==========================================
// 8. POST /api/account/clear-guest-data
// Reset guest session data to clean state
// ==========================================
profileRouter.post('/account/clear-guest-data', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (!req.user.isGuest) {
    return res.status(400).json({ error: 'Only temporary guest accounts can clear session data here.' });
  }

  try {
    db.clearUserData(req.user.id);
    const refreshed = db.findUserById(req.user.id);

    res.json({
      message: 'Guest session data cleared successfully.',
      user: refreshed ? sanitizeUser(refreshed) : null,
    });
  } catch (error: any) {
    console.error('Error clearing guest data:', error);
    res.status(500).json({ error: 'Failed to clear guest data.' });
  }
});
