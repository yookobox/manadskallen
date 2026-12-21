export interface KapitalParams {
  initialCapital: number;
  monthlySavings: number;
  savingsYears: number;
  monthlyWithdrawal: number;
  yearlyReturn: number;
  yearlyInflation: number;
}

export interface KapitalPoint {
  month: number;
  year: number;
  capital: number;
  flow: number;
  interest: number;
  phase: 'saving' | 'withdrawing';
}

export interface KapitalSimulation {
  data: KapitalPoint[];
  peakCapital: number;
  monthsLasted: number;
  totalYears: number;
  isInfinite: boolean;
  reachedHorizon: boolean;
  finalCapital: number;
  savingsMonths: number;
  startYear: number;
  withdrawalYears: number;
  withdrawalMonths: number;
  endYear: number;
}

export const KAPITAL_MAX_MONTHS = 960; // 80 years horizon
export const KAPITAL_STORAGE_KEY = 'koll-kapital';

export const KAPITAL_LIMITS = {
  initialCapital: { min: 0, max: 10_000_000, step: 10_000 },
  monthlySavings: { min: 0, max: 50_000, step: 500 },
  savingsYears: { min: 0, max: 50, step: 1 },
  monthlyWithdrawal: { min: 1_000, max: 100_000, step: 1_000 },
  yearlyReturn: { min: 0, max: 20, step: 0.5 },
  yearlyInflation: { min: 0, max: 15, step: 0.5 },
} as const;

export const DEFAULT_KAPITAL_PARAMS: KapitalParams = {
  initialCapital: 500_000,
  monthlySavings: 5_000,
  savingsYears: 10,
  monthlyWithdrawal: 25_000,
  yearlyReturn: 7,
  yearlyInflation: 2,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampKapitalParam<K extends keyof KapitalParams>(
  key: K,
  value: number
): number {
  const { min, max } = KAPITAL_LIMITS[key];
  return clamp(value, min, max);
}

export function loadKapitalParams(): KapitalParams {
  try {
    const raw = localStorage.getItem(KAPITAL_STORAGE_KEY);
    if (!raw) return DEFAULT_KAPITAL_PARAMS;
    const parsed = JSON.parse(raw) as Partial<Record<keyof KapitalParams, unknown>>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_KAPITAL_PARAMS;

    const pick = (key: keyof KapitalParams): number => {
      const val = parsed[key];
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        return DEFAULT_KAPITAL_PARAMS[key];
      }
      return clampKapitalParam(key, val);
    };

    return {
      initialCapital: pick('initialCapital'),
      monthlySavings: pick('monthlySavings'),
      savingsYears: Math.round(pick('savingsYears')),
      monthlyWithdrawal: pick('monthlyWithdrawal'),
      yearlyReturn: pick('yearlyReturn'),
      yearlyInflation: pick('yearlyInflation'),
    };
  } catch {
    return DEFAULT_KAPITAL_PARAMS;
  }
}

export function saveKapitalParams(params: KapitalParams): void {
  try {
    localStorage.setItem(KAPITAL_STORAGE_KEY, JSON.stringify(params));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function simulateKapital(params: KapitalParams): KapitalSimulation {
  let capital = Math.max(0, params.initialCapital);
  const monthlyReturn = Math.pow(1 + params.yearlyReturn / 100, 1 / 12) - 1;
  const monthlyInflation = Math.pow(1 + params.yearlyInflation / 100, 1 / 12) - 1;

  const data: KapitalPoint[] = [];
  let month = 0;

  data.push({
    month: 0,
    year: 0,
    capital: Math.round(capital),
    flow: params.monthlySavings,
    interest: 0,
    phase: 'saving',
  });

  const savingsMonths = Math.max(0, Math.round(params.savingsYears * 12));
  for (let i = 0; i < savingsMonths; i++) {
    month++;
    const interest = capital * monthlyReturn;
    capital += interest + params.monthlySavings;
    data.push({
      month,
      year: Math.floor(month / 12),
      capital: Math.round(capital),
      flow: params.monthlySavings,
      interest: Math.round(interest),
      phase: 'saving',
    });
  }

  const peakCapital = capital;
  const realMonthlyReturn = (1 + monthlyReturn) / (1 + monthlyInflation) - 1;
  const realPeakCapital = peakCapital / Math.pow(1 + monthlyInflation, month);
  const isInfinite =
    params.monthlyWithdrawal <= 0
      ? peakCapital > 0
      : realPeakCapital > 0 &&
        realMonthlyReturn > 0 &&
        realPeakCapital * realMonthlyReturn >= params.monthlyWithdrawal;

  let currentWithdrawal = params.monthlyWithdrawal * Math.pow(1 + monthlyInflation, month);

  while (capital > 0 && month < KAPITAL_MAX_MONTHS) {
    month++;
    const interest = capital * monthlyReturn;
    currentWithdrawal *= 1 + monthlyInflation;
    capital = Math.max(0, capital + interest - currentWithdrawal);
    data.push({
      month,
      year: Math.floor(month / 12),
      capital: Math.round(capital),
      flow: -Math.round(currentWithdrawal),
      interest: Math.round(interest),
      phase: 'withdrawing',
    });
  }

  const monthsLasted = capital > 0 ? KAPITAL_MAX_MONTHS : month;
  const reachedHorizon = !isInfinite && capital > 0 && month >= KAPITAL_MAX_MONTHS;

  const now = new Date();
  const startYear = now.getFullYear() + params.savingsYears;
  const withdrawalTotalMonths = Math.max(0, monthsLasted - savingsMonths);
  const withdrawalYears = Math.floor(withdrawalTotalMonths / 12);
  const withdrawalMonths = withdrawalTotalMonths % 12;
  const endYear = new Date(now.getFullYear(), now.getMonth() + monthsLasted, 1).getFullYear();

  return {
    data,
    peakCapital,
    monthsLasted,
    totalYears: Math.floor(month / 12),
    isInfinite,
    reachedHorizon,
    finalCapital: capital,
    savingsMonths,
    startYear,
    withdrawalYears,
    withdrawalMonths,
    endYear,
  };
}

const compactFormatter = new Intl.NumberFormat('sv-SE', {
  notation: 'compact',
  compactDisplay: 'short',
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat('sv-SE', {
  maximumFractionDigits: 0,
});

export function formatCompactKr(value: number): string {
  return `${compactFormatter.format(Math.round(value))} kr`;
}

export function formatWholeKr(value: number): string {
  return `${integerFormatter.format(Math.round(value))} kr`;
}

export function formatCompactTick(value: number): string {
  if (value === 0) return '0';
  return compactFormatter.format(value);
}
