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
  const MESSAGE = "Included modules must include ORDERS when they include KITCHEN, SALON or TABLES";
  const detail = { field: "includedModules", message: MESSAGE };
  // The backend's real shape for a class-validator error: `field` is the first word of the message.
  const realDetail = { field: "Included", message: MESSAGE };

  it("devuelve el mensaje que la API dio para ese campo de un 400", () => {
    const error = makeResponseError(400, { message: "Validation failed", details: [{ field: "maxTables", message: "x" }, detail] });

    expect(getApiFieldError(error, "includedModules")).toBe(MESSAGE);
  });

  it("es null si el 400 no nombra ese campo", () => {
    expect(getApiFieldError(makeResponseError(400, { details: [detail] }), "maxMenus")).toBeNull();
  });

  describe("con messagePrefix", () => {
    const options = { messagePrefix: "Included modules" };

    it("toma el detalle cuyo mensaje empieza con el prefijo, aunque su field sea la primera palabra del mensaje", () => {
      const error = makeResponseError(400, { message: "Validation failed", details: [{ field: "maxTables", message: "x" }, realDetail] });

      expect(getApiFieldError(error, "includedModules", options)).toBe(MESSAGE);
    });

    it("sin el prefijo, la forma real del backend no coincide con el campo", () => {
      expect(getApiFieldError(makeResponseError(400, { details: [realDetail] }), "includedModules")).toBeNull();
    });

    it("sigue tomando el detalle que nombra el campo exacto", () => {
      expect(getApiFieldError(makeResponseError(400, { details: [detail] }), "includedModules", options)).toBe(MESSAGE);
    });

    it("el campo exacto gana al prefijo, esté donde esté en la lista", () => {
      const prefixed = { field: "Included", message: "Included modules: from the prefix" };
      const exact = { field: "includedModules", message: "from the exact field" };

      expect(getApiFieldError(makeResponseError(400, { details: [prefixed, exact] }), "includedModules", options)).toBe("from the exact field");
      expect(getApiFieldError(makeResponseError(400, { details: [exact, prefixed] }), "includedModules", options)).toBe("from the exact field");
    });

    it("es null si ningún mensaje empieza con el prefijo ni nombra el campo", () => {
      const error = makeResponseError(400, { details: [{ field: "maxTables", message: "maxTables must not be less than -1" }] });

      expect(getApiFieldError(error, "includedModules", options)).toBeNull();
    });

    it("no toma un mensaje que solo contiene el prefijo en el medio, ni uno vacío, ni lo que no es un 400", () => {
      expect(getApiFieldError(makeResponseError(400, { details: [{ field: "x", message: "The Included modules are wrong" }] }), "includedModules", options)).toBeNull();
      expect(getApiFieldError(makeResponseError(400, { details: [{ field: "Included", message: "" }] }), "includedModules", options)).toBeNull();
      expect(getApiFieldError(makeResponseError(409, { details: [realDetail] }), "includedModules", options)).toBeNull();
    });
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
