import { AxiosError } from "axios";
import { describe, expect, it } from "vitest";
import { getFieldError, supportChatErrorMessage } from "@/modules/support-chat/utils/errors";
import { makeAxiosError } from "../../helpers/rbac";

const withHeaders = (status: number, headers: Record<string, string>, message = "x") =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "Error",
    headers,
    config: {} as never,
    data: { message },
  });

describe("supportChatErrorMessage", () => {
  it("el rate limit usa el Retry-After del servidor", () => {
    expect(supportChatErrorMessage(withHeaders(429, { "retry-after": "17" }), "x")).toBe(
      "Estás enviando mensajes muy rápido. Esperá 17 segundos y probá de nuevo."
    );
  });

  it("también lee los encabezados del limitador del backend (el del cubo 'supportChat' y el X-Rate-Limit expuesto por CORS)", () => {
    expect(supportChatErrorMessage(withHeaders(429, { "retry-after-supportchat": "30" }), "x")).toContain("Esperá 30 segundos y");
    expect(supportChatErrorMessage(withHeaders(429, { "x-rate-limit-retry-after-seconds": "8" }), "x")).toContain("Esperá 8 segundos y");
  });

  it("singular con 1 segundo, y redondea hacia arriba", () => {
    expect(supportChatErrorMessage(withHeaders(429, { "retry-after": "1" }), "x")).toContain("Esperá 1 segundo y");
    expect(supportChatErrorMessage(withHeaders(429, { "retry-after": "2.2" }), "x")).toContain("Esperá 3 segundos y");
  });

  it("sin ningún encabezado legible (lo normal entre orígenes) dice 'un minuto': el cubo del chat es de 60 s", () => {
    expect(supportChatErrorMessage(withHeaders(429, {}), "x")).toBe("Estás enviando mensajes muy rápido. Esperá un minuto y probá de nuevo.");
    expect(supportChatErrorMessage(withHeaders(429, { "retry-after": "Wed, 21 Oct 2026 07:28:00 GMT" }), "x")).toContain("Esperá un minuto y");
  });

  it("los 4xx de dominio ya vienen en español: se muestran tal cual", () => {
    expect(supportChatErrorMessage(makeAxiosError(409, "Ya pasó el tiempo para editar este mensaje (15 minutos)."), "x")).toBe(
      "Ya pasó el tiempo para editar este mensaje (15 minutos)."
    );
    expect(supportChatErrorMessage(makeAxiosError(400, "El mensaje no puede quedar vacío. Para quitarlo, eliminalo."), "x")).toContain("eliminalo");
  });

  it("un 5xx usa el texto del panel, no el 'Internal server error' en inglés", () => {
    expect(supportChatErrorMessage(makeAxiosError(500, "Internal server error"), "x")).toBe(
      "Ocurrió un error en el servidor. Probá de nuevo en unos minutos."
    );
  });

  it("sin respuesta (sin red) dice que no hay conexión", () => {
    const offline = new AxiosError("Network Error", "ERR_NETWORK");
    expect(supportChatErrorMessage(offline, "x")).toBe("No se pudo conectar con el servidor. Revisá tu conexión y probá de nuevo.");
  });

  it("algo que no es de axios usa el texto de respaldo", () => {
    expect(supportChatErrorMessage(new Error("boom"), "No se pudo enviar el mensaje.")).toBe("No se pudo enviar el mensaje.");
  });
});

describe("getFieldError", () => {
  const withBody = (status: number, data: unknown) =>
    new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
      status,
      statusText: "Error",
      headers: {},
      config: {} as never,
      data,
    });

  it("lee el mensaje del campo en los details de un 400", () => {
    const error = withBody(400, { message: "x", details: [{ field: "enabled", message: "otro" }, { field: "text", message: "Escribí el texto del aviso." }] });
    expect(getFieldError(error, "text")).toBe("Escribí el texto del aviso.");
    expect(getFieldError(error, "enabled")).toBe("otro");
  });

  it("null si el 400 no nombra ese campo, no trae details o details no es una lista", () => {
    expect(getFieldError(withBody(400, { details: [{ field: "enabled", message: "x" }] }), "text")).toBeNull();
    expect(getFieldError(withBody(400, { message: "x", details: null }), "text")).toBeNull();
    expect(getFieldError(withBody(400, { details: "text" }), "text")).toBeNull();
    expect(getFieldError(withBody(400, { details: [null, 3, { field: "text" }] }), "text")).toBeNull();
  });

  it("solo un 400 cuenta: otro estado, un error sin respuesta o algo que no es de axios, no", () => {
    const body = { details: [{ field: "text", message: "x" }] };
    expect(getFieldError(withBody(500, body), "text")).toBeNull();
    expect(getFieldError(new AxiosError("Network Error"), "text")).toBeNull();
    expect(getFieldError(new Error("boom"), "text")).toBeNull();
  });
});
