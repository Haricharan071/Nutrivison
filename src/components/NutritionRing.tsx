import React from 'react';

interface NutritionRingProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  bgColor?: string;
  label?: string;
  unit?: string;
  subtext?: string;
}

export const NutritionRing: React.FC<NutritionRingProps> = ({
  value,
  max,
  size = 140,
  strokeWidth = 10,
  color = '#10b981', // emerald-500
  bgColor = '#1e293b', // slate-800
  label,
  unit = 'kcal',
  subtext,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percentage = Math.min(100, Math.max(0, (value / (max || 1)) * 100));
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative inline-flex flex-col items-center justify-center">
      <svg width={size} height={size} className="transform -rotate-90">
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={bgColor}
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      {/* Central content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
        <span className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight leading-none">
          {Math.round(value).toLocaleString()}
        </span>
        <span className="text-[11px] font-medium text-slate-400 mt-0.5 leading-none">
          {unit}
        </span>
        {label && (
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mt-1">
            {label}
          </span>
        )}
      </div>
      {subtext && (
        <span className="text-xs text-slate-400 mt-2 font-medium">
          {subtext}
        </span>
      )}
    </div>
  );
};
