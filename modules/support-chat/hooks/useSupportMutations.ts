import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  deleteSupportMessage,
  editSupportMessage,
  markAdminRead,
  sendAdminMessage,
  updateSupportNotice,
} from "../services/supportChatService";
import type { SupportMessage, SupportNoticePayload } from "../types/supportChat";
import { highestIncomingId } from "../utils/messageRuns";
import { supportChatKeys } from "./queryKeys";
import { usePageActive } from "./usePageActive";
import { useSupportRealtime } from "./useSupportRealtime";
import type { ThreadView } from "./useSupportQueries";

type ThreadCache = ThreadView;

const patchThread = (client: QueryClient, establishmentId: number, update: (data: ThreadCache) => ThreadCache) => {
  client.setQueryData<ThreadCache>(supportChatKeys.thread(establishmentId), (data: ThreadCache | undefined) => (data ? update(data) : data));
};

/** The message the POST answered goes to the end of the thread at once; the next read reconciles it. */
export const appendMessage = (data: ThreadCache, message: SupportMessage): ThreadCache =>
  data.messages.some((existing) => existing.id === message.id) ? data : { ...data, messages: [...data.messages, message] };

/** An edit or a deletion answers the message as it is now: it replaces the cached one. */
export const replaceMessage = (data: ThreadCache, message: SupportMessage): ThreadCache => ({
  ...data,
  messages: data.messages.map((existing) => (existing.id === message.id ? message : existing)),
});

const refreshInbox = (client: QueryClient) => {
  void client.invalidateQueries({ queryKey: supportChatKeys.inboxAll });
};

/** Sends a message to the restaurant. The caller words the failure (429, 404...). */
export const useSendMessage = (establishmentId: number) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => sendAdminMessage(establishmentId, body),
    onSuccess: (message) => {
      patchThread(client, establishmentId, (data) => appendMessage(data, message));
      refreshInbox(client);
    },
  });
};

export const useEditMessage = (establishmentId: number) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, body }: { messageId: number; body: string }) => editSupportMessage(messageId, body),
    onSuccess: (message) => {
      patchThread(client, establishmentId, (data) => replaceMessage(data, message));
      refreshInbox(client);
    },
  });
};

export const useDeleteMessage = (establishmentId: number) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (messageId: number) => deleteSupportMessage(messageId),
    onSuccess: (message) => {
      patchThread(client, establishmentId, (data) => replaceMessage(data, message));
      refreshInbox(client);
    },
  });
};

/** Saves the notice. The answer is the notice as stored: it goes straight into the cache, nothing is read again. */
export const useUpdateSupportNotice = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: SupportNoticePayload) => updateSupportNotice(payload),
    onSuccess: (notice) => {
      client.setQueryData(supportChatKeys.notice, notice);
    },
  });
};

interface UseMarkReadOptions {
  establishmentId: number;
  /** The loaded messages, oldest first. */
  messages: SupportMessage[];
  /** The platform's read pointer as the last read of the thread answered it. */
  readUpTo: number;
  /** The id of the establishment the data belongs to: a late answer for another thread never marks anything. */
  dataEstablishmentId: number | undefined;
  /** The message list is within 80 px of its end. */
  nearBottom: boolean;
}

/** A failed mark-read is tried again after these waits (then it waits for the next gate: focus, visibility, scroll or a new message). */
export const MARK_READ_RETRY_MS = [2_000, 5_000] as const;

/**
 * Marks the thread as read up to the newest message of the restaurant, only while the tab is visible,
 * the window has focus and the list is at its end, and once per new highest id. Sending a message does
 * not mark anything by itself: when the list jumps to the bottom after sending, this runs again.
 */
export const useMarkRead = ({ establishmentId, messages, readUpTo, dataEstablishmentId, nearBottom }: UseMarkReadOptions) => {
  const client = useQueryClient();
  const { status } = useSupportRealtime();
  const active = usePageActive();
  const highest = useMemo(() => highestIncomingId(messages), [messages]);
  const lastRequested = useRef(0);
  const failures = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  // Read at answer time: the socket may have gone down or come up while the request was in flight.
  const socketUp = useRef(status === "connected");
  socketUp.current = status === "connected";

  const mutation = useMutation({
    mutationFn: (upToMessageId: number) => markAdminRead(establishmentId, upToMessageId),
    onSuccess: (result) => {
      failures.current = 0;
      patchThread(client, establishmentId, (data) => ({ ...data, meta: { ...data.meta, readUpTo: Math.max(data.meta.readUpTo, result.readUpTo) } }));
      // With the socket up the SUPPORT_READ event that the server publishes reads everything once: asking here too
      // would be a second wave. Without it nothing else would tell the badge and the inbox.
      if (socketUp.current) return;
      void client.invalidateQueries({ queryKey: supportChatKeys.unread });
      void client.invalidateQueries({ queryKey: supportChatKeys.unreadRows });
      refreshInbox(client);
    },
  });
  const { mutate } = mutation;

  useEffect(() => () => {
    if (retryTimer.current) clearTimeout(retryTimer.current);
  }, []);

  useEffect(() => {
    // A stale answer (another thread's, or none yet) never counts as "what the admin is looking at".
    if (dataEstablishmentId !== establishmentId) return;
    if (!active || !nearBottom || highest === 0) return;
    if (highest <= readUpTo || highest <= lastRequested.current) return;

    lastRequested.current = highest;
    mutate(highest, {
      onError: () => {
        if (lastRequested.current !== highest) return;
        // Allow the next gate (focus, visibility, scroll) to try again, and try again by itself a couple of times.
        lastRequested.current = 0;
        const wait = MARK_READ_RETRY_MS[failures.current];
        failures.current += 1;
        if (wait === undefined) return;
        retryTimer.current = setTimeout(() => setRetryTick((tick) => tick + 1), wait);
      },
    });
  }, [active, nearBottom, highest, readUpTo, dataEstablishmentId, establishmentId, mutate, retryTick]);
};
