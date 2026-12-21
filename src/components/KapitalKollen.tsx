import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DEFAULT_KAPITAL_PARAMS,
  KAPITAL_LIMITS,
  clampKapitalParam,
  formatCompactKr,
  formatCompactTick,
  formatWholeKr,
  loadKapitalParams,
  saveKapitalParams,
  simulateKapital,
  type KapitalParams,
  type KapitalPoint,
} from '../lib/kapital';

interface KapitalKollenProps {
  monthSavings: number;
}

const CHART_W = 640;
const CHART_H = 240;
const PAD = { top: 20, right: 14, bottom: 28, left: 54 };
const INNER_W = CHART_W - PAD.left - PAD.right;
const INNER_H = CHART_H - PAD.top - PAD.bottom;

function niceMaxValue(rawMax: number): number {
  if (rawMax <= 0) return 100_000;
  const exp = Math.floor(Math.log10(rawMax));
  const frac = rawMax / Math.pow(10, exp);
  let niceFrac = 10;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 5) niceFrac = 5;
  else if (frac <= 7.5) niceFrac = 7.5;
  return niceFrac * Math.pow(10, exp);
}

function samplePoints(points: KapitalPoint[], maxCount: number): KapitalPoint[] {
  if (points.length <= maxCount) return points;
  const result: KapitalPoint[] = [];
  const step = (points.length - 1) / (maxCount - 1);
  for (let i = 0; i < maxCount; i++) {
    result.push(points[Math.round(i * step)]);
  }
  return result;
}

function buildLinePath(
  points: KapitalPoint[],
  xOf: (month: number) => number,
  yOf: (capital: number) => number
): string {
  if (points.length === 0) return '';
  return points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(p.month).toFixed(1)},${yOf(p.capital).toFixed(1)}`)
    .join(' ');
}

function buildAreaPath(
  points: KapitalPoint[],
  xOf: (month: number) => number,
  yOf: (capital: number) => number,
  baseY: number
): string {
  if (points.length < 2) return '';
  const line = buildLinePath(points, xOf, yOf);
  const lastX = xOf(points[points.length - 1].month).toFixed(1);
  const firstX = xOf(points[0].month).toFixed(1);
  return `${line} L${lastX},${baseY.toFixed(1)} L${firstX},${baseY.toFixed(1)} Z`;
}

function parseLocaleNumber(text: string): number {
  const normalized = text.replace(/\s+/g, '').replace(',', '.');
  if (!normalized) return NaN;
  return Number(normalized);
}

interface ParamControlProps {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  accentColor: string;
  integer?: boolean;
  helperAction?: { label: string; onClick: () => void };
  onChange: (next: number) => void;
}

function ParamControl({
  label,
  unit,
  value,
  min,
  max,
  step,
  accentColor,
  integer = false,
  helperAction,
  onChange,
}: ParamControlProps) {
  const inputId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const displayText = editing
    ? draft
    : integer
      ? String(Math.round(value))
      : String(value).replace('.', ',');

  const handleFocus = () => {
    setEditing(true);
    setDraft(integer ? String(Math.round(value)) : String(value).replace('.', ','));
  };

  const handleTextChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseLocaleNumber(raw);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, integer ? Math.round(parsed) : parsed));
      onChange(clamped);
    }
  };

  const handleBlur = () => {
    setEditing(false);
    const parsed = parseLocaleNumber(draft);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, integer ? Math.round(parsed) : parsed));
      onChange(clamped);
    }
  };

  const sliderStyle = { '--slider-color': accentColor } as CSSProperties;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <label
            htmlFor={inputId}
            className="text-xs font-semibold text-inchiostro leading-snug"
          >
            {label}
          </label>
          {helperAction && (
            <button
              type="button"
              onClick={helperAction.onClick}
              className="text-[11px] font-semibold text-rosso-corsa hover:underline cursor-pointer whitespace-nowrap"
            >
              {helperAction.label}
            </button>
          )}
        </div>

        <div className="flex items-baseline gap-1 bg-carta-surface border border-seta-strong focus-within:border-inchiostro rounded-sm px-2 py-1 shrink-0">
          <input
            id={inputId}
            type="text"
            inputMode={integer ? 'numeric' : 'decimal'}
            value={displayText}
            onFocus={handleFocus}
            onChange={(e) => handleTextChange(e.target.value)}
            onBlur={handleBlur}
            className="w-[5.2rem] sm:w-[5.5rem] bg-transparent text-right font-sans font-bold text-base sm:text-sm text-inchiostro tabular focus:outline-none"
          />
          <span aria-hidden="true" className="text-[11px] font-medium text-grafite select-none">
            {unit}
          </span>
        </div>
      </div>

      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={sliderStyle}
        className="kapital-slider"
      />
    </div>
  );
}

export function KapitalKollen({ monthSavings }: KapitalKollenProps) {
  const [params, setParams] = useState<KapitalParams>(() => loadKapitalParams());
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const saveGradId = useId();
  const withdrawGradId = useId();

  useEffect(() => {
    saveKapitalParams(params);
  }, [params]);

  const sim = useMemo(() => simulateKapital(params), [params]);

  const isDefault =
    params.initialCapital === DEFAULT_KAPITAL_PARAMS.initialCapital &&
    params.monthlySavings === DEFAULT_KAPITAL_PARAMS.monthlySavings &&
    params.savingsYears === DEFAULT_KAPITAL_PARAMS.savingsYears &&
    params.monthlyWithdrawal === DEFAULT_KAPITAL_PARAMS.monthlyWithdrawal &&
    params.yearlyReturn === DEFAULT_KAPITAL_PARAMS.yearlyReturn &&
    params.yearlyInflation === DEFAULT_KAPITAL_PARAMS.yearlyInflation;

  const updateParam = <K extends keyof KapitalParams>(key: K, value: number) => {
    setParams((prev) => ({
      ...prev,
      [key]: clampKapitalParam(key, value),
    }));
  };

  const handleApplyMonthSavings = () => {
    updateParam('monthlySavings', Math.round(monthSavings));
  };

  const handleReset = () => {
    setParams(DEFAULT_KAPITAL_PARAMS);
    setHoverIndex(null);
  };

  // Chart geometry
  const totalMonths = Math.max(1, sim.data[sim.data.length - 1]?.month || 1);
  const rawMax = Math.max(10_000, ...sim.data.map((p) => p.capital));
  const yMax = niceMaxValue(rawMax);
  const baseY = PAD.top + INNER_H;

  const xOf = (m: number) => PAD.left + (m / totalMonths) * INNER_W;
  const yOf = (c: number) => PAD.top + INNER_H - (Math.min(yMax, Math.max(0, c)) / yMax) * INNER_H;

  const savingPoints = useMemo(() => {
    const raw = sim.data.filter((p) => p.month <= sim.savingsMonths);
    return samplePoints(raw, 100);
  }, [sim.data, sim.savingsMonths]);

  const withdrawingPoints = useMemo(() => {
    const boundary = sim.data.find((p) => p.month === sim.savingsMonths);
    const tail = sim.data.filter((p) => p.month > sim.savingsMonths);
    const combined = boundary && tail.length > 0 ? [boundary, ...tail] : tail;
    return samplePoints(combined, 120);
  }, [sim.data, sim.savingsMonths]);

  const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];

  const totalYearsDisplay = Math.max(1, Math.round(totalMonths / 12));
  const xTickStep =
    totalYearsDisplay <= 12
      ? 2
      : totalYearsDisplay <= 25
        ? 5
        : totalYearsDisplay <= 50
          ? 10
          : 20;
  const xTicks: number[] = [];
  for (let y = 0; y <= totalYearsDisplay; y += xTickStep) {
    xTicks.push(y * 12);
  }
  if (xTicks[xTicks.length - 1] < totalMonths - xTickStep * 4) {
    xTicks.push(totalMonths);
  }

  const updateHoverFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || sim.data.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * CHART_W;
    const ratio = Math.min(1, Math.max(0, (svgX - PAD.left) / INNER_W));
    const targetMonth = Math.round(ratio * totalMonths);
    const idx = Math.min(sim.data.length - 1, Math.max(0, targetMonth));
    setHoverIndex(idx);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    updateHoverFromClientX(e.clientX);
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    updateHoverFromClientX(e.clientX);
  };

  const activePoint = hoverIndex !== null ? sim.data[hoverIndex] ?? null : null;
  const activeX = activePoint ? xOf(activePoint.month) : 0;
  const activeY = activePoint ? yOf(activePoint.capital) : 0;
  const activeIsRightHalf = activePoint ? activePoint.month / totalMonths > 0.56 : false;
  const activeColor = activePoint?.phase === 'saving' ? 'var(--ok)' : 'var(--accent)';

  const hasTransitionMarker = sim.savingsMonths > 0 && sim.savingsMonths < totalMonths;
  const transitionX = xOf(sim.savingsMonths);

  const clampedMonthSavings = Math.round(
    clampKapitalParam('monthlySavings', Math.round(monthSavings))
  );
  const canApplyMonthSavings =
    monthSavings > 0 && params.monthlySavings !== clampedMonthSavings;

  return (
    <section
      aria-labelledby="kapitalkollen-heading"
      className="pt-8 mt-6 border-t border-inchiostro space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-rosso-corsa">
            Framtidsplanerare
          </span>
          <h3
            id="kapitalkollen-heading"
            className="font-editorial font-bold text-xl sm:text-2xl text-inchiostro mt-0.5 leading-tight"
          >
            KapitalKollen
          </h3>
        </div>

        {!isDefault && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-grafite hover:text-inchiostro transition-colors cursor-pointer min-h-[38px] px-2.5 border border-seta-strong hover:border-inchiostro rounded-sm bg-carta-surface"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Återställ</span>
          </button>
        )}
      </div>

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="bg-carta-surface border border-seta-strong rounded-sm p-3.5 min-w-0">
          <span className="block text-[10px] font-bold uppercase tracking-[0.09em] text-grafite">
            Kapital vid uttagsstart
          </span>
          <strong className="block font-sans font-extrabold text-xl text-inchiostro tabular mt-1 leading-tight">
            {formatCompactKr(sim.peakCapital)}
          </strong>
          <span className="block text-xs font-medium text-pine mt-1 tabular">
            År {sim.startYear}
          </span>
        </div>

        <div className="bg-carta-surface border border-seta-strong rounded-sm p-3.5 min-w-0">
          <span className="block text-[10px] font-bold uppercase tracking-[0.09em] text-grafite">
            Pengarna räcker
          </span>
          <strong
            className={`block font-sans font-extrabold text-xl tabular mt-1 leading-tight ${
              sim.isInfinite ? 'text-pine' : 'text-inchiostro'
            }`}
          >
            {sim.isInfinite
              ? 'För alltid ∞'
              : sim.reachedHorizon
                ? `${sim.withdrawalYears}+ år`
                : `${sim.withdrawalYears} år ${sim.withdrawalMonths} mån`}
          </strong>
          <span className="block text-xs text-grafite mt-1">Efter uttagsstart</span>
        </div>

        <div className="bg-carta-surface border border-seta-strong rounded-sm p-3.5 min-w-0">
          <span className="block text-[10px] font-bold uppercase tracking-[0.09em] text-grafite">
            Kapitalet slut
          </span>
          <strong
            className={`block font-sans font-extrabold text-xl tabular mt-1 leading-tight ${
              !sim.isInfinite && !sim.reachedHorizon ? 'text-rosso-corsa' : 'text-inchiostro'
            }`}
          >
            {sim.isInfinite
              ? 'Aldrig'
              : sim.reachedHorizon
                ? `Efter ${sim.endYear}`
                : sim.endYear}
          </strong>
          <span className="block text-xs text-grafite mt-1">
            {sim.isInfinite
              ? 'Avkastningen täcker uttaget'
              : sim.reachedHorizon
                ? 'Kvar vid 80-årsgräns'
                : 'Beräknat slutår'}
          </span>
        </div>
      </div>

      {/* Interactive Dual-Phase SVG Area Chart */}
      <div className="bg-carta-surface border border-seta-strong rounded-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-[0.09em] text-inchiostro">
            Kapitalutveckling
          </h4>
          <div className="flex items-center gap-3.5 text-xs font-medium text-grafite">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="w-2.5 h-[3px] rounded-full bg-pine"
              />
              <span>Sparfas</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="w-2.5 h-[3px] rounded-full bg-rosso-corsa"
              />
              <span>Uttagsfas</span>
            </span>
          </div>
        </div>

        <div className="relative select-none touch-pan-y">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            role="img"
            aria-label="Diagram över kapitalutveckling i sparfas och uttagsfas"
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerDown}
            onPointerLeave={() => setHoverIndex(null)}
            className="w-full h-auto block cursor-crosshair"
          >
            <defs>
              <linearGradient id={saveGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ok)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--ok)" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id={withdrawGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines + Y ticks */}
            {yTicks.map((tick) => {
              const y = yOf(tick);
              return (
                <g key={tick}>
                  <line
                    x1={PAD.left}
                    y1={y}
                    x2={CHART_W - PAD.right}
                    y2={y}
                    stroke="var(--rule)"
                    strokeWidth="1"
                    strokeDasharray={tick === 0 ? undefined : '2 3'}
                  />
                  <text
                    x={PAD.left - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10.5"
                    fill="var(--ink-muted)"
                    className="tabular"
                  >
                    {formatCompactTick(tick)}
                  </text>
                </g>
              );
            })}

            {/* X axis year ticks */}
            {xTicks.map((m) => {
              const x = xOf(m);
              const yearLabel = Math.round(m / 12);
              return (
                <text
                  key={m}
                  x={x}
                  y={CHART_H - 8}
                  textAnchor={m === 0 ? 'start' : m === totalMonths ? 'end' : 'middle'}
                  fontSize="10.5"
                  fill="var(--ink-muted)"
                  className="tabular"
                >
                  År {yearLabel}
                </text>
              );
            })}

            {/* Saving phase area & line */}
            {savingPoints.length >= 2 && (
              <>
                <path
                  d={buildAreaPath(savingPoints, xOf, yOf, baseY)}
                  fill={`url(#${saveGradId})`}
                />
                <path
                  d={buildLinePath(savingPoints, xOf, yOf)}
                  fill="none"
                  stroke="var(--ok)"
                  strokeWidth="2.25"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Withdrawing phase area & line */}
            {withdrawingPoints.length >= 2 && (
              <>
                <path
                  d={buildAreaPath(withdrawingPoints, xOf, yOf, baseY)}
                  fill={`url(#${withdrawGradId})`}
                />
                <path
                  d={buildLinePath(withdrawingPoints, xOf, yOf)}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.25"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Transition marker */}
            {hasTransitionMarker && (
              <g pointerEvents="none">
                <line
                  x1={transitionX}
                  y1={PAD.top}
                  x2={transitionX}
                  y2={baseY}
                  stroke="var(--ink-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />
                <text
                  x={transitionX}
                  y={PAD.top - 6}
                  textAnchor={
                    sim.savingsMonths / totalMonths > 0.85
                      ? 'end'
                      : sim.savingsMonths / totalMonths < 0.15
                        ? 'start'
                        : 'middle'
                  }
                  fontSize="10"
                  fontWeight="600"
                  fill="var(--ink-muted)"
                >
                  Uttagsstart
                </text>
              </g>
            )}

            {/* Hover / touch crosshair */}
            {activePoint && (
              <g pointerEvents="none">
                <line
                  x1={activeX}
                  y1={PAD.top}
                  x2={activeX}
                  y2={baseY}
                  stroke="var(--ink)"
                  strokeWidth="1"
                  opacity="0.45"
                />
                <circle
                  cx={activeX}
                  cy={activeY}
                  r="4.5"
                  fill={activeColor}
                  stroke="var(--bg-light)"
                  strokeWidth="2"
                />
              </g>
            )}
          </svg>

          {/* Floating tooltip */}
          {activePoint && (
            <div
              className={`pointer-events-none absolute top-2 z-10 bg-inchiostro text-on-ink-strong rounded-sm px-3 py-2 shadow-lg text-xs max-w-[205px] border border-seta-strong/40 ${
                activeIsRightHalf ? 'left-2' : 'right-2'
              }`}
            >
              <div className="font-bold tabular border-b border-on-ink-strong/20 pb-1 mb-1">
                {(() => {
                  const y = Math.floor(activePoint.month / 12);
                  const m = activePoint.month % 12;
                  return m > 0 ? `År ${y}, mån ${m}` : `År ${y}`;
                })()}
                <span className="font-normal text-on-ink-strong/80">
                  {' '}
                  · {activePoint.phase === 'saving' ? 'Sparfas' : 'Uttagsfas'}
                </span>
              </div>
              <div className="space-y-0.5 tabular">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-on-ink-strong/80">Kapital</span>
                  <strong>{formatWholeKr(activePoint.capital)}</strong>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-on-ink-strong/80">Ränta/mån</span>
                  <span>{formatWholeKr(activePoint.interest)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-on-ink-strong/80">
                    {activePoint.phase === 'saving' ? 'Insättning' : 'Uttag'}
                  </span>
                  <span>
                    {activePoint.phase === 'saving'
                      ? `+${formatWholeKr(activePoint.flow)}`
                      : `−${formatWholeKr(Math.abs(activePoint.flow))}`}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="text-[11px] text-grafite">
          Dra eller för pekaren över grafen för att se månadsvis kapital, ränta och inflationsjusterat uttag.
        </p>
      </div>

      {/* Controls */}
      <div className="space-y-5">
        {/* Phase 1 */}
        <div className="space-y-3.5">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.1em] text-grafite border-b border-seta pb-1.5">
            Fas 1 · Bygga kapital
          </h4>
          <ParamControl
            label="Startkapital idag"
            unit="kr"
            value={params.initialCapital}
            min={KAPITAL_LIMITS.initialCapital.min}
            max={KAPITAL_LIMITS.initialCapital.max}
            step={KAPITAL_LIMITS.initialCapital.step}
            accentColor="var(--ok)"
            integer
            onChange={(v) => updateParam('initialCapital', v)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ParamControl
              label="Månadssparande"
              unit="kr/mån"
              value={params.monthlySavings}
              min={KAPITAL_LIMITS.monthlySavings.min}
              max={KAPITAL_LIMITS.monthlySavings.max}
              step={KAPITAL_LIMITS.monthlySavings.step}
              accentColor="var(--ok)"
              integer
              helperAction={
                canApplyMonthSavings
                  ? {
                      label: `Hämta (${formatWholeKr(clampedMonthSavings)})`,
                      onClick: handleApplyMonthSavings,
                    }
                  : undefined
              }
              onChange={(v) => updateParam('monthlySavings', v)}
            />
            <ParamControl
              label="Spara i antal år"
              unit="år"
              value={params.savingsYears}
              min={KAPITAL_LIMITS.savingsYears.min}
              max={KAPITAL_LIMITS.savingsYears.max}
              step={KAPITAL_LIMITS.savingsYears.step}
              accentColor="var(--ok)"
              integer
              onChange={(v) => updateParam('savingsYears', v)}
            />
          </div>
        </div>

        {/* Phase 2 */}
        <div className="space-y-3.5">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.1em] text-grafite border-b border-seta pb-1.5">
            Fas 2 · Leva på kapital
          </h4>
          <ParamControl
            label="Önskat uttag (dagens värde)"
            unit="kr/mån"
            value={params.monthlyWithdrawal}
            min={KAPITAL_LIMITS.monthlyWithdrawal.min}
            max={KAPITAL_LIMITS.monthlyWithdrawal.max}
            step={KAPITAL_LIMITS.monthlyWithdrawal.step}
            accentColor="var(--accent)"
            integer
            onChange={(v) => updateParam('monthlyWithdrawal', v)}
          />
        </div>

        {/* Market */}
        <div className="space-y-3.5">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.1em] text-grafite border-b border-seta pb-1.5">
            Marknad
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ParamControl
              label="Årlig avkastning"
              unit="%"
              value={params.yearlyReturn}
              min={KAPITAL_LIMITS.yearlyReturn.min}
              max={KAPITAL_LIMITS.yearlyReturn.max}
              step={KAPITAL_LIMITS.yearlyReturn.step}
              accentColor="var(--ink)"
              onChange={(v) => updateParam('yearlyReturn', v)}
            />
            <ParamControl
              label="Årlig inflation"
              unit="%"
              value={params.yearlyInflation}
              min={KAPITAL_LIMITS.yearlyInflation.min}
              max={KAPITAL_LIMITS.yearlyInflation.max}
              step={KAPITAL_LIMITS.yearlyInflation.step}
              accentColor="var(--ink)"
              onChange={(v) => updateParam('yearlyInflation', v)}
            />
          </div>
        </div>
      </div>

      <p className="text-[11px] text-grafite leading-relaxed">
        Inställningarna sparas lokalt i den här webbläsaren. Simuleringen räknar med månadsvis sammansatt avkastning och inflationsjusterat uttag upp till 80 år framåt.
      </p>
    </section>
  );
}
