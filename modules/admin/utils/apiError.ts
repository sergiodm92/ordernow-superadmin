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

/**
 * The message the API gave for one field of a 400 (`details: [{ field, constraint, message }]`), or null
 * when the failure is not a 400 or does not name that field.
 */
export const getApiFieldError = (error: unknown, field: string): string | null => {
  if (!isAxiosError(error) || error.response?.status !== 400) return null;
  const details: unknown = error.response.data?.details;
  if (!Array.isArray(details)) return null;
  for (const item of details) {
    if (item && typeof item === "object" && item.field === field && typeof item.message === "string" && item.message) {
      return item.message;
    }
  }
  return null;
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
