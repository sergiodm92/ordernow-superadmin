const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** "Ahora mismo", "hace 5 min", "hace 3 h", "hace 2 d", and the date from a week on. */
export const timeAgo = (dateStr: string, now: Date = new Date()): string => {
  const date = new Date(dateStr);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (Number.isNaN(seconds)) return "";
  if (seconds < MINUTE) return "Ahora mismo";
  if (seconds < HOUR) return `hace ${Math.floor(seconds / MINUTE)} min`;
  if (seconds < DAY) return `hace ${Math.floor(seconds / HOUR)} h`;
  if (seconds < WEEK) return `hace ${Math.floor(seconds / DAY)} d`;
  return date.toLocaleDateString("es-AR");
};
