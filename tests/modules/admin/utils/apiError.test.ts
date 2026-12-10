import { describe, expect, it } from "vitest";
import { AxiosError } from "axios";
import { getApiErrorCode, getApiErrorContext, getApiFieldError } from "@/modules/admin/utils/apiError";
import { makeAxiosError, makeCodedAxiosError } from "../../../helpers/rbac";

/** A failed response with whatever body the test needs (the helpers above always send `{ code, message }`). */
const makeResponseError = (status: number, data: unknown): AxiosError =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "Error",
    headers: {},
    config: {} as never,
    data,
  });

describe("getApiFieldError", () => {
  const detail = {
    field: "includedModules",
    constraint: "ordersRequiredForModules",
    message: "Included modules must include ORDERS when they include KITCHEN, SALON or TABLES",
  };

  it("devuelve el mensaje que la API dio para ese campo de un 400", () => {
    const error = makeResponseError(400, { message: "Validation failed", details: [{ field: "maxTables", message: "x" }, detail] });

    expect(getApiFieldError(error, "includedModules")).toBe(detail.message);
  });

  it("es null si el 400 no nombra ese campo", () => {
    expect(getApiFieldError(makeResponseError(400, { details: [detail] }), "maxMenus")).toBeNull();
  });

  it("es null si no es un 400, si no trae details o si el detalle no tiene mensaje", () => {
    expect(getApiFieldError(makeResponseError(409, { details: [detail] }), "includedModules")).toBeNull();
    expect(getApiFieldError(makeResponseError(400, { message: "Bad request" }), "includedModules")).toBeNull();
    expect(getApiFieldError(makeResponseError(400, { details: "nope" }), "includedModules")).toBeNull();
    expect(getApiFieldError(makeResponseError(400, { details: [{ field: "includedModules" }, null, 3] }), "includedModules")).toBeNull();
  });

  it("es null si el error no es de axios", () => {
    expect(getApiFieldError(new Error("boom"), "includedModules")).toBeNull();
    expect(getApiFieldError("boom", "includedModules")).toBeNull();
  });
});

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
