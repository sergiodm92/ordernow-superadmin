import { isAxiosError } from "axios";

/** The backend's `code` of an error response (e.g. `ESTABLISHMENT_HAS_HISTORY`), when it sent one. */
export const getApiErrorCode = (error: unknown): string | undefined => {
  if (!isAxiosError(error)) return undefined;
  const code = error.response?.data?.code;
  return typeof code === "string" && code ? code : undefined;
};

/** The backend's `message` of an error response, or `fallback` when there is none. */
export const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (!isAxiosError(error)) return fallback;
  const message = error.response?.data?.message;
  return typeof message === "string" && message ? message : fallback;
};

/** The HTTP status of an error response, or undefined when the request got no response (network, timeout). */
export const getApiErrorStatus = (error: unknown): number | undefined => {
  if (!isAxiosError(error)) return undefined;
  return error.response?.status;
};

/** The `context` object the backend adds to some coded errors (e.g. `{ ownedEstablishments: 3 }`), when it sent one. */
export const getApiErrorContext = (error: unknown): Record<string, unknown> | undefined => {
  if (!isAxiosError(error)) return undefined;
  const context = error.response?.data?.context;
  return context && typeof context === "object" && !Array.isArray(context) ? (context as Record<string, unknown>) : undefined;
};
