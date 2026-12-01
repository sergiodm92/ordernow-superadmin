"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/modules/auth/store/auth";
import { getAdminUnread } from "../services/supportChatService";
import { createStompClient } from "../utils/socketClient";
import { SUPPORT_ADMIN_TOPIC, supportThreadTopic } from "../utils/supportEvents";
import { createSupportSocket, type SocketStatus, type SupportSocket } from "../utils/supportSocket";
import { resolveStompHeaders } from "../utils/stompHeaders";
import type { SupportEvent } from "../types/supportChat";
import { SUPPORT_CHAT_KEY, supportChatKeys } from "./queryKeys";

/** A message and its read marker usually arrive together: they cause ONE read of the screen, not two. */
export const REFRESH_DEBOUNCE_MS = 150;
/** And never more than one read per second, however many events arrive (the API allows 100 requests a minute per IP). */
export const REFRESH_MIN_INTERVAL_MS = 1_000;

interface SupportRealtimeValue {
  status: SocketStatus;
  subscribe: SupportSocket["subscribe"];
  /**
   * Reads again whatever the event changed (debounced and throttled). Events carry no text: this is how a screen learns.
   * Without an event it reads everything.
   */
  refresh: (event?: SupportEvent) => void;
}

type QueryKey = readonly unknown[];

/**
 * What an event makes stale. A message, an edit or a deletion changes everything the screen shows. A read pointer
 * moving only changes counters: the platform's (the badge, the inbox) or the restaurant's (the ticks of the thread).
 */
export const keysForEvent = (event?: SupportEvent): QueryKey[] => {
  if (event?.eventType !== "SUPPORT_READ") return [SUPPORT_CHAT_KEY];
  if (event.side === "PLATFORM") return [supportChatKeys.unread, supportChatKeys.unreadRows, supportChatKeys.inboxAll];
  return [supportChatKeys.thread(event.establishmentId)];
};

const NOOP_VALUE: SupportRealtimeValue = { status: "disconnected", subscribe: () => () => undefined, refresh: () => undefined };

const SupportRealtimeContext = createContext<SupportRealtimeValue>(NOOP_VALUE);

/** The real connection: the token is the store's CURRENT one on every (re)connection, renewed first when it is about to expire. */
const createDefaultSocket = (): SupportSocket =>
  createSupportSocket({
    createClient: createStompClient,
    getConnectHeaders: () =>
      resolveStompHeaders({
        getToken: () => useAuthStore.getState().token,
        renewSession: getAdminUnread,
      }),
  });

interface SupportRealtimeProviderProps {
  children: ReactNode;
  /** Tests give it a socket built on a fake client. */
  createSocket?: () => SupportSocket;
}

/**
 * Opens the STOMP connection once for the whole dashboard and listens to the whole inbox
 * (`/topic/support-admin`). Any event reads again what the screen shows; every (re)connection reads
 * everything, because nothing is replayed to a client that was away.
 */
export function SupportRealtimeProvider({ children, createSocket = createDefaultSocket }: SupportRealtimeProviderProps) {
  const queryClient = useQueryClient();
  const [socket] = useState(createSocket);
  const [status, setStatus] = useState<SocketStatus>(() => socket.getStatus());
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRefreshAt = useRef(0);
  const pendingKeys = useRef<Map<string, QueryKey>>(new Map());

  const refresh = useCallback(
    (event?: SupportEvent) => {
      for (const key of keysForEvent(event)) pendingKeys.current.set(JSON.stringify(key), key);
      if (refreshTimer.current) return;
      // Events that arrive while one is waiting join it; after a read the next one waits out the minimum interval.
      const wait = Math.max(REFRESH_DEBOUNCE_MS, lastRefreshAt.current + REFRESH_MIN_INTERVAL_MS - Date.now());
      refreshTimer.current = setTimeout(() => {
        refreshTimer.current = null;
        lastRefreshAt.current = Date.now();
        const everything = pendingKeys.current.has(JSON.stringify(SUPPORT_CHAT_KEY));
        const keys = everything ? [SUPPORT_CHAT_KEY] : Array.from(pendingKeys.current.values());
        pendingKeys.current = new Map();
        for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
      }, wait);
    },
    [queryClient]
  );

  useEffect(() => {
    const stopStatus = socket.onStatusChange(setStatus);
    const stopAdminTopic = socket.subscribe(SUPPORT_ADMIN_TOPIC, refresh);
    // Only a proven connection (the server confirmed a subscription) reads everything again.
    const stopConnected = socket.onConnected(() => {
      lastRefreshAt.current = Date.now();
      void queryClient.invalidateQueries({ queryKey: SUPPORT_CHAT_KEY });
    });
    socket.start();

    return () => {
      stopStatus();
      stopAdminTopic();
      stopConnected();
      socket.stop();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
      pendingKeys.current = new Map();
    };
  }, [socket, queryClient, refresh]);

  const value = useMemo(() => ({ status, subscribe: socket.subscribe, refresh }), [status, socket, refresh]);

  return <SupportRealtimeContext.Provider value={value}>{children}</SupportRealtimeContext.Provider>;
}

/** The connection status (the polls slow down while it is "connected") and the way to ask for a read. */
export const useSupportRealtime = (): SupportRealtimeValue => useContext(SupportRealtimeContext);

/** Listens to the topic of the thread on screen: any event of that conversation reads the screen again. */
export const useSupportThreadTopic = (establishmentId: number | null): void => {
  const { subscribe, refresh } = useSupportRealtime();

  useEffect(() => {
    if (!establishmentId) return;
    return subscribe(supportThreadTopic(establishmentId), refresh);
  }, [establishmentId, subscribe, refresh]);
};
