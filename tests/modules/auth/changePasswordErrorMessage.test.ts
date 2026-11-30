import { describe, expect, it } from "vitest";
import { AxiosError } from "axios";

import { getChangePasswordErrorMessage } from "@/modules/auth/components/ChangePasswordWith2FAForm";

const FALLBACK = "No se pudo cambiar la contraseña. Intenta nuevamente.";

const answered = (status: number, message?: string) =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: {} as never,
    data: message === undefined ? {} : { message },
  });

describe("getChangePasswordErrorMessage: el mensaje en español de cada falla", () => {
  it("un error que no viene de axios usa el mensaje de respaldo", () => {
    expect(getChangePasswordErrorMessage(new Error("boom"), FALLBACK)).toBe(FALLBACK);
  });

  it("sin respuesta (sin red, timeout) habla de la conexión", () => {
    const message = getChangePasswordErrorMessage(new AxiosError("Network Error", "ERR_NETWORK"), FALLBACK);

    expect(message).toContain("No se pudo conectar con el servidor");
  });

  it("429: demasiados intentos", () => {
    expect(getChangePasswordErrorMessage(answered(429, "Too many requests"), FALLBACK)).toBe(
      "Demasiados intentos. Espera un tiempo antes de volver a intentarlo."
    );
  });

  it("401 por la contraseña actual: lo dice así, sin tocar la sesión", () => {
    expect(getChangePasswordErrorMessage(answered(401, "Current password is incorrect"), FALLBACK)).toBe(
      "La contraseña actual es incorrecta."
    );
  });

  it("401 por el código de verificación: inválido o vencido, y cómo seguir", () => {
    const message = getChangePasswordErrorMessage(answered(401, "Invalid verification code"), FALLBACK);

    expect(message).toContain("El código de verificación es inválido o venció");
    expect(message).toContain("solicita uno nuevo");
  });

  it("401 sin una causa reconocible: la sesión no es válida", () => {
    expect(getChangePasswordErrorMessage(answered(401), FALLBACK)).toBe(
      "Tu sesión no es válida. Cierra sesión e ingresa nuevamente."
    );
  });

  it("cualquier otro estado usa el mensaje de respaldo del paso (cada paso trae el suyo)", () => {
    expect(getChangePasswordErrorMessage(answered(400, "Passwords do not match"), FALLBACK)).toBe(FALLBACK);
    expect(getChangePasswordErrorMessage(answered(500), "No se pudo enviar el código de verificación. Intenta nuevamente.")).toBe(
      "No se pudo enviar el código de verificación. Intenta nuevamente."
    );
  });
});
