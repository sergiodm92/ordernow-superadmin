import { dayKey, dayLabel } from "./dates";
import type { SupportMessage } from "../types/supportChat";

export interface DayEntry {
  kind: "day";
  key: string;
  label: string;
}

export interface MessageEntry {
  kind: "message";
  message: SupportMessage;
  /** First message of a run: gets extra top spacing and, when it is not mine, the author's name. */
  startsRun: boolean;
}

export type TimelineEntry = DayEntry | MessageEntry;

/** The person behind a message: two messages of the same side from different accounts are different runs. */
const authorKey = (message: SupportMessage): string => message.author?.id ?? `${message.side}:unknown`;

/**
 * Lays a thread out as the screen draws it: a separator whenever the local day changes, and inside a
 * day, "runs" of consecutive messages of the same side and the same author (the name is shown once per run).
 */
export const buildTimeline = (messages: SupportMessage[], now: Date = new Date()): TimelineEntry[] => {
  const entries: TimelineEntry[] = [];
  let previous: SupportMessage | null = null;

  for (const message of messages) {
    const sameDay = previous !== null && dayKey(previous.createdAt) === dayKey(message.createdAt);
    if (!sameDay) {
      entries.push({ kind: "day", key: dayKey(message.createdAt) || `m${message.id}`, label: dayLabel(message.createdAt, now) });
    }
    const continuesRun =
      previous !== null && sameDay && previous.side === message.side && authorKey(previous) === authorKey(message);
    entries.push({ kind: "message", message, startsRun: !continuesRun });
    previous = message;
  }

  return entries;
};

/** Name for a message's author, as the platform sees it. */
export const authorName = (message: SupportMessage, ownerName: string | null | undefined): string =>
  message.author?.name ?? (message.side === "PLATFORM" ? "OrderNow" : (ownerName ?? "El restaurante"));

/** The grey placeholder of a deleted message, worded for who is looking. */
export const deletedMessageText = (message: SupportMessage, ownerName: string | null | undefined): string =>
  message.mine ? "Eliminaste este mensaje" : `${authorName(message, ownerName)} eliminó este mensaje`;

/** A message is "seen" by the other side when the pointer of that side is not below its id. */
export const isSeen = (message: SupportMessage, otherReadUpTo: number): boolean => message.id <= otherReadUpTo;

/** The highest id written by the other side (the restaurant, for the platform), or 0 when it never wrote. */
export const highestIncomingId = (messages: SupportMessage[]): number =>
  messages.reduce((highest, message) => (message.side === "RESTAURANT" && message.id > highest ? message.id : highest), 0);
