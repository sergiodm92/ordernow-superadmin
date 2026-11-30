import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";
import Cookies from "js-cookie";
import type { ReactNode } from "react";

vi.setConfig({ testTimeout: 30_000 });

const service = vi.hoisted(() => ({ loginAdminService: vi.fn(), logoutService: vi.fn() }));
vi.mock("@auth/services/authService", () => service);

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { NOT_SUPER_ADMIN_MESSAGE, useLogin } from "@/modules/auth/hooks/useLogin";
import { useAuthStore } from "@/modules/auth/store/auth";
import { clearSession } from "@/modules/auth/utils/session";
import { roleNamed } from "../../helpers/auth";

const loginResponse = (roleName: string) => ({
  token: "access-1",
  refreshToken: "refresh-1",
  tokenExpiresIn: 3600,
  user: { id: "u1", email: "root@ordernow.com", firstName: "Root", lastName: "Admin" },
  roles: [roleNamed(roleName)],
  establishments: [],
});

const renderLogin = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useLogin(), { wrapper });
};

const submit = async (hook: ReturnType<typeof renderLogin>) => {
  act(() => hook.result.current.handleLogin("root@ordernow.com", "x"));
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
};

const httpError = (status: number, data: object = {}) =>
  new AxiosError("fail", "ERR_BAD_REQUEST", undefined, null, {
    status,
    data,
    statusText: "",
    headers: {},
    config: {} as never,
  });

beforeEach(() => {
  vi.clearAllMocks();
  clearSession();
  service.logoutService.mockResolvedValue({});
});

describe("useLogin: acceso solo para SUPER_ADMIN", () => {
  it("un SUPER_ADMIN guarda la sesión y entra al dashboard", async () => {
    service.loginAdminService.mockResolvedValue(loginResponse("ROLE_SUPER_ADMIN"));

    await submit(renderLogin());

    expect(useAuthStore.getState().token).toBe("access-1");
    expect(useAuthStore.getState().isSuperAdmin()).toBe(true);
    expect(router.push).toHaveBeenCalledWith("/dashboard");
    expect(JSON.parse(Cookies.get("auth-storage") ?? "null")).toEqual({
      token: "access-1",
      user: { roles: [{ name: "ROLE_SUPER_ADMIN" }] },
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each(["ROLE_ADMIN", "ROLE_MULTI_ADMIN"])(
    "con %s (que el backend también admite) NO guarda la sesión y avisa que no tiene acceso",
    async (roleName) => {
      service.loginAdminService.mockResolvedValue(loginResponse(roleName));

      await submit(renderLogin());

      expect(toast.error).toHaveBeenCalledWith("Esta cuenta no tiene acceso al panel de superadministración");
      expect(NOT_SUPER_ADMIN_MESSAGE).toBe("Esta cuenta no tiene acceso al panel de superadministración");
      expect(router.push).not.toHaveBeenCalled();

      // Ni token en memoria, ni en localStorage, ni cookie.
      expect(useAuthStore.getState().token).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
      expect(localStorage.getItem("auth-storage")).toBeNull();
      expect(Cookies.get("auth-storage")).toBeUndefined();
    }
  );

  it("revoca en el backend los tokens que acaba de emitir para esa cuenta sin acceso", async () => {
    service.loginAdminService.mockResolvedValue(loginResponse("ROLE_ADMIN"));

    await submit(renderLogin());

    expect(service.logoutService).toHaveBeenCalledWith({ accessToken: "access-1", refreshToken: "refresh-1" });
  });

  it("si la revocación falla, igual avisa y no deja la sesión", async () => {
    service.loginAdminService.mockResolvedValue(loginResponse("ROLE_ADMIN"));
    service.logoutService.mockRejectedValue(new Error("network"));

    await submit(renderLogin());

    expect(toast.error).toHaveBeenCalledWith(NOT_SUPER_ADMIN_MESSAGE);
    expect(useAuthStore.getState().token).toBeNull();
  });
});

describe("useLogin: errores del backend", () => {
  it("401: credenciales incorrectas", async () => {
    service.loginAdminService.mockRejectedValue(httpError(401));
    await submit(renderLogin());
    expect(toast.error).toHaveBeenCalledWith("Credenciales incorrectas", expect.any(Object));
  });

  it("403: acceso denegado", async () => {
    service.loginAdminService.mockRejectedValue(httpError(403));
    await submit(renderLogin());
    expect(toast.error).toHaveBeenCalledWith("Acceso denegado", expect.any(Object));
  });

  it("429: demasiados intentos", async () => {
    service.loginAdminService.mockRejectedValue(httpError(429));
    await submit(renderLogin());
    expect(toast.error).toHaveBeenCalledWith("Demasiados intentos", expect.any(Object));
  });

  it("EMAIL_NOT_VERIFIED: pide verificar el email (no es un error de credenciales)", async () => {
    service.loginAdminService.mockRejectedValue(httpError(401, { code: "EMAIL_NOT_VERIFIED" }));
    await submit(renderLogin());
    expect(toast.info).toHaveBeenCalledWith("Verificación de email requerida", expect.any(Object));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("muestra UN solo toast por fallo", async () => {
    service.loginAdminService.mockRejectedValue(httpError(429));
    await submit(renderLogin());
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});
