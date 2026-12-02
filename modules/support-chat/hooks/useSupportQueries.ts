import { useCallback, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { getAdminInbox, getAdminThread, getAdminUnread, getSupportNotice } from "../services/supportChatService";
import type { SupportAdminThread, SupportInboxItem, SupportInboxPage, SupportInboxTab, SupportMessage } from "../types/supportChat";
import { POLL_MS, pollInterval, supportChatKeys } from "./queryKeys";
import { useSupportRealtime } from "./useSupportRealtime";

const isAuthFailure = (error: unknown): boolean => {
  const status = getApiErrorStatus(error);
  return status === 401 || status === 403;
};

/**
 * Number of conversations with unread messages: the sidebar badge and the "Sin leer (N)" tab.
 * Events keep it fresh; it is also read every 60 s with the socket up and every 30 s without it
 * (never in a hidden tab). Stops for good when the backend refuses it.
 */
export const useAdminUnread = () => {
  const { status } = useSupportRealtime();
  return useQuery({
    queryKey: supportChatKeys.unread,
    queryFn: getAdminUnread,
    refetchInterval: (query) =>
      isAuthFailure(query.state.error) ? false : pollInterval(query.state.error !== null, status === "connected" ? POLL_MS.connected : POLL_MS.counters),
    refetchIntervalInBackground: false,
  });
};

/** The unread conversations with their last message: what the toast watcher reads to word its announcements. */
export const useAdminUnreadRows = () => {
  const { status } = useSupportRealtime();
  return useQuery({
    queryKey: supportChatKeys.unreadRows,
    queryFn: async (): Promise<SupportInboxItem[]> => (await getAdminInbox({ page: 0, size: 100, tab: "unread" })).content,
    refetchInterval: (query) =>
      isAuthFailure(query.state.error) ? false : pollInterval(query.state.error !== null, status === "connected" ? POLL_MS.connected : POLL_MS.counters),
    refetchIntervalInBackground: false,
  });
};

export interface InboxView {
  items: SupportInboxItem[];
  total: number;
}

/** Pages are concatenated; a restaurant that moved to an earlier page while the list was open appears once. */
const selectInbox = (data: InfiniteData<SupportInboxPage, number>): InboxView => {
  const seen = new Set<number>();
  const items = data.pages
    .flatMap((page) => page.content)
    .filter((item) => (seen.has(item.establishment.id) ? false : (seen.add(item.establishment.id), true)));
  return { items, total: data.pages[0]?.totalElements ?? 0 };
};

/** The inbox: 0-based pages of 30 that pile up with "Ver más restaurantes". The old rows stay while a new search loads. */
export const useAdminInbox = (search: string, tab: SupportInboxTab) => {
  const { status } = useSupportRealtime();
  return useInfiniteQuery({
    queryKey: supportChatKeys.inbox(search, tab),
    queryFn: ({ pageParam }) => getAdminInbox({ page: pageParam, tab, search }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.number + 1 < last.totalPages ? last.number + 1 : undefined),
    select: selectInbox,
    placeholderData: keepPreviousData,
    refetchInterval: (query) => pollInterval(query.state.error !== null, status === "connected" ? POLL_MS.connected : POLL_MS.inbox),
    refetchIntervalInBackground: false,
  });
};

export interface ThreadView {
  /** Every loaded message, oldest first, one per id. */
  messages: SupportMessage[];
  /** Who the thread is with and the read pointers, from the newest window. */
  meta: Omit<SupportAdminThread, "messages" | "hasMore">;
  /** There are messages older than the oldest one loaded. */
  hasMore: boolean;
}

/** Messages by id, oldest first; where an id is in both lists `newer` wins (it is the fresher copy). */
export const mergeMessages = (older: SupportMessage[], newer: SupportMessage[]): SupportMessage[] => {
  const byId = new Map<number, SupportMessage>();
  for (const message of older) byId.set(message.id, message);
  for (const message of newer) byId.set(message.id, message);
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
};

/**
 * What the thread holds after reading its newest window again: everything already loaded, with the newest
 * window's copy winning. If a whole window of messages arrived in between, what was loaded may no longer touch
 * the new window (there could be messages in the gap): start again from the new window.
 */
export const applyNewestWindow = (previous: ThreadView | undefined, window: SupportAdminThread): ThreadView => {
  const { messages, hasMore, ...meta } = window;
  const lastLoaded = previous?.messages.at(-1)?.id;
  const gap = previous !== undefined && lastLoaded !== undefined && hasMore && messages.length > 0 && messages[0].id > lastLoaded;
  if (!previous || previous.messages.length === 0 || gap) return { messages, meta, hasMore };
  return { messages: mergeMessages(previous.messages, messages), meta, hasMore: previous.hasMore };
};

/**
 * The thread with one restaurant. Every read (poll, event) asks for the NEWEST window only (40 messages):
 * older windows, loaded with `loadOlder`, are kept as they were and not read again, so a thread with
 * three windows open costs one request per refresh, not three. A message edited or deleted by the other
 * side inside an older window shows its new state the next time the thread is opened.
 */
export const useAdminThread = (establishmentId: number) => {
  const client = useQueryClient();
  const { status } = useSupportRealtime();
  const key = supportChatKeys.thread(establishmentId);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<ThreadView> => applyNewestWindow(client.getQueryData<ThreadView>(key), await getAdminThread(establishmentId)),
    refetchInterval: (query) => pollInterval(query.state.error !== null, status === "connected" ? POLL_MS.connected : POLL_MS.thread),
    refetchIntervalInBackground: false,
  });

  /** Reads the window before the oldest loaded message and puts it on top. Rejects when the read fails. */
  const loadOlder = useCallback(async () => {
    const threadKey = supportChatKeys.thread(establishmentId);
    const loaded = client.getQueryData<ThreadView>(threadKey);
    const oldest = loaded?.messages[0]?.id;
    if (!loaded?.hasMore || oldest === undefined) return;
    setLoadingOlder(true);
    try {
      const page = await getAdminThread(establishmentId, oldest);
      client.setQueryData<ThreadView>(threadKey, (data: ThreadView | undefined) =>
        data ? { ...data, messages: mergeMessages(page.messages, data.messages), hasMore: page.hasMore } : data
      );
    } finally {
      setLoadingOlder(false);
    }
  }, [client, establishmentId]);

  return {
    data: query.data,
    error: query.error,
    isPending: query.isPending,
    refetch: query.refetch,
    loadingOlder,
    loadOlder,
  };
};

/**
 * The notice the restaurants see pinned over their chat. Nothing polls it: it changes only when a super admin
 * saves it, and the dialog that edits it asks again each time it opens.
 */
export const useSupportNotice = () => useQuery({ queryKey: supportChatKeys.notice, queryFn: getSupportNotice });
