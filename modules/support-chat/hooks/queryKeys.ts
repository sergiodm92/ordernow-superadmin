import type { SupportInboxTab } from "../types/supportChat";

/** Prefix of every support chat query: invalidate it and whatever the screen shows is read again. */
export const SUPPORT_CHAT_KEY = ["support-chat"] as const;

export const supportChatKeys = {
  inboxAll: [...SUPPORT_CHAT_KEY, "inbox"] as const,
  inbox: (search: string, tab: SupportInboxTab) => [...SUPPORT_CHAT_KEY, "inbox", { search, tab }] as const,
  /** How many conversations have unread messages (the badge). */
  unread: [...SUPPORT_CHAT_KEY, "unread"] as const,
  /** The conversations with unread messages, with their last message (what the toasts read). */
  unreadRows: [...SUPPORT_CHAT_KEY, "unread-rows"] as const,
  thread: (establishmentId: number) => [...SUPPORT_CHAT_KEY, "thread", establishmentId] as const,
  /**
   * The notice restaurants see over their chat. Deliberately NOT under `SUPPORT_CHAT_KEY`: every chat event (and every
   * reconnection) invalidates that prefix, and the notice only changes when a super admin saves it. It is read on
   * mount, on window focus and each time its dialog opens.
   */
  notice: ["support-chat-notice"] as const,
};

/** How often each read repeats: while the socket is up it is only a safety net, while it is down it IS the realtime. */
export const POLL_MS = {
  connected: 60_000,
  thread: 4_000,
  inbox: 8_000,
  counters: 30_000,
} as const;

/**
 * The poll interval of a query: `normalMs` while its reads work, and the slow one (30 s) while the last read
 * FAILED. A session that cannot be renewed or a backend that is down would otherwise be hit every 4 s, and
 * every refused read starts a token refresh of its own.
 */
export const pollInterval = (failed: boolean, normalMs: number): number => (failed ? POLL_MS.counters : normalMs);
