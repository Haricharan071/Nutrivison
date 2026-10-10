import React from 'react';

interface MacroBarProps {
  label: string;
  icon?: string;
  current: number;
  target: number;
  unit?: string;
  colorClass: string;
  bgClass?: string;
}

export const MacroBar: React.FC<MacroBarProps> = ({
  label,
  icon,
  current,
  target,
  unit = 'g',
  colorClass,
  bgClass = 'bg-slate-800',
}) => {
  const percentage = Math.min(100, Math.round((current / (target || 1)) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs sm:text-sm">
        <div className="flex items-center gap-1.5 font-medium text-slate-300">
          {icon && <span>{icon}</span>}
          <span>{label}</span>
        </div>
        <div className="text-right">
          <span className="font-bold text-slate-100">{Math.round(current)}{unit}</span>
          <span className="text-slate-400 text-xs"> / {Math.round(target)}{unit}</span>
          <span className="ml-1.5 text-[11px] font-semibold text-slate-400">({percentage}%)</span>
        </div>
      </div>
      <div className={`h-2.5 w-full rounded-full overflow-hidden ${bgClass}`}>
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${colorClass}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};
