import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';
import { useAuthStore } from '@/modules/auth/store/auth';
import { clearSession, redirectToLogin } from '@/modules/auth/utils/session';

declare module 'axios' {
  interface AxiosRequestConfig {
    /**
     * The caller shows its own error message: the interceptor must not toast this request's failures.
     * A function skips the toast only for the failures it returns true for (the caller words those and
     * the interceptor still words the rest).
     */
    skipErrorToast?: boolean | ((error: AxiosError) => boolean);
  }
}

// Endpoints whose 401 does NOT mean "the access token expired", so it must not trigger a refresh:
// - login / refresh: there is no session yet (or it is the refresh itself).
// - logout: best-effort revocation; refreshing just to log out makes no sense.
// - change-password: the backend answers 401 for a wrong CURRENT PASSWORD or a wrong 2FA code
//   (each wrong code burns one of 3 attempts). Refreshing and retrying would burn another attempt
//   and, when it fails again, log the admin out. The /auth/2fa/* endpoints are not listed: their 401
//   only ever means a bad Bearer token (see docs/openapi.json), which a refresh does fix.
const NO_REFRESH_ENDPOINTS = [
  '/auth/login',
  '/auth/admin/login',
  '/auth/refresh-token',
  '/auth/logout',
  '/auth/change-password',
];

// La URL de la API es obligatoria y no tiene valor por defecto: un fallback fijo (antes, una IP de
// la LAN del backend Spring viejo) hace que el panel hable con una API equivocada sin avisar.
// Next reemplaza `process.env.NEXT_PUBLIC_API_URL` al compilar, por eso se lee con ese nombre exacto.
const API_URL = process.env.NEXT_PUBLIC_API_URL?.trim();

if (!API_URL) {
  throw new Error(
    'Falta la variable de entorno NEXT_PUBLIC_API_URL (URL base de la API, con el prefijo /api/v1, ' +
      'por ejemplo http://localhost:9091/api/v1). Definirla en .env.local (ver .env.example) y reiniciar.'
  );
}

const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
});

// Request interceptor - Agrega el token a las peticiones.
// The auth store is the single source of the tokens (it is hydrated synchronously from localStorage
// and re-hydrated when another tab writes the shared key, see the `storage` listener in the store).
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = useAuthStore.getState().token;

    // An explicit Authorization header wins (logout of a session that is not in the store yet).
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// --- Refresh token logic ---
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((promise) => {
    if (error) {
      promise.reject(error);
    } else {
      promise.resolve(token!);
    }
  });
  failedQueue = [];
};

// Extrae el mensaje de error real del backend
const getBackendErrorMessage = (error: AxiosError): string | null => {
  const data = error.response?.data as any;
  if (!data) return null;
  return data.message || data.error || data.data?.message || null;
};

// The toast id is derived from the message: the same failure repeated (a retried query, several
// panels failing at once) updates ONE toast instead of stacking one per request.
const showErrorToast = (message: string) => {
  toast.error(message, { id: `api-error:${message}` });
};

const SERVER_ERROR_MESSAGE = 'Ocurrió un error en el servidor. Inténtalo de nuevo en unos minutos.';

// A timeout on a write is ambiguous: the backend may still have applied it, so the toast must not
// push the admin to repeat it blindly. (A plain connection failure never reached the backend.)
const getNetworkErrorMessage = (error: AxiosError): string => {
  const timedOut = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
  if (!timedOut) return 'No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.';
  const isWrite = (error.config?.method ?? 'get').toLowerCase() !== 'get';
  return isWrite
    ? 'El servidor tardó demasiado en responder. Revisa si el cambio se aplicó antes de intentarlo de nuevo.'
    : 'El servidor tardó demasiado en responder. Intenta nuevamente.';
};

// Backend 5xx messages are English and technical ("Internal server error"): the panel shows its own.
const getResponseErrorMessage = (error: AxiosError): string =>
  (error.response?.status ?? 0) >= 500
    ? SERVER_ERROR_MESSAGE
    : (getBackendErrorMessage(error) ?? 'Ocurrió un error inesperado. Intenta nuevamente.');

const toastFailure = (error: AxiosError, skipErrorToast?: boolean | ((error: AxiosError) => boolean)) => {
  if (axios.isCancel(error)) return;
  if (typeof skipErrorToast === 'function' ? skipErrorToast(error) : skipErrorToast) return;
  showErrorToast(error.response ? getResponseErrorMessage(error) : getNetworkErrorMessage(error));
};

// The session is over for good: wipe it (tokens, cookie, persisted personal data) and go to /login.
const endSession = () => {
  clearSession();
  redirectToLogin();
};

// --- Refresh across tabs ---
// The refresh token is single use: whoever refreshes first rotates it, and a second tab that sends
// the old one is refused. So tabs must (1) see each other's tokens (the auth store listens to the
// `storage` event) and (2) refresh one at a time, re-reading the shared storage inside the lock to
// find out whether another tab already did the job.
const REFRESH_LOCK = 'ordernow-superadmin-refresh';

const withRefreshLock = <T>(task: () => Promise<T>): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request(REFRESH_LOCK, task)
    : task();

/** The refresh cannot even be attempted: there is no refresh token left. Same outcome as a 401 from it. */
class SessionExpiredError extends Error {}

/** True only when the backend itself says the session is over (a network blip or a 429 is not that). */
const isSessionRejection = (error: unknown): boolean =>
  error instanceof SessionExpiredError ||
  (axios.isAxiosError(error) && (error.response?.status === 401 || error.response?.status === 403));

/**
 * Returns an access token that is newer than `staleToken`: the one another tab already stored, or a
 * fresh one from the backend. Throws when the refresh fails.
 */
const obtainFreshToken = (staleToken: string): Promise<string> =>
  withRefreshLock(async () => {
    await useAuthStore.persist.rehydrate();
    const { token: storedToken, refreshToken } = useAuthStore.getState();

    if (storedToken && storedToken !== staleToken) return storedToken;
    if (!refreshToken) throw new SessionExpiredError('No refresh token');

    const response = await axios.post(`${api.defaults.baseURL}/auth/refresh-token`, { refreshToken });

    const raw = response.data.data;
    const token: string = raw.accessToken ?? raw.token;
    const newRefreshToken: string = raw.refreshToken;
    const expiresIn: number = raw.expiresIn ?? raw.tokenExpiresIn ?? 3600;

    // The store keeps memory, localStorage and the middleware cookie in sync (the refresh
    // token is single use: the new one must replace the old one everywhere at once).
    useAuthStore.getState().updateTokens(token, newRefreshToken, expiresIn);
    return token;
  });

const bearerToken = (request: InternalAxiosRequestConfig): string =>
  String(request.headers?.Authorization ?? '').replace(/^Bearer /, '');

// Response interceptor - Maneja errores del backend y 401 con refresh automático
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;
    const status = error.response?.status;

    // No response at all (offline, DNS, CORS, timeout): there is no status to branch on.
    if (!error.response) {
      if (originalRequest) toastFailure(error, originalRequest.skipErrorToast);
      return Promise.reject(error);
    }

    // Manejar errores del backend (excepto 401 que tiene lógica de refresh)
    if (status && status !== 401 && originalRequest) {
      toastFailure(error, originalRequest.skipErrorToast);
      return Promise.reject(error);
    }

    // No interceptar si no es 401 o si no hay config
    if (!originalRequest || status !== 401) {
      return Promise.reject(error);
    }

    // No interceptar endpoints de auth que no deben hacer refresh
    const url = originalRequest.url || '';
    if (NO_REFRESH_ENDPOINTS.some((ep) => url.includes(ep))) {
      return Promise.reject(error);
    }

    // No reintentar si ya se intentó
    if (originalRequest._retry) {
      endSession();
      return Promise.reject(error);
    }

    if (!useAuthStore.getState().refreshToken) {
      endSession();
      return Promise.reject(error);
    }

    // Si ya hay un refresh en curso, encolar esta petición
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({
          resolve: (token: string) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            originalRequest._retry = true;
            resolve(api(originalRequest));
          },
          reject: (err: any) => {
            reject(err);
          },
        });
      });
    }

    // Marcar como refresh en progreso
    isRefreshing = true;
    originalRequest._retry = true;

    try {
      const token = await obtainFreshToken(bearerToken(originalRequest));

      // Reintentar petición original con el nuevo token
      originalRequest.headers.Authorization = `Bearer ${token}`;

      // Procesar cola de peticiones que estaban esperando
      processQueue(null, token);

      return api(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);

      if (isSessionRejection(refreshError)) {
        // The backend refused the refresh token: the session is over for good.
        endSession();
      } else if (axios.isAxiosError(refreshError)) {
        // A network blip, a 5xx or a 429 says nothing about the session: keep it, fail only this
        // request and tell the admin why. The next request will try the refresh again.
        toastFailure(refreshError, originalRequest.skipErrorToast);
      }

      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export default api;
