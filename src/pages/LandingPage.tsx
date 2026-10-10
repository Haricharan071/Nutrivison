import React from 'react';
import {
  Camera,
  Flame,
  Zap,
  LayoutDashboard,
  History,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Cpu,
  Layers,
  Utensils
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LandingPageProps {
  setActiveTab: (tab: string) => void;
  openAuth: () => void;
  openOnboarding?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  setActiveTab,
  openAuth,
  openOnboarding,
}) => {
  const { user, quickDemoLogin } = useAuth();

  const handleGetStarted = () => {
    if (user) {
      setActiveTab('dashboard');
    } else if (openOnboarding) {
      openOnboarding();
    } else {
      openAuth();
    }
  };

  const featureCards = [
    {
      icon: Camera,
      title: '📸 AI Food Recognition',
      desc: 'Multimodal vision models identify distinct foods, ingredients, and portion weights directly from photos.',
      color: 'from-blue-500/20 to-cyan-500/20 text-cyan-400 border-cyan-500/30',
    },
    {
      icon: Flame,
      title: '🔥 Calorie Estimation',
      desc: 'Instant visual caloric density modeling calculated from volume estimates and validated USDA nutrient tables.',
      color: 'from-amber-500/20 to-orange-500/20 text-orange-400 border-orange-500/30',
    },
    {
      icon: Zap,
      title: '💪 Protein Tracking',
      desc: 'Precise macronutrient breakdown for fitness enthusiasts aiming for muscle hypertrophy or lean body composition.',
      color: 'from-emerald-500/20 to-teal-500/20 text-emerald-400 border-emerald-500/30',
    },
    {
      icon: LayoutDashboard,
      title: '📊 Nutrition Dashboard',
      desc: 'Real-time progress bars, circular calorie gauges, and daily macro targets calibrated to your fitness goals.',
      color: 'from-purple-500/20 to-indigo-500/20 text-purple-400 border-purple-500/30',
    },
    {
      icon: History,
      title: '📝 Meal History',
      desc: 'Persistent visual meal logs with timestamp filters, itemized ingredient breakdowns, and manual correction tools.',
      color: 'from-rose-500/20 to-pink-500/20 text-rose-400 border-rose-500/30',
    },
  ];

  return (
    <div className="space-y-24 py-6 sm:py-10">
      {/* Hero Section */}
      <section className="relative px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        {/* Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[350px] bg-emerald-500/15 blur-[120px] rounded-full pointer-events-none -z-10" />
        <div className="absolute top-1/3 right-10 w-[300px] h-[250px] bg-teal-500/10 blur-[100px] rounded-full pointer-events-none -z-10" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Hero Left Content */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Next-Gen Computer Vision Nutrition Engine</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.1]">
              AI-Powered Food &{' '}
              <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                Nutrition Analysis
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
              Upload a photo of your meal and let NutriVision AI estimate calories, protein, carbohydrates and fats.
            </p>

            {/* Tagline */}
            <p className="text-sm font-semibold tracking-wide text-emerald-400/90 italic">
              "See your food. Understand your nutrition."
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
              <button
                onClick={() => setActiveTab('analyze')}
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-base shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 transition-all flex items-center justify-center gap-2 group"
              >
                <Camera className="w-5 h-5 text-slate-950 group-hover:rotate-6 transition-transform" />
                <span>Analyze Your Meal</span>
                <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={handleGetStarted}
                className="w-full sm:w-auto px-7 py-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-bold text-base transition-colors flex items-center justify-center gap-2"
              >
                <span>{user ? 'View Dashboard' : 'Get Started'}</span>
              </button>
            </div>

            {/* Academic demo badge & instant demo button */}
            <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <span className="text-xs text-slate-400">College Demo?</span>
              <button
                onClick={async () => {
                  await quickDemoLogin();
                  setActiveTab('dashboard');
                }}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 underline underline-offset-4 flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                Launch Demo Mode with pre-populated records
              </button>
            </div>
          </div>

          {/* Hero Right Visual Mockup */}
          <div className="lg:col-span-5 relative">
            <div className="relative mx-auto max-w-md rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 p-5 shadow-2xl shadow-emerald-950/40">
              {/* Top Bar */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-xs">
                <div className="flex items-center gap-2 font-bold text-white">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Real-Time Visual Analysis</span>
                </div>
                <span className="text-emerald-400 font-mono text-[11px] bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                  96% Confidence
                </span>
              </div>

              {/* Meal Photo with AI Detection Bounding Boxes */}
              <div className="relative mt-4 rounded-2xl overflow-hidden aspect-[4/3] bg-slate-800">
                <img
                  src="https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&auto=format&fit=crop&q=80"
                  alt="AI Food Recognition Sample"
                  className="w-full h-full object-cover"
                />

                {/* Simulated Bounding Overlays */}
                <div className="absolute top-4 left-4 bg-slate-950/85 backdrop-blur-md px-2.5 py-1 rounded-lg border border-emerald-500/40 text-[11px] text-white shadow-lg">
                  <span className="font-bold text-emerald-400">Grilled Chicken</span>
                  <span className="text-slate-300 ml-1.5">~160g</span>
                </div>

                <div className="absolute bottom-5 right-4 bg-slate-950/85 backdrop-blur-md px-2.5 py-1 rounded-lg border border-teal-500/40 text-[11px] text-white shadow-lg">
                  <span className="font-bold text-teal-400">Steamed Quinoa</span>
                  <span className="text-slate-300 ml-1.5">~185g</span>
                </div>

                <div className="absolute top-1/2 left-8 bg-slate-950/85 backdrop-blur-md px-2.5 py-1 rounded-lg border border-amber-500/40 text-[11px] text-white shadow-lg">
                  <span className="font-bold text-amber-400">Roasted Greens</span>
                  <span className="text-slate-300 ml-1.5">~150g</span>
                </div>
              </div>

              {/* Instant Nutrition Scoreboard */}
              <div className="mt-4 p-3.5 bg-slate-950/90 rounded-2xl border border-slate-800/80">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-bold text-slate-200">Total Meal Estimate</span>
                  <span className="font-black text-emerald-400 text-sm">555 kcal</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase">Protein</p>
                    <p className="text-sm font-bold text-indigo-400">60g</p>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase">Carbs</p>
                    <p className="text-sm font-bold text-amber-400">50g</p>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase">Fat</p>
                    <p className="text-sm font-bold text-teal-400">12g</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Cards Section */}
      <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-14 space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Engineered for Effortless Dietary Accuracy
          </h2>
          <p className="text-sm sm:text-base text-slate-400">
            NutriVision AI replaces tedious manual calorie lookup apps with rapid visual intelligence and automated macro balancing.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featureCards.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div
                key={idx}
                className="relative group p-6 rounded-2xl bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all duration-300 hover:-translate-y-1 shadow-lg"
              >
                <div
                  className={`w-12 h-12 rounded-xl bg-gradient-to-tr ${feat.color} flex items-center justify-center mb-5 border`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">
                  {feat.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}

          {/* Bonus Card: Manual Tuning & Scientific Calibration */}
          <div className="relative group p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 border border-emerald-500/20 hover:border-emerald-500/40 transition-all duration-300 hover:-translate-y-1 shadow-lg">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-5">
              <Utensils className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              ✏️ Manual Correction & Verification
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Fine-tune detected ingredient names, portion weights, or caloric values directly on screen. Total meal macros recalculate instantaneously.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-8 sm:p-12">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs uppercase font-extrabold tracking-wider text-emerald-400">
              Simple 3-Step Workflow
            </span>
            <h2 className="text-3xl font-extrabold text-white mt-1">
              How NutriVision AI Works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            <div className="space-y-3 text-center sm:text-left">
              <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 font-black flex items-center justify-center text-lg mx-auto sm:mx-0 shadow-lg shadow-emerald-500/20">
                1
              </div>
              <h4 className="text-lg font-bold text-white">Snap or Upload</h4>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Take a photo using your smartphone camera or drag & drop any meal photo in JPG, PNG, or WEBP format.
              </p>
            </div>

            <div className="space-y-3 text-center sm:text-left">
              <div className="w-10 h-10 rounded-xl bg-teal-400 text-slate-950 font-black flex items-center justify-center text-lg mx-auto sm:mx-0 shadow-lg shadow-teal-400/20">
                2
              </div>
              <h4 className="text-lg font-bold text-white">AI Vision Decomposition</h4>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Our vision intelligence breaks down composite meals into individual items, estimating portion grammage and recognition certainty.
              </p>
            </div>

            <div className="space-y-3 text-center sm:text-left">
              <div className="w-10 h-10 rounded-xl bg-cyan-400 text-slate-950 font-black flex items-center justify-center text-lg mx-auto sm:mx-0 shadow-lg shadow-cyan-400/20">
                3
              </div>
              <h4 className="text-lg font-bold text-white">Track & Achieve Goals</h4>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Log the meal to your daily dashboard. Monitor calories, protein, carbs, and fats against your calculated BMR/TDEE targets.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Faculty Demonstration Callout */}
      <section className="px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center">
        <div className="p-8 sm:p-10 rounded-3xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-teal-950/40 border border-emerald-500/30 space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-semibold">
            <Cpu className="w-3.5 h-3.5" />
            <span>Academic Minor Project Evaluation</span>
          </div>

          <h3 className="text-2xl sm:text-3xl font-extrabold text-white">
            Ready to test NutriVision AI?
          </h3>

          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Try uploading a real meal photo or test our pre-built high-resolution culinary sample sets with instant AI vision inference.
          </p>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={() => setActiveTab('analyze')}
              className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-2"
            >
              <Camera className="w-4 h-4 text-slate-950" />
              <span>Launch Food Scanner</span>
            </button>
            <button
              onClick={() => setActiveTab('dashboard')}
              className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-700 transition-colors"
            >
              <span>Explore Dashboard</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
