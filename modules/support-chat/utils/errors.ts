import { isAxiosError } from "axios";
import { getApiErrorMessage, getApiErrorStatus } from "@/modules/admin/utils/apiError";

const SERVER_ERROR = "Ocurrió un error en el servidor. Probá de nuevo en unos minutos.";
const OFFLINE = "No se pudo conectar con el servidor. Revisá tu conexión y probá de nuevo.";

/**
 * The headers a 429 may carry the wait in, in order of preference. The backend's per-user limiter names the
 * bucket (`Retry-After-supportChat`), which a browser on another origin cannot read: CORS only exposes the
 * `X-Rate-Limit-*` pair. When none is readable (the normal cross-origin case) the message says "un minuto":
 * the support chat bucket is 20 sends and edits per 60 s.
 */
const RETRY_AFTER_HEADERS = ["retry-after", "x-rate-limit-retry-after-seconds", "retry-after-supportchat"];

/** Seconds to wait, from the first readable header that holds a number (an HTTP date is not one), or null. */
const retryAfterSeconds = (error: unknown): number | null => {
  if (!isAxiosError(error)) return null;
  for (const name of RETRY_AFTER_HEADERS) {
    const raw: unknown = error.response?.headers?.[name];
    const seconds = Number(Array.isArray(raw) ? raw[0] : raw);
    if (raw !== undefined && raw !== null && raw !== "" && Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  }
  return null;
};

/**
 * The text of a failed send, edit, delete or read, in Spanish. The API's own messages for 4xx are already
 * Spanish and say what happened ("Ya pasó el tiempo para editar..."), so they are shown as they come;
 * the rate limit gets its wait, and a 5xx or a lost connection get the panel's wording.
 */
export const supportChatErrorMessage = (error: unknown, fallback: string): string => {
  const status = getApiErrorStatus(error);
  if (status === undefined) return isAxiosError(error) ? OFFLINE : fallback;
  if (status === 429) {
    const seconds = retryAfterSeconds(error);
    const wait = seconds === null ? "un minuto" : `${seconds} ${seconds === 1 ? "segundo" : "segundos"}`;
    return `Estás enviando mensajes muy rápido. Esperá ${wait} y probá de nuevo.`;
  }
  if (status >= 500) return SERVER_ERROR;
  return getApiErrorMessage(error, fallback);
};
