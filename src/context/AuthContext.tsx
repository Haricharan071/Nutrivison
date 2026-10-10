import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserProfile, NutritionGoals } from '../types';
import { api, tokenStorage } from '../services/api';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isGuest: boolean;
  needsOnboarding: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    profile?: UserProfile;
    goals?: NutritionGoals;
  }) => Promise<void>;
  googleLogin: (email: string, name?: string, avatarUrl?: string) => Promise<void>;
  quickDemoLogin: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  convertGuest: (payload: { email: string; name?: string; password?: string; googleId?: string }) => Promise<void>;
  completeOnboarding: (profileData: Partial<UserProfile> & { name?: string }) => Promise<void>;
  logout: (discardGuestData?: boolean) => void;
  refreshUser: () => Promise<void>;
  updateUserLocally: (updated: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const updateUserLocally = (updated: User) => {
    setUser(updated);
  };

  const refreshUser = async () => {
    const token = tokenStorage.get();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await api.auth.getMe();
      setUser(res.user);
    } catch (err) {
      console.warn('Session expired or invalid token:', err);
      tokenStorage.remove();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.auth.login(email, password);
    setUser(res.user);
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    profile?: UserProfile;
    goals?: NutritionGoals;
  }) => {
    const res = await api.auth.register(payload);
    setUser(res.user);
  };

  const googleLogin = async (email: string, name?: string, avatarUrl?: string) => {
    const res = await api.auth.googleLogin({ email, name, avatarUrl });
    setUser(res.user);
  };

  const quickDemoLogin = async () => {
    const res = await api.auth.login('demo@nutrivision.ai', 'demo123');
    setUser(res.user);
  };

  const continueAsGuest = async () => {
    const res = await api.auth.continueAsGuest();
    setUser(res.user);
  };

  const convertGuest = async (payload: { email: string; name?: string; password?: string; googleId?: string }) => {
    const res = await api.auth.convertGuest(payload);
    setUser(res.user);
  };

  const completeOnboarding = async (profileData: Partial<UserProfile> & { name?: string }) => {
    const res = await api.auth.submitOnboarding(profileData);
    setUser(res.user);
  };

  const logout = (discardGuestData: boolean = true) => {
    if (user?.isGuest) {
      api.auth.logoutGuest(discardGuestData);
    } else {
      api.auth.logout();
    }
    setUser(null);
  };

  const isGuest = Boolean(user && user.isGuest);
  const needsOnboarding = Boolean(user && !user.isGuest && user.profile && user.profile.onboardingCompleted === false);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isGuest,
        needsOnboarding,
        login,
        register,
        googleLogin,
        quickDemoLogin,
        continueAsGuest,
        convertGuest,
        completeOnboarding,
        logout,
        refreshUser,
        updateUserLocally,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
