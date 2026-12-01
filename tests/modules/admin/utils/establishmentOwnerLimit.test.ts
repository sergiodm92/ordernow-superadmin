import { describe, expect, it } from "vitest";
import {
  ESTABLISHMENT_LIMIT_CODE,
  establishmentLimitMessage,
  getEstablishmentLimitOwned,
  isEstablishmentLimitError,
  isLimitedToOneEstablishment,
} from "@/modules/admin/utils/establishmentOwnerLimit";
import { roleNamed } from "../../../helpers/auth";
import { makeAxiosError, makeCodedAxiosError } from "../../../helpers/rbac";

const limitError = (context?: Record<string, unknown>) =>
  makeCodedAxiosError(409, ESTABLISHMENT_LIMIT_CODE, "This owner already has 1 establishment", context);

describe("isEstablishmentLimitError", () => {
  it("reconoce el 409 con el código ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN", () => {
    expect(isEstablishmentLimitError(limitError({ ownedEstablishments: 1 }))).toBe(true);
    expect(isEstablishmentLimitError(limitError())).toBe(true);
  });

  it("no confunde otros 409 ni el mismo código con otro estado", () => {
    expect(isEstablishmentLimitError(makeCodedAxiosError(409, "ESTABLISHMENT_HAS_HISTORY", "has history"))).toBe(false);
    expect(isEstablishmentLimitError(makeCodedAxiosError(409, "OWNER_HAS_SEVERAL_ESTABLISHMENTS", "several"))).toBe(false);
    expect(isEstablishmentLimitError(makeCodedAxiosError(400, ESTABLISHMENT_LIMIT_CODE, "bad"))).toBe(false);
    expect(isEstablishmentLimitError(makeAxiosError(409, "Conflict"))).toBe(false);
  });

  it("un error que no es de axios (o sin respuesta) no lo es", () => {
    expect(isEstablishmentLimitError(new Error("boom"))).toBe(false);
    expect(isEstablishmentLimitError(undefined)).toBe(false);
  });
});

describe("getEstablishmentLimitOwned", () => {
  it("lee cuántos establecimientos tiene el dueño de context.ownedEstablishments", () => {
    expect(getEstablishmentLimitOwned(limitError({ ownedEstablishments: 1 }))).toBe(1);
    expect(getEstablishmentLimitOwned(limitError({ ownedEstablishments: 3 }))).toBe(3);
  });

  it.each([
    ["no hay context", undefined],
    ["falta la cantidad", {}],
    ["es cero", { ownedEstablishments: 0 }],
    ["es negativa", { ownedEstablishments: -1 }],
    ["no es entera", { ownedEstablishments: 1.5 }],
    ["viene como texto", { ownedEstablishments: "2" }],
  ])("devuelve undefined cuando %s", (_label, context) => {
    expect(getEstablishmentLimitOwned(limitError(context))).toBeUndefined();
  });
});

describe("isLimitedToOneEstablishment", () => {
  it("es verdadero solo con ROLE_ADMIN como único rol", () => {
    expect(isLimitedToOneEstablishment({ roles: [roleNamed("ROLE_ADMIN")] })).toBe(true);
  });

  it.each([
    ["ROLE_MULTI_ADMIN", [roleNamed("ROLE_MULTI_ADMIN")]],
    ["ROLE_SUPER_ADMIN", [roleNamed("ROLE_SUPER_ADMIN")]],
    ["ROLE_ADMIN con otro rol", [roleNamed("ROLE_ADMIN"), roleNamed("ROLE_HOST")]],
    ["sin roles", []],
  ])("es falso con %s", (_label, roles) => {
    expect(isLimitedToOneEstablishment({ roles })).toBe(false);
  });
});

describe("establishmentLimitMessage", () => {
  const way = "su rol es Administrador, que solo puede tener uno. Primero cámbialo a Multiadministrador desde Usuarios y vuelve a crear este.";

  it("con un establecimiento va en singular", () => {
    expect(establishmentLimitMessage(1)).toBe(`Este dueño ya tiene 1 establecimiento y ${way}`);
  });

  it("con varios va en plural", () => {
    expect(establishmentLimitMessage(2)).toBe(`Este dueño ya tiene 2 establecimientos y ${way}`);
  });

  it("sin la cantidad dice que tiene uno (el backend solo lo rechaza si ya tiene alguno)", () => {
    expect(establishmentLimitMessage()).toBe(`Este dueño ya tiene un establecimiento y ${way}`);
    expect(establishmentLimitMessage(0)).toBe(`Este dueño ya tiene un establecimiento y ${way}`);
  });
});
