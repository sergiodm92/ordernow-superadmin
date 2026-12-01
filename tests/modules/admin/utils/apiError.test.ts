import { describe, expect, it } from "vitest";
import { getApiErrorCode, getApiErrorContext } from "@/modules/admin/utils/apiError";
import { makeAxiosError, makeCodedAxiosError } from "../../../helpers/rbac";

describe("getApiErrorContext", () => {
  it("devuelve el objeto context que el backend suma a algunos errores con código", () => {
    const error = makeCodedAxiosError(409, "OWNER_HAS_SEVERAL_ESTABLISHMENTS", "This owner has 3 establishments", { ownedEstablishments: 3 });

    expect(getApiErrorContext(error)).toEqual({ ownedEstablishments: 3 });
    expect(getApiErrorCode(error)).toBe("OWNER_HAS_SEVERAL_ESTABLISHMENTS");
  });

  it("es undefined si el error no trae context, o no es un error de axios", () => {
    expect(getApiErrorContext(makeAxiosError(409, "Conflict"))).toBeUndefined();
    expect(getApiErrorContext(new Error("boom"))).toBeUndefined();
    expect(getApiErrorContext("boom")).toBeUndefined();
  });

  it("ignora un context que no es un objeto", () => {
    expect(getApiErrorContext(makeCodedAxiosError(409, "X", "m", [1, 2] as unknown as Record<string, unknown>))).toBeUndefined();
  });
});
