import React, { useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import { OnboardingModal } from './components/OnboardingModal';
import { LandingPage } from './pages/LandingPage';
import { AnalyzePage } from './pages/AnalyzePage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { ProgressPage } from './pages/ProgressPage';
import { CoachPage } from './pages/CoachPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';

function AppContent() {
  const { user, needsOnboarding, loading } = useAuth();
  const [activeTab, setActiveTabState] = useState<string>(() => {
    const saved = localStorage.getItem('nutrivision_active_tab');
    if (saved && saved !== 'landing') return saved;
    return 'landing';
  });
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(false);

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    localStorage.setItem('nutrivision_active_tab', tab);
  };

  React.useEffect(() => {
    if (loading) return;
    if (user && activeTab === 'landing') {
      const saved = localStorage.getItem('nutrivision_active_tab');
      const target = (saved && saved !== 'landing') ? saved : 'dashboard';
      setActiveTab(target);
    } else if (!user && activeTab !== 'landing') {
      setActiveTabState('landing');
      localStorage.setItem('nutrivision_active_tab', 'landing');
    }
  }, [user, loading]);

  const openAuth = (mode: 'login' | 'signup' = 'login') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const openOnboarding = () => {
    setOnboardingOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row antialiased selection:bg-emerald-500 selection:text-white transition-colors duration-200">
      {/* Desktop Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openAuth={() => openAuth('login')}
      />

      {/* Main App Container */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile / Global Top Navbar */}
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          openAuth={() => openAuth('login')}
        />

        {/* Dynamic Page Views */}
        <main className="flex-1">
          {activeTab === 'landing' && (
            <LandingPage
              setActiveTab={setActiveTab}
              openAuth={() => openAuth('signup')}
              openOnboarding={openOnboarding}
            />
          )}
          {activeTab === 'dashboard' && (
            <DashboardPage
              setActiveTab={setActiveTab}
              openAuth={() => openAuth('login')}
            />
          )}
          {activeTab === 'analyze' && (
            <AnalyzePage
              setActiveTab={setActiveTab}
              openAuth={() => openAuth('login')}
            />
          )}
          {activeTab === 'history' && (
            <HistoryPage
              setActiveTab={setActiveTab}
              openAuth={() => openAuth('login')}
            />
          )}
          {activeTab === 'progress' && (
            <ProgressPage />
          )}
          {activeTab === 'coach' && (
            <CoachPage />
          )}
          {activeTab === 'profile' && (
            <ProfilePage
              openAuth={() => openAuth('login')}
              setActiveTab={setActiveTab}
              openOnboarding={openOnboarding}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsPage
              openAuth={() => openAuth('login')}
              setActiveTab={setActiveTab}
            />
          )}
        </main>

        {/* Footer (visible on landing or desktop) */}
        {activeTab === 'landing' && <Footer setActiveTab={setActiveTab} />}

        {/* Mobile Sticky Bottom Navigation */}
        <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
      </div>

      {/* Multi-step Onboarding Modal (shows when user needs first-time onboarding or manually opens) */}
      {(needsOnboarding || onboardingOpen) && (
        <OnboardingModal
          isOpen={true}
          onClose={() => setOnboardingOpen(false)}
          onComplete={() => {
            setOnboardingOpen(false);
            setActiveTab('dashboard');
          }}
        />
      )}

      {/* Authentication Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authMode}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
