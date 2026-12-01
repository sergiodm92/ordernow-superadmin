/**
 * Origin of the STOMP/SockJS gateway. The socket is mounted at `/ws`, OUTSIDE the global `/api/v1`
 * prefix, so `${NEXT_PUBLIC_API_URL}/ws` is wrong. `NEXT_PUBLIC_WS_URL` (optional) overrides the
 * derivation. Next replaces `process.env.NEXT_PUBLIC_*` at build time: keep the exact names.
 */
export function getWsUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL?.trim();
  if (explicit) return explicit;

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
  return `${apiUrl.replace(/\/api\/v\d+$/, "")}/ws`;
}
