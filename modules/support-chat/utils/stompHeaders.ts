import { jwtDecode } from "jwt-decode";

/** When the access token has less than this left at connect time, the session is renewed first. */
export const TOKEN_RENEW_MARGIN_S = 60;

/** The `exp` of a JWT in seconds, or 0 when it cannot be read. Only used to time a renewal, never to authorize. */
const tokenExpiry = (token: string): number => {
  try {
    return jwtDecode<{ exp?: number }>(token).exp ?? 0;
  } catch {
    return 0;
  }
};

/** True when the token is expired or about to be; one that cannot be read is not counted as expired. */
export const tokenNeedsRenewal = (token: string, nowMs: number): boolean => {
  const exp = tokenExpiry(token);
  return exp > 0 && exp * 1000 - nowMs < TOKEN_RENEW_MARGIN_S * 1000;
};

/** STOMP CONNECT headers. Without a token it connects anonymously and the server refuses the subscription. */
export const buildStompHeaders = (token: string | null): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

interface StompHeaderDeps {
  getToken: () => string | null;
  /** A cheap authenticated read: the axios interceptor renews the token when the server refuses it as expired. */
  renewSession: () => Promise<unknown>;
  now?: () => number;
}

/**
 * The CONNECT headers with the CURRENT token. Called before every connection attempt, so each reconnection
 * reads the token of that moment (a client that captured it once reconnects with an expired one after the
 * first hour). When the token is about to expire and the session CANNOT be renewed this rejects: connecting
 * anyway would be anonymous, the server would refuse the subscription, and the retry would be immediate.
 * The caller counts it as a failed attempt and backs off.
 */
export const resolveStompHeaders = async ({ getToken, renewSession, now = Date.now }: StompHeaderDeps): Promise<Record<string, string>> => {
  let token = getToken();
  if (token && tokenNeedsRenewal(token, now())) {
    await renewSession();
    token = getToken();
  }
  return buildStompHeaders(token);
};
