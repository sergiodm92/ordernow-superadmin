import { beforeEach, describe, expect, it, vi } from "vitest";
import Cookies from "js-cookie";

vi.setConfig({ testTimeout: 30_000 });

import { useAuthStore } from "@/modules/auth/store/auth";
import { clearSession } from "@/modules/auth/utils/session";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import { useRolesStore } from "@/modules/admin/store/roles";
import type { IEstablishment } from "@/modules/admin/types/establishment";
import { makeUser, roleNamed } from "../../helpers/auth";

beforeEach(() => {
  clearSession();
});

describe("clearSession", () => {
  it("vacía también el store de establecimientos (en memoria): sobrevive a una navegación del cliente y no debe llegar a la próxima persona que inicie sesión", () => {
    useAuthStore.getState().login("access-1", "refresh-1", 3600, makeUser());
    useEstablishmentsStore.getState().setEstablishments([{ id: 12, name: "La Parrilla", userOwnerId: "u1" } as IEstablishment]);

    clearSession();

    expect(useEstablishmentsStore.getState().establishments).toEqual([]);
    expect(useAuthStore.getState().token).toBeNull();
    expect(Cookies.get("auth-storage")).toBeUndefined();
    expect(localStorage.getItem("auth-storage")).toBeNull();
  });

  it("borra los roles persistidos junto con su clave", () => {
    useRolesStore.getState().setRoles([roleNamed("ROLE_WAITER")]);
    expect(localStorage.getItem("roles-storage")).not.toBeNull();

    clearSession();

    expect(useRolesStore.getState().roles).toEqual([]);
    expect(localStorage.getItem("roles-storage")).toBeNull();
  });
});

describe("store de roles: persistencia", () => {
  it("sigue guardando en localStorage bajo la misma clave y con la misma forma", () => {
    useRolesStore.getState().setRoles([roleNamed("ROLE_ADMIN")]);

    const stored = JSON.parse(localStorage.getItem("roles-storage") ?? "null");
    expect(stored.state.roles).toEqual([expect.objectContaining({ name: "ROLE_ADMIN" })]);
  });

  it("no usa la opción `getStorage` (deprecada: zustand avisa en la consola del navegador en cada página)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.resetModules();

    await import("@/modules/admin/store/roles");

    expect(warn.mock.calls.flat().join(" ")).not.toMatch(/getStorage|DEPRECATED/);
    warn.mockRestore();
  });
});
