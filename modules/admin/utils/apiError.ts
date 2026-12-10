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
 * The message the API gave for one field of a 400 (`details: [{ field, message }]`), or null when the
 * failure is not a 400 or does not name that field.
 *
 * The backend builds `details` for class-validator errors with `field` = the first word of the message,
 * so a custom message such as "Included modules must include ORDERS..." comes with `field: "Included"`,
 * not the property name. `messagePrefix` makes up for that: a detail whose message starts with it also
 * counts as this field's. A detail that names the field exactly always wins over a prefix match.
 */
export const getApiFieldError = (
  error: unknown,
  field: string,
  { messagePrefix }: { messagePrefix?: string } = {}
): string | null => {
  if (!isAxiosError(error) || error.response?.status !== 400) return null;
  const details: unknown = error.response.data?.details;
  if (!Array.isArray(details)) return null;
  let matchedByPrefix: string | null = null;
  for (const item of details) {
    if (!item || typeof item !== "object" || typeof item.message !== "string" || !item.message) continue;
    if (item.field === field) return item.message;
    if (matchedByPrefix === null && messagePrefix && item.message.startsWith(messagePrefix)) {
      matchedByPrefix = item.message;
    }
  }
  return matchedByPrefix;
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
