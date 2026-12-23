import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ChevronLeft, ChevronRight, Download, Search, Upload, X } from 'lucide-react';
import { EntryDialog } from './components/EntryDialog';
import { EntryList } from './components/EntryList';
import { ImportDialog } from './components/ImportDialog';
import { KapitalKollen } from './components/KapitalKollen';
import { CategoryIcon, LedgerIcon } from './components/MinimalIcons';
import { OverviewStats } from './components/OverviewStats';
import {
  ENTRY_LABELS,
  ENTRY_ORDER,
  addButtonLabel,
  buildCategoryMap,
  countStoreEntries,
  createEntryId,
  exportBackupJson,
  formatKr,
  formatMonthLong,
  getCustomCategories,
  getMonthEntries,
  getPlannedEntries,
  getToday,
  getTotalSaved,
  isRawEntry,
  loadStore,
  loadStyle,
  loadTheme,
  mergeStores,
  parseBackupJson,
  saveStore,
  saveStyle,
  saveTheme,
  shiftMonth,
  sumAmounts,
  type EntryType,
  type MonthEntry,
  type RawEntry,
  type ShowFilter,
  type SortMode,
  type StoreMap,
  type StyleChoice,
  type ThemeChoice,
} from './lib/budget';

interface ToastState {
  message: string;
  undo?: () => void;
}

interface ImportDraft {
  fileName: string;
  data: StoreMap;
  entryCount: number;
  categoryCount: number;
}

export default function App() {
  const today = useMemo(() => getToday(), []);
  const [items, setItems] = useState<StoreMap>(() => loadStore());
  const [month, setMonth] = useState<string>(() => today.slice(0, 7));
  const [tab, setTab] = useState<EntryType>('out');
  const [catFilter, setCatFilter] = useState<string | null>(null);
  const [showFilter, setShowFilter] = useState<ShowFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('date');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [theme, setTheme] = useState<ThemeChoice>(() => loadTheme());
  const [styleChoice, setStyleChoice] = useState<StyleChoice>(() => loadStyle());
  const [isDark, setIsDark] = useState<boolean>(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [importDraft, setImportDraft] = useState<ImportDraft | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const listSectionRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync theme, visual style, and mobile browser theme-color with documentElement
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === '' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      if (styleChoice === 'system') {
        document.documentElement.dataset.style = 'system';
      } else {
        delete document.documentElement.dataset.style;
      }

      const barColor =
        styleChoice === 'system'
          ? dark
            ? '#0C0C0E'
            : '#F5F5F7'
          : dark
            ? '#171211'
            : '#FDF2EE';
      let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.appendChild(meta);
      }
      meta.content = barColor;

      const faviconPalette =
        styleChoice === 'system'
          ? dark
            ? { bg: '#0C0C0E', ink: '#F5F5F7', accent: '#66ADFF', font: 'system-ui, sans-serif' }
            : { bg: '#F5F5F7', ink: '#111113', accent: '#0A58CA', font: 'system-ui, sans-serif' }
          : dark
            ? { bg: '#171211', ink: '#F5EAE6', accent: '#FF7373', font: 'Georgia, serif' }
            : { bg: '#FDF2EE', ink: '#161618', accent: '#B51F1F', font: 'Georgia, serif' };

      const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none"><rect x="1" y="1" width="38" height="38" rx="4" fill="${faviconPalette.bg}" stroke="${faviconPalette.ink}" stroke-width="2"/><text x="18" y="27.5" text-anchor="middle" font-family="${faviconPalette.font}" font-weight="700" font-size="22" fill="${faviconPalette.ink}">M</text><circle cx="30" cy="25.5" r="2.75" fill="${faviconPalette.accent}"/></svg>`;
      let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        iconLink.type = 'image/svg+xml';
        document.head.appendChild(iconLink);
      }
      iconLink.href = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;

      setIsDark(dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme, styleChoice]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (message: string, undo?: () => void) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, undo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 6000);
  };

  const updateStore = (updater: (prev: StoreMap) => StoreMap) => {
    setItems((prev) => {
      const next = updater(prev);
      saveStore(next);
      return next;
    });
  };

  const categories = useMemo(() => buildCategoryMap(items, isDark), [items, isDark]);
  const monthEntries = useMemo(
    () => getMonthEntries(items, month, today, categories),
    [items, month, today, categories]
  );

  const byType = (t: EntryType) => monthEntries.filter((e) => e.type === t);
  const outEntries = byType('out');
  const inEntries = byType('in');
  const saveEntries = byType('save');
  const activeTabEntries = byType(tab);

  const income = sumAmounts(inEntries);
  const totalOut = sumAmounts(outEntries);
  const totalSave = sumAmounts(saveEntries);
  const receivedIn = sumAmounts(inEntries.filter((e) => e.done));
  const left = Math.round((income - totalOut - totalSave) * 100) / 100;
  const share = income ? Math.max(0, Math.min(100, Math.round((left / income) * 100))) : 0;

  const meterColor =
    share < 10 ? 'var(--accent)' : share < 25 ? 'var(--warn)' : 'var(--ok)';

  const cumulativeSaved = useMemo(
    () => (tab === 'save' ? getTotalSaved(items, month) : 0),
    [tab, items, month]
  );

  // Accurate paid vs. unpaid calculation across expenses (per sub-item) and savings transfers
  let paidOut = 0;
  let unpaidOut = 0;
  let openOutCount = 0;
  const openItems: Array<{
    id: string;
    type: 'out' | 'save';
    name: string;
    due: string;
    remaining: number;
    late: boolean;
  }> = [];

  for (const e of outEntries) {
    if (e.subItems && e.subItems.length > 0) {
      const monthSubs = e.subItems.filter((s) => s.inMonth);
      const subPaid = sumAmounts(monthSubs.filter((s) => s.done));
      const subUnpaid = sumAmounts(monthSubs.filter((s) => !s.done));
      paidOut += subPaid;
      unpaidOut += subUnpaid;
      if (subUnpaid > 0) {
        openOutCount += 1;
        const unpaidSubs = monthSubs.filter((s) => !s.done);
        for (const sub of unpaidSubs) {
          const effDate = sub.effectiveDate || e.due;
          openItems.push({
            id: `${e.id}:${sub.id}`,
            type: 'out',
            name: `${e.name} (${sub.name})`,
            due: effDate,
            remaining: sub.amount,
            late: Boolean(effDate && effDate < today),
          });
        }
      }
    } else if (e.done) {
      paidOut += e.amount;
    } else {
      unpaidOut += e.amount;
      openOutCount += 1;
      openItems.push({
        id: e.id,
        type: 'out',
        name: e.name,
        due: e.due,
        remaining: e.amount,
        late: Boolean(e.due && e.due < today),
      });
    }
  }

  let paidSave = 0;
  let unpaidSave = 0;
  let openSaveCount = 0;
  for (const e of saveEntries) {
    if (e.done) {
      paidSave += e.amount;
    } else {
      unpaidSave += e.amount;
      openSaveCount += 1;
      openItems.push({
        id: e.id,
        type: 'save',
        name: e.name,
        due: e.due,
        remaining: e.amount,
        late: Boolean(e.due && e.due < today),
      });
    }
  }

  paidOut = Math.round(paidOut * 100) / 100;
  unpaidOut = Math.round(unpaidOut * 100) / 100;
  paidSave = Math.round(paidSave * 100) / 100;
  unpaidSave = Math.round(unpaidSave * 100) / 100;

  const totalObligations = Math.round((totalOut + totalSave) * 100) / 100;
  const totalPaid = Math.round((paidOut + paidSave) * 100) / 100;
  const totalRemaining = Math.round((unpaidOut + unpaidSave) * 100) / 100;
  const totalOpenCount = openOutCount + openSaveCount;
  const paidShare = totalObligations
    ? Math.max(0, Math.min(100, Math.round((totalPaid / totalObligations) * 100)))
    : 0;

  const overdueItems = openItems.filter((item) => item.late);
  const overdueCount = overdueItems.length;
  const overdueAmount =
    Math.round(overdueItems.reduce((acc, item) => acc + item.remaining, 0) * 100) / 100;

  const nextDue =
    openItems
      .filter((item) => item.due && !item.late)
      .sort((a, b) => a.due.localeCompare(b.due))[0] ?? null;

  const formatShortDue = (iso: string) =>
    `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

  const openCountLabel =
    openOutCount > 0 && openSaveCount > 0
      ? `${openOutCount} ${openOutCount === 1 ? 'utgift' : 'utgifter'} · ${openSaveCount} sparande`
      : openOutCount > 0
        ? `${openOutCount} ${openOutCount === 1 ? 'obetald utgift' : 'obetalda utgifter'}`
        : openSaveCount > 0
          ? `${openSaveCount} ${openSaveCount === 1 ? 'ej överfört sparande' : 'ej överförda sparanden'}`
          : totalObligations > 0
            ? 'Klart'
            : 'Inget inlagt';

  const tabStatus =
    tab === 'in'
      ? {
          label: 'Mottaget denna månad',
          value: `${formatKr(receivedIn)} av ${formatKr(income)}`,
        }
      : tab === 'save'
        ? {
            label: 'Totalt överfört till och med denna månad',
            value: formatKr(cumulativeSaved),
          }
        : null;

  const outCategoryTotals = useMemo(() => {
    if (tab !== 'out') return [] as Array<[string, number]>;
    return Object.keys(categories)
      .map((cat) => [cat, sumAmounts(activeTabEntries.filter((e) => e.cat === cat))] as [string, number])
      .filter(([, total]) => total > 0);
  }, [tab, categories, activeTabEntries]);

  const effectiveCatFilter =
    tab === 'out' && catFilter && outCategoryTotals.some(([c]) => c === catFilter)
      ? catFilter
      : null;

  const effectiveSort: SortMode = tab !== 'out' && sortMode === 'cat' ? 'date' : sortMode;
  const trimmedSearch = searchQuery.trim();
  const hasActiveFilters = Boolean(effectiveCatFilter || showFilter !== 'all' || trimmedSearch);

  const visibleEntries = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    return activeTabEntries
      .filter((e) => !effectiveCatFilter || e.cat === effectiveCatFilter)
      .filter((e) => showFilter === 'all' || (showFilter === 'paid') === e.done)
      .filter((e) => {
        if (!q) return true;
        const haystack = [
          e.name,
          e.payee || '',
          e.note || '',
          e.type === 'out' ? e.cat : '',
          ...(e.subItems ? e.subItems.map((s) => s.name) : []),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) =>
        effectiveSort === 'amount' ? b.amount - a.amount : a.due.localeCompare(b.due)
      );
  }, [activeTabEntries, effectiveCatFilter, showFilter, trimmedSearch, effectiveSort]);

  const plannedEntries = useMemo(
    () => getPlannedEntries(items, categories),
    [items, categories]
  );

  const visiblePlannedEntries = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    return plannedEntries
      .filter((e) => !effectiveCatFilter || e.cat === effectiveCatFilter)
      .filter((e) => showFilter === 'all' || (showFilter === 'paid') === e.done)
      .filter((e) => {
        if (!q) return true;
        const haystack = [
          e.name,
          e.payee || '',
          e.note || '',
          e.cat,
          ...(e.subItems ? e.subItems.map((s) => s.name) : []),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) =>
        effectiveSort === 'amount'
          ? b.amount - a.amount
          : (a.due || '9999-99-99').localeCompare(b.due || '9999-99-99')
      );
  }, [plannedEntries, effectiveCatFilter, showFilter, trimmedSearch, effectiveSort]);

  const plannedTotal = useMemo(() => sumAmounts(visiblePlannedEntries), [visiblePlannedEntries]);

  const existingEntryCount = useMemo(() => countStoreEntries(items), [items]);

  const addLabel = addButtonLabel(tab);

  const handleSwitchTab = (next: EntryType) => {
    setTab(next);
    setShowFilter('all');
    if (next !== 'out') {
      setCatFilter(null);
      if (sortMode === 'cat') setSortMode('date');
    }
  };

  const handleTogglePaid = (entry: MonthEntry, scope: 'month' | 'planned' = 'month') => {
    const raw = items[entry.id];
    if (!isRawEntry(raw)) return;
    const paidKey = !raw.date ? '_planned' : raw.excludeFromBudget ? raw.date.slice(0, 7) : month;
    const nextDone = !entry.done;
    const nextPaid: Record<string, boolean> = { ...(raw.paid || {}) };

    if (entry.type === 'out' && Array.isArray(raw.items) && raw.items.length > 0) {
      const nextItems = raw.items.map((sub) => {
        const subDate = sub.date && sub.date.trim() ? sub.date.trim() : '';
        const subKey = subDate
          ? subDate.slice(0, 7)
          : raw.date
            ? raw.rec && scope === 'month'
              ? month
              : raw.date.slice(0, 7)
            : '_planned';
        const inScope =
          Boolean(raw.excludeFromBudget) ||
          (scope === 'planned' ? subKey === '_planned' : subKey === month);
        if (!inScope) return sub;
        return {
          ...sub,
          paid: { ...(sub.paid || {}), [subKey]: nextDone },
        };
      });
      if (raw.excludeFromBudget || !raw.items.some((s) => Boolean(s.date))) {
        nextPaid[paidKey] = nextDone;
      }
      updateStore((prev) => ({
        ...prev,
        [entry.id]: { ...raw, paid: nextPaid, items: nextItems },
      }));
      return;
    }

    nextPaid[paidKey] = nextDone;
    updateStore((prev) => ({
      ...prev,
      [entry.id]: { ...raw, paid: nextPaid },
    }));
  };

  const handleToggleSubItem = (
    entry: MonthEntry,
    subItemId: string,
    scope: 'month' | 'planned' = 'month'
  ) => {
    const raw = items[entry.id];
    if (!isRawEntry(raw) || !Array.isArray(raw.items) || raw.items.length === 0) return;

    const getSubKey = (sub: { date?: string }) => {
      const subDate = sub.date && sub.date.trim() ? sub.date.trim() : '';
      if (subDate) return subDate.slice(0, 7);
      if (raw.date) return raw.rec && scope === 'month' ? month : raw.date.slice(0, 7);
      return '_planned';
    };

    const getSubAuto = (sub: { date?: string }) => {
      if (raw.excludeFromBudget || raw.method !== 'auto') return false;
      const effDate =
        (sub.date && sub.date.trim()) ||
        (raw.date ? (raw.rec && scope === 'month' ? entry.due : raw.date) : '');
      return Boolean(effDate && effDate <= today);
    };

    const nextItems = raw.items.map((sub) => {
      if (sub.id !== subItemId) return sub;
      const subKey = getSubKey(sub);
      const autoDue = getSubAuto(sub);
      const wasDone =
        sub.paid && Object.prototype.hasOwnProperty.call(sub.paid, subKey)
          ? Boolean(sub.paid[subKey])
          : autoDue;
      return {
        ...sub,
        paid: { ...(sub.paid || {}), [subKey]: !wasDone },
      };
    });

    const targetSub = nextItems.find((s) => s.id === subItemId);
    const nextPaid: Record<string, boolean> = { ...(raw.paid || {}) };
    if (targetSub) {
      const targetKey = getSubKey(targetSub);
      const sameMonthSubs = nextItems.filter((s) => getSubKey(s) === targetKey);
      nextPaid[targetKey] = sameMonthSubs.every((s) => {
        const autoDue = getSubAuto(s);
        return s.paid && Object.prototype.hasOwnProperty.call(s.paid, targetKey)
          ? Boolean(s.paid[targetKey])
          : autoDue;
      });
    }

    updateStore((prev) => ({
      ...prev,
      [entry.id]: { ...raw, paid: nextPaid, items: nextItems },
    }));
  };

  const handleOpenNew = () => {
    setEditingId(null);
    setDialogOpen(true);
  };

  const handleOpenEdit = (id: string) => {
    setEditingId(id);
    setDialogOpen(true);
  };

  const handleSaveEntry = (payload: {
    editingId: string | null;
    existing: RawEntry | null;
    split: boolean;
    entry: RawEntry;
    newCategoryName?: string;
    targetMonth: string;
  }) => {
    const { editingId: id, existing, split, entry, newCategoryName, targetMonth } = payload;
    const newId = !id || split ? createEntryId() : id;

    updateStore((prev) => {
      const next: StoreMap = { ...prev };
      if (newCategoryName) {
        next._cats = { list: [...getCustomCategories(prev), newCategoryName] };
      }
      if (split && id && existing) {
        next[id] = { ...existing, end: shiftMonth(month, -1) };
      }
      next[newId] = entry;
      return next;
    });

    setMonth(targetMonth);
    if (entry.type && entry.type !== tab) {
      setTab(entry.type);
      setShowFilter('all');
      if (entry.type !== 'out') {
        setCatFilter(null);
        if (sortMode === 'cat') setSortMode('date');
      }
    }
    setDialogOpen(false);
    setEditingId(null);
  };

  const handleDeleteEntry = (id: string, existing: RawEntry) => {
    const keepHistory = Boolean(existing.rec && existing.date.slice(0, 7) < month);
    const snapshot = existing;

    updateStore((prev) => {
      const next: StoreMap = { ...prev };
      if (keepHistory) {
        next[id] = { ...existing, end: shiftMonth(month, -1) };
      } else {
        delete next[id];
      }
      return next;
    });

    setDialogOpen(false);
    setEditingId(null);

    showToast(
      keepHistory ? 'Borttagen från och med denna månad' : 'Posten togs bort',
      () => {
        updateStore((prev) => ({
          ...prev,
          [id]: snapshot,
        }));
      }
    );
  };

  const handleDeleteCategory = (catName: string) => {
    updateStore((prev) => ({
      ...prev,
      _cats: { list: getCustomCategories(prev).filter((c) => c !== catName) },
    }));
  };

  const handleSelectCategoryFromStats = (cat: string) => {
    const nextFilter = catFilter === cat ? null : cat;
    setCatFilter(nextFilter);
    setTab('out');
    setShowFilter('all');
    if (nextFilter) {
      requestAnimationFrame(() => {
        listSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const handleThemeChange = (next: ThemeChoice) => {
    setTheme(next);
    saveTheme(next);
  };

  const handleStyleChange = (next: StyleChoice) => {
    setStyleChoice(next);
    saveStyle(next);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setCatFilter(null);
    setShowFilter('all');
  };

  const handleExportBackup = () => {
    try {
      const json = exportBackupJson(items);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `monadskoll-backup-${today}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Säkerhetskopia nedladdad');
    } catch {
      showToast('Kunde inte skapa säkerhetskopian.');
    }
  };

  const handleImportFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setImportDraft({
        fileName: file.name,
        ...parsed,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Kunde inte läsa filen.');
    }
  };

  const handleConfirmImport = (mode: 'merge' | 'replace') => {
    if (!importDraft) return;
    const snapshot = items;
    const next = mode === 'merge' ? mergeStores(items, importDraft.data) : importDraft.data;
    updateStore(() => next);
    setImportDraft(null);
    if (mode === 'replace') {
      handleResetFilters();
    }
    showToast(
      mode === 'merge' ? 'Säkerhetskopian slogs ihop' : 'All data ersattes från filen',
      () => {
        updateStore(() => snapshot);
      }
    );
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip">
      {/* Top editorial masthead (compact single-row with safe-area top) */}
      <header className="sticky top-0 z-30 bg-carta-light/95 backdrop-blur-sm border-b border-seta safe-top">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1.5 sm:gap-2.5 font-editorial font-extrabold text-[15px] min-[400px]:text-lg sm:text-2xl tracking-tight text-inchiostro uppercase whitespace-nowrap shrink-0"
          >
            <svg
              className="w-7 h-7 sm:w-9 sm:h-9 shrink-0"
              viewBox="0 0 40 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect
                x="1"
                y="1"
                width="38"
                height="38"
                rx="2"
                stroke="var(--ink)"
                strokeWidth="1.25"
              />
              <text
                x="19"
                y="27"
                textAnchor="middle"
                fontWeight="700"
                fontSize="22"
                fill="var(--ink)"
                className="font-editorial normal-case"
              >
                M
              </text>
              <circle cx="30" cy="26" r="2.2" fill="var(--accent)" />
            </svg>
            <span className="inline-flex items-baseline">
              <span>
                Månads<span className="italic font-normal text-rosso-corsa">koll</span>
              </span>
              <span
                aria-hidden="true"
                className="inline-block w-[5px] h-[5px] sm:w-1.5 sm:h-1.5 rounded-full bg-rosso-corsa ml-1 shrink-0"
              />
            </span>
          </a>

          <nav
            aria-label="Månadsväljare"
            className="flex items-center gap-0.5 sm:gap-2 min-w-0"
          >
            <button
              type="button"
              aria-label="Föregående månad"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="w-11 h-11 sm:w-10 sm:h-10 grid place-items-center border border-transparent hover:border-seta hover:bg-carta-classic/50 active:bg-carta-classic rounded-sm text-inchiostro transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className="font-editorial font-bold text-[13px] min-[400px]:text-sm sm:text-lg text-inchiostro whitespace-nowrap min-w-[6.75rem] min-[400px]:min-w-[7.75rem] sm:min-w-[10.5rem] text-center">
              {formatMonthLong(month)}
            </h1>
            <button
              type="button"
              aria-label="Nästa månad"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="w-11 h-11 sm:w-10 sm:h-10 grid place-items-center border border-transparent hover:border-seta hover:bg-carta-classic/50 active:bg-carta-classic rounded-sm text-inchiostro transition-colors cursor-pointer shrink-0"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </nav>

          <button
            type="button"
            onClick={handleOpenNew}
            className="hidden sm:inline-flex items-center justify-center bg-rosso-btn hover:bg-rosso-dark text-white text-xs font-bold uppercase tracking-[0.09em] px-4 py-2.5 min-h-[40px] rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {addLabel}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-24 sm:pb-12">
        {/* Hero balance strip */}
        <section className="py-6 sm:py-8 md:py-10 border-b-2 border-inchiostro grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-rosso-corsa">
                Månadsresultat · {formatMonthLong(month)}
              </span>
              <p
                className={`font-sans font-extrabold tracking-[-0.03em] tabular leading-none mt-2 ${
                  left < 0 ? 'text-rosso-corsa' : 'text-inchiostro'
                }`}
                style={{ fontSize: 'clamp(2.5rem, 6.2vw, 4.25rem)' }}
              >
                {formatKr(left)}
              </p>
              <p className="text-sm sm:text-[15px] font-medium text-inchiostro/85 mt-3 leading-relaxed max-w-xl">
                {left < 0
                  ? 'Underskott efter utgifter och sparande'
                  : 'Över efter utgifter och sparande'}
              </p>
            </div>

            {/* Income share gauge */}
            <div className="mt-6 max-w-xl">
              <div className="flex items-baseline justify-between gap-4">
                <strong
                  className={`text-sm font-bold ${
                    left < 0 ? 'text-rosso-corsa' : 'text-inchiostro'
                  }`}
                >
                  {income ? (left < 0 ? 'Underskott' : `${share} % över`) : 'Lägg in en inkomst'}
                </strong>
                <span className="text-xs font-semibold text-inchiostro/85 tabular">
                  {income ? `${formatKr(Math.max(0, left))} av ${formatKr(income)}` : ''}
                </span>
              </div>
              <div
                role="meter"
                aria-label="Andel av inkomsten som är över"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={share}
                className="w-full h-1 bg-carta-classic rounded-full overflow-hidden mt-2.5"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${share}%`, backgroundColor: meterColor }}
                />
              </div>
              <div className="grid grid-cols-3 text-[11px] font-semibold text-inchiostro/80 tabular mt-1.5">
                <span>0</span>
                <span className="text-center">50</span>
                <span className="text-right">100 %</span>
              </div>
            </div>
          </div>

          {/* Ledger section tabs */}
          <div className="lg:col-span-5 flex flex-col justify-end gap-3">
            <div
              role="tablist"
              aria-label="Kontodelar"
              className="grid grid-cols-3 gap-2"
            >
              {ENTRY_ORDER.map((t) => {
                const active = t === tab;
                const amount = sumAmounts(byType(t));
                return (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-pressed={active}
                    onClick={() => handleSwitchTab(t)}
                    className={`text-left p-2.5 sm:p-3.5 rounded-sm border transition-colors cursor-pointer min-w-0 flex flex-col justify-between min-h-[70px] sm:min-h-[76px] active:scale-[0.98] ${
                      active
                        ? 'bg-inchiostro border-inchiostro text-on-ink-strong'
                        : 'bg-carta-surface border-seta-strong text-inchiostro hover:border-inchiostro hover:bg-carta-classic/35'
                    }`}
                  >
                    <span
                      className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] font-bold uppercase tracking-[0.06em] sm:tracking-[0.1em] min-w-0 ${
                        active ? 'text-on-ink-strong/95' : 'text-inchiostro/80'
                      }`}
                    >
                      <LedgerIcon type={t} active={active} className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{ENTRY_LABELS[t].plural}</span>
                    </span>
                    <strong
                      className={`block font-sans font-extrabold tracking-[-0.01em] text-[13px] min-[400px]:text-sm sm:text-lg tabular mt-1 leading-tight break-words ${
                        active ? 'text-on-ink-strong' : 'text-inchiostro'
                      }`}
                    >
                      {formatKr(amount)}
                    </strong>
                  </button>
                );
              })}
            </div>
            {/* Read-only overview of remaining bills & savings transfers */}
            <div className="bg-carta-surface border border-seta-strong rounded-sm p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.1em] text-grafite">
                    Kvar att betala
                  </span>
                  <span className="block text-xs font-medium text-grafite mt-0.5 tabular">
                    {openCountLabel}
                  </span>
                </div>
                <strong
                  className={`font-sans font-extrabold text-xl sm:text-2xl tabular leading-none whitespace-nowrap shrink-0 ${
                    totalRemaining === 0 && totalObligations > 0
                      ? 'text-pine'
                      : 'text-inchiostro'
                  }`}
                >
                  {formatKr(totalRemaining)}
                </strong>
              </div>

              {totalObligations > 0 && (
                <>
                  <div
                    role="meter"
                    aria-label="Andel av månadens utgifter och sparande som är betalt eller överfört"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={paidShare}
                    className="w-full h-1 bg-carta-classic rounded-full overflow-hidden"
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${paidShare}%`,
                        backgroundColor: 'var(--ok)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[11px] text-grafite tabular">
                    <span>
                      {totalSave > 0 ? 'Betalt & överfört' : 'Betalt'}:{' '}
                      <strong className="font-semibold text-inchiostro">
                        {formatKr(totalPaid)}
                      </strong>{' '}
                      av {formatKr(totalObligations)}
                    </span>
                    {unpaidOut > 0 && unpaidSave > 0 && (
                      <span>
                        Utgifter {formatKr(unpaidOut)} · Sparande {formatKr(unpaidSave)}
                      </span>
                    )}
                  </div>
                </>
              )}

              {(overdueCount > 0 || nextDue || (totalObligations > 0 && totalOpenCount === 0)) && (
                <div className="border-t border-seta pt-2 space-y-1 text-xs tabular">
                  {overdueCount > 0 && (
                    <p className="font-semibold text-rosso-corsa">
                      Försenade: {overdueCount} st · {formatKr(overdueAmount)}
                    </p>
                  )}
                  {nextDue && (
                    <p className="text-grafite truncate">
                      Nästa:{' '}
                      <strong className="font-semibold text-inchiostro">
                        {formatShortDue(nextDue.due)} · {nextDue.name}
                        {nextDue.type === 'save' ? ' (sparande)' : ''}
                      </strong>{' '}
                      · {formatKr(nextDue.remaining)}
                    </p>
                  )}
                  {totalObligations > 0 && totalOpenCount === 0 && (
                    <p className="font-semibold text-pine">
                      {totalSave > 0 ? 'Allt betalt och överfört' : 'Alla räkningar betalda'}
                    </p>
                  )}
                </div>
              )}
            </div>

            {tabStatus && (
              <p className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-inchiostro/85 font-medium border-t border-seta-strong pt-2.5 tabular">
                <span>{tabStatus.label}</span>
                <strong className="text-inchiostro font-bold">{tabStatus.value}</strong>
              </p>
            )}
          </div>
        </section>

        {/* Main 12-column broadsheet content */}
        <div className="pt-8 lg:pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-0 items-start">
          {/* Left column: active ledger list */}
          <section
            ref={listSectionRef}
            className="lg:col-span-7 lg:pr-8 lg:border-r border-seta scroll-mt-20 space-y-4"
          >
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-inchiostro pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-rosso-corsa">
                  Månadens bokföring
                </span>
                <h2 className="font-editorial font-bold text-2xl sm:text-3xl text-inchiostro mt-0.5 leading-tight">
                  {ENTRY_LABELS[tab].plural}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-grafite tabular">
                {hasActiveFilters ? (
                  <>
                    <span>
                      {visibleEntries.length} av {activeTabEntries.length} poster
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="font-bold text-rosso-corsa hover:underline cursor-pointer"
                    >
                      Rensa
                    </button>
                  </>
                ) : (
                  <>
                    {activeTabEntries.length}{' '}
                    {activeTabEntries.length === 1 ? 'post' : 'poster'}
                  </>
                )}
              </span>
            </div>

            {/* Category distribution bar & interactive filter buttons (Utgifter only) */}
            {tab === 'out' && outCategoryTotals.length > 0 && (
              <div className="space-y-3">
                <div
                  aria-hidden="true"
                  className="flex gap-[2px] h-2.5 w-full bg-seta/50 rounded-[1px] overflow-hidden"
                >
                  {outCategoryTotals.map(([cat, total]) => (
                    <span
                      key={cat}
                      className="h-full transition-opacity duration-200"
                      style={{
                        flex: total,
                        backgroundColor: categories[cat],
                        opacity: !effectiveCatFilter || effectiveCatFilter === cat ? 1 : 0.2,
                      }}
                    />
                  ))}
                </div>

                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Filtrera på kategori"
                >
                  <button
                    type="button"
                    aria-pressed={!effectiveCatFilter}
                    onClick={() => setCatFilter(null)}
                    className={`px-3 py-1.5 sm:px-3.5 sm:py-2 min-h-[38px] text-xs font-semibold rounded-sm border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      !effectiveCatFilter
                        ? 'bg-inchiostro border-inchiostro text-carta-light'
                        : 'bg-carta-surface border-seta-strong text-inchiostro hover:border-inchiostro hover:bg-carta-classic/35'
                    }`}
                  >
                    Alla
                  </button>
                  {outCategoryTotals.map(([cat, total]) => {
                    const active = effectiveCatFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCatFilter((prev) => (prev === cat ? null : cat))}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 min-h-[38px] text-xs font-semibold rounded-sm border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-inchiostro border-inchiostro text-on-ink-strong'
                            : 'bg-carta-surface border-seta-strong text-inchiostro hover:border-inchiostro hover:bg-carta-classic/35'
                        }`}
                      >
                        <CategoryIcon category={cat} active={active} className="w-3.5 h-3.5 shrink-0" />
                        <span>{cat}</span>
                        <span
                          className={`tabular ${
                            active ? 'font-medium text-on-ink-strong/95' : 'font-normal text-grafite'
                          }`}
                        >
                          {formatKr(total)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Consolidated search, filter & sort toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-grafite absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Sök namn, mottagare eller anteckning"
                  aria-label="Sök poster"
                  className="w-full bg-carta-surface border border-seta-strong rounded-sm pl-9 pr-10 h-[46px] sm:h-[42px] text-base sm:text-sm font-medium text-inchiostro placeholder:text-grafite/80 focus:border-inchiostro focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Rensa sökning"
                    className="w-10 h-10 grid place-items-center absolute right-0.5 top-1/2 -translate-y-1/2 text-grafite hover:text-inchiostro transition-colors cursor-pointer rounded-sm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:shrink-0">
                <label className="block sm:w-32">
                  <span className="sr-only">Visa</span>
                  <select
                    aria-label="Visa"
                    value={showFilter}
                    onChange={(e) => setShowFilter(e.target.value as ShowFilter)}
                    className="w-full bg-carta-surface border border-seta-strong rounded-sm px-2.5 h-[46px] sm:h-[42px] text-base sm:text-sm font-medium text-inchiostro focus:border-inchiostro focus:outline-none cursor-pointer"
                  >
                    <option value="all">Alla poster</option>
                    <option value="open">Ej avbockade</option>
                    <option value="paid">Avbockade</option>
                  </select>
                </label>

                <label className="block sm:w-36">
                  <span className="sr-only">Sortering</span>
                  <select
                    aria-label="Sortering"
                    value={effectiveSort}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="w-full bg-carta-surface border border-seta-strong rounded-sm px-2.5 h-[46px] sm:h-[42px] text-base sm:text-sm font-medium text-inchiostro focus:border-inchiostro focus:outline-none cursor-pointer"
                  >
                    <option value="date">Efter datum</option>
                    <option value="amount">Störst först</option>
                    <option value="cat" disabled={tab !== 'out'}>
                      Per kategori
                    </option>
                  </select>
                </label>
              </div>
            </div>

            <EntryList
              entries={visibleEntries}
              allCount={activeTabEntries.length}
              tab={tab}
              sort={effectiveSort}
              today={today}
              month={month}
              categories={categories}
              addLabel={addLabel}
              hasActiveFilters={hasActiveFilters}
              searchQuery={trimmedSearch}
              onResetFilters={handleResetFilters}
              onTogglePaid={(e) => handleTogglePaid(e, 'month')}
              onToggleSubItem={(e, subId) => handleToggleSubItem(e, subId, 'month')}
              onEdit={handleOpenEdit}
              onAdd={handleOpenNew}
            />

            {/* Utkast / Planerat (excluded from monthly totals & charts) */}
            {tab === 'out' && visiblePlannedEntries.length > 0 && (
              <div className="pt-6 space-y-3 border-t border-seta">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-grafite">
                      Ingår inte i månadsbudgeten
                    </span>
                    <h3 className="font-editorial font-bold text-xl text-inchiostro mt-0.5 leading-tight">
                      Utkast / Planerat
                    </h3>
                  </div>
                  <div className="text-right tabular">
                    <span className="block text-xs font-medium text-grafite">
                      {visiblePlannedEntries.length}{' '}
                      {visiblePlannedEntries.length === 1 ? 'post' : 'poster'}
                    </span>
                    <strong className="font-sans font-bold text-sm text-inchiostro">
                      {formatKr(plannedTotal)}
                    </strong>
                  </div>
                </div>

                <EntryList
                  entries={visiblePlannedEntries}
                  allCount={plannedEntries.length}
                  tab="out"
                  sort={effectiveSort === 'cat' ? 'date' : effectiveSort}
                  today={today}
                  month={month}
                  categories={categories}
                  addLabel={addLabel}
                  variant="planned"
                  onTogglePaid={(e) => handleTogglePaid(e, 'planned')}
                  onToggleSubItem={(e, subId) => handleToggleSubItem(e, subId, 'planned')}
                  onEdit={handleOpenEdit}
                  onAdd={handleOpenNew}
                />
              </div>
            )}
            {/* KapitalKollen future planner (Sparande tab only) */}
            {tab === 'save' && <KapitalKollen monthSavings={totalSave} />}
          </section>

          {/* Right column: editorial overview sidebar */}
          <div className="lg:col-span-5 lg:pl-8">
            <OverviewStats
              items={items}
              month={month}
              today={today}
              categories={categories}
              activeFilter={effectiveCatFilter}
              onSelectMonth={setMonth}
              onSelectCategory={handleSelectCategoryFromStats}
            />
          </div>
        </div>
      </main>

      {/* Mobile primary floating add button (within 15% sticky height budget + safe-area) */}
      <button
        type="button"
        onClick={handleOpenNew}
        style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
        className="sm:hidden fixed right-4 z-30 bg-rosso-btn hover:bg-rosso-dark active:scale-[0.97] text-white text-xs font-bold uppercase tracking-[0.09em] px-5 py-3.5 min-h-[48px] rounded-sm shadow-lg transition-transform cursor-pointer"
      >
        {addLabel}
      </button>

      {/* Editorial footer */}
      <footer className="bg-carta-classic border-t border-seta mt-10 pb-20 sm:pb-0 safe-bottom">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div>
            <span className="inline-flex items-baseline font-editorial font-extrabold text-xl uppercase tracking-tight text-inchiostro">
              <span>
                Månads<span className="italic font-normal text-rosso-corsa">koll</span>
              </span>
              <span
                aria-hidden="true"
                className="inline-block w-[5px] h-[5px] rounded-full bg-rosso-corsa ml-1 shrink-0"
              />
            </span>
            <p className="text-xs text-grafite mt-1">
              Sparas bara i den här webbläsaren.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 w-full sm:w-auto">
            <div className="w-full sm:w-auto">
              <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-grafite mb-1.5">
                Säkerhetskopia
              </span>
              <div className="grid grid-cols-2 sm:flex gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center justify-center gap-1.5 bg-carta-light border border-seta-strong hover:border-inchiostro text-inchiostro text-xs font-bold uppercase tracking-[0.08em] px-4 py-2.5 min-h-[46px] sm:min-h-[44px] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  Exportera
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 bg-carta-light border border-seta-strong hover:border-inchiostro text-inchiostro text-xs font-bold uppercase tracking-[0.08em] px-4 py-2.5 min-h-[46px] sm:min-h-[44px] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  Importera
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFileChange}
                  className="sr-only"
                  aria-label="Välj säkerhetskopia"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
              <label className="block w-full sm:w-36">
                <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-grafite mb-1.5">
                  Stil
                </span>
                <select
                  aria-label="Stil"
                  value={styleChoice}
                  onChange={(e) => handleStyleChange(e.target.value as StyleChoice)}
                  className="w-full bg-carta-light border border-seta-strong rounded-sm px-3 py-2.5 min-h-[46px] sm:min-h-[44px] text-base sm:text-sm font-medium text-inchiostro focus:border-inchiostro focus:outline-none cursor-pointer"
                >
                  <option value="carta">Carta Rosa</option>
                  <option value="system">System</option>
                </select>
              </label>

              <label className="block w-full sm:w-40">
                <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-grafite mb-1.5">
                  Färgtema
                </span>
                <select
                  aria-label="Färgtema"
                  value={theme}
                  onChange={(e) => handleThemeChange(e.target.value as ThemeChoice)}
                  className="w-full bg-carta-light border border-seta-strong rounded-sm px-3 py-2.5 min-h-[46px] sm:min-h-[44px] text-base sm:text-sm font-medium text-inchiostro focus:border-inchiostro focus:outline-none cursor-pointer"
                >
                  <option value="">Automatiskt</option>
                  <option value="light">Ljust</option>
                  <option value="dark">Mörkt</option>
                </select>
              </label>
            </div>
          </div>
        </div>
      </footer>

      {/* Entry modal */}
      <EntryDialog
        open={dialogOpen}
        editingId={editingId}
        items={items}
        month={month}
        today={today}
        tab={tab}
        categories={categories}
        activeFilter={effectiveCatFilter}
        onClose={() => {
          setDialogOpen(false);
          setEditingId(null);
        }}
        onSave={handleSaveEntry}
        onDelete={handleDeleteEntry}
        onDeleteCategory={handleDeleteCategory}
      />

      {/* Backup import confirmation dialog */}
      <ImportDialog
        open={Boolean(importDraft)}
        fileName={importDraft?.fileName || ''}
        entryCount={importDraft?.entryCount || 0}
        categoryCount={importDraft?.categoryCount || 0}
        existingCount={existingEntryCount}
        onCancel={() => setImportDraft(null)}
        onMerge={() => handleConfirmImport('merge')}
        onReplace={() => handleConfirmImport('replace')}
      />

      {/* Undo toast (clears floating mobile CTA and safe-area) */}
      {toast && (
        <div
          role="status"
          style={{ bottom: 'calc(4.75rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed left-4 right-4 sm:bottom-5 sm:left-auto sm:right-5 sm:!bottom-5 z-50 toast-enter"
        >
          <div className="bg-inchiostro text-on-ink-strong border border-rosso-corsa rounded-sm px-4 py-3 shadow-xl flex items-center justify-between sm:justify-start gap-4">
            <span className="text-xs font-semibold tracking-wide">{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
                className="text-xs font-bold uppercase tracking-[0.08em] text-accent-on-ink hover:underline cursor-pointer whitespace-nowrap shrink-0 py-1 min-h-[36px]"
              >
                Ångra
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
