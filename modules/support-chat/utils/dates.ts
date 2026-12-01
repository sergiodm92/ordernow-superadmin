import { differenceInCalendarDays, format } from "date-fns";
import { es } from "date-fns/locale";

const parse = (iso: string): Date | null => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** How many calendar days ago `date` was, in the viewer's timezone. Never negative (a clock a bit ahead is "today"). */
const daysAgo = (date: Date, now: Date): number => Math.max(0, differenceInCalendarDays(now, date));

/** `HH:mm`, 24 h, in the viewer's local timezone. */
export const timeLabel = (iso: string): string => {
  const date = parse(iso);
  return date ? format(date, "HH:mm") : "";
};

/** The local day a timestamp falls on: two messages are in the same day when their keys match. */
export const dayKey = (iso: string): string => {
  const date = parse(iso);
  return date ? format(date, "yyyy-MM-dd") : "";
};

/** Separator between days in a thread: "Hoy", "Ayer", "sábado 28 de noviembre" or, from another year, "28 de noviembre de 2025". */
export const dayLabel = (iso: string, now: Date = new Date()): string => {
  const date = parse(iso);
  if (!date) return "";
  const diff = daysAgo(date, now);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Ayer";
  if (date.getFullYear() === now.getFullYear()) return format(date, "EEEE d 'de' MMMM", { locale: es });
  return format(date, "d 'de' MMMM 'de' yyyy", { locale: es });
};

/** Time of the last message in an inbox row: `HH:mm` today, "Ayer", otherwise `dd/mm/yyyy`. */
export const inboxTimeLabel = (iso: string | null, now: Date = new Date()): string => {
  const date = iso ? parse(iso) : null;
  if (!date) return "";
  const diff = daysAgo(date, now);
  if (diff === 0) return format(date, "HH:mm");
  if (diff === 1) return "Ayer";
  return format(date, "dd/MM/yyyy");
};

/** Day of a timestamp for the presence line: how many days ago, and the `dd/MM/yyyy` for older ones. */
export const presenceDay = (iso: string, now: Date = new Date()): { daysAgo: number; date: string; time: string; hour: number } | null => {
  const date = parse(iso);
  if (!date) return null;
  return { daysAgo: daysAgo(date, now), date: format(date, "dd/MM/yyyy"), time: format(date, "HH:mm"), hour: date.getHours() };
};
