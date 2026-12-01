import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { getWsUrl } from "@/lib/wsUrl";
import type { StompClientFactory } from "./supportSocket";

/**
 * The real STOMP-over-SockJS client, one per connection attempt. The library's own reconnection is OFF
 * (`reconnectDelay: 0`): it resets its backoff every time the server answers CONNECTED, and this server
 * answers CONNECTED even to a token it will refuse a moment later, which would turn a bad token into a
 * reconnect loop. The controller in `supportSocket.ts` owns the retries (its own backoff, reset only by a RECEIPT).
 *
 * Heart-beats are off too: the server advertises `heart-beat:0,0`, so asking for 10 s would negotiate to
 * nothing. A half-open socket is caught by the 60 s safety poll of every query, not by the socket.
 */
export const createStompClient: StompClientFactory = (hooks) =>
  new Client({
    webSocketFactory: () => new SockJS(getWsUrl()),
    connectHeaders: hooks.connectHeaders,
    reconnectDelay: 0,
    heartbeatIncoming: 0,
    heartbeatOutgoing: 0,
    onConnect: hooks.onConnected,
    onWebSocketClose: hooks.onClosed,
    onStompError: (frame) => hooks.onError(frame.headers["message"] ?? ""),
  });
