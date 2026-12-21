import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { CategoryIcon } from './MinimalIcons';
import {
  formatKr,
  formatMonthLong,
  formatMonthShort,
  getMonthEntries,
  shiftMonth,
  sumAmounts,
  type StoreMap,
} from '../lib/budget';

interface OverviewStatsProps {
  items: StoreMap;
  month: string;
  today: string;
  categories: Record<string, string>;
  activeFilter: string | null;
  onSelectMonth: (month: string) => void;
  onSelectCategory: (cat: string) => void;
}

type SegmentKey = 'out' | 'sav' | 'rest';

export function OverviewStats({
  items,
  month,
  today,
  categories,
  activeFilter,
  onSelectMonth,
  onSelectCategory,
}: OverviewStatsProps) {
  const [selectedSeg, setSelectedSeg] = useState<SegmentKey | null>(null);
  const [inspectedMonth, setInspectedMonth] = useState<string | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<Set<number>>(() => new Set());
  const [isOpen, setIsOpen] = useState(true);

  const currentEntries = useMemo(
    () => getMonthEntries(items, month, today, categories),
    [items, month, today, categories]
  );

  const inc = sumAmounts(currentEntries.filter((i) => i.type === 'in'));
  const out = sumAmounts(currentEntries.filter((i) => i.type === 'out'));
  const sav = sumAmounts(currentEntries.filter((i) => i.type === 'save'));
  const rest = Math.max(0, Math.round((inc - out - sav) * 100) / 100);

  const pct = (v: number) => (inc ? `${Math.round((v / inc) * 100)} %` : '–');

  const base = Math.max(inc, out + sav) || 1;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  const segments: Array<{
    key: SegmentKey;
    label: string;
    value: number;
    color: string;
    activeColor: string;
  }> = [
    {
      key: 'out',
      label: 'Utgifter',
      value: out,
      color: 'var(--series-out)',
      activeColor: 'var(--series-out-active)',
    },
    {
      key: 'sav',
      label: 'Sparande',
      value: sav,
      color: 'var(--series-save)',
      activeColor: 'var(--series-save-active)',
    },
    {
      key: 'rest',
      label: 'Över',
      value: rest,
      color: 'var(--series-rest)',
      activeColor: 'var(--series-rest-active)',
    },
  ];

  const activeSegment = segments.find((s) => s.key === selectedSeg && s.value > 0) ?? null;
  const visibleArcCount = segments.filter((s) => s.value > 0).length;
  const arcGap = visibleArcCount > 1 ? 1.5 : 0;

  let runningOffset = 0;
  const arcs = segments.map((seg) => {
    const rawDash = (seg.value / base) * circumference;
    const dash = Math.max(0, rawDash - arcGap);
    const offset = -(runningOffset + arcGap / 2);
    runningOffset += rawDash;
    return { ...seg, dash, offset };
  });

  const history = useMemo(() => {
    return [-5, -4, -3, -2, -1, 0].map((delta) => {
      const m = shiftMonth(month, delta);
      const entries = getMonthEntries(items, m, today, categories);
      return {
        month: m,
        values: [
          sumAmounts(entries.filter((i) => i.type === 'in')),
          sumAmounts(entries.filter((i) => i.type === 'out')),
          sumAmounts(entries.filter((i) => i.type === 'save')),
        ] as [number, number, number],
      };
    });
  }, [items, month, today, categories]);

  const seriesMeta = [
    { label: 'Inkomst', color: 'var(--series-rest)', activeColor: 'var(--series-rest-active)' },
    { label: 'Utgifter', color: 'var(--series-out)', activeColor: 'var(--series-out-active)' },
    { label: 'Sparande', color: 'var(--series-save)', activeColor: 'var(--series-save-active)' },
  ];

  const selectedMonthKey =
    inspectedMonth && history.some((h) => h.month === inspectedMonth) ? inspectedMonth : month;
  const selectedMonthData = history.find((h) => h.month === selectedMonthKey) ?? history[history.length - 1];
  const selectedMonthLeft =
    Math.round(
      (selectedMonthData.values[0] - selectedMonthData.values[1] - selectedMonthData.values[2]) * 100
    ) / 100;

  const maxBar = Math.max(
    1,
    ...history.flatMap((h) => h.values.filter((_, idx) => !hiddenSeries.has(idx)))
  );

  const topCategories = useMemo(() => {
    return Object.keys(categories)
      .map((cat) => [cat, sumAmounts(currentEntries.filter((i) => i.type === 'out' && i.cat === cat))] as const)
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1]);
  }, [categories, currentEntries]);

  const toggleSeries = (idx: number) => {
    setHiddenSeries((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleSeg = (key: SegmentKey) => {
    setSelectedSeg((prev) => (prev === key ? null : key));
  };

  return (
    <aside aria-label="Översikt och statistik">
      <details
        open={isOpen}
        onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}
        className="group"
      >
        <summary className="flex items-center justify-between border-b-2 border-inchiostro pb-3 cursor-pointer select-none">
          <div>
            <span className="block text-[11px] font-bold tracking-[0.12em] uppercase text-rosso-corsa">
              Analys & Nyckeltal
            </span>
            <h2 className="font-editorial font-bold text-2xl text-inchiostro mt-0.5 leading-tight">
              Översikt
            </h2>
          </div>
          <span
            aria-hidden="true"
            className="w-11 h-11 grid place-items-center border border-seta-strong rounded-sm text-inchiostro transition-transform duration-200 group-open:rotate-180 shrink-0"
          >
            <ChevronDown className="w-4 h-4" />
          </span>
        </summary>

        <div className="pt-6 space-y-8">
          {/* 01. Income distribution donut (stacked full-width legend) */}
          <section className="pb-7 border-b border-seta">
            <div className="flex flex-col items-center gap-5">
              <div className="relative w-40 h-40 shrink-0">
                <svg
                  viewBox="0 0 100 100"
                  role="group"
                  aria-label="Fördelning av månadens inkomst"
                  className="w-full h-full block"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="var(--rule)"
                    strokeWidth="12"
                  />
                  {arcs.map((seg) =>
                    seg.dash > 0 ? (
                      <circle
                        key={seg.key}
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={activeSegment?.key === seg.key ? 14 : 12}
                        transform="rotate(-90 50 50)"
                        strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
                        strokeDashoffset={seg.offset}
                        opacity={!activeSegment || activeSegment.key === seg.key ? 1 : 0.42}
                        tabIndex={0}
                        role="button"
                        aria-pressed={activeSegment?.key === seg.key}
                        aria-label={`${seg.label} ${formatKr(seg.value)}, ${pct(seg.value)}`}
                        onClick={() => toggleSeg(seg.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSeg(seg.key);
                          }
                        }}
                        className="cursor-pointer transition-opacity duration-200 focus:outline-none"
                      />
                    ) : null
                  )}
                </svg>
                <div
                  aria-hidden="true"
                  className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3"
                >
                  {activeSegment ? (
                    <>
                      <span className="text-[11px] text-grafite font-semibold">
                        {activeSegment.label}
                      </span>
                      <strong className="font-sans font-extrabold tracking-[-0.01em] text-lg text-inchiostro tabular leading-tight mt-0.5">
                        {formatKr(activeSegment.value)}
                      </strong>
                      <span className="text-[11px] text-grafite font-medium tabular mt-0.5">
                        {pct(activeSegment.value)}
                      </span>
                    </>
                  ) : (
                    <>
                      <strong className="font-sans font-extrabold tracking-[-0.02em] text-2xl text-inchiostro tabular leading-none">
                        {pct(sav)}
                      </strong>
                      <span className="text-[11px] text-grafite font-medium mt-1">sparkvot</span>
                    </>
                  )}
                </div>
              </div>

              <div className="w-full space-y-2">
                {segments.map((seg) => {
                  const pressed = activeSegment?.key === seg.key;
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => toggleSeg(seg.key)}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm rounded-sm border transition-colors min-h-[46px] cursor-pointer ${
                        pressed
                          ? 'bg-inchiostro border-inchiostro text-on-ink-strong font-semibold'
                          : 'bg-carta-surface border-seta-strong hover:border-inchiostro hover:bg-carta-classic/35 text-inchiostro'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: pressed ? seg.activeColor : seg.color }}
                        />
                        <span className="truncate font-semibold">{seg.label}</span>
                        <span
                          className={`text-xs tabular shrink-0 ${
                            pressed ? 'text-on-ink-strong/95 font-medium' : 'text-grafite'
                          }`}
                        >
                          · {pct(seg.value)}
                        </span>
                      </span>
                      <span className="tabular font-semibold whitespace-nowrap shrink-0">
                        {formatKr(seg.value)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-xs text-grafite mt-4 leading-relaxed">
              {inc
                ? 'Andel av månadens inkomst. Tryck på en del för att markera den.'
                : 'Lägg in en inkomst för att se sparkvoten.'}
            </p>
          </section>

          {/* 02. 6-month column chart */}
          <section className="pb-7 border-b border-seta">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.1em] text-inchiostro mb-4">
              Senaste sex månaderna
            </h3>

            <div className="grid grid-cols-6 gap-1.5">
              {history.map((h) => {
                const pressed = h.month === selectedMonthKey;
                const aria = `${formatMonthLong(h.month)}: ${h.values
                  .map((v, i) => `${seriesMeta[i].label} ${formatKr(v)}`)
                  .join(', ')}`;
                return (
                  <button
                    key={h.month}
                    type="button"
                    aria-pressed={pressed}
                    aria-label={aria}
                    onClick={() => setInspectedMonth(h.month)}
                    className={`flex flex-col items-stretch rounded-sm border overflow-hidden transition-colors cursor-pointer ${
                      pressed
                        ? 'bg-carta-surface border-inchiostro text-inchiostro'
                        : 'bg-carta-surface border-seta-strong hover:border-inchiostro hover:bg-carta-classic/35 text-grafite'
                    }`}
                  >
                    <div className="w-full h-24 flex items-end justify-center gap-[2px] px-1 pt-2 pb-1">
                      {h.values.map((v, i) => {
                        const hidden = hiddenSeries.has(i);
                        const heightPct = hidden ? 0 : Math.max(v > 0 ? 3 : 0, (v / maxBar) * 100);
                        return (
                          <span
                            key={seriesMeta[i].label}
                            title={`${seriesMeta[i].label} ${formatKr(v)}`}
                            className="w-[27%] rounded-t-[1px] transition-[height] duration-300"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: seriesMeta[i].color,
                              minHeight: hidden || v === 0 ? '0px' : '2px',
                            }}
                          />
                        );
                      })}
                    </div>
                    <span
                      className={`text-[11px] font-semibold py-1.5 text-center capitalize border-t transition-colors ${
                        pressed
                          ? 'bg-inchiostro text-carta-light border-inchiostro'
                          : 'text-grafite border-seta'
                      }`}
                    >
                      {formatMonthShort(h.month).replace('.', '')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Unboxed hairline summary for selected month (static info) */}
            <div className="mt-5 border-t border-b border-seta py-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-seta/70">
                <strong className="font-editorial font-bold text-base text-inchiostro">
                  {formatMonthLong(selectedMonthData.month)}
                </strong>
                {selectedMonthData.month !== month && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMonth(selectedMonthData.month);
                      setInspectedMonth(null);
                    }}
                    className="bg-inchiostro hover:bg-rosso-btn text-carta-light text-[11px] font-bold uppercase tracking-[0.08em] px-3 py-1.5 rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Öppna månaden
                  </button>
                )}
              </div>
              {seriesMeta.map((s, idx) => (
                <div key={s.label} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-grafite">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label}
                  </span>
                  <span className="font-semibold text-inchiostro tabular">
                    {formatKr(selectedMonthData.values[idx])}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between text-sm pt-2 border-t border-seta/70">
                <span className="font-semibold text-inchiostro">Över</span>
                <strong
                  className={`font-bold tabular ${
                    selectedMonthLeft < 0 ? 'text-rosso-corsa' : 'text-inchiostro'
                  }`}
                >
                  {formatKr(selectedMonthLeft)}
                </strong>
              </div>
            </div>

            {/* Interactive series toggles */}
            <div className="flex flex-wrap gap-1.5 mt-4">
              {seriesMeta.map((s, idx) => {
                const visible = !hiddenSeries.has(idx);
                return (
                  <button
                    key={s.label}
                    type="button"
                    aria-pressed={visible}
                    onClick={() => toggleSeries(idx)}
                    className={`flex items-center gap-2 px-3 py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold rounded-sm border transition-colors cursor-pointer ${
                      visible
                        ? 'bg-inchiostro border-inchiostro text-carta-light'
                        : 'bg-carta-surface border-seta-strong text-grafite line-through hover:border-inchiostro hover:text-inchiostro'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: visible ? s.activeColor : s.color }}
                    />
                    {s.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 03. Top categories ranked directly on canvas (no outer wrapper box) */}
          {topCategories.length > 0 && (
            <section>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.1em] text-inchiostro border-b border-inchiostro pb-2 mb-3">
                Största kategorierna
              </h3>
              <ol className="space-y-2">
                {topCategories.slice(0, 5).map(([cat, value], index) => {
                  const isPressed = activeFilter === cat;
                  const barPct = (value / topCategories[0][1]) * 100;
                  const sharePct = out > 0 ? Math.round((value / out) * 100) : 0;
                  return (
                    <li key={cat}>
                      <button
                        type="button"
                        aria-pressed={isPressed}
                        onClick={() => onSelectCategory(cat)}
                        className={`w-full text-left p-3 rounded-sm border transition-colors min-h-[48px] cursor-pointer ${
                          isPressed
                            ? 'bg-inchiostro border-inchiostro text-on-ink-strong'
                            : 'bg-carta-surface border-seta-strong text-inchiostro hover:border-inchiostro hover:bg-carta-classic/35'
                        }`}
                      >
                        <div className="flex items-baseline gap-3">
                          <span
                            className={`font-sans font-extrabold text-lg tabular shrink-0 leading-none ${
                              isPressed ? 'text-on-ink-strong' : 'text-rosso-corsa'
                            }`}
                          >
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                              <span
                                className={`inline-flex items-center gap-1.5 font-semibold truncate ${
                                  isPressed ? 'text-on-ink-strong' : 'text-inchiostro'
                                }`}
                              >
                                <CategoryIcon category={cat} active={isPressed} className="w-4 h-4 shrink-0" />
                                <span className="truncate">{cat}</span>
                              </span>
                              <span
                                className={`text-xs tabular whitespace-nowrap shrink-0 ${
                                  isPressed ? 'text-on-ink-strong/95 font-medium' : 'text-grafite'
                                }`}
                              >
                                {formatKr(value)} · {sharePct} %
                              </span>
                            </div>
                            <div
                              className={`w-full h-1.5 mt-2 overflow-hidden rounded-[1px] ${
                                isPressed ? 'bg-carta-light/25' : 'bg-seta'
                              }`}
                            >
                              <div
                                className="h-full transition-[width] duration-300"
                                style={{
                                  width: `${barPct}%`,
                                  backgroundColor: isPressed ? 'var(--on-ink)' : categories[cat],
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <p className="text-xs text-grafite mt-3 pt-2.5 border-t border-seta">
                Tryck på en kategori för att filtrera listan.
              </p>
            </section>
          )}
        </div>
      </details>
    </aside>
  );
}
