export type EntryType = 'out' | 'in' | 'save';
export type PaymentMethod = '' | 'auto' | 'efaktura' | 'klarna';
export type ShowFilter = 'all' | 'open' | 'paid';
export type SortMode = 'date' | 'amount' | 'cat';
export type ThemeChoice = '' | 'light' | 'dark';
export type StyleChoice = 'carta' | 'system';

export interface SubItem {
  id: string;
  name: string;
  amount: number;
  date?: string;
  paid?: Record<string, boolean>;
}

export interface MonthSubItem extends SubItem {
  done: boolean;
  effectiveDate: string;
  effectiveMonth: string;
  inMonth: boolean;
}

export interface RawEntry {
  type?: EntryType;
  name: string;
  amount: number;
  date: string;
  rec?: boolean;
  every?: number;
  end?: string | null;
  cat?: string;
  payee?: string;
  method?: PaymentMethod;
  note?: string;
  paid?: Record<string, boolean>;
  items?: SubItem[];
  excludeFromBudget?: boolean;
}

export interface CatsRecord {
  list: string[];
}

export type StoreMap = Record<string, RawEntry | CatsRecord | undefined>;

export interface MonthEntry extends RawEntry {
  id: string;
  type: EntryType;
  amount: number;
  cat: string;
  due: string;
  done: boolean;
  subItems?: MonthSubItem[];
}

export const ENTRY_LABELS: Record<EntryType, { plural: string; singular: string; doneLabel: string; placeholder: string }> = {
  out: { plural: 'Utgifter', singular: 'utgift', doneLabel: 'Betald', placeholder: 'Till exempel hyra' },
  in: { plural: 'Inkomst', singular: 'inkomst', doneLabel: 'Mottagen', placeholder: 'Till exempel lön' },
  save: { plural: 'Sparande', singular: 'sparande', doneLabel: 'Överförd', placeholder: 'Till exempel buffert' },
};

export const ENTRY_ORDER: EntryType[] = ['out', 'in', 'save'];

export const BASE_CATEGORY_NAMES = [
  'Boende',
  'Mat',
  'Transport',
  'Abonnemang',
  'Nöje',
  'Hälsa',
  'Övrigt',
] as const;

/** Editorial category palette harmonized with La Gazzetta Carta Rosa (light & dark variants). */
const BASE_COLORS_LIGHT: Record<string, string> = {
  Boende: '#161618',
  Mat: '#2B6B56',
  Transport: '#B86B24',
  Abonnemang: '#6B4E71',
  Nöje: '#D92B2B',
  Hälsa: '#2E6E8A',
  Övrigt: '#6E6A68',
};

const BASE_COLORS_DARK: Record<string, string> = {
  Boende: '#C9B5AE',
  Mat: '#58A88D',
  Transport: '#DF954B',
  Abonnemang: '#A889B2',
  Nöje: '#E64848',
  Hälsa: '#5EA9C9',
  Övrigt: '#998C87',
};

const EXTRA_COLORS_LIGHT = ['#9E3A2B', '#536F34', '#8A3D6A', '#2C636E', '#8A6736'];
const EXTRA_COLORS_DARK = ['#D46B5C', '#8AB05D', '#C274A2', '#5BA1AE', '#C49B5F'];

export const METHOD_LABELS: Record<Exclude<PaymentMethod, ''>, string> = {
  auto: 'autogiro',
  efaktura: 'e-faktura',
  klarna: 'betaltjänst',
};

export const STORAGE_KEY = 'koll';
export const THEME_KEY = 'koll-theme';
export const STYLE_KEY = 'koll-style';

const pad = (n: number) => String(n).padStart(2, '0');

export function getToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatKr(n: number): string {
  return `${n.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} kr`;
}

export function parseAmount(raw: string): number {
  const num = parseFloat(raw.replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100) / 100;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function formatMonthLong(month: string): string {
  const raw = new Date(`${month}-15T12:00:00`).toLocaleDateString('sv-SE', {
    month: 'long',
    year: 'numeric',
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatMonthShort(month: string): string {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString('sv-SE', {
    month: 'short',
  });
}

export function getDueDate(entry: RawEntry, month: string): string {
  const [y, m] = month.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();
  const day = Math.min(Number(entry.date.slice(8, 10)) || 1, maxDay);
  return `${month}-${pad(day)}`;
}

export function isRawEntry(val: RawEntry | CatsRecord | undefined): val is RawEntry {
  return Boolean(val && 'date' in val && typeof val.date === 'string');
}

export function getCustomCategories(items: StoreMap): string[] {
  const rec = items._cats;
  if (!rec || !('list' in rec) || !Array.isArray(rec.list)) return [];
  return rec.list.filter((n): n is string => typeof n === 'string');
}

export function buildCategoryMap(items: StoreMap, isDark: boolean): Record<string, string> {
  const base = isDark ? BASE_COLORS_DARK : BASE_COLORS_LIGHT;
  const extras = isDark ? EXTRA_COLORS_DARK : EXTRA_COLORS_LIGHT;
  const custom = getCustomCategories(items);
  const result: Record<string, string> = { ...base };
  custom.forEach((name, idx) => {
    if (!Object.prototype.hasOwnProperty.call(result, name)) {
      result[name] = extras[idx % extras.length];
    }
  });
  return result;
}

export function sumAmounts(list: ReadonlyArray<{ amount: number }>): number {
  return Math.round(list.reduce((acc, item) => acc + item.amount, 0) * 100) / 100;
}

export function hasDatedSubItems(raw: RawEntry): boolean {
  const type: EntryType =
    raw.type === 'in' || raw.type === 'save' || raw.type === 'out' ? raw.type : 'out';
  return (
    type === 'out' &&
    Array.isArray(raw.items) &&
    raw.items.some((sub) => Boolean(sub.date && sub.date.trim()))
  );
}

export function isPlannedEntry(raw: RawEntry): boolean {
  const type: EntryType =
    raw.type === 'in' || raw.type === 'save' || raw.type === 'out' ? raw.type : 'out';
  return type === 'out' && (Boolean(raw.excludeFromBudget) || (!raw.date && !hasDatedSubItems(raw)));
}

export function getMonthEntries(
  items: StoreMap,
  month: string,
  today: string,
  categories: Record<string, string>
): MonthEntry[] {
  const result: MonthEntry[] = [];
  const targetYear = Number(month.slice(0, 4));
  const targetMonth = Number(month.slice(5, 7));

  for (const [id, raw] of Object.entries(items)) {
    if (id === '_cats' || !isRawEntry(raw)) continue;

    const type: EntryType =
      raw.type === 'in' || raw.type === 'save' || raw.type === 'out' ? raw.type : 'out';
    if (type === 'out' && raw.excludeFromBudget) continue;

    const cat =
      raw.cat && Object.prototype.hasOwnProperty.call(categories, raw.cat) ? raw.cat : 'Övrigt';
    const hasSubItems = type === 'out' && Array.isArray(raw.items) && raw.items.length > 0;

    let parentInRange = false;
    if (raw.date) {
      const startMonth = raw.date.slice(0, 7);
      const startYear = Number(startMonth.slice(0, 4));
      const startM = Number(startMonth.slice(5, 7));
      const gap = (targetYear - startYear) * 12 + (targetMonth - startM);
      const every = Number(raw.every) || 1;
      parentInRange = raw.rec
        ? startMonth <= month && (!raw.end || month <= raw.end) && gap % every === 0
        : startMonth === month;
    }

    if (hasSubItems) {
      const subItems: MonthSubItem[] = raw.items!.map((sub) => {
        const subDate = sub.date && sub.date.trim() ? sub.date.trim() : '';
        let effectiveDate = '';
        let effectiveMonth = '_planned';
        let inMonth = false;

        if (subDate) {
          effectiveDate = subDate;
          effectiveMonth = subDate.slice(0, 7);
          inMonth = effectiveMonth === month;
        } else if (raw.date) {
          effectiveDate = parentInRange ? getDueDate(raw, month) : raw.date;
          effectiveMonth = parentInRange ? month : raw.date.slice(0, 7);
          inMonth = parentInRange;
        }

        const autoDue =
          raw.method === 'auto' && Boolean(effectiveDate) && effectiveDate <= today;
        const done =
          sub.paid && Object.prototype.hasOwnProperty.call(sub.paid, effectiveMonth)
            ? Boolean(sub.paid[effectiveMonth])
            : autoDue;

        return {
          ...sub,
          ...(subDate ? { date: subDate } : {}),
          amount: Number(sub.amount) || 0,
          done,
          effectiveDate,
          effectiveMonth,
          inMonth,
        };
      });

      const monthSubs = subItems.filter((s) => s.inMonth);
      if (monthSubs.length === 0) continue;

      const totalAmount = sumAmounts(monthSubs);
      const allDone = monthSubs.every((s) => s.done);
      const unpaidDated = monthSubs
        .filter((s) => !s.done && s.effectiveDate)
        .map((s) => s.effectiveDate)
        .sort();
      const allDated = monthSubs
        .filter((s) => s.effectiveDate)
        .map((s) => s.effectiveDate)
        .sort();
      const due =
        unpaidDated[0] ||
        allDated[0] ||
        (raw.date ? getDueDate(raw, month) : `${month}-01`);

      result.push({
        ...raw,
        id,
        type,
        amount: totalAmount,
        cat,
        due,
        done: allDone,
        subItems,
      });
      continue;
    }

    if (!raw.date || !parentInRange) continue;

    const due = getDueDate(raw, month);
    const autoDue = raw.method === 'auto' && due <= today;
    const done =
      raw.paid && Object.prototype.hasOwnProperty.call(raw.paid, month)
        ? Boolean(raw.paid[month])
        : autoDue;

    result.push({
      ...raw,
      id,
      type,
      amount: Number(raw.amount) || 0,
      cat,
      due,
      done,
    });
  }

  return result;
}

export function getPlannedEntries(
  items: StoreMap,
  categories: Record<string, string>
): MonthEntry[] {
  const result: MonthEntry[] = [];

  for (const [id, raw] of Object.entries(items)) {
    if (id === '_cats' || !isRawEntry(raw)) continue;

    const type: EntryType =
      raw.type === 'in' || raw.type === 'save' || raw.type === 'out' ? raw.type : 'out';
    if (type !== 'out') continue;

    const cat =
      raw.cat && Object.prototype.hasOwnProperty.call(categories, raw.cat) ? raw.cat : 'Övrigt';
    const hasSubItems = Array.isArray(raw.items) && raw.items.length > 0;
    const fullyPlanned = isPlannedEntry(raw);
    const hasOrphanedUndatedSubs =
      !fullyPlanned &&
      !raw.date &&
      hasSubItems &&
      raw.items!.some((sub) => !(sub.date && sub.date.trim()));

    if (!fullyPlanned && !hasOrphanedUndatedSubs) continue;

    if (hasSubItems) {
      const subItems: MonthSubItem[] = raw.items!.map((sub) => {
        const subDate = sub.date && sub.date.trim() ? sub.date.trim() : '';
        const effectiveDate = subDate || raw.date || '';
        const effectiveMonth = effectiveDate ? effectiveDate.slice(0, 7) : '_planned';
        const inMonth = fullyPlanned ? true : !subDate;
        return {
          ...sub,
          ...(subDate ? { date: subDate } : {}),
          amount: Number(sub.amount) || 0,
          done: Boolean(sub.paid && sub.paid[effectiveMonth]),
          effectiveDate,
          effectiveMonth,
          inMonth,
        };
      });

      const activeSubs = subItems.filter((s) => s.inMonth);
      const datedActive = activeSubs
        .filter((s) => s.effectiveDate)
        .map((s) => s.effectiveDate)
        .sort();

      result.push({
        ...raw,
        id,
        type: 'out',
        amount: sumAmounts(activeSubs),
        cat,
        due: datedActive[0] || raw.date || '',
        done: activeSubs.length > 0 && activeSubs.every((s) => s.done),
        subItems,
      });
      continue;
    }

    const paidKey = raw.date ? raw.date.slice(0, 7) : '_planned';
    result.push({
      ...raw,
      id,
      type: 'out',
      amount: Number(raw.amount) || 0,
      cat,
      due: raw.date || '',
      done: Boolean(raw.paid && raw.paid[paidKey]),
    });
  }

  return result;
}

export function getTotalSaved(items: StoreMap, month: string): number {
  const rows: { amount: number }[] = [];
  for (const [id, raw] of Object.entries(items)) {
    if (id === '_cats' || !isRawEntry(raw) || raw.type !== 'save' || !raw.paid || !raw.date) continue;
    const startMonth = raw.date.slice(0, 7);
    const amount = Number(raw.amount) || 0;
    for (const [m, isPaid] of Object.entries(raw.paid)) {
      if (!isPaid || m > month) continue;
      const matches = raw.rec
        ? m >= startMonth && (!raw.end || m <= raw.end)
        : m === startMonth;
      if (matches) rows.push({ amount });
    }
  }
  return sumAmounts(rows);
}

export function getAllPayees(items: StoreMap): string[] {
  const set = new Set<string>();
  for (const [id, raw] of Object.entries(items)) {
    if (id !== '_cats' && isRawEntry(raw) && raw.payee) {
      set.add(raw.payee);
    }
  }
  return [...set];
}

export function loadStore(): StoreMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StoreMap) : {};
  } catch {
    return {};
  }
}

export function saveStore(items: StoreMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : '';
  } catch {
    return '';
  }
}

export function saveTheme(theme: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadStyle(): StyleChoice {
  try {
    const v = localStorage.getItem(STYLE_KEY);
    return v === 'system' ? 'system' : 'carta';
  } catch {
    return 'carta';
  }
}

export function saveStyle(style: StyleChoice): void {
  try {
    localStorage.setItem(STYLE_KEY, style);
  } catch {
    // Ignore storage errors
  }
}

export function createEntryId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function createSubItemId(): string {
  return `s_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function addButtonLabel(tab: EntryType): string {
  return `+ Ny${tab === 'save' ? 'tt ' : ' '}${ENTRY_LABELS[tab].singular}`;
}

export interface BackupEnvelope {
  app: 'monadskoll';
  version: 1;
  exportedAt: string;
  data: StoreMap;
}

export interface ParsedBackup {
  data: StoreMap;
  entryCount: number;
  categoryCount: number;
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const VALID_METHODS = new Set<PaymentMethod>(['', 'auto', 'efaktura', 'klarna']);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isValidIsoDate(val: string): boolean {
  if (!DATE_RE.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function sanitizeCategoryList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 40);
    if (!trimmed || trimmed.startsWith('_')) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function countStoreEntries(items: StoreMap): number {
  let count = 0;
  for (const [id, raw] of Object.entries(items)) {
    if (id !== '_cats' && isRawEntry(raw)) count += 1;
  }
  return count;
}

export function exportBackupJson(items: StoreMap): string {
  const envelope: BackupEnvelope = {
    app: 'monadskoll',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: items,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseBackupJson(rawText: string): ParsedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Filen är inte giltig JSON.');
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Filen har ett ogiltigt format.');
  }

  const source =
    parsed.app === 'monadskoll' && isPlainObject(parsed.data) ? parsed.data : parsed;

  const data: StoreMap = {};
  let entryCount = 0;
  let categoryCount = 0;

  for (const [id, value] of Object.entries(source)) {
    if (UNSAFE_KEYS.has(id)) continue;

    if (id === '_cats') {
      if (isPlainObject(value)) {
        const list = sanitizeCategoryList(value.list);
        if (list.length > 0) {
          data._cats = { list };
          categoryCount = list.length;
        }
      }
      continue;
    }

    if (id.startsWith('_') || !isPlainObject(value)) continue;

    const rawDate = typeof value.date === 'string' ? value.date.trim() : '';
    const rawName = typeof value.name === 'string' ? value.name.trim().slice(0, 60) : '';
    const rawAmount =
      typeof value.amount === 'number' ? value.amount : Number(value.amount);

    const type: EntryType =
      value.type === 'in' || value.type === 'save' || value.type === 'out'
        ? value.type
        : 'out';

    const sanitizedSubItems: SubItem[] = [];
    if (type === 'out' && Array.isArray(value.items)) {
      const seenIds = new Set<string>();
      for (const rawSub of value.items) {
        if (!isPlainObject(rawSub)) continue;
        const subName =
          typeof rawSub.name === 'string' ? rawSub.name.trim().slice(0, 60) : '';
        const subAmount =
          typeof rawSub.amount === 'number' ? rawSub.amount : Number(rawSub.amount);
        if (!subName || !Number.isFinite(subAmount) || subAmount <= 0) continue;

        let subId =
          typeof rawSub.id === 'string' && rawSub.id.trim() && !UNSAFE_KEYS.has(rawSub.id.trim())
            ? rawSub.id.trim().slice(0, 40)
            : createSubItemId();
        if (seenIds.has(subId)) subId = createSubItemId();
        seenIds.add(subId);

        const subDate =
          typeof rawSub.date === 'string' && isValidIsoDate(rawSub.date.trim())
            ? rawSub.date.trim()
            : '';

        const subPaid: Record<string, boolean> = {};
        if (isPlainObject(rawSub.paid)) {
          for (const [m, flag] of Object.entries(rawSub.paid)) {
            if (!UNSAFE_KEYS.has(m) && (MONTH_RE.test(m) || m === '_planned')) {
              subPaid[m] = Boolean(flag);
            }
          }
        }

        sanitizedSubItems.push({
          id: subId,
          name: subName,
          amount: Math.round(subAmount * 100) / 100,
          ...(subDate ? { date: subDate } : {}),
          ...(Object.keys(subPaid).length > 0 ? { paid: subPaid } : {}),
        });
      }
    }

    const effectiveAmount =
      sanitizedSubItems.length > 0
        ? sumAmounts(sanitizedSubItems)
        : Math.round(rawAmount * 100) / 100;

    const validDate = isValidIsoDate(rawDate);
    const allowNoDate = type === 'out' && rawDate === '';
    if ((!validDate && !allowNoDate) || !rawName || !Number.isFinite(effectiveAmount) || effectiveAmount <= 0) {
      continue;
    }

    const hasSubDates = sanitizedSubItems.some((s) => Boolean(s.date));
    const excludeFromBudget =
      type === 'out' && (Boolean(value.excludeFromBudget) || (allowNoDate && !hasSubDates));
    const rec = allowNoDate ? false : Boolean(value.rec);
    const everyRaw = Number(value.every);
    const every = everyRaw === 3 || everyRaw === 12 ? everyRaw : rec ? 1 : 0;
    const end =
      typeof value.end === 'string' && MONTH_RE.test(value.end) ? value.end : null;
    const cat = typeof value.cat === 'string' ? value.cat.trim().slice(0, 40) : '';
    const payee = typeof value.payee === 'string' ? value.payee.trim().slice(0, 80) : '';
    const method: PaymentMethod =
      typeof value.method === 'string' && VALID_METHODS.has(value.method as PaymentMethod)
        ? (value.method as PaymentMethod)
        : '';
    const note = typeof value.note === 'string' ? value.note.trim().slice(0, 300) : '';

    const paid: Record<string, boolean> = {};
    if (isPlainObject(value.paid)) {
      for (const [m, flag] of Object.entries(value.paid)) {
        if (!UNSAFE_KEYS.has(m) && (MONTH_RE.test(m) || m === '_planned')) {
          paid[m] = Boolean(flag);
        }
      }
    }

    const entry: RawEntry = {
      type,
      name: rawName,
      amount: effectiveAmount,
      date: allowNoDate ? '' : rawDate,
      ...(rec ? { rec: true, every, end } : {}),
      ...(cat ? { cat } : {}),
      ...(payee ? { payee } : {}),
      ...(method ? { method } : {}),
      ...(note ? { note } : {}),
      ...(Object.keys(paid).length > 0 ? { paid } : {}),
      ...(sanitizedSubItems.length > 0 ? { items: sanitizedSubItems } : {}),
      ...(excludeFromBudget ? { excludeFromBudget: true } : {}),
    };

    data[id] = entry;
    entryCount += 1;
  }

  if (entryCount === 0 && categoryCount === 0) {
    throw new Error('Filen innehåller inga giltiga poster eller kategorier.');
  }

  return { data, entryCount, categoryCount };
}

export function mergeStores(current: StoreMap, incoming: StoreMap): StoreMap {
  const merged: StoreMap = {};

  for (const [id, raw] of Object.entries(current)) {
    if (id !== '_cats' && !UNSAFE_KEYS.has(id) && isRawEntry(raw)) {
      merged[id] = raw;
    }
  }

  for (const [id, raw] of Object.entries(incoming)) {
    if (id !== '_cats' && !UNSAFE_KEYS.has(id) && isRawEntry(raw)) {
      merged[id] = raw;
    }
  }

  const combinedCats = sanitizeCategoryList([
    ...getCustomCategories(current),
    ...getCustomCategories(incoming),
  ]);
  if (combinedCats.length > 0) {
    merged._cats = { list: combinedCats };
  }

  return merged;
}

