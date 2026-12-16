import type { DemoCalendarBooking } from "../types/demoBooking";
import type { EditableWindow } from "./availabilityEditor";
import { DEMO_TIME_ZONE } from "./demoBookingLabels";

/**
 * What the calendar of the demos needs: the demos by day, and a day laid out hour by hour. Days are `YYYY-MM-DD` and hours are whole
 * hours (0 to 23), both on the clock of Argentina, as the backend gives them.
 */

/** The demos by day, each day earliest first. */
export const groupBookingsByDate = (bookings: readonly DemoCalendarBooking[]): Record<string, DemoCalendarBooking[]> => {
  const byDate: Record<string, DemoCalendarBooking[]> = {};
  for (const booking of bookings) (byDate[booking.date] ??= []).push(booking);
  for (const date of Object.keys(byDate)) byDate[date].sort((a, b) => a.startHour - b.startHour || a.id - b.id);
  return byDate;
};

/** The hours (0 to 23) the windows give: every hour inside a window is a slot. */
export const openHoursOf = (windows: readonly EditableWindow[]): Set<number> => {
  const hours = new Set<number>();
  for (const { startHour, endHour } of windows) for (let hour = startHour; hour < endHour; hour += 1) hours.add(hour);
  return hours;
};

/** The demos of `bookings` whose hour is not inside any window: they stay booked even though the team no longer gives that hour. */
export const bookedOutsideWindows = (windows: readonly EditableWindow[], bookings: readonly DemoCalendarBooking[]): DemoCalendarBooking[] => {
  const open = openHoursOf(windows);
  return bookings.filter((booking) => !open.has(booking.startHour));
};

/** One line of a day laid out hour by hour. */
export type AgendaRow =
  | { kind: "booking"; hour: number; booking: DemoCalendarBooking; outside: boolean }
  | { kind: "free"; hour: number; past: boolean }
  /** A stretch of hours nobody gives, folded into one line (`toHour` is the end: 12 to 14 is the hours 12 and 13). */
  | { kind: "closed"; fromHour: number; toHour: number };

/** Now on the clock of Argentina: the day and the hour. */
export const argentinaNow = (now: Date = new Date()): { date: string; hour: number } => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: DEMO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? "";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, hour: Number(part("hour")) };
};

/**
 * A day hour by hour, from its first hour that matters (the first of a window or of a demo) to its last: a demo where it is, a free hour
 * where the team gives one, and the stretches in between that nobody gives folded into one line. A free hour that already started is
 * `past`. A demo outside every window is `outside`: it was booked and then the windows were narrowed.
 */
export const dayAgenda = (
  date: string,
  windows: readonly EditableWindow[],
  bookings: readonly DemoCalendarBooking[],
  now: { date: string; hour: number } = argentinaNow()
): AgendaRow[] => {
  const open = openHoursOf(windows);
  const booked = new Map(bookings.map((booking) => [booking.startHour, booking]));
  const hours = [...Array.from(open), ...Array.from(booked.keys())];
  if (hours.length === 0) return [];

  const rows: AgendaRow[] = [];
  for (let hour = Math.min(...hours); hour <= Math.max(...hours); hour += 1) {
    const booking = booked.get(hour);
    if (booking) {
      rows.push({ kind: "booking", hour, booking, outside: !open.has(hour) });
    } else if (open.has(hour)) {
      rows.push({ kind: "free", hour, past: date < now.date || (date === now.date && hour <= now.hour) });
    } else {
      const last = rows.at(-1);
      if (last?.kind === "closed") last.toHour = hour + 1;
      else rows.push({ kind: "closed", fromHour: hour, toHour: hour + 1 });
    }
  }
  return rows;
};

/** How many hours of the day can still be booked: given by a window, not booked and not started. */
export const freeHoursOf = (rows: readonly AgendaRow[]): number => rows.filter((row) => row.kind === "free" && !row.past).length;

/** "1 demo" / "3 demos". */
export const demosWords = (count: number): string => `${count} ${count === 1 ? "demo" : "demos"}`;

/** "1 demo reservada" / "3 demos reservadas". */
export const reservedDemosWords = (count: number): string => `${count} ${count === 1 ? "demo reservada" : "demos reservadas"}`;

/** "1 reservada" / "3 reservadas": a demo seen from the hour it holds. */
export const reservedWords = (count: number): string => `${count} ${count === 1 ? "reservada" : "reservadas"}`;

/** "1 hora libre" / "5 horas libres". */
export const freeHoursWords = (count: number): string => `${count} ${count === 1 ? "hora libre" : "horas libres"}`;
