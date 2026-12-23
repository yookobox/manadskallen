import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { CategoryIcon } from './MinimalIcons';
import {
  ENTRY_LABELS,
  METHOD_LABELS,
  formatKr,
  formatMonthShort,
  sumAmounts,
  type EntryType,
  type MonthEntry,
  type SortMode,
} from '../lib/budget';

interface EntryListProps {
  entries: MonthEntry[];
  allCount: number;
  tab: EntryType;
  sort: SortMode;
  today: string;
  month?: string;
  categories: Record<string, string>;
  addLabel: string;
  variant?: 'default' | 'planned';
  hasActiveFilters?: boolean;
  searchQuery?: string;
  onResetFilters?: () => void;
  onTogglePaid: (entry: MonthEntry) => void;
  onToggleSubItem?: (entry: MonthEntry, subItemId: string) => void;
  onEdit: (id: string) => void;
  onAdd: () => void;
}

function EntryRow({
  entry,
  today,
  month,
  variant = 'default',
  expanded,
  onToggleExpand,
  onTogglePaid,
  onToggleSubItem,
  onEdit,
}: {
  entry: MonthEntry;
  today: string;
  month?: string;
  variant?: 'default' | 'planned';
  expanded: boolean;
  onToggleExpand: () => void;
  onTogglePaid: (entry: MonthEntry) => void;
  onToggleSubItem?: (entry: MonthEntry, subItemId: string) => void;
  onEdit: (id: string) => void;
}) {
  const isPlanned = variant === 'planned';
  const hasDate = Boolean(entry.due);
  const late = !isPlanned && hasDate && entry.type === 'out' && !entry.done && entry.due < today;
  const doneLabel = ENTRY_LABELS[entry.type].doneLabel;
  const day = hasDate ? Number(entry.due.slice(8, 10)) : 0;
  const mon = hasDate ? Number(entry.due.slice(5, 7)) : 0;
  const subItems = entry.subItems && entry.subItems.length > 0 ? entry.subItems : null;
  const inMonthSubs = subItems ? subItems.filter((s) => s.inMonth) : null;
  const subDoneCount = inMonthSubs ? inMonthSubs.filter((s) => s.done).length : 0;
  const hasOtherMonthSubs = Boolean(subItems && inMonthSubs && inMonthSubs.length < subItems.length);
  const shortMonth = month ? formatMonthShort(month).replace('.', '') : '';

  const metaParts: string[] = [];
  if (entry.type === 'out') metaParts.push(entry.cat);
  if (hasDate) {
    metaParts.push(`${late ? 'förföll ' : ''}${day}/${mon}`);
  } else {
    metaParts.push('Utan datum');
  }
  if (subItems && inMonthSubs) {
    if (hasOtherMonthSubs) {
      const scopeText = isPlanned ? 'utan datum' : shortMonth ? `i ${shortMonth}` : 'här';
      metaParts.push(
        `${inMonthSubs.length} av ${subItems.length} delposter ${scopeText} · ${subDoneCount} av ${inMonthSubs.length} betalda`
      );
    } else {
      metaParts.push(`${subItems.length} delposter · ${subDoneCount} av ${subItems.length} betalda`);
    }
  }
  if (entry.rec) {
    metaParts.push(
      `varje ${entry.every === 3 ? 'kvartal' : entry.every === 12 ? 'år' : 'månad'}`
    );
  }
  if (entry.method && METHOD_LABELS[entry.method]) {
    metaParts.push(METHOD_LABELS[entry.method]);
  }
  if (entry.note) {
    metaParts.push('har anteckning');
  }

  return (
    <li className="border-b border-seta last:border-b-0">
      <div className="flex items-stretch min-h-[58px] transition-colors hover:bg-carta-classic/35 active:bg-carta-classic/50">
        <button
          type="button"
          aria-pressed={entry.done}
          aria-label={
            subItems
              ? `${entry.done ? 'Avmarkera alla delposter i' : 'Markera alla delposter i'} ${entry.name}`
              : `${doneLabel}: ${entry.name}`
          }
          onClick={() => onTogglePaid(entry)}
          className="w-[52px] shrink-0 grid place-items-center cursor-pointer active:bg-carta-classic/60 transition-colors focus-visible:outline-offset-[-2px]"
        >
          <span
            className={`w-[22px] h-[22px] rounded-sm border grid place-items-center transition-colors ${
              entry.done
                ? 'bg-inchiostro border-inchiostro text-on-ink-strong'
                : late
                  ? 'border-rosso-corsa bg-transparent'
                  : 'border-grafite/70 bg-transparent hover:border-inchiostro'
            }`}
          >
            {entry.done && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onEdit(entry.id)}
          className={`flex-1 min-w-0 flex items-center justify-between gap-3 sm:gap-4 text-left py-3.5 pl-1 cursor-pointer focus-visible:outline-offset-[-2px] ${
            subItems ? 'pr-2' : 'pr-4'
          }`}
        >
          <span className="min-w-0 flex-1">
            <span
              className={`block text-[15px] font-semibold leading-snug break-words ${
                entry.done ? 'text-grafite line-through decoration-seta' : 'text-inchiostro'
              }`}
            >
              {entry.name}
            </span>
            {entry.payee && (
              <span className="block text-xs text-grafite mt-0.5 truncate">
                Till {entry.payee}
              </span>
            )}
            <span
              className={`mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs ${
                late ? 'text-rosso-corsa font-medium' : 'text-grafite'
              }`}
            >
              {entry.type === 'out' && (
                <CategoryIcon category={entry.cat} className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{metaParts.join(' · ')}</span>
            </span>
          </span>

          <span
            className={`font-sans font-semibold text-[15px] tabular whitespace-nowrap shrink-0 ${
              entry.done ? 'text-grafite' : late ? 'text-rosso-corsa' : 'text-inchiostro'
            }`}
          >
            {formatKr(entry.amount)}
          </span>
        </button>

        {subItems && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? `Dölj delposter för ${entry.name}` : `Visa delposter för ${entry.name}`}
            onClick={onToggleExpand}
            className="w-11 shrink-0 grid place-items-center text-grafite hover:text-inchiostro hover:bg-carta-classic/40 border-l border-seta/70 transition-colors cursor-pointer focus-visible:outline-offset-[-2px]"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                expanded ? 'rotate-180 text-inchiostro' : ''
              }`}
            />
          </button>
        )}
      </div>

      {subItems && expanded && (
        <ul className="border-t border-seta/80 bg-carta-classic/20 divide-y divide-seta/60">
          {subItems.map((sub) => {
            const subHasDate = Boolean(sub.effectiveDate);
            const subDay = subHasDate ? Number(sub.effectiveDate.slice(8, 10)) : 0;
            const subMon = subHasDate ? Number(sub.effectiveDate.slice(5, 7)) : 0;
            const subMonthLabel =
              sub.effectiveMonth && sub.effectiveMonth !== '_planned'
                ? `${formatMonthShort(sub.effectiveMonth).replace('.', '')} ${sub.effectiveMonth.slice(0, 4)}`
                : '';
            const otherScope = !sub.inMonth;
            const subLate =
              !isPlanned &&
              !otherScope &&
              subHasDate &&
              !sub.done &&
              sub.effectiveDate < today;
            const subDateText = subHasDate
              ? otherScope
                ? `${subDay}/${subMon} · ${subMonthLabel}`
                : `${subLate ? 'förföll ' : ''}${subDay}/${subMon}`
              : 'Utan datum';

            return (
              <li
                key={sub.id}
                className={`flex items-stretch min-h-[46px] ${
                  otherScope ? 'bg-carta-light/30' : ''
                }`}
              >
                <button
                  type="button"
                  aria-pressed={sub.done}
                  aria-label={`${sub.done ? 'Avmarkera' : 'Markera'} ${sub.name}${otherScope && subMonthLabel ? ` (${subMonthLabel})` : ''}`}
                  onClick={() => onToggleSubItem?.(entry, sub.id)}
                  className="w-[52px] pl-3 shrink-0 grid place-items-center cursor-pointer hover:bg-carta-classic/40 transition-colors focus-visible:outline-offset-[-2px]"
                >
                  <span
                    className={`w-[18px] h-[18px] rounded-sm border grid place-items-center transition-colors ${
                      sub.done
                        ? otherScope
                          ? 'bg-grafite border-grafite text-on-ink-strong'
                          : 'bg-inchiostro border-inchiostro text-on-ink-strong'
                        : subLate
                          ? 'border-rosso-corsa bg-transparent'
                          : 'border-grafite/70 bg-transparent hover:border-inchiostro'
                    }`}
                  >
                    {sub.done && <Check className="w-3 h-3" strokeWidth={2.75} />}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onEdit(entry.id)}
                  className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left py-2.5 pr-4 pl-1 cursor-pointer hover:bg-carta-classic/30 transition-colors focus-visible:outline-offset-[-2px]"
                >
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-sm truncate ${
                        sub.done
                          ? 'text-grafite line-through decoration-seta'
                          : otherScope
                            ? 'text-grafite font-medium'
                            : 'text-inchiostro font-medium'
                      }`}
                    >
                      {sub.name}
                    </span>
                    <span
                      className={`block text-[11px] tabular mt-0.5 ${
                        subLate ? 'text-rosso-corsa font-medium' : 'text-grafite/90'
                      }`}
                    >
                      {subDateText}
                      {otherScope && !subHasDate ? ' · Utkast' : ''}
                    </span>
                  </span>
                  <span
                    className={`font-sans text-sm tabular whitespace-nowrap shrink-0 ${
                      sub.done || otherScope ? 'text-grafite' : 'text-inchiostro font-semibold'
                    }`}
                  >
                    {formatKr(sub.amount)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export function EntryList({
  entries,
  allCount,
  tab,
  sort,
  today,
  month,
  categories,
  addLabel,
  variant = 'default',
  hasActiveFilters = false,
  searchQuery = '',
  onResetFilters,
  onTogglePaid,
  onToggleSubItem,
  onEdit,
  onAdd,
}: EntryListProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (entries.length === 0) {
    const emptyMessage =
      allCount > 0
        ? searchQuery
          ? `Inga poster matchar ”${searchQuery}”.`
          : 'Inga poster matchar filtret.'
        : `Inget inlagt här än. Tryck på ”${addLabel.slice(2)}”.`;

    return (
      <div className="border-t border-b border-seta py-12 px-4 text-center">
        <p className="font-editorial italic text-lg text-grafite">{emptyMessage}</p>
        {allCount === 0 ? (
          <button
            type="button"
            onClick={onAdd}
            className="mt-5 inline-flex items-center justify-center bg-inchiostro hover:bg-rosso-btn text-on-ink-strong text-xs font-bold uppercase tracking-[0.1em] px-5 py-3 min-h-[44px] rounded-sm transition-colors cursor-pointer"
          >
            {addLabel}
          </button>
        ) : (
          hasActiveFilters &&
          onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-5 inline-flex items-center justify-center bg-carta-surface border border-seta-strong hover:border-inchiostro text-inchiostro text-xs font-bold uppercase tracking-[0.09em] px-4 py-2.5 min-h-[44px] rounded-sm transition-colors cursor-pointer"
            >
              Rensa sökning och filter
            </button>
          )
        )}
      </div>
    );
  }

  if (sort === 'cat' && tab === 'out') {
    const groups = Object.keys(categories)
      .map((cat) => ({
        cat,
        rows: entries.filter((e) => e.cat === cat),
      }))
      .filter((g) => g.rows.length > 0);

    return (
      <div className="space-y-6">
        {groups.map(({ cat, rows }) => (
          <section key={cat}>
            <div className="flex items-baseline justify-between border-b border-inchiostro pb-1.5 mb-2">
              <h3 className="font-editorial font-bold text-lg text-inchiostro flex items-center gap-2">
                <CategoryIcon category={cat} className="w-4 h-4 shrink-0" />
                {cat}
              </h3>
              <span className="font-sans text-sm font-semibold text-inchiostro tabular">
                {formatKr(sumAmounts(rows))}
              </span>
            </div>
            <ul className="border border-seta-strong bg-carta-surface rounded-sm overflow-hidden">
              {rows.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  today={today}
                  month={month}
                  variant={variant}
                  expanded={expandedIds.has(entry.id)}
                  onToggleExpand={() => toggleExpand(entry.id)}
                  onTogglePaid={onTogglePaid}
                  onToggleSubItem={onToggleSubItem}
                  onEdit={onEdit}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  return (
    <ul className="border border-seta-strong bg-carta-surface rounded-sm overflow-hidden">
      {entries.map((entry) => (
        <EntryRow
          key={entry.id}
          entry={entry}
          today={today}
          month={month}
          variant={variant}
          expanded={expandedIds.has(entry.id)}
          onToggleExpand={() => toggleExpand(entry.id)}
          onTogglePaid={onTogglePaid}
          onToggleSubItem={onToggleSubItem}
          onEdit={onEdit}
        />
      ))}
    </ul>
  );
}
