import { describe, expect, it } from "vitest";
import {
  getPermissionDeleteErrorMessage,
  getPlanDeleteErrorMessage,
  getRoleDeleteErrorMessage,
} from "@/modules/admin/utils/deleteErrors";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { makeAxiosError } from "../../../helpers/rbac";

describe("getApiErrorStatus", () => {
  it("devuelve el status HTTP de la respuesta", () => {
    expect(getApiErrorStatus(makeAxiosError(409, "Data integrity violation"))).toBe(409);
  });

  it("es undefined si no hubo respuesta o no es un error de axios", () => {
    expect(getApiErrorStatus(new Error("boom"))).toBeUndefined();
    expect(getApiErrorStatus("boom")).toBeUndefined();
  });
});

describe("getRoleDeleteErrorMessage", () => {
  it("409 (el rol todavía otorga permisos) explica que hay que quitárselos primero", () => {
    const message = getRoleDeleteErrorMessage(makeAxiosError(409, "Data integrity violation"));

    expect(message).toMatch(/todavía otorga permisos/);
    expect(message).toMatch(/desmarca todos los permisos/);
    expect(message).not.toMatch(/Data integrity violation/);
  });

  it("400 por usuarios asignados lo dice en español", () => {
    const message = getRoleDeleteErrorMessage(
      makeAxiosError(400, "Cannot delete the role because it is assigned to users")
    );

    expect(message).toBe("No se puede eliminar el rol: hay usuarios que lo tienen asignado.");
  });

  it("cualquier otro error del backend conserva su mensaje", () => {
    expect(getRoleDeleteErrorMessage(makeAxiosError(404, "Role not found"))).toBe("Role not found");
  });

  it("sin respuesta del backend usa un mensaje genérico en español", () => {
    expect(getRoleDeleteErrorMessage(new Error("Network Error"))).toBe(
      "No se pudo eliminar el rol. Intenta nuevamente."
    );
  });
});

describe("getPermissionDeleteErrorMessage", () => {
  it("409 (algún rol lo otorga) manda a quitarlo desde Roles", () => {
    const message = getPermissionDeleteErrorMessage(makeAxiosError(409, "Data integrity violation"));

    expect(message).toMatch(/algún rol todavía lo otorga/);
    expect(message).toMatch(/desde Roles/);
  });

  it("otro error conserva el mensaje del backend", () => {
    expect(getPermissionDeleteErrorMessage(makeAxiosError(404, "Permission not found"))).toBe("Permission not found");
  });
});

describe("getPlanDeleteErrorMessage", () => {
  it("409 (una suscripción usa el plan) sugiere desactivarlo con el interruptor Activo", () => {
    const message = getPlanDeleteErrorMessage(makeAxiosError(409, "Data integrity violation"));

    expect(message).toMatch(/suscripciones o intentos de pago/);
    expect(message).toMatch(/«Activo»/);
  });

  it("otro error conserva el mensaje del backend", () => {
    expect(getPlanDeleteErrorMessage(makeAxiosError(404, "Plan not found with id: 9"))).toBe(
      "Plan not found with id: 9"
    );
  });
});
