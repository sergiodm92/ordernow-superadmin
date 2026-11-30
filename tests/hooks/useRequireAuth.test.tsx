import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import Cookies from "js-cookie";

vi.setConfig({ testTimeout: 30_000 });

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useAuthStore } from "@/modules/auth/store/auth";
import { clearSession } from "@/modules/auth/utils/session";
import { writeSessionCookie } from "@/modules/auth/utils/sessionCookie";
import { makeUser, roleNamed } from "../helpers/auth";

beforeEach(() => {
  vi.clearAllMocks();
  clearSession();
});

describe("useRequireAuth", () => {
  it("deja pasar a un SUPER_ADMIN con sesión", () => {
    useAuthStore.getState().login("access-1", "refresh-1", 3600, makeUser());

    const { result } = renderHook(() => useRequireAuth());

    expect(result.current.isAuthorized).toBe(true);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("sin sesión manda a /login", async () => {
    const { result } = renderHook(() => useRequireAuth());

    expect(result.current.isAuthorized).toBe(false);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  });

  it("con la cookie huérfana (localStorage vacío) la borra antes de ir a /login: si no, el middleware rebota a /dashboard y se arma un bucle", async () => {
    writeSessionCookie("stale-token", [roleNamed("ROLE_SUPER_ADMIN")]);
    expect(Cookies.get("auth-storage")).toBeDefined();

    renderHook(() => useRequireAuth());

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(Cookies.get("auth-storage")).toBeUndefined();
  });

  it("una sesión que no es de SUPER_ADMIN se borra, avisa y manda a /login", async () => {
    useAuthStore.getState().login("access-1", "refresh-1", 3600, makeUser({ roles: [roleNamed("ROLE_ADMIN")] }));

    const { result } = renderHook(() => useRequireAuth());

    expect(result.current.isAuthorized).toBe(false);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(toast.error).toHaveBeenCalledWith("Acceso denegado", expect.any(Object));
    expect(useAuthStore.getState().token).toBeNull();
    expect(Cookies.get("auth-storage")).toBeUndefined();
  });
});
