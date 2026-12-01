import { describe, expect, it } from "vitest";
import {
  STAFF_ROLE_OPTIONS,
  isStaffOnly,
  isStaffRole,
  roleChangeBlockedReason,
  staffRoleLabel,
} from "@/modules/admin/utils/staffRoles";
import { roleNamed } from "../../../helpers/auth";

const withRoles = (...names: string[]) => ({ id: "u1", roles: names.map(roleNamed) });

describe("staffRoles", () => {
  it("ofrece exactamente los cuatro roles que acepta PUT /users/{id}/staff, con su nombre en español", () => {
    expect(STAFF_ROLE_OPTIONS.map(({ value, label }) => [value, label])).toEqual([
      ["ROLE_WAITER", "Mozo"],
      ["ROLE_CASHIER", "Cajero"],
      ["ROLE_TICKET_HANDLER", "Cocina"],
      ["ROLE_DELIVERY", "Repartidor"],
    ]);
  });

  it.each(["ROLE_ADMIN", "ROLE_MULTI_ADMIN", "ROLE_USER", "ROLE_SUPER_ADMIN", "ROLE_HOST"])("%s no es un rol del personal", (name) => {
    expect(isStaffRole(name)).toBe(false);
  });

  it("staffRoleLabel traduce los del personal y deja los demás como vienen", () => {
    expect(staffRoleLabel("ROLE_TICKET_HANDLER")).toBe("Cocina");
    expect(staffRoleLabel("ROLE_HOST")).toBe("ROLE_HOST");
  });

  it("solo es del personal una cuenta con roles y todos del personal", () => {
    expect(isStaffOnly(withRoles("ROLE_WAITER"))).toBe(true);
    expect(isStaffOnly(withRoles("ROLE_WAITER", "ROLE_CASHIER"))).toBe(true);
    expect(isStaffOnly(withRoles("ROLE_WAITER", "ROLE_ADMIN"))).toBe(false);
    expect(isStaffOnly(withRoles("ROLE_HOST"))).toBe(false);
    expect(isStaffOnly(withRoles())).toBe(false);
  });

  describe("roleChangeBlockedReason", () => {
    it("null para una cuenta del personal que no es la propia", () => {
      expect(roleChangeBlockedReason(withRoles("ROLE_DELIVERY"), "someone-else")).toBeNull();
      expect(roleChangeBlockedReason(withRoles("ROLE_DELIVERY"), undefined)).toBeNull();
    });

    it("la cuenta propia va primero: nadie cambia su propio rol", () => {
      expect(roleChangeBlockedReason(withRoles("ROLE_WAITER"), "u1")).toBe("No puedes cambiar tu propio rol");
      expect(roleChangeBlockedReason(withRoles("ROLE_SUPER_ADMIN"), "u1")).toBe("No puedes cambiar tu propio rol");
      expect(roleChangeBlockedReason(withRoles("ROLE_MULTI_ADMIN"), "u1")).toBe("No puedes cambiar tu propio rol");
    });

    it("null para un dueño (ROLE_ADMIN o ROLE_MULTI_ADMIN solo) que no es la cuenta propia", () => {
      expect(roleChangeBlockedReason(withRoles("ROLE_ADMIN"), "other")).toBeNull();
      expect(roleChangeBlockedReason(withRoles("ROLE_MULTI_ADMIN"), "other")).toBeNull();
      expect(roleChangeBlockedReason(withRoles("ROLE_MULTI_ADMIN"), undefined)).toBeNull();
    });

    it("clientes, roles propios y roles mezclados: el mismo motivo, sin hablar de dueños", () => {
      const why = "El rol de esta cuenta no se puede cambiar desde el panel";
      for (const roles of [["ROLE_USER"], ["ROLE_HOST"], ["ROLE_ADMIN", "ROLE_MULTI_ADMIN"], ["ROLE_ADMIN", "ROLE_WAITER"], []]) {
        expect(roleChangeBlockedReason(withRoles(...roles), "other")).toBe(why);
      }
    });

    it("otro superadministrador tiene su propio motivo", () => {
      expect(roleChangeBlockedReason(withRoles("ROLE_SUPER_ADMIN"), "other")).toBe(
        "El rol de un superadministrador no se puede cambiar desde el panel"
      );
    });
  });
});
