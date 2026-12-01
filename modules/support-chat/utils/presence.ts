import { presenceDay } from "./dates";
import type { SupportPresence } from "../types/supportChat";

/**
 * The presence line of the thread header, from the owner's `presence` in the viewer's timezone:
 * "en línea", "últ. vez hoy a las 11:43" ("a la 01:05" when the hour is 1), "últ. vez ayer a las 18:20",
 * "últ. vez el 28/11/2026 a las 09:05" or "sin actividad registrada".
 */
export const presenceLabel = (presence: SupportPresence | null | undefined, now: Date = new Date()): string => {
  if (presence?.online) return "en línea";
  const seen = presence?.lastSeenAt ? presenceDay(presence.lastSeenAt, now) : null;
  if (!seen) return "sin actividad registrada";

  const at = `${seen.hour === 1 ? "a la" : "a las"} ${seen.time}`;
  if (seen.daysAgo === 0) return `últ. vez hoy ${at}`;
  if (seen.daysAgo === 1) return `últ. vez ayer ${at}`;
  return `últ. vez el ${seen.date} ${at}`;
};
