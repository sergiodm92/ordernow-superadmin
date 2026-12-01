import type { SupportInboxItem } from "../types/supportChat";

/** The most a toast shows of a message. */
export const TOAST_PREVIEW_MAX = 90;

const collapse = (text: string): string => text.replace(/\s+/g, " ").trim();

/** One line of at most `max` characters (code points), with an ellipsis when it was cut. */
export const clampPreview = (text: string | null | undefined, max: number = TOAST_PREVIEW_MAX): string => {
  const points = Array.from(collapse(text ?? ""));
  return points.length <= max ? points.join("") : `${points.slice(0, max - 1).join("")}…`;
};

/** The second line of an inbox row. "Vos: " marks what the platform wrote last. */
export const inboxPreview = (item: Pick<SupportInboxItem, "lastMessage">): string => {
  const last = item.lastMessage;
  if (!last) return "Sin mensajes todavía";
  if (last.deleted) return "Se eliminó este mensaje";
  const text = collapse(last.preview ?? "");
  return last.side === "PLATFORM" ? `Vos: ${text}` : text;
};

/** Up to two initials of a name: "La Parrilla del Sur" -> "LP", "Napoli" -> "NA". */
export const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? Array.from(words[0]).slice(0, 2).join("") : `${Array.from(words[0])[0]}${Array.from(words[1])[0]}`;
  return letters.toUpperCase();
};
