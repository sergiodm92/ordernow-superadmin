import { parseSupportEvent } from "./supportEvents";
import type { SupportEvent } from "../types/supportChat";

export type SocketStatus = "connecting" | "connected" | "disconnected";

/** The wait before the first retry; every failure in a row doubles it. */
export const RECONNECT_BASE_MS = 4_000;
/** The wait is spread over +-25 % so panels do not all come back at once after a deploy. */
const JITTER = 0.25;
/** The longest wait between two attempts. */
export const RECONNECT_CEILING_MS = 30_000;

/**
 * How long to wait before the next attempt after `failures` attempts in a row that did not work:
 * 4 s doubling on every failure, spread +-25 %, capped at 30 s. The spread never lets one wait be
 * shorter than the one before it (3-5 s, 6-10 s, 12-20 s, 24-30 s, 30 s).
 */
export const reconnectDelayMs = (failures: number, random: () => number = Math.random): number => {
  const base = RECONNECT_BASE_MS * 2 ** (Math.min(Math.max(failures, 1), 10) - 1);
  return Math.min(RECONNECT_CEILING_MS, Math.round(base * (1 - JITTER + random() * 2 * JITTER)));
};

/** The slice of a STOMP client the controller uses: a fake one stands in for it in tests. */
export interface StompClientLike {
  readonly connected: boolean;
  activate: () => void;
  deactivate: () => Promise<void> | void;
  subscribe: (
    destination: string,
    callback: (message: { body: string }) => void,
    headers?: { receipt?: string }
  ) => { unsubscribe: () => void };
  /** Runs `callback` when the server answers the operation that carried this `receipt` header. */
  watchForReceipt: (receiptId: string, callback: () => void) => void;
}

/** What the controller asks the client to call back on. The real client wires them in `socketClient.ts`. */
export interface StompClientHooks {
  /** The CONNECT headers of THIS attempt, with the token of that moment. */
  connectHeaders: Record<string, string>;
  /** The server answered CONNECT. It does that even for a token it will not accept: it is NOT proof of anything. */
  onConnected: () => void;
  /** The socket closed (the server went away, the network dropped, or it refused a subscription and hung up). */
  onClosed: () => void;
  /** An ERROR frame (a refused subscription, for instance). The server closes the socket after it. */
  onError: (message: string) => void;
}

/** One client per attempt: the controller, not the library, decides when to try again. */
export type StompClientFactory = (hooks: StompClientHooks) => StompClientLike;

interface SupportSocketDeps {
  createClient: StompClientFactory;
  /** The CONNECT headers with the current token. It may reject (the session could not be renewed): that counts as a failed attempt. */
  getConnectHeaders: () => Promise<Record<string, string>>;
  random?: () => number;
}

export interface SupportSocket {
  /** Starts connecting. Safe to call again after `stop` (the subscribers stay registered). */
  start: () => void;
  stop: () => void;
  /** Listens to a topic. It is (re)subscribed on every connection; the returned function stops listening. */
  subscribe: (destination: string, handler: (event: SupportEvent) => void) => () => void;
  getStatus: () => SocketStatus;
  onStatusChange: (listener: (status: SocketStatus) => void) => () => void;
  /** Runs every time a connection is PROVEN, the first one included: that is when to read again. */
  onConnected: (listener: () => void) => () => void;
}

type Handler = (event: SupportEvent) => void;

interface Attempt {
  id: number;
  client: StompClientLike | null;
  /** The server confirmed a subscription (a RECEIPT): the connection is real. */
  established: boolean;
  ended: boolean;
}

/**
 * The support chat's STOMP connection, free of React and of the STOMP library (both are injected).
 *
 * The server's CONNECT never refuses: with an expired token it answers CONNECTED anyway, and only
 * the SUBSCRIBE is refused (an ERROR frame, then it hangs up). So a connection is "established" ONLY
 * when the server confirms a subscription with a RECEIPT. Until then the status stays "connecting" and
 * nobody reads anything; an ERROR, a close, or a session that could not be renewed is a failed attempt
 * that GROWS the wait before the next one (about 4 s doubling up to 30 s). Only a RECEIPT resets it.
 */
export const createSupportSocket = ({ createClient, getConnectHeaders, random = Math.random }: SupportSocketDeps): SupportSocket => {
  const handlers = new Map<string, Set<Handler>>();
  const subscriptions = new Map<string, { unsubscribe: () => void }>();
  const statusListeners = new Set<(status: SocketStatus) => void>();
  const connectedListeners = new Set<() => void>();

  let running = false;
  // Each start gets a number: the callbacks of an attempt that was stopped must not touch the new one.
  let generation = 0;
  let attemptSeq = 0;
  let receiptSeq = 0;
  let current: Attempt | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  /** Attempts in a row without a RECEIPT. */
  let failures = 0;
  let status: SocketStatus = "disconnected";

  const setStatus = (next: SocketStatus) => {
    if (next === status) return;
    status = next;
    statusListeners.forEach((listener) => listener(next));
  };

  const establish = (attempt: Attempt) => {
    if (current !== attempt || attempt.ended || attempt.established) return;
    attempt.established = true;
    failures = 0;
    setStatus("connected");
    connectedListeners.forEach((listener) => listener());
  };

  const subscribeTopic = (destination: string) => {
    const attempt = current;
    const client = attempt?.client;
    if (!attempt || !client || attempt.ended || !client.connected || subscriptions.has(destination)) return;
    const receiptId = `support-${attempt.id}-${++receiptSeq}`;
    try {
      client.watchForReceipt(receiptId, () => establish(attempt));
      const subscription = client.subscribe(
        destination,
        (message) => {
          const event = parseSupportEvent(message.body);
          if (event) handlers.get(destination)?.forEach((handler) => handler(event));
        },
        { receipt: receiptId }
      );
      subscriptions.set(destination, subscription);
    } catch {
      // The connection dropped between the check and the call: the close ends the attempt.
    }
  };

  const scheduleRetry = () => {
    if (!running || retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (running) void attempt();
    }, reconnectDelayMs(failures, random));
  };

  /** The attempt is over: it counts as a failure unless the server had confirmed a subscription. */
  const endAttempt = (ended: Attempt) => {
    if (current !== ended || ended.ended) return;
    ended.ended = true;
    current = null;
    subscriptions.clear();
    if (!ended.established) failures += 1;
    setStatus("disconnected");
    void ended.client?.deactivate();
    scheduleRetry();
  };

  const attempt = async () => {
    const mine = generation;
    setStatus("connecting");

    let connectHeaders: Record<string, string>;
    try {
      connectHeaders = await getConnectHeaders();
    } catch {
      // The session could not be renewed: nothing to connect with. A failure, not an immediate retry.
      if (mine !== generation) return;
      failures += 1;
      setStatus("disconnected");
      scheduleRetry();
      return;
    }
    if (mine !== generation) return;

    const next: Attempt = { id: ++attemptSeq, client: null, established: false, ended: false };
    current = next;
    next.client = createClient({
      connectHeaders,
      onConnected: () => {
        if (current !== next || next.ended) return;
        // The subscriptions of the previous connection died with it.
        subscriptions.clear();
        // Nothing to subscribe to means nothing the server could refuse.
        if (handlers.size === 0) establish(next);
        else handlers.forEach((_, destination) => subscribeTopic(destination));
      },
      onClosed: () => endAttempt(next),
      onError: () => endAttempt(next),
    });
    next.client.activate();
  };

  const start = () => {
    if (running) return;
    running = true;
    generation += 1;
    failures = 0;
    void attempt();
  };

  const stop = () => {
    running = false;
    generation += 1;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    const stopped = current;
    current = null;
    subscriptions.clear();
    setStatus("disconnected");
    if (stopped) {
      stopped.ended = true;
      void stopped.client?.deactivate();
    }
  };

  const subscribe: SupportSocket["subscribe"] = (destination, handler) => {
    const set = handlers.get(destination) ?? new Set<Handler>();
    set.add(handler);
    handlers.set(destination, set);
    subscribeTopic(destination);

    return () => {
      set.delete(handler);
      if (set.size > 0) return;
      handlers.delete(destination);
      subscriptions.get(destination)?.unsubscribe();
      subscriptions.delete(destination);
    };
  };

  return {
    start,
    stop,
    subscribe,
    getStatus: () => status,
    onStatusChange: (listener) => {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    onConnected: (listener) => {
      connectedListeners.add(listener);
      return () => connectedListeners.delete(listener);
    },
  };
};
