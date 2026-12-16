import type { DemoHours } from "../types/demoBooking";

/** A window as the editor holds it while it is being typed. */
export type EditableWindow = DemoHours;

/** The window a new row starts as: a working morning. */
export const NEW_WINDOW: EditableWindow = { startHour: 9, endHour: 13 };

/** What is wrong with the windows of a day, as a sentence; null when they are fine. Windows end after they start and cannot share an hour. */
export const dayProblem = (windows: readonly EditableWindow[]): string | null => {
  if (windows.some((window) => window.endHour <= window.startHour)) return "Cada franja tiene que terminar después de empezar.";
  const sorted = [...windows].sort((a, b) => a.startHour - b.startHour);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].startHour < sorted[i - 1].endHour) return "Hay franjas que se pisan: no pueden compartir una hora.";
  }
  return null;
};

/** How many demos a window gives: one per hour. */
export const slotsOf = (window: EditableWindow): number => Math.max(0, window.endHour - window.startHour);

/** How many demos a whole day gives. */
export const slotsOfDay = (windows: readonly EditableWindow[]): number => windows.reduce((total, window) => total + slotsOf(window), 0);

/** A new window for a day that fits after the ones it already has (the next free stretch of up to 4 hours), or null when the day is full or has `max`. */
export const nextWindow = (windows: readonly EditableWindow[], max: number): EditableWindow | null => {
  if (windows.length >= max) return null;
  const lastEnd = windows.reduce((end, window) => Math.max(end, window.endHour), 0);
  if (windows.length === 0) return { ...NEW_WINDOW };
  if (lastEnd >= 24) return null;
  const startHour = Math.min(lastEnd + 1, 23);
  return { startHour, endHour: Math.min(startHour + 4, 24) };
};

/** The windows ordered earliest first, as the backend takes them. */
export const sortedWindows = (windows: readonly EditableWindow[]): EditableWindow[] =>
  [...windows].sort((a, b) => a.startHour - b.startHour || a.endHour - b.endHour).map(({ startHour, endHour }) => ({ startHour, endHour }));

/** True when two lists hold the same windows (the order does not matter). */
export const sameWindows = (a: readonly EditableWindow[], b: readonly EditableWindow[]): boolean =>
  JSON.stringify(sortedWindows(a)) === JSON.stringify(sortedWindows(b));
