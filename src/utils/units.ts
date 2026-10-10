export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'ft_in';
export type WaterUnit = 'ml' | 'oz';

export const kgToLb = (kg: number): number => {
  return Math.round(kg * 2.20462 * 10) / 10;
};

export const lbToKg = (lb: number): number => {
  return Math.round((lb / 2.20462) * 10) / 10;
};

export const cmToFtIn = (cm: number): { ft: number; in: number } => {
  const totalInches = cm / 2.54;
  const ft = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  return { ft, in: inches };
};

export const ftInToCm = (ft: number, inches: number): number => {
  return Math.round((ft * 12 + inches) * 2.54);
};

export const mlToOz = (ml: number): number => {
  return Math.round(ml / 29.5735);
};

export const ozToMl = (oz: number): number => {
  return Math.round(oz * 29.5735);
};

export const formatWeight = (kg?: number | null, unit: WeightUnit = 'kg'): string => {
  if (kg === undefined || kg === null || isNaN(kg) || kg <= 0) return 'Not set';
  if (unit === 'lb') {
    return `${kgToLb(kg)} lb`;
  }
  return `${kg} kg`;
};

export const formatHeight = (cm?: number | null, unit: HeightUnit = 'cm'): string => {
  if (cm === undefined || cm === null || isNaN(cm) || cm <= 0) return 'Not set';
  if (unit === 'ft_in') {
    const { ft, in: inches } = cmToFtIn(cm);
    return `${ft}' ${inches}"`;
  }
  return `${cm} cm`;
};

export const formatWater = (ml?: number | null, unit: WaterUnit = 'ml'): string => {
  if (ml === undefined || ml === null || isNaN(ml) || ml <= 0) return 'Not set';
  if (unit === 'oz') {
    return `${mlToOz(ml)} fl oz`;
  }
  return `${ml} ml`;
};
