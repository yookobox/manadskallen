import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { CategoryIcon } from './MinimalIcons';
import {
  ENTRY_LABELS,
  ENTRY_ORDER,
  METHOD_LABELS,
  addButtonLabel,
  createSubItemId,
  formatKr,
  formatMonthShort,
  getAllPayees,
  getCustomCategories,
  getDueDate,
  hasDatedSubItems,
  parseAmount,
  sumAmounts,
  type EntryType,
  type PaymentMethod,
  type RawEntry,
  type StoreMap,
  type SubItem,
} from '../lib/budget';

interface SubItemDraft {
  id: string;
  name: string;
  amountText: string;
  date: string;
  done: boolean;
  paidMap: Record<string, boolean>;
}

interface EntryDialogProps {
  open: boolean;
  editingId: string | null;
  items: StoreMap;
  month: string;
  today: string;
  tab: EntryType;
  categories: Record<string, string>;
  activeFilter: string | null;
  onClose: () => void;
  onSave: (payload: {
    editingId: string | null;
    existing: RawEntry | null;
    split: boolean;
    entry: RawEntry;
    newCategoryName?: string;
    targetMonth: string;
  }) => void;
  onDelete: (id: string, existing: RawEntry) => void;
  onDeleteCategory: (catName: string) => void;
}

const TYPE_SHORT_LABELS: Record<EntryType, string> = {
  out: 'Utgift',
  in: 'Inkomst',
  save: 'Sparande',
};

const EVERY_OPTIONS: Array<{ value: string; label: string; summary: string }> = [
  { value: '0', label: 'En gång', summary: '' },
  { value: '1', label: 'Månad', summary: 'Varje månad' },
  { value: '3', label: 'Kvartal', summary: 'Varje kvartal' },
  { value: '12', label: 'År', summary: 'Varje år' },
];

const METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: '', label: 'Inget' },
  { value: 'auto', label: 'Autogiro' },
  { value: 'efaktura', label: 'E-faktura' },
  { value: 'klarna', label: 'Betaltjänst' },
];

export function EntryDialog({
  open,
  editingId,
  items,
  month,
  today,
  tab,
  categories,
  activeFilter,
  onClose,
  onSave,
  onDelete,
  onDeleteCategory,
}: EntryDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const newCatInputRef = useRef<HTMLInputElement>(null);
  const lastSubNameRef = useRef<HTMLInputElement>(null);

  const existingRaw = editingId ? items[editingId] : undefined;
  const existing = existingRaw && 'date' in existingRaw ? existingRaw : null;
  const split = Boolean(existing && existing.rec && existing.date.slice(0, 7) < month);

  const [entryType, setEntryType] = useState<EntryType>(tab);
  const [amountText, setAmountText] = useState('');
  const [name, setName] = useState('');
  const [cat, setCat] = useState('Övrigt');
  const [isAddingCat, setIsAddingCat] = useState(false);
  const [newCatInput, setNewCatInput] = useState('');
  const [pendingCatName, setPendingCatName] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [excludeFromBudget, setExcludeFromBudget] = useState(false);
  const [every, setEvery] = useState('0');
  const [payee, setPayee] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('');
  const [paid, setPaid] = useState(true);
  const [note, setNote] = useState('');
  const [subItems, setSubItems] = useState<SubItemDraft[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [error, setError] = useState('');
  const [armedDeleteCat, setArmedDeleteCat] = useState(false);

  const customCats = getCustomCategories(items);
  const payees = getAllPayees(items);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open) {
      const nextType: EntryType = existing ? existing.type || 'out' : tab;
      const hasDetails = Boolean(
        existing &&
          (existing.rec || existing.payee || existing.method || existing.note)
      );

      setEntryType(nextType);
      setAmountText(existing ? String(existing.amount).replace('.', ',') : '');
      setName(existing ? existing.name : '');
      setCat(
        existing && existing.cat && Object.prototype.hasOwnProperty.call(categories, existing.cat)
          ? existing.cat
          : activeFilter || 'Övrigt'
      );
      setIsAddingCat(false);
      setNewCatInput('');
      setPendingCatName(null);
      const initialDate = existing
        ? split
          ? getDueDate(existing, month)
          : existing.date
        : month === today.slice(0, 7)
          ? today
          : `${month}-01`;
      const existingHasSubDates = Boolean(existing && hasDatedSubItems(existing));
      const initialExcluded = Boolean(
        existing &&
          nextType === 'out' &&
          (existing.excludeFromBudget || (!existing.date && !existingHasSubDates))
      );
      setDate(initialDate);
      setExcludeFromBudget(initialExcluded);
      setEvery(existing && existing.rec ? String(Number(existing.every) || 1) : '0');
      setPayee(existing?.payee || '');
      setMethod(existing?.method || '');
      setNote(existing?.note || '');
      const initialPaidKey =
        existing && !existing.date
          ? '_planned'
          : existing && existing.excludeFromBudget
            ? existing.date.slice(0, 7)
            : month;
      const existingAutoDue =
        existing &&
        !initialExcluded &&
        existing.date &&
        existing.method === 'auto' &&
        getDueDate(existing, month) <= today;
      setPaid(
        existing
          ? existing.paid && Object.prototype.hasOwnProperty.call(existing.paid, initialPaidKey)
            ? Boolean(existing.paid[initialPaidKey])
            : Boolean(existingAutoDue)
          : true
      );
      if (
        existing &&
        nextType === 'out' &&
        Array.isArray(existing.items) &&
        existing.items.length > 0
      ) {
        setSubItems(
          existing.items.map((sub) => {
            const subDate = sub.date && sub.date.trim() ? sub.date.trim() : '';
            const effDate = subDate || (split ? getDueDate(existing, month) : existing.date) || '';
            const effKey = subDate
              ? subDate.slice(0, 7)
              : existing.date
                ? existing.rec
                  ? month
                  : existing.date.slice(0, 7)
                : '_planned';
            const subAutoDue =
              !existing.excludeFromBudget &&
              existing.method === 'auto' &&
              Boolean(effDate) &&
              effDate <= today;
            return {
              id: sub.id,
              name: sub.name,
              amountText: String(sub.amount).replace('.', ','),
              date: subDate,
              done:
                sub.paid && Object.prototype.hasOwnProperty.call(sub.paid, effKey)
                  ? Boolean(sub.paid[effKey])
                  : Boolean(subAutoDue),
              paidMap: { ...(sub.paid || {}) },
            };
          })
        );
      } else {
        setSubItems([]);
      }
      setShowDetails(hasDetails);
      setError('');
      setArmedDeleteCat(false);

      if (!dlg.open) dlg.showModal();
      if (!existing) {
        requestAnimationFrame(() => amountRef.current?.focus());
      }
    } else if (dlg.open) {
      dlg.close();
    }
    // Reset only when dialog opens or target entry changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  const parsedAmount = parseAmount(amountText) || 0;
  const hasSubItems = entryType === 'out' && subItems.length > 0;
  const subItemsTotal = sumAmounts(
    subItems.map((s) => {
      const n = parseAmount(s.amountText);
      return { amount: Number.isFinite(n) && n > 0 ? n : 0 };
    })
  );
  const effectiveDisplayAmount = hasSubItems ? subItemsTotal : parsedAmount;
  const anySubItemHasDate = hasSubItems && subItems.some((s) => Boolean(s.date));
  const mustBeExcluded = entryType === 'out' && !date && !anySubItemHasDate;
  const subDoneCount = hasSubItems ? subItems.filter((s) => s.done).length : 0;
  const allSubDone = hasSubItems && subDoneCount === subItems.length;

  const subDistribution = (() => {
    if (!hasSubItems) return [] as Array<{ key: string; label: string; total: number }>;
    const map = new Map<string, number>();
    for (const s of subItems) {
      const n = parseAmount(s.amountText);
      const amt = Number.isFinite(n) && n > 0 ? n : 0;
      const key = s.date ? s.date.slice(0, 7) : date ? date.slice(0, 7) : '_planned';
      map.set(key, Math.round(((map.get(key) || 0) + amt) * 100) / 100);
    }
    if (map.size < 2) return [];
    const sorted = [...map.entries()].sort(([a], [b]) => {
      if (a === '_planned') return 1;
      if (b === '_planned') return -1;
      return a.localeCompare(b);
    });
    return sorted.map(([key, total]) => ({
      key,
      label:
        key === '_planned'
          ? 'Utan datum'
          : `${formatMonthShort(key).replace('.', '')} ${key.slice(0, 4)}`,
      total,
    }));
  })();
  const everyNum = Number(every) || 0;
  const isAuto = entryType === 'out' && method === 'auto';
  const title = existing
    ? `Ändra ${ENTRY_LABELS[entryType].singular}`
    : addButtonLabel(entryType).slice(2);

  // Merge existing categories with a locally staged new category name (until save)
  const allCatNames =
    pendingCatName && !Object.prototype.hasOwnProperty.call(categories, pendingCatName)
      ? [...Object.keys(categories), pendingCatName]
      : Object.keys(categories);

  // Build concise summary line for collapsed "Fler detaljer"
  const detailsSummaryParts: string[] = [];
  const everySummary = EVERY_OPTIONS.find((o) => o.value === every)?.summary;
  if (everySummary) detailsSummaryParts.push(everySummary);
  if (entryType === 'out' && method && METHOD_LABELS[method]) {
    const label = METHOD_LABELS[method];
    detailsSummaryParts.push(label.charAt(0).toUpperCase() + label.slice(1));
  }
  if (entryType === 'out' && payee.trim()) detailsSummaryParts.push(payee.trim());
  if (note.trim()) detailsSummaryParts.push('Anteckning');

  const detailsSummary =
    detailsSummaryParts.length > 0
      ? detailsSummaryParts.join(' · ')
      : entryType === 'out'
        ? 'Upprepning, betalsätt, mottagare, anteckning'
        : 'Upprepning och anteckning';

  const commitInlineCategory = () => {
    const trimmed = newCatInput.trim();
    if (!trimmed || trimmed.startsWith('_')) {
      setError('Skriv ett namn på kategorin.');
      return;
    }
    const existingMatch = Object.keys(categories).find(
      (c) => c.toLowerCase() === trimmed.toLowerCase()
    );
    if (existingMatch) {
      setCat(existingMatch);
      setPendingCatName(null);
    } else {
      setPendingCatName(trimmed);
      setCat(trimmed);
    }
    setIsAddingCat(false);
    setNewCatInput('');
    setError('');
    setArmedDeleteCat(false);
  };

  const handleAddSubItem = () => {
    setSubItems((prev) => {
      const carryAmount =
        prev.length === 0 && parsedAmount > 0 ? amountText.trim() : '';
      return [
        ...prev,
        {
          id: createSubItemId(),
          name: '',
          amountText: carryAmount,
          date: '',
          done: paid,
          paidMap: {},
        },
      ];
    });
    setError('');
    requestAnimationFrame(() => lastSubNameRef.current?.focus());
  };

  const handleUpdateSubItem = (id: string, patch: Partial<SubItemDraft>) => {
    setSubItems((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setError('');
  };

  const handleRemoveSubItem = (id: string) => {
    setSubItems((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0 && prev.length > 0) {
        setPaid(prev.every((s) => s.done));
        const sum = sumAmounts(
          prev.map((s) => {
            const n = parseAmount(s.amountText);
            return { amount: Number.isFinite(n) && n > 0 ? n : 0 };
          })
        );
        if (sum > 0) setAmountText(String(sum).replace('.', ','));
      }
      return remaining;
    });
    setError('');
  };

  const handleSave = () => {
    const trimmedName = name.trim();
    const minDate = split ? `${month}-01` : '';

    if (!trimmedName) {
      setError('Skriv vad utgiften gäller.');
      return;
    }
    const allowNoDate = entryType === 'out';
    if ((!date && !allowNoDate) || (date && minDate && date < minDate)) {
      setError('Välj ett datum från och med visad månad.');
      return;
    }

    const finalExcluded =
      entryType === 'out' && (excludeFromBudget || (!date && !anySubItemHasDate));
    const rec = date ? everyNum > 0 : false;
    const targetKey = !date
      ? '_planned'
      : existing && existing.date && !existing.excludeFromBudget
        ? month
        : date.slice(0, 7);
    const nextMethod: PaymentMethod = entryType === 'out' ? method : '';
    const nextAuto = nextMethod === 'auto' && Boolean(date) && !finalExcluded;

    let finalAmount = parseAmount(amountText);
    let savedSubItems: SubItem[] | undefined;

    if (hasSubItems) {
      const built: SubItem[] = [];
      for (const s of subItems) {
        const subName = s.name.trim();
        const subAmount = parseAmount(s.amountText);
        if (!subName || !(subAmount > 0)) {
          setError('Fyll i namn och belopp över 0 för varje delpost.');
          return;
        }
        const subDate = s.date ? s.date.trim() : '';
        const subPaidKey = subDate
          ? subDate.slice(0, 7)
          : date
            ? rec && existing && existing.date && !existing.excludeFromBudget
              ? month
              : date.slice(0, 7)
            : '_planned';
        const subAuto =
          nextMethod === 'auto' && Boolean(subDate || date) && !finalExcluded;
        const subPaid: Record<string, boolean> = { ...s.paidMap };
        if (split) {
          for (const m of Object.keys(subPaid)) {
            if (m < month) delete subPaid[m];
          }
        }
        if (subPaidKey !== '_planned') {
          delete subPaid._planned;
        }
        if (subAuto) {
          if (!(existing && existing.method === 'auto')) delete subPaid[subPaidKey];
        } else if (s.done) {
          subPaid[subPaidKey] = true;
        } else {
          delete subPaid[subPaidKey];
        }
        if (
          !subDate &&
          existing &&
          existing.date &&
          date &&
          !existing.rec &&
          date.slice(0, 7) !== month
        ) {
          delete subPaid[month];
          if (!subAuto && s.done) {
            subPaid[date.slice(0, 7)] = true;
          }
        }
        built.push({
          id: s.id,
          name: subName,
          amount: subAmount,
          ...(subDate ? { date: subDate } : {}),
          ...(Object.keys(subPaid).length > 0 ? { paid: subPaid } : {}),
        });
      }
      savedSubItems = built;
      finalAmount = sumAmounts(built);
    } else if (!(finalAmount > 0)) {
      setError('Skriv ett belopp över 0.');
      amountRef.current?.focus();
      return;
    }

    let resolvedCat = cat;
    let newCategoryName: string | undefined;

    if (entryType === 'out') {
      // Handle an unconfirmed inline category typed by the user right before hitting Save
      if (isAddingCat && newCatInput.trim()) {
        const trimmed = newCatInput.trim();
        if (trimmed.startsWith('_')) {
          setError('Skriv ett namn på kategorin.');
          return;
        }
        const existingMatch = Object.keys(categories).find(
          (c) => c.toLowerCase() === trimmed.toLowerCase()
        );
        resolvedCat = existingMatch || trimmed;
      }

      if (!Object.prototype.hasOwnProperty.call(categories, resolvedCat)) {
        newCategoryName = resolvedCat;
      }
    }

    const effectivePaid = hasSubItems ? subItems.every((s) => s.done) : paid;
    const nextPaid: Record<string, boolean> = { ...(existing?.paid || {}) };
    if (split) {
      for (const m of Object.keys(nextPaid)) {
        if (m < month) delete nextPaid[m];
      }
    }
    if (date || anySubItemHasDate) {
      delete nextPaid._planned;
    }

    if (nextAuto) {
      if (!(existing && existing.method === 'auto')) delete nextPaid[targetKey];
    } else if (effectivePaid) {
      nextPaid[targetKey] = true;
    } else {
      delete nextPaid[targetKey];
    }

    if (existing && existing.date && date && !existing.rec && date.slice(0, 7) !== month) {
      delete nextPaid[month];
      if (!nextAuto && effectivePaid) {
        nextPaid[date.slice(0, 7)] = true;
      }
    }

    let resolvedTargetMonth = month;
    if (!finalExcluded) {
      if (hasSubItems && anySubItemHasDate) {
        const subMonths = savedSubItems!
          .map((s) => (s.date ? s.date.slice(0, 7) : date ? date.slice(0, 7) : ''))
          .filter(Boolean)
          .sort();
        if (subMonths.includes(month)) {
          resolvedTargetMonth = month;
        } else if (subMonths.length > 0) {
          resolvedTargetMonth = subMonths[0];
        }
      } else if (date) {
        resolvedTargetMonth = date.slice(0, 7);
      }
    }

    onSave({
      editingId,
      existing,
      split,
      newCategoryName,
      targetMonth: resolvedTargetMonth,
      entry: {
        type: entryType,
        name: trimmedName,
        amount: finalAmount,
        date,
        rec,
        every: rec ? everyNum : 0,
        cat: resolvedCat,
        payee: entryType === 'out' ? payee.trim() : '',
        method: nextMethod,
        note: note.trim(),
        paid: nextPaid,
        end: rec && existing?.end ? existing.end : null,
        ...(savedSubItems ? { items: savedSubItems } : {}),
        ...(finalExcluded ? { excludeFromBudget: true } : {}),
      },
    });
  };

  const handleDeleteCategory = () => {
    if (!armedDeleteCat) {
      setArmedDeleteCat(true);
      return;
    }
    if (pendingCatName && cat === pendingCatName) {
      setPendingCatName(null);
    } else {
      onDeleteCategory(cat);
    }
    setCat('Övrigt');
    setArmedDeleteCat(false);
  };

  const fieldCls =
    'mt-1.5 block w-full bg-carta-surface border border-seta-strong rounded-sm px-3 py-2.5 min-h-[46px] text-inchiostro text-base sm:text-[15px] placeholder:text-grafite/70 focus:border-inchiostro focus:outline-none transition-colors';
  const labelCls = 'block text-[11px] font-bold uppercase tracking-[0.09em] text-grafite';
  const isCustomSelected = customCats.includes(cat) || (pendingCatName !== null && cat === pendingCatName);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="entry-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
          if (e.target === newCatInputRef.current) {
            e.preventDefault();
            commitInlineCategory();
            return;
          }
          e.preventDefault();
          handleSave();
        }
      }}
      className="fixed inset-0 m-0 ml-auto h-dvh max-h-dvh w-[min(100%,30rem)] max-w-full p-0 bg-carta-light text-inchiostro border-0 border-l-2 border-inchiostro rounded-none overflow-hidden shadow-2xl max-sm:ml-0 max-sm:mt-auto max-sm:h-auto max-sm:max-h-[92dvh] max-sm:w-full max-sm:border-l-0 max-sm:border-t-2 max-sm:rounded-t-md"
    >
      <div className="flex flex-col h-full max-h-dvh max-sm:max-h-[92dvh]">
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0 bg-carta-light"
        >
          <span className="w-10 h-1 bg-seta rounded-full" />
        </div>

        {/* Pinned header */}
        <div className="shrink-0 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b-2 border-inchiostro bg-carta-light space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-rosso-corsa">
                {ENTRY_LABELS[entryType].plural}
              </span>
              <h2
                id="entry-dialog-title"
                className="font-editorial font-bold text-2xl sm:text-[26px] text-inchiostro leading-tight mt-0.5"
              >
                {title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Stäng"
              className="w-11 h-11 grid place-items-center border border-seta-strong rounded-sm text-inchiostro hover:bg-carta-classic active:bg-carta-classic transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Type switcher when adding a new entry */}
          {!existing && (
            <div
              role="group"
              aria-label="Typ av post"
              className="grid grid-cols-3 gap-1 p-1 bg-carta-classic/65 border border-seta-strong rounded-sm"
            >
              {ENTRY_ORDER.map((t) => {
                const active = t === entryType;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setEntryType(t);
                      setError('');
                    }}
                    className={`min-h-[40px] px-2 text-xs font-bold uppercase tracking-[0.07em] rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-inchiostro text-carta-light'
                        : 'text-inchiostro/80 hover:text-inchiostro hover:bg-carta-light/60'
                    }`}
                  >
                    {TYPE_SHORT_LABELS[t]}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Scrollable form body with subtle thin scrollbar */}
        <div className="flex-1 overflow-y-auto overscroll-contain drawer-scroll px-5 sm:px-6 py-5 space-y-5">
          {/* Amount input (auto-calculated summary when sub-items exist) */}
          {hasSubItems ? (
            <div className="block">
              <span className={labelCls}>Totalbelopp</span>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 bg-carta-classic/40 border-b-2 border-inchiostro px-3.5 py-2.5 rounded-t-sm">
                <strong className="font-sans font-extrabold text-3xl sm:text-4xl text-inchiostro tabular leading-none">
                  {formatKr(subItemsTotal)}
                </strong>
              </div>
              <p className="text-xs text-grafite mt-1.5">
                Räknas ut automatiskt från {subItems.length}{' '}
                {subItems.length === 1 ? 'delpost' : 'delposter'}.
              </p>
              {subDistribution.length > 0 && (
                <p className="text-xs font-medium text-inchiostro/85 mt-1 tabular">
                  Fördelning:{' '}
                  {subDistribution.map((b) => `${b.label} (${formatKr(b.total)})`).join(' · ')}
                </p>
              )}
            </div>
          ) : (
            <label className="block">
              <span className={labelCls}>Belopp</span>
              <div className="mt-1.5 flex items-baseline gap-2 bg-carta-surface border-b-2 border-inchiostro px-3.5 py-2.5 rounded-t-sm focus-within:bg-carta-classic/30 transition-colors">
                <input
                  ref={amountRef}
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={amountText}
                  onChange={(e) => {
                    setAmountText(e.target.value);
                    setError('');
                  }}
                  className="flex-1 min-w-0 bg-transparent font-sans lining-amount font-bold text-3xl sm:text-4xl text-inchiostro placeholder:text-grafite/40 focus:outline-none leading-none"
                />
                <span
                  aria-hidden="true"
                  className="text-lg font-semibold text-grafite select-none shrink-0"
                >
                  kr
                </span>
              </div>
            </label>
          )}

          {/* Description */}
          <label className={labelCls}>
            Vad gäller det?
            <input
              type="text"
              maxLength={60}
              placeholder={ENTRY_LABELS[entryType].placeholder}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              className={fieldCls}
            />
          </label>

          {/* Category quick-select buttons (out only) */}
          {entryType === 'out' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={labelCls}>Kategori</span>
                {isCustomSelected && (
                  <button
                    type="button"
                    onClick={handleDeleteCategory}
                    className="text-[11px] font-bold tracking-[0.04em] text-rosso-corsa hover:text-rosso-dark cursor-pointer"
                  >
                    {armedDeleteCat ? 'Tryck igen: ändras till Övrigt' : `Ta bort ${cat}`}
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Välj kategori"
                className="flex flex-wrap gap-1.5"
              >
                {allCatNames.map((catName) => {
                  const selected = cat === catName;
                  return (
                    <button
                      key={catName}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setCat(catName);
                        setArmedDeleteCat(false);
                        setIsAddingCat(false);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] max-sm:min-h-[44px] text-xs font-semibold rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'bg-inchiostro border-inchiostro text-on-ink-strong'
                          : 'bg-carta-surface border-seta-strong text-inchiostro hover:border-inchiostro hover:bg-carta-classic/35'
                      }`}
                    >
                      <CategoryIcon category={catName} active={selected} className="w-3.5 h-3.5 shrink-0" />
                      <span>{catName}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  aria-expanded={isAddingCat}
                  onClick={() => {
                    const next = !isAddingCat;
                    setIsAddingCat(next);
                    if (next) requestAnimationFrame(() => newCatInputRef.current?.focus());
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-2 min-h-[40px] max-sm:min-h-[44px] text-xs font-semibold rounded-sm border border-dashed transition-colors cursor-pointer whitespace-nowrap ${
                    isAddingCat
                      ? 'border-inchiostro bg-carta-classic/60 text-inchiostro'
                      : 'border-grafite/50 text-grafite hover:border-inchiostro hover:text-inchiostro'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ny</span>
                </button>
              </div>

              {isAddingCat && (
                <div className="flex gap-2 pt-1">
                  <input
                    ref={newCatInputRef}
                    type="text"
                    maxLength={24}
                    aria-label="Namn på ny kategori"
                    placeholder="Namn på ny kategori"
                    value={newCatInput}
                    onChange={(e) => {
                      setNewCatInput(e.target.value);
                      setError('');
                    }}
                    className="flex-1 min-w-0 bg-carta-surface border border-seta-strong rounded-sm px-3 py-2 min-h-[44px] text-base sm:text-sm text-inchiostro placeholder:text-grafite/70 focus:border-inchiostro focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={commitInlineCategory}
                    className="px-4 py-2 min-h-[44px] text-xs font-bold uppercase tracking-[0.07em] bg-inchiostro hover:bg-rosso-corsa text-on-ink-strong rounded-sm transition-colors cursor-pointer shrink-0"
                  >
                    Lägg till
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Sub-items builder (out only) */}
          {entryType === 'out' && (
            <div className="space-y-2.5">
              {subItems.length === 0 ? (
                <button
                  type="button"
                  onClick={handleAddSubItem}
                  className="w-full flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 border border-dashed border-seta-strong hover:border-inchiostro hover:bg-carta-classic/30 text-grafite hover:text-inchiostro text-xs font-bold uppercase tracking-[0.08em] rounded-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Dela upp i delposter</span>
                </button>
              ) : (
                <div className="space-y-2.5 border-t border-b border-seta py-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={labelCls}>Delposter ({subItems.length})</span>
                    <span className="text-xs font-medium text-grafite tabular">
                      {subDoneCount} av {subItems.length} betalda
                    </span>
                  </div>

                  <div className="space-y-2">
                    {subItems.map((sub, idx) => (
                      <div
                        key={sub.id}
                        className="bg-carta-surface border border-seta-strong rounded-sm p-1.5 space-y-1.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-pressed={sub.done}
                            aria-label={`${sub.done ? 'Avmarkera' : 'Markera'} delpost ${sub.name || idx + 1}`}
                            onClick={() => handleUpdateSubItem(sub.id, { done: !sub.done })}
                            className="w-9 min-h-[40px] max-sm:min-h-[44px] shrink-0 grid place-items-center cursor-pointer rounded-sm"
                          >
                            <span
                              className={`w-5 h-5 rounded-sm border grid place-items-center transition-colors ${
                                sub.done
                                  ? 'bg-inchiostro border-inchiostro text-on-ink-strong'
                                  : 'border-grafite/70 bg-transparent hover:border-inchiostro'
                              }`}
                            >
                              {sub.done && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
                            </span>
                          </button>

                          <input
                            ref={idx === subItems.length - 1 ? lastSubNameRef : undefined}
                            type="text"
                            maxLength={60}
                            placeholder={idx === 0 ? 'T.ex. Flyg t/r' : idx === 1 ? 'T.ex. Hotell' : 'Delpost'}
                            aria-label={`Namn på delpost ${idx + 1}`}
                            value={sub.name}
                            onChange={(e) =>
                              handleUpdateSubItem(sub.id, { name: e.target.value })
                            }
                            className="flex-1 min-w-0 bg-transparent px-1.5 py-2 min-h-[40px] max-sm:min-h-[44px] text-base sm:text-sm font-medium text-inchiostro placeholder:text-grafite/60 focus:outline-none"
                          />

                          <div className="flex items-baseline gap-1 border-l border-seta pl-2 pr-1 shrink-0 w-[6.5rem]">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="0"
                              aria-label={`Belopp för delpost ${idx + 1}`}
                              value={sub.amountText}
                              onChange={(e) =>
                                handleUpdateSubItem(sub.id, { amountText: e.target.value })
                              }
                              className="w-full min-w-0 bg-transparent text-right font-sans font-semibold text-base sm:text-sm text-inchiostro tabular placeholder:text-grafite/50 focus:outline-none"
                            />
                            <span aria-hidden="true" className="text-xs text-grafite select-none">
                              kr
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveSubItem(sub.id)}
                            aria-label={`Ta bort delpost ${sub.name || idx + 1}`}
                            className="w-9 min-h-[40px] max-sm:min-h-[44px] grid place-items-center text-grafite hover:text-rosso-corsa rounded-sm transition-colors cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pl-10 pr-1.5 pb-1 pt-1 border-t border-seta/60">
                          <label className="inline-flex items-center gap-2 text-[11px] font-medium text-grafite">
                            <span>Datum</span>
                            <input
                              type="date"
                              aria-label={`Betaldatum för delpost ${sub.name || idx + 1}`}
                              value={sub.date}
                              onChange={(e) =>
                                handleUpdateSubItem(sub.id, { date: e.target.value })
                              }
                              className="bg-carta-light/70 border border-seta-strong rounded-sm px-2 py-1 min-h-[34px] max-sm:min-h-[40px] text-base sm:text-xs font-medium text-inchiostro focus:border-inchiostro focus:outline-none"
                            />
                          </label>
                          {sub.date ? (
                            <button
                              type="button"
                              onClick={() => handleUpdateSubItem(sub.id, { date: '' })}
                              className="text-[11px] font-bold text-grafite hover:text-rosso-corsa transition-colors cursor-pointer py-1"
                            >
                              Rensa datum
                            </button>
                          ) : (
                            <span className="text-[11px] text-grafite/85">
                              {date ? 'Ärver huvuddatum' : 'Utan datum'}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddSubItem}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] max-sm:min-h-[44px] bg-carta-surface border border-seta-strong hover:border-inchiostro text-inchiostro text-xs font-bold uppercase tracking-[0.07em] rounded-sm transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Lägg till delpost</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Date (optional for expenses) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="entry-date-input" className={labelCls}>
                Datum eller förfallodag
              </label>
              {entryType === 'out' && date && !split && (
                <button
                  type="button"
                  onClick={() => {
                    setDate('');
                    if (!anySubItemHasDate) setExcludeFromBudget(true);
                    setEvery('0');
                    setError('');
                  }}
                  className="text-[11px] font-bold text-grafite hover:text-rosso-corsa transition-colors cursor-pointer"
                >
                  Rensa datum
                </button>
              )}
            </div>
            <input
              id="entry-date-input"
              type="date"
              min={split ? `${month}-01` : undefined}
              value={date}
              onChange={(e) => {
                const nextDate = e.target.value;
                setDate(nextDate);
                if (!nextDate && entryType === 'out' && !anySubItemHasDate) {
                  setExcludeFromBudget(true);
                  setEvery('0');
                }
                setError('');
              }}
              className={fieldCls}
            />
            {entryType === 'out' && !date && (
              <p className="text-xs text-grafite leading-relaxed">
                {anySubItemHasDate
                  ? 'Inget huvuddatum valt — delposter med datum räknas i sina egna månader.'
                  : <>Inget datum valt — sparas i <strong>Utkast / Planerat</strong> utan att påverka månadsbudgeten.</>}
              </p>
            )}
          </div>

          {/* Exclude from budget toggle (out only) */}
          {entryType === 'out' && (
            <label
              className={`flex items-start gap-3 min-h-[44px] px-3.5 py-2.5 bg-carta-surface border border-seta-strong rounded-sm text-sm transition-colors ${
                mustBeExcluded ? 'opacity-80 cursor-default' : 'cursor-pointer hover:border-inchiostro'
              }`}
            >
              <input
                type="checkbox"
                checked={excludeFromBudget || mustBeExcluded}
                disabled={mustBeExcluded}
                onChange={(e) => setExcludeFromBudget(e.target.checked)}
                className="w-5 h-5 mt-0.5 accent-[var(--ink)] rounded-sm cursor-pointer disabled:cursor-default shrink-0"
              />
              <span className="min-w-0">
                <span className="block font-medium text-inchiostro">
                  Räkna inte med i budgeten
                </span>
                <span className="block text-xs text-grafite mt-0.5 leading-relaxed">
                  Visas under <strong>Utkast / Planerat</strong> utan att påverka månadsresultatet eller diagrammen.
                </span>
              </span>
            </label>
          )}

          {/* Paid / received / transferred status */}
          {isAuto && date && !excludeFromBudget ? (
            <p className="text-xs text-grafite border-t border-seta pt-3 leading-relaxed">
              Markeras som betald automatiskt på förfallodagen. Misslyckas dragningen kan du bocka ur den i listan.
            </p>
          ) : hasSubItems ? (
            <label className="flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 bg-carta-surface border border-seta-strong rounded-sm cursor-pointer text-sm font-medium text-inchiostro hover:border-inchiostro transition-colors">
              <input
                type="checkbox"
                checked={allSubDone}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSubItems((prev) => prev.map((s) => ({ ...s, done: checked })));
                }}
                className="w-5 h-5 accent-[var(--ink)] rounded-sm cursor-pointer shrink-0"
              />
              <span>
                Markera alla som betalda ({subDoneCount} av {subItems.length})
              </span>
            </label>
          ) : (
            <label className="flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 bg-carta-surface border border-seta-strong rounded-sm cursor-pointer text-sm font-medium text-inchiostro hover:border-inchiostro transition-colors">
              <input
                type="checkbox"
                checked={paid}
                onChange={(e) => setPaid(e.target.checked)}
                className="w-5 h-5 accent-[var(--ink)] rounded-sm cursor-pointer shrink-0"
              />
              <span>{ENTRY_LABELS[entryType].doneLabel} den här månaden</span>
            </label>
          )}

          {/* Progressive disclosure: Fler detaljer */}
          <section className="border-t border-seta pt-4">
            <button
              type="button"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 py-2 min-h-[44px] text-left cursor-pointer group"
            >
              <div className="min-w-0">
                <span className="block text-xs font-bold uppercase tracking-[0.09em] text-inchiostro group-hover:text-rosso-corsa transition-colors">
                  Fler detaljer
                </span>
                <span className="block text-xs text-grafite truncate mt-0.5">
                  {detailsSummary}
                </span>
              </div>
              <span
                aria-hidden="true"
                className={`w-9 h-9 grid place-items-center border border-seta-strong rounded-sm text-inchiostro shrink-0 transition-transform duration-200 ${
                  showDetails ? 'rotate-180 bg-carta-classic/60' : ''
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </span>
            </button>

            {showDetails && (
              <div className="pt-4 space-y-5">
                {/* Recurrence quick-select (hidden when expense has no date) */}
                {date ? (
                  <div className="space-y-2">
                    <span className={labelCls}>Hur ofta?</span>
                    <div
                      role="group"
                      aria-label="Hur ofta?"
                      className="grid grid-cols-4 gap-1 p-1 bg-carta-classic/55 border border-seta-strong rounded-sm"
                    >
                      {EVERY_OPTIONS.map((opt) => {
                        const active = every === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setEvery(opt.value);
                              if (!existing) setPaid(opt.value === '0');
                            }}
                            className={`min-h-[40px] max-sm:min-h-[44px] px-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-inchiostro text-on-ink-strong'
                                : 'text-inchiostro/85 hover:bg-carta-light/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {everyNum > 0 && (
                    <div
                      aria-live="polite"
                      className="grid grid-cols-3 gap-2 border-t border-seta pt-3 mt-2"
                    >
                      {[
                        ['Per månad', 1],
                        ['Per kvartal', 3],
                        ['Per år', 12],
                      ].map(([lbl, mult]) => (
                        <div key={lbl as string} className="min-w-0">
                          <span className="block text-[11px] text-grafite">{lbl}</span>
                          <strong className="block text-sm font-bold text-inchiostro tabular mt-0.5 truncate">
                            {formatKr((effectiveDisplayAmount * (mult as number)) / everyNum)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                  </div>
                ) : (
                  <p className="text-xs text-grafite leading-relaxed">
                    Välj ett datum för att kunna göra utgiften återkommande.
                  </p>
                )}

                {/* Payment method quick-select (out only) */}
                {entryType === 'out' && (
                  <div className="space-y-2">
                    <span className={labelCls}>Betalsätt</span>
                    <div
                      role="group"
                      aria-label="Betalsätt"
                      className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-carta-classic/55 border border-seta-strong rounded-sm"
                    >
                      {METHOD_OPTIONS.map((opt) => {
                        const active = method === opt.value;
                        return (
                          <button
                            key={opt.value || 'none'}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setMethod(opt.value)}
                            className={`min-h-[40px] max-sm:min-h-[44px] px-2 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-inchiostro text-carta-light'
                                : 'text-inchiostro/85 hover:bg-carta-light/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Payee (full-width so placeholder never clips) */}
                {entryType === 'out' && (
                  <label className={labelCls}>
                    Betalningsmottagare
                    <input
                      type="text"
                      list="monadskoll-payees"
                      maxLength={60}
                      placeholder="Till exempel hyresvärden"
                      value={payee}
                      onChange={(e) => setPayee(e.target.value)}
                      className={fieldCls}
                    />
                    <datalist id="monadskoll-payees">
                      {payees.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </label>
                )}

                {/* Note */}
                <label className={labelCls}>
                  Anteckning
                  <textarea
                    rows={3}
                    maxLength={500}
                    placeholder="Till exempel uppsägningstid eller avtalsnummer"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="mt-1.5 block w-full bg-carta-surface border border-seta-strong rounded-sm px-3 py-2.5 text-inchiostro text-base sm:text-sm font-normal normal-case tracking-normal placeholder:text-grafite/70 resize-y focus:border-inchiostro focus:outline-none"
                  />
                </label>
              </div>
            )}
          </section>

          {error && (
            <p role="alert" className="text-sm font-semibold text-rosso-corsa">
              {error}
            </p>
          )}
        </div>

        {/* Pinned footer with safe-area padding */}
        <div
          className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 pt-3.5 border-t border-seta bg-carta-light"
          style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom, 0px))' }}
        >
          {existing ? (
            <button
              type="button"
              onClick={() => onDelete(editingId!, existing)}
              className="px-4 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-rosso-corsa hover:bg-rosso-corsa/10 active:bg-rosso-corsa/15 border border-rosso-corsa/40 rounded-sm transition-colors cursor-pointer min-h-[46px]"
            >
              Ta bort
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-inchiostro border border-seta-strong hover:border-inchiostro active:bg-carta-classic rounded-sm transition-colors cursor-pointer min-h-[46px]"
            >
              Stäng
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-6 py-2.5 text-xs font-bold uppercase tracking-[0.1em] bg-inchiostro hover:bg-rosso-btn active:bg-rosso-dark text-carta-light rounded-sm transition-colors cursor-pointer min-h-[46px]"
            >
              Spara
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
