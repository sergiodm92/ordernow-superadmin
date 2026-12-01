import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import Cookies from "js-cookie";

// La primera carga del módulo (axios, sonner, js-cookie) puede tardar varios segundos en frío.
vi.setConfig({ testTimeout: 30_000 });

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// La redirección real (window.location.assign) no está implementada en jsdom.
const redirectToLogin = vi.hoisted(() => vi.fn());
vi.mock("@/modules/auth/utils/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/auth/utils/session")>()),
  redirectToLogin,
}));

import api from "@/config/api.axios";
import { useAuthStore } from "@/modules/auth/store/auth";
import { clearSession } from "@/modules/auth/utils/session";
import { makeUser } from "../helpers/auth";

const BASE_URL = "http://localhost:9091/api/v1";

const respond = (config: InternalAxiosRequestConfig, status: number, data: unknown) => {
  const response = { data, status, statusText: "", headers: {}, config };
  if (status >= 200 && status < 300) return Promise.resolve(response);
  return Promise.reject(
    new AxiosError(`Request failed with status code ${status}`, status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST", config, null, response)
  );
};

const bearer = (config: InternalAxiosRequestConfig) => String(config.headers.Authorization ?? "");

const refreshSpy = () => vi.spyOn(axios, "post");

/** What the backend (or the network) answers to the refresh call itself. */
const failure = (status: number | undefined, data: unknown = {}) =>
  status === undefined
    ? new AxiosError("Network Error", "ERR_NETWORK")
    : new AxiosError(`Request failed with status code ${status}`, status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST", undefined, undefined, {
        data,
        status,
        statusText: "",
        headers: {},
        config: {} as never,
      });

/** What another tab leaves in the shared localStorage when it logs in or refreshes (same key as the store). */
const writeFromAnotherTab = (tokens: { token: string; refreshToken: string }, { notify }: { notify: boolean }) => {
  const stored = JSON.parse(localStorage.getItem("auth-storage") ?? "null");
  stored.state = { ...stored.state, ...tokens };
  const newValue = JSON.stringify(stored);
  localStorage.setItem("auth-storage", newValue);
  // The browser fires `storage` in the OTHER tabs, never in the one that wrote.
  if (notify) window.dispatchEvent(new StorageEvent("storage", { key: "auth-storage", newValue, storageArea: localStorage }));
};

const cookieContent = () => JSON.parse(Cookies.get("auth-storage") ?? "null");

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  clearSession();
  useAuthStore.getState().login("access-1", "refresh-1", 3600, makeUser());
});

describe("interceptor: 401 en los endpoints donde no significa 'token vencido'", () => {
  it.each(["/auth/change-password", "/auth/logout", "/auth/admin/login"])(
    "no refresca ni cierra la sesión ante un 401 en %s",
    async (path) => {
      api.defaults.adapter = vi.fn(async (config) => respond(config, 401, { message: "Current password is incorrect" }));
      const refresh = refreshSpy();

      await expect(api.post(path, {})).rejects.toMatchObject({ response: { status: 401 } });

      expect(refresh).not.toHaveBeenCalled();
      expect(redirectToLogin).not.toHaveBeenCalled();
      expect(useAuthStore.getState().token).toBe("access-1");
      expect(cookieContent()?.token).toBe("access-1");
      expect(toast.error).not.toHaveBeenCalled();
    }
  );

  it("sí refresca ante un 401 en /auth/2fa/generate (ahí un 401 solo puede ser un token vencido)", async () => {
    api.defaults.adapter = vi.fn(async (config) =>
      bearer(config) === "Bearer access-1" ? respond(config, 401, {}) : respond(config, 200, { ok: true })
    );
    const refresh = refreshSpy().mockResolvedValue({ data: { data: { accessToken: "access-2", refreshToken: "refresh-2" } } });

    await api.post("/auth/2fa/generate", {});

    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("interceptor: refresh de token", () => {
  it("ante un 401 refresca UNA vez, reintenta con el token nuevo y deja el store, localStorage y la cookie al día", async () => {
    api.defaults.adapter = vi.fn(async (config) =>
      bearer(config) === "Bearer access-1" ? respond(config, 401, {}) : respond(config, 200, { ok: true })
    );
    const refresh = refreshSpy().mockResolvedValue({ data: { data: { accessToken: "access-2", refreshToken: "refresh-2" } } });

    const response = await api.get("/users/all");

    expect(response.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith(`${BASE_URL}/auth/refresh-token`, { refreshToken: "refresh-1" });

    // Una sola fuente de verdad: el store se actualiza, y de él salen localStorage y la cookie.
    expect(useAuthStore.getState().token).toBe("access-2");
    expect(useAuthStore.getState().refreshToken).toBe("refresh-2");
    expect(JSON.parse(localStorage.getItem("auth-storage") ?? "null").state).toMatchObject({
      token: "access-2",
      refreshToken: "refresh-2",
    });
    expect(cookieContent().token).toBe("access-2");
  });

  it("no escribe el refresh token en la cookie (solo lo que necesita el middleware)", async () => {
    api.defaults.adapter = vi.fn(async (config) =>
      bearer(config) === "Bearer access-1" ? respond(config, 401, {}) : respond(config, 200, {})
    );
    refreshSpy().mockResolvedValue({ data: { data: { accessToken: "access-2", refreshToken: "refresh-2" } } });

    await api.get("/users/all");

    expect(Object.keys(cookieContent()).sort()).toEqual(["token", "user"]);
    expect(Cookies.get("auth-storage")).not.toContain("refresh");
  });

  it("dos peticiones que fallan a la vez comparten un solo refresh", async () => {
    api.defaults.adapter = vi.fn(async (config) =>
      bearer(config) === "Bearer access-1" ? respond(config, 401, {}) : respond(config, 200, { ok: true })
    );
    const refresh = refreshSpy().mockResolvedValue({ data: { data: { accessToken: "access-2", refreshToken: "refresh-2" } } });

    const [a, b] = await Promise.all([api.get("/users/all"), api.get("/roles")]);

    expect(a.data).toEqual({ ok: true });
    expect(b.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403])(
    "si el backend rechaza el refresh con un %i, borra la sesión (store, cookie y datos persistidos) y manda a /login",
    async (status) => {
      api.defaults.adapter = vi.fn(async (config) => respond(config, 401, {}));
      refreshSpy().mockRejectedValue(failure(status, { message: "Invalid refresh token" }));

      await expect(api.get("/users/all")).rejects.toMatchObject({ response: { status } });

      expect(redirectToLogin).toHaveBeenCalledTimes(1);
      expect(useAuthStore.getState().token).toBeNull();
      expect(Cookies.get("auth-storage")).toBeUndefined();
    }
  );

  it.each([
    ["no hay red", undefined, undefined, "No se pudo conectar con el servidor"],
    ["el backend falla (500)", 500, { message: "Internal server error" }, "Ocurrió un error en el servidor"],
    ["el backend no responde (503)", 503, {}, "Ocurrió un error en el servidor"],
    ["el backend limita las llamadas (429)", 429, { message: "Demasiadas solicitudes" }, "Demasiadas solicitudes"],
  ])(
    "si el refresh falla porque %s, la sesión se conserva: solo falla esa petición y el aviso dice por qué",
    async (_case, status, data, toastText) => {
      api.defaults.adapter = vi.fn(async (config) => respond(config, 401, {}));
      const refresh = refreshSpy().mockRejectedValue(failure(status, data));

      await expect(api.get("/users/all")).rejects.toBeInstanceOf(AxiosError);

      expect(redirectToLogin).not.toHaveBeenCalled();
      expect(useAuthStore.getState().token).toBe("access-1");
      expect(useAuthStore.getState().refreshToken).toBe("refresh-1");
      expect(cookieContent()?.token).toBe("access-1");
      expect(JSON.parse(localStorage.getItem("auth-storage") ?? "null").state.refreshToken).toBe("refresh-1");
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining(toastText), expect.objectContaining({ id: expect.any(String) }));

      // Nothing was thrown away: the next 401 simply tries the refresh again.
      await expect(api.get("/roles")).rejects.toBeInstanceOf(AxiosError);
      expect(refresh).toHaveBeenCalledTimes(2);
    }
  );

  it("un refresh que falla por la red no avisa si quien llamó pidió skipErrorToast", async () => {
    api.defaults.adapter = vi.fn(async (config) => respond(config, 401, {}));
    refreshSpy().mockRejectedValue(failure(undefined));

    await expect(api.get("/users/all", { skipErrorToast: true })).rejects.toBeInstanceOf(AxiosError);

    expect(toast.error).not.toHaveBeenCalled();
    expect(useAuthStore.getState().token).toBe("access-1");
  });

  it("sin refresh token no intenta refrescar: borra la sesión y manda a /login", async () => {
    useAuthStore.setState({ refreshToken: null });
    api.defaults.adapter = vi.fn(async (config) => respond(config, 401, {}));
    const refresh = refreshSpy();

    await expect(api.get("/users/all")).rejects.toMatchObject({ response: { status: 401 } });

    expect(refresh).not.toHaveBeenCalled();
    expect(redirectToLogin).toHaveBeenCalledTimes(1);
  });
});

describe("interceptor: toasts de error", () => {
  it("un mismo error repetido usa el mismo id, así sonner muestra un solo toast", async () => {
    api.defaults.adapter = vi.fn(async (config) => respond(config, 400, { message: "Boom" }));

    await Promise.allSettled([api.get("/users/all"), api.get("/roles"), api.get("/plans")]);

    expect(toast.error).toHaveBeenCalledTimes(3);
    const ids = toast.error.mock.calls.map(([message, options]) => {
      expect(message).toBe("Boom");
      return options.id;
    });
    expect(new Set(ids).size).toBe(1);
  });

  it("mensajes distintos tienen ids distintos", async () => {
    api.defaults.adapter = vi.fn(async (config) =>
      respond(config, 400, { message: config.url === "/a" ? "Error A" : "Error B" })
    );

    await Promise.allSettled([api.get("/a"), api.get("/b")]);

    const ids = toast.error.mock.calls.map(([, options]) => options.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("un 5xx muestra un mensaje genérico en español, no el texto técnico (en inglés) del backend, y sigue deduplicado por id", async () => {
    api.defaults.adapter = vi.fn(async (config) => respond(config, 500, { message: "Internal server error" }));

    await Promise.allSettled([api.get("/users/all"), api.get("/roles")]);

    expect(toast.error).toHaveBeenCalledTimes(2);
    for (const [message, options] of toast.error.mock.calls) {
      expect(message).toBe("Ocurrió un error en el servidor. Inténtalo de nuevo en unos minutos.");
      expect(options.id).toBe("api-error:Ocurrió un error en el servidor. Inténtalo de nuevo en unos minutos.");
    }
  });

  it("los demás estados siguen mostrando el mensaje del backend", async () => {
    api.defaults.adapter = vi.fn(async (config) => respond(config, 409, { message: "Email already in use" }));

    await expect(api.post("/auth/register", {})).rejects.toBeDefined();

    expect(toast.error).toHaveBeenCalledWith("Email already in use", expect.anything());
  });

  it("un timeout al escribir no invita a repetir a ciegas (el backend puede haberlo aplicado); al leer sí", async () => {
    api.defaults.adapter = vi.fn(async (config) => {
      throw new AxiosError("timeout of 10000ms exceeded", "ECONNABORTED", config);
    });

    await expect(api.post("/plans", {})).rejects.toBeDefined();
    expect(toast.error).toHaveBeenLastCalledWith(expect.stringContaining("Revisa si el cambio se aplicó"), expect.anything());

    await expect(api.get("/plans")).rejects.toBeDefined();
    expect(toast.error).toHaveBeenLastCalledWith("El servidor tardó demasiado en responder. Intenta nuevamente.", expect.anything());
  });

  it("avisa cuando no hay respuesta (sin conexión)", async () => {
    api.defaults.adapter = vi.fn(async (config) => {
      throw new AxiosError("Network Error", "ERR_NETWORK", config);
    });

    await expect(api.get("/users/all")).rejects.toThrow("Network Error");

    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("No se pudo conectar"), expect.objectContaining({ id: expect.any(String) }));
  });

  it("respeta skipErrorToast: quien llama muestra su propio mensaje", async () => {
    api.defaults.adapter = vi.fn(async (config) => respond(config, 429, { message: "Too many requests" }));

    await expect(api.post("/auth/admin/login", {}, { skipErrorToast: true })).rejects.toMatchObject({ response: { status: 429 } });

    expect(toast.error).not.toHaveBeenCalled();
  });

  // The create-establishment call words only its own 409 inline: it passes a predicate instead of `true`.
  it("skipErrorToast como función calla solo los fallos para los que devuelve true y avisa de los demás", async () => {
    const onlyConflicts = (error: AxiosError) => error.response?.status === 409;
    api.defaults.adapter = vi.fn(async (config) => respond(config, 409, { message: "Conflict" }));
    await expect(api.post("/establishments", {}, { skipErrorToast: onlyConflicts })).rejects.toMatchObject({ response: { status: 409 } });
    expect(toast.error).not.toHaveBeenCalled();

    api.defaults.adapter = vi.fn(async (config) => respond(config, 400, { message: "Establishment with this name already exists" }));
    await expect(api.post("/establishments", {}, { skipErrorToast: onlyConflicts })).rejects.toMatchObject({ response: { status: 400 } });
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Establishment with this name already exists", expect.anything());
  });
});

describe("interceptor: varias pestañas comparten la sesión", () => {
  // El refresh token es de un solo uso: la pestaña que refresca lo rota, y otra que mande el viejo
  // recibe un 401 que, antes, cerraba la sesión de todas las pestañas.
  const adapterAcceptingOnly = (token: string) =>
    vi.fn(async (config: InternalAxiosRequestConfig) =>
      bearer(config) === `Bearer ${token}` ? respond(config, 200, { ok: true }) : respond(config, 401, {})
    );

  it("si otra pestaña refresca (cambia el localStorage y llega el evento storage), la siguiente petición usa el token nuevo", async () => {
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => respond(config, 200, {}));
    api.defaults.adapter = adapter;

    writeFromAnotherTab({ token: "access-2", refreshToken: "refresh-2" }, { notify: true });
    await api.get("/users/all");

    expect(useAuthStore.getState().token).toBe("access-2");
    expect(useAuthStore.getState().refreshToken).toBe("refresh-2");
    expect(bearer(adapter.mock.calls[0][0])).toBe("Bearer access-2");
  });

  it("ignora los eventos storage de otras claves", async () => {
    writeFromAnotherTab({ token: "access-2", refreshToken: "refresh-2" }, { notify: false });
    window.dispatchEvent(new StorageEvent("storage", { key: "roles-storage", storageArea: localStorage }));

    expect(useAuthStore.getState().token).toBe("access-1");
  });

  it("un 401 con el token viejo, cuando otra pestaña ya refrescó, reintenta con el token guardado y NO gasta otro refresh", async () => {
    api.defaults.adapter = adapterAcceptingOnly("access-2");
    const refresh = refreshSpy();

    // La otra pestaña guardó los tokens nuevos, pero esta todavía no se enteró (sin evento).
    writeFromAnotherTab({ token: "access-2", refreshToken: "refresh-2" }, { notify: false });
    const response = await api.get("/users/all");

    expect(response.data).toEqual({ ok: true });
    expect(refresh).not.toHaveBeenCalled();
    expect(redirectToLogin).not.toHaveBeenCalled();
    expect(useAuthStore.getState().token).toBe("access-2");
  });

  describe("con Web Locks (los refresh de las pestañas se hacen de a uno)", () => {
    const withLocks = (request: (name: string, callback: () => Promise<unknown>) => Promise<unknown>) => {
      const locks = { request: vi.fn(request) };
      Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
      return locks;
    };

    afterEach(() => {
      Reflect.deleteProperty(navigator, "locks");
    });

    it("el refresh corre dentro de un lock compartido", async () => {
      api.defaults.adapter = adapterAcceptingOnly("access-2");
      const locks = withLocks((_name, callback) => callback());
      refreshSpy().mockResolvedValue({ data: { data: { accessToken: "access-2", refreshToken: "refresh-2" } } });

      await api.get("/users/all");

      expect(locks.request).toHaveBeenCalledTimes(1);
      expect(locks.request.mock.calls[0][0]).toEqual(expect.any(String));
    });

    it("si mientras esperaba el lock otra pestaña refrescó, usa esos tokens y no manda el refresh token viejo", async () => {
      api.defaults.adapter = adapterAcceptingOnly("access-2");
      const refresh = refreshSpy();
      withLocks(async (_name, callback) => {
        writeFromAnotherTab({ token: "access-2", refreshToken: "refresh-2" }, { notify: false });
        return callback();
      });

      const response = await api.get("/users/all");

      expect(response.data).toEqual({ ok: true });
      expect(refresh).not.toHaveBeenCalled();
      expect(redirectToLogin).not.toHaveBeenCalled();
    });
  });
});
