import React from 'react';
import { Flame, ShieldCheck, Heart, Sparkles, AlertCircle } from 'lucide-react';

interface FooterProps {
  setActiveTab: (tab: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ setActiveTab }) => {
  return (
    <footer className="mt-20 border-t border-slate-800/80 bg-slate-950 text-slate-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Info */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center">
                <Flame className="w-4 h-4 text-slate-950 fill-slate-950" />
              </div>
              <span className="font-extrabold text-base text-white tracking-tight">
                NutriVision AI
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
                Minor Project
              </span>
            </div>
            <p className="text-slate-400 text-sm max-w-md leading-relaxed">
              "See your food. Understand your nutrition." An advanced computer vision platform combining multimodal artificial intelligence with macronutrient analysis for seamless dietary tracking.
            </p>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Gemini 3.8 Flash Vision Model
              </span>
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-teal-400" />
                Mifflin-St Jeor Energy Formulation
              </span>
            </div>
          </div>

          {/* Quick Navigation */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              Application Modules
            </h4>
            <ul className="space-y-2">
              <li>
                <button
                  onClick={() => setActiveTab('landing')}
                  className="hover:text-emerald-400 transition-colors"
                >
                  Home / Overview
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActiveTab('analyze')}
                  className="hover:text-emerald-400 transition-colors"
                >
                  Analyze Food & AI Scanner
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActiveTab('dashboard')}
                  className="hover:text-emerald-400 transition-colors"
                >
                  Daily Nutrition Dashboard
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActiveTab('history')}
                  className="hover:text-emerald-400 transition-colors"
                >
                  Meal History & Logs
                </button>
              </li>
              <li>
                <button
                  onClick={() => setActiveTab('profile')}
                  className="hover:text-emerald-400 transition-colors"
                >
                  Profile & Nutrition Goals
                </button>
              </li>
            </ul>
          </div>

          {/* Disclaimer & Academic Notice */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              Important Disclaimer
            </h4>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-400 leading-relaxed space-y-2">
              <div className="flex items-start gap-1.5 text-amber-400">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="font-semibold text-amber-300">Estimates Only</span>
              </div>
              <p>
                All nutritional values (calories, protein, carbohydrates, and fats) are visual estimates provided by artificial intelligence and standard USDA/dietary models. Actual values vary based on cooking oils, sauces, and ingredients.
              </p>
              <p className="text-slate-500">
                Not intended as medical advice. Always consult a certified dietitian for clinical guidance.
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-900 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between text-slate-500 text-xs gap-4">
          <p>© {new Date().getFullYear()} NutriVision AI. Developed as an Academic Minor Project Demonstration.</p>
          <div className="flex items-center gap-1 text-slate-400">
            <span>Crafted with</span>
            <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
            <span>for health & fitness intelligence</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
