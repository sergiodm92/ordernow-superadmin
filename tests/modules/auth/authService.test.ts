import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  changePasswordService,
  loginAdminService,
  logoutService,
  requestPasswordChangeCodeService,
} from "@/modules/auth/services/authService";

beforeEach(() => {
  vi.clearAllMocks();
  api.post.mockResolvedValue({ data: { ok: true } });
});

describe("logoutService: POST /auth/logout", () => {
  it("manda el refresh token como query param (para que el backend lo invalide junto con el access token)", async () => {
    await logoutService({ refreshToken: "refresh-1" });

    expect(api.post).toHaveBeenCalledTimes(1);
    const [url, body, config] = api.post.mock.calls[0];
    expect(url).toBe("/auth/logout");
    expect(body).toBeNull();
    expect(config.params).toEqual({ refreshToken: "refresh-1" });
  });

  it("sin refresh token no manda params", async () => {
    await logoutService();

    expect(api.post.mock.calls[0][2].params).toBeUndefined();
  });

  it("con un access token explícito (sesión que no está en el store) lo manda como Bearer", async () => {
    await logoutService({ accessToken: "access-9", refreshToken: "refresh-9" });

    expect(api.post.mock.calls[0][2].headers).toEqual({ Authorization: "Bearer access-9" });
  });

  it("sin access token explícito no pisa el header: lo pone el interceptor con el del store", async () => {
    await logoutService({ refreshToken: "refresh-1" });

    expect(api.post.mock.calls[0][2].headers).toBeUndefined();
  });

  it("es de mejor esfuerzo: plazo corto y sin toast del interceptor (cerrar sesión localmente nunca espera esto)", async () => {
    await logoutService({ refreshToken: "refresh-1" });

    const config = api.post.mock.calls[0][2];
    expect(config.timeout).toBe(5000);
    expect(config.skipErrorToast).toBe(true);
  });

  it("devuelve el cuerpo de la respuesta", async () => {
    api.post.mockResolvedValue({ data: { success: true } });

    await expect(logoutService()).resolves.toEqual({ success: true });
  });
});

describe("las llamadas que explican su propio error piden skipErrorToast (si no, el usuario vería dos avisos)", () => {
  it("login", async () => {
    const jwt = `x.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 }))}.y`;
    api.post.mockResolvedValue({
      data: {
        data: {
          accessToken: jwt,
          refreshToken: "refresh-1",
          user: { id: "u1", email: "root@ordernow.com", firstName: "Sergio", lastName: "Root", roles: [] },
          establishments: [{ id: "5", name: "La Parrilla" }],
        },
      },
    });

    const session = await loginAdminService({ email: "root@ordernow.com", password: "Password1!" });

    expect(api.post).toHaveBeenCalledWith(
      "/auth/admin/login",
      { email: "root@ordernow.com", password: "Password1!" },
      { skipErrorToast: true }
    );
    // bigint ids viajan como string
    expect(session.establishments[0].id).toBe(5);
    expect(session.tokenExpiresIn).toBeGreaterThan(0);
  });

  it("cambio de contraseña", async () => {
    const body = { currentPassword: "a", newPassword: "b", confirmPassword: "b", twoFactorCode: "123456" };

    await changePasswordService(body as never);

    expect(api.post).toHaveBeenCalledWith("/auth/change-password", body, { skipErrorToast: true });
  });

  it("pedir el código de verificación del cambio de contraseña", async () => {
    await requestPasswordChangeCodeService();

    expect(api.post).toHaveBeenCalledWith(
      "/auth/2fa/generate",
      { verificationType: "PASSWORD_CHANGE" },
      { skipErrorToast: true }
    );
  });
});
