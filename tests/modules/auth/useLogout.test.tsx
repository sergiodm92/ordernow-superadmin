import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import Cookies from "js-cookie";

vi.setConfig({ testTimeout: 30_000 });

const service = vi.hoisted(() => ({ logoutService: vi.fn() }));
vi.mock("@auth/services/authService", () => service);

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { useLogout } from "@/modules/auth/hooks/useLogout";
import { useAuthStore } from "@/modules/auth/store/auth";
import { clearSession } from "@/modules/auth/utils/session";
import { useRolesStore } from "@/modules/admin/store/roles";
import { makeUser, roleNamed } from "../../helpers/auth";

const PERSISTED_KEYS = ["auth-storage", "users-storage", "employees-storage", "roles-storage"];

/**
 * A logged-in superadmin with what the panel leaves in localStorage (personal data). The users and
 * employees keys belong to stores that were removed: an older version of the panel may have left them.
 */
const seedSession = () => {
  useAuthStore.getState().login("access-1", "refresh-1", 3600, makeUser());
  localStorage.setItem("users-storage", JSON.stringify({ state: { users: [{ id: "u2", email: "ana@example.com" }] } }));
  localStorage.setItem("employees-storage", JSON.stringify({ state: { employees: [] } }));
  useRolesStore.getState().setRoles([roleNamed("ROLE_WAITER")]);
};

beforeEach(() => {
  vi.clearAllMocks();
  clearSession();
  service.logoutService.mockResolvedValue({});
  seedSession();
});

describe("useLogout", () => {
  it("el escenario de partida guarda datos personales en localStorage", () => {
    PERSISTED_KEYS.forEach((key) => expect(localStorage.getItem(key), key).not.toBeNull());
  });

  it("revoca la sesión en el backend con el refresh token", async () => {
    const { result } = renderHook(() => useLogout());

    await act(() => result.current.logout());

    expect(service.logoutService).toHaveBeenCalledTimes(1);
    expect(service.logoutService).toHaveBeenCalledWith({ refreshToken: "refresh-1" });
  });

  it("borra el store de auth, la cookie y lo persistido (roles y las copias viejas de usuarios y empleados)", async () => {
    const { result } = renderHook(() => useLogout());

    await act(() => result.current.logout());

    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(Cookies.get("auth-storage")).toBeUndefined();
    PERSISTED_KEYS.forEach((key) => expect(localStorage.getItem(key), key).toBeNull());

    // Y también la copia en memoria: el siguiente login en esta pestaña no ve datos del anterior.
    expect(useRolesStore.getState().roles).toEqual([]);
  });

  it("redirige a /login y avisa", async () => {
    const { result } = renderHook(() => useLogout());

    await act(() => result.current.logout());

    expect(router.replace).toHaveBeenCalledWith("/login");
    expect(toast.success).toHaveBeenCalledWith("Sesión cerrada");
  });

  it("si el backend falla (token vencido, sin red, 429) igual cierra la sesión local", async () => {
    service.logoutService.mockRejectedValue(new Error("Network Error"));
    const { result } = renderHook(() => useLogout());

    await act(() => result.current.logout());

    expect(useAuthStore.getState().token).toBeNull();
    PERSISTED_KEYS.forEach((key) => expect(localStorage.getItem(key), key).toBeNull());
    expect(router.replace).toHaveBeenCalledWith("/login");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("un doble clic no dispara dos cierres de sesión", async () => {
    let finish: () => void = () => undefined;
    service.logoutService.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useLogout());

    let first!: Promise<void>;
    await act(async () => {
      first = result.current.logout();
      void result.current.logout();
    });
    expect(result.current.isLoggingOut).toBe(true);

    await act(async () => {
      finish();
      await first;
    });

    expect(service.logoutService).toHaveBeenCalledTimes(1);
    expect(result.current.isLoggingOut).toBe(false);
  });
});
