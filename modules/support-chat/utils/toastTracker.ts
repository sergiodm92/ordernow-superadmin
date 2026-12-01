import { clampPreview } from "./preview";
import type { SupportInboxItem } from "../types/supportChat";

/**
 * What the toast watcher remembers between two reads of the unread conversations, so a message is
 * announced once: not on the first read (those are older than the page), not again after a socket
 * reconnect, not when it is the thread the admin is looking at.
 */
export interface ToastTrackerState {
  initialized: boolean;
  /** The highest last-message id already looked at (announced, suppressed or older than the page). */
  seenUpTo: number;
  /** Unread messages per establishment at the last read: how many are new is the difference. */
  unread: Record<number, number>;
}

export type Announcement =
  | { kind: "single"; establishmentId: number; establishmentName: string; messageId: number; preview: string }
  | { kind: "many"; count: number; messageId: number };

export const createToastTracker = (): ToastTrackerState => ({ initialized: false, seenUpTo: 0, unread: {} });

/**
 * Pure step of the watcher: given the conversations that have unread messages (`GET .../admin/inbox?tab=unread`),
 * returns the next state and what to announce, if anything. `openEstablishmentId` is the thread on screen:
 * its messages are looked at, so they are never announced.
 */
export const nextAnnouncement = (
  state: ToastTrackerState,
  rows: SupportInboxItem[],
  openEstablishmentId: number | null
): { state: ToastTrackerState; announcement: Announcement | null } => {
  const unreadRows = rows.filter((row) => row.unread > 0 && row.lastMessage !== null);
  const highest = unreadRows.reduce((max, row) => Math.max(max, row.lastMessage?.id ?? 0), state.seenUpTo);
  const unread = Object.fromEntries(unreadRows.map((row) => [row.establishment.id, row.unread]));
  const next: ToastTrackerState = { initialized: true, seenUpTo: highest, unread };

  // The first read is what was already there when the page loaded.
  if (!state.initialized) return { state: next, announcement: null };

  const fresh = unreadRows
    .filter(
      (row) =>
        row.establishment.id !== openEstablishmentId &&
        (row.lastMessage?.id ?? 0) > state.seenUpTo &&
        row.lastMessage?.side === "RESTAURANT" &&
        !row.lastMessage.deleted
    )
    .map((row) => ({ row, added: Math.max(1, row.unread - (state.unread[row.establishment.id] ?? 0)) }));

  if (fresh.length === 0) return { state: next, announcement: null };

  if (fresh.length === 1) {
    const { row } = fresh[0];
    return {
      state: next,
      announcement: {
        kind: "single",
        establishmentId: row.establishment.id,
        establishmentName: row.establishment.name,
        messageId: row.lastMessage?.id ?? 0,
        preview: clampPreview(row.lastMessage?.preview),
      },
    };
  }

  return {
    state: next,
    announcement: { kind: "many", count: fresh.reduce((sum, item) => sum + item.added, 0), messageId: highest },
  };
};
