import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { SupportNotice, SupportNoticePayload } from "../types/supportChat";
import { countCodePoints } from "./codePoints";

/** Most characters of the notice, counted in code points like the backend and its column's CHECK (an emoji is ONE). */
export const NOTICE_MAX_CODE_POINTS = 1000;

/** Most line breaks of the notice: it is a short card pinned over the thread, not a page. */
export const NOTICE_MAX_LINE_BREAKS = 12;

/** What the form edits: the same two fields the PUT takes. */
export interface NoticeDraft {
  text: string;
  enabled: boolean;
}

export type NoticeIssue = "tooLong" | "tooManyLines" | "emptyWhileEnabled";

export const NOTICE_ISSUE_MESSAGES: Record<NoticeIssue, string> = {
  tooLong: `El aviso es demasiado largo: el máximo es de ${NOTICE_MAX_CODE_POINTS} caracteres.`,
  tooManyLines: `El aviso tiene demasiadas líneas: el máximo es de ${NOTICE_MAX_LINE_BREAKS} saltos de línea.`,
  emptyWhileEnabled: "Escribí el texto del aviso o desactivalo para que no se muestre.",
};

/** The invisible Unicode bidirectional controls (embeddings, overrides, isolates and the LTR / RTL marks). */
const BIDI_CONTROLS = /[‪-‮⁦-⁩‎‏]/g;
/** Control characters other than the tab and the line break (U+0009, U+000A). */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * The text as the backend will store it, and so as the restaurants will see it: bidirectional and control
 * characters dropped, `\r\n` (and a lone `\r`) as `\n`, the ends trimmed. The limits are checked on this text.
 */
export const cleanNoticeText = (raw: string): string =>
  raw.replace(BIDI_CONTROLS, "").replace(/\r\n?/g, "\n").replace(CONTROL_CHARACTERS, "").trim();

/** How many line breaks a text has (expects cleaned text, where every break is a `\n`). */
export const countLineBreaks = (text: string): number => text.split("\n").length - 1;

export interface NoticeCheck {
  /** The cleaned text: what would be sent and shown. */
  text: string;
  codePoints: number;
  lineBreaks: number;
  /** Why the draft cannot be saved, in the order the backend checks it. Empty when it can. */
  issues: NoticeIssue[];
}

/** Counts and limits of a draft. Pure: the same rules the backend applies, so it never answers 400 to a draft that passes. */
export const checkNoticeDraft = (draft: NoticeDraft): NoticeCheck => {
  const text = cleanNoticeText(draft.text);
  const codePoints = countCodePoints(text);
  const lineBreaks = countLineBreaks(text);
  const issues: NoticeIssue[] = [];
  if (codePoints > NOTICE_MAX_CODE_POINTS) issues.push("tooLong");
  if (lineBreaks > NOTICE_MAX_LINE_BREAKS) issues.push("tooManyLines");
  if (draft.enabled && text === "") issues.push("emptyWhileEnabled");
  return { text, codePoints, lineBreaks, issues };
};

/** True when saving the draft would change what is stored (a trailing space or a `\r` is not a change). */
export const isNoticeDirty = (draft: NoticeDraft, saved: Pick<SupportNotice, "text" | "enabled">): boolean =>
  draft.enabled !== saved.enabled || cleanNoticeText(draft.text) !== saved.text;

/** The body of the PUT: exactly `{ text, enabled }`, the text already cleaned. */
export const toNoticePayload = (draft: NoticeDraft): SupportNoticePayload => ({
  text: cleanNoticeText(draft.text),
  enabled: draft.enabled,
});

/** "1 dic 2026, 18:45": day and time in the viewer's own timezone, or null when the timestamp is not a date. */
export const formatNoticeDate = (iso: string): string | null => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : format(date, "d MMM yyyy, HH:mm", { locale: es });
};

/**
 * "Última edición: 1 dic 2026, 18:45 por Ana Root", or null when nobody edited it (`updatedBy` is null for the text
 * the migration seeded and once the account that saved it is gone) or the date is unreadable.
 */
export const noticeEditedCaption = (notice: Pick<SupportNotice, "updatedAt" | "updatedBy">): string | null => {
  const when = formatNoticeDate(notice.updatedAt);
  if (!notice.updatedBy || !when) return null;
  return `Última edición: ${when} por ${notice.updatedBy.name}`;
};
