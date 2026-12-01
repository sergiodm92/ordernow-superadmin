import { describe, expect, it } from "vitest";
import {
  OWNER_ROLE_OPTIONS,
  countOwnedEstablishments,
  isOwnerOnly,
  isOwnerRole,
  ownerRoleLabel,
} from "@/modules/admin/utils/ownerRoles";
import { roleNamed } from "../../../helpers/auth";
import { makeOverview, makeOverviewOwner } from "../../../helpers/establishments";

const withRoles = (...names: string[]) => ({ roles: names.map(roleNamed) });

const establishmentOf = (id: number, ownerId: string | null) =>
  makeOverview({ id, name: `Local ${id}`, owner: ownerId ? makeOverviewOwner({ id: ownerId }) : null });

describe("ownerRoles", () => {
  it("ofrece exactamente los dos roles que acepta PUT /users/{id}/admin-role, con su nombre en español", () => {
    expect(OWNER_ROLE_OPTIONS.map(({ value, label, description }) => [value, label, description])).toEqual([
      ["ROLE_ADMIN", "Administrador", "Administra su restaurante."],
      ["ROLE_MULTI_ADMIN", "Multiadministrador", "Administra varios restaurantes y usa el panel multirestaurante."],
    ]);
  });

  it.each(["ROLE_SUPER_ADMIN", "ROLE_USER", "ROLE_WAITER", "ROLE_HOST"])("%s no es un rol de dueño", (name) => {
    expect(isOwnerRole(name)).toBe(false);
  });

  it("ownerRoleLabel traduce los de dueño y deja los demás como vienen", () => {
    expect(ownerRoleLabel("ROLE_MULTI_ADMIN")).toBe("Multiadministrador");
    expect(ownerRoleLabel("ROLE_HOST")).toBe("ROLE_HOST");
  });

  it("es dueño solo una cuenta cuyos roles son exactamente ROLE_ADMIN o exactamente ROLE_MULTI_ADMIN", () => {
    expect(isOwnerOnly(withRoles("ROLE_ADMIN"))).toBe(true);
    expect(isOwnerOnly(withRoles("ROLE_MULTI_ADMIN"))).toBe(true);
    expect(isOwnerOnly(withRoles("ROLE_ADMIN", "ROLE_MULTI_ADMIN"))).toBe(false);
    expect(isOwnerOnly(withRoles("ROLE_ADMIN", "ROLE_WAITER"))).toBe(false);
    expect(isOwnerOnly(withRoles("ROLE_ADMIN", "ROLE_SUPER_ADMIN"))).toBe(false);
    expect(isOwnerOnly(withRoles("ROLE_USER"))).toBe(false);
    expect(isOwnerOnly(withRoles("ROLE_SUPER_ADMIN"))).toBe(false);
    expect(isOwnerOnly(withRoles("ROLE_HOST"))).toBe(false);
    expect(isOwnerOnly(withRoles())).toBe(false);
  });

  describe("countOwnedEstablishments", () => {
    const overview = [establishmentOf(1, "ana"), establishmentOf(2, "beto"), establishmentOf(3, "beto"), establishmentOf(4, "beto"), establishmentOf(5, null)];

    it("cuenta los establecimientos del overview agrupados por owner.id", () => {
      expect(countOwnedEstablishments(overview, "ana")).toBe(1);
      expect(countOwnedEstablishments(overview, "beto")).toBe(3);
    });

    it("un dueño que no aparece en el overview tiene cero", () => {
      expect(countOwnedEstablishments(overview, "carla")).toBe(0);
      expect(countOwnedEstablishments([], "ana")).toBe(0);
    });

    it("sin overview (cargando o fallido) no sabe: undefined, para no bloquear nada con un número que no tiene", () => {
      expect(countOwnedEstablishments(undefined, "ana")).toBeUndefined();
    });
  });
});
