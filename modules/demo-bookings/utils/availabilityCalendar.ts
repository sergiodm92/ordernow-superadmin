import type { DemoWindow } from "../types/demoBooking";
import type { EditableWindow } from "./availabilityEditor";
import { sameWindows, slotsOfDay, sortedWindows } from "./availabilityEditor";

/**
 * The calendar of the availability. Every date is a calendar day written `YYYY-MM-DD` (the day in Argentina, as the backend gives and
 * takes it) and is handled as plain calendar arithmetic: noon UTC, so no zone ever shifts a day.
 */

/** "2026-12": the month a date falls in. */
export const monthKeyOf = (date: string): string => date.slice(0, 7);

const dayTime = (date: string): number => {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day, 12);
};

const pad = (value: number): string => String(value).padStart(2, "0");

/** 1 (Monday) to 7 (Sunday). */
export const weekdayOf = (date: string): number => ((new Date(dayTime(date)).getUTCDay() + 6) % 7) + 1;

/** The month `delta` months from `key` ("2026-12" plus 2 is "2027-02"). */
export const shiftMonth = (key: string, delta: number): string => {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
};

/** Every month from the one of `from` to the one of `to`, both included. */
export const monthsBetween = (from: string, to: string): string[] => {
  const first = monthKeyOf(from);
  const last = monthKeyOf(to);
  const months: string[] = [];
  for (let key = first; key <= last; key = shiftMonth(key, 1)) months.push(key);
  return months;
};

/** A day of the grid; `date` is null in the cells before the 1st and after the last day of the month (they stay empty). */
export interface CalendarCell {
  date: string | null;
  day: number | null;
}

/** The weeks of a month, Monday first, as rows of 7 cells (the days of the neighbour months are empty cells). */
export const buildMonthGrid = (key: string): CalendarCell[][] => {
  const first = `${key}-01`;
  const lead = weekdayOf(first) - 1;
  const [year, month] = key.split("-").map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: CalendarCell[] = [
    ...Array.from({ length: lead }, () => ({ date: null, day: null })),
    ...Array.from({ length: days }, (_, i) => ({ date: `${key}-${pad(i + 1)}`, day: i + 1 })),
  ];
  while (cells.length % 7 !== 0) cells.push({ date: null, day: null });
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
};

/** True for the days that can be opened: from today up to the last day the backend takes. */
export const isSelectable = (date: string, today: string, maxDate: string): boolean => date >= today && date <= maxDate;

/** The days of a month that can be opened; with `weekday`, only that day of the week ("every Monday of the month"). */
export const selectableDatesInMonth = (key: string, today: string, maxDate: string, weekday?: number): string[] =>
  buildMonthGrid(key)
    .flat()
    .flatMap((cell) => (cell.date !== null ? [cell.date] : []))
    .filter((date) => isSelectable(date, today, maxDate) && (weekday === undefined || weekdayOf(date) === weekday));

/** The windows of the backend as the editor holds them, by day (a day with none is not a key). */
export const groupByDate = (windows: readonly DemoWindow[]): Record<string, EditableWindow[]> => {
  const byDate: Record<string, EditableWindow[]> = {};
  for (const { date, startHour, endHour } of windows) (byDate[date] ??= []).push({ startHour, endHour });
  for (const date of Object.keys(byDate)) byDate[date] = sortedWindows(byDate[date]);
  return byDate;
};

/** The windows every one of `dates` has when they all have the same (none counts as the same); `null` when they differ or there are no dates. */
export const commonWindows = (byDate: Record<string, EditableWindow[]>, dates: readonly string[]): EditableWindow[] | null => {
  if (dates.length === 0) return null;
  const first = byDate[dates[0]] ?? [];
  return dates.every((date) => sameWindows(byDate[date] ?? [], first)) ? sortedWindows(first) : null;
};

/** "9–18" for one window, "9–12 +1" for a day with more: what fits in a cell of the calendar. */
export const hoursSummary = (windows: readonly EditableWindow[]): string => {
  if (windows.length === 0) return "";
  const [first, ...rest] = sortedWindows(windows);
  return `${first.startHour}–${first.endHour}${rest.length > 0 ? ` +${rest.length}` : ""}`;
};

/** How many days are open and how many demos they give in all. */
export const availabilityTotals = (byDate: Record<string, EditableWindow[]>): { days: number; demos: number } => {
  const open = Object.values(byDate).filter((windows) => windows.length > 0);
  return { days: open.length, demos: open.reduce((total, windows) => total + slotsOfDay(windows), 0) };
};

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "Diciembre 2026". */
export const monthTitle = (key: string): string => {
  const at = new Date(dayTime(`${key}-01`));
  const name = new Intl.DateTimeFormat("es-AR", { month: "long", timeZone: "UTC" }).format(at);
  return `${capitalize(name)} ${at.getUTCFullYear()}`;
};

/** "martes, 15 de diciembre de 2026". */
export const longDayLabel = (date: string): string =>
  new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(dayTime(date)));

/** "15/12/2026". */
export const shortDayLabel = (date: string): string =>
  new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(dayTime(date)));

/** The heads of the week, Monday first. `label` is what a screen reader says. */
export const WEEKDAY_HEADS: { weekday: number; short: string; label: string }[] = [
  { weekday: 1, short: "L", label: "lunes" },
  { weekday: 2, short: "M", label: "martes" },
  { weekday: 3, short: "X", label: "miércoles" },
  { weekday: 4, short: "J", label: "jueves" },
  { weekday: 5, short: "V", label: "viernes" },
  { weekday: 6, short: "S", label: "sábado" },
  { weekday: 7, short: "D", label: "domingo" },
];
