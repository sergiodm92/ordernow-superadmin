import type { DemoWindow } from "../types/demoBooking";

/** A window as the editor holds it while it is being typed. */
export interface EditableWindow {
  startHour: number;
  endHour: number;
}

/** What the editor holds: the windows of each weekday (1 Monday to 7 Sunday). A weekday with none gives no demos. */
export type WeekEditor = Record<number, EditableWindow[]>;

/** The most windows the backend takes in total (`DEMO_MAX_WINDOWS`). */
export const MAX_WINDOWS = 28;

/** The window a new row starts as: a working morning. */
export const NEW_WINDOW: EditableWindow = { startHour: 9, endHour: 13 };

export const emptyWeek = (): WeekEditor => ({ 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] });

/** The backend's list as the editor holds it, each weekday earliest first. */
export const toWeekEditor = (windows: readonly DemoWindow[]): WeekEditor => {
  const week = emptyWeek();
  for (const { weekday, startHour, endHour } of windows) {
    if (week[weekday]) week[weekday].push({ startHour, endHour });
  }
  for (const day of Object.values(week)) day.sort((a, b) => a.startHour - b.startHour);
  return week;
};

/** What the backend takes: the flat list, Monday first and each day earliest first. */
export const toWindows = (week: WeekEditor): DemoWindow[] =>
  Object.keys(week)
    .map(Number)
    .sort((a, b) => a - b)
    .flatMap((weekday) =>
      [...week[weekday]].sort((a, b) => a.startHour - b.startHour).map(({ startHour, endHour }) => ({ weekday, startHour, endHour }))
    );

export const countWindows = (week: WeekEditor): number => Object.values(week).reduce((total, day) => total + day.length, 0);

/** What is wrong with one weekday, as a sentence; null when it is fine. Windows end after they start and cannot share an hour. */
export const dayProblem = (windows: readonly EditableWindow[]): string | null => {
  if (windows.some((window) => window.endHour <= window.startHour)) return "Cada franja tiene que terminar después de empezar.";
  const sorted = [...windows].sort((a, b) => a.startHour - b.startHour);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].startHour < sorted[i - 1].endHour) return "Hay franjas que se pisan: no pueden compartir una hora.";
  }
  return null;
};

/** The first problem of the week (the day's name first), or null when every day is fine and there are not too many windows. */
export const weekProblem = (week: WeekEditor, dayLabel: (weekday: number) => string): string | null => {
  for (const weekday of Object.keys(week).map(Number)) {
    const problem = dayProblem(week[weekday]);
    if (problem) return `${dayLabel(weekday)}: ${problem}`;
  }
  return countWindows(week) > MAX_WINDOWS ? `Como mucho ${MAX_WINDOWS} franjas en total.` : null;
};

/** True when two editors hold the same windows (the order inside a day does not matter): the "Guardar" button is on only when not. */
export const sameWeek = (a: WeekEditor, b: WeekEditor): boolean => JSON.stringify(toWindows(a)) === JSON.stringify(toWindows(b));

/** How many demos a window gives: one per hour. */
export const slotsOf = (window: EditableWindow): number => Math.max(0, window.endHour - window.startHour);

/** A new window for a weekday that fits after the ones it already has (the next free stretch of up to 4 hours), or null when the day is full. */
export const nextWindow = (windows: readonly EditableWindow[]): EditableWindow | null => {
  const lastEnd = windows.reduce((end, window) => Math.max(end, window.endHour), 0);
  if (windows.length === 0) return { ...NEW_WINDOW };
  if (lastEnd >= 24) return null;
  const startHour = Math.min(lastEnd + 1, 23);
  return { startHour, endHour: Math.min(startHour + 4, 24) };
};
