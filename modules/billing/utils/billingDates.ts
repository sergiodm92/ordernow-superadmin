// Dates of the billing forms. The inputs are plain days (`<input type="date">`, "2026-12-04") in the
// browser's time zone; the backend wants instants with a time zone, so they are turned into ISO strings here.

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const pad = (value: number) => String(value).padStart(2, "0");

/** "2026-12-04" for a date, in the browser's time zone (what an `<input type="date">` holds). */
export const toDateInputValue = (date: Date): string => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The local midnight of a "YYYY-MM-DD" text, or null when it is not a real calendar day (`2026-02-30`). */
export const parseDateInput = (text: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  const isRealDay = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isRealDay ? date : null;
};

const isSameDay = (a: Date, b: Date) => toDateInputValue(a) === toDateInputValue(b);

/**
 * The day of an instant ("YYYY-MM-DD", browser's time zone), never after today (a clock ahead of the browser's could
 * put it tomorrow). "" for an instant that is not a date. Where "Fecha del pago" starts when a receipt is confirmed:
 * the day the restaurant sent it.
 */
export const dayNotAfterToday = (iso: string | null | undefined, now: Date): string => {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const day = toDateInputValue(date);
  const today = toDateInputValue(now);
  return day < today ? day : today;
};

/**
 * Where a period that "starts on" a day begins: the very start of that day, except today, which is
 * now (so a payment or a grant that starts today covers the present moment, whatever the hour).
 */
export const startOfDayInstant = (date: Date, now: Date): Date => (isSameDay(date, now) ? now : date);

/**
 * When the money arrived, from the day the admin gives: now for today, noon of that day for a past one
 * (noon keeps it on that day in any time zone the server reads it in).
 */
export const paidAtInstant = (date: Date, now: Date): Date =>
  isSameDay(date, now) ? now : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);

/**
 * The first instant a grant that lasts "until" a day no longer applies: the start of the NEXT day, so the
 * day the admin picks is the last one covered (the backend's end is half-open).
 */
export const endOfDayExclusive = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: Date, to: Date): number => (to.getTime() - from.getTime()) / MS_PER_DAY;

/**
 * Adds months the way the backend does (Java's `plusMonths`): the day of the month is kept, or clamped to
 * the last day of a shorter month (Jan 31 + 1 month = Feb 28), where `Date#setMonth` would overflow into March.
 */
export const addMonths = (date: Date, months: number): Date => {
  const result = new Date(date);
  const dayOfMonth = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDayOfTargetMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(dayOfMonth, lastDayOfTargetMonth));
  return result;
};
