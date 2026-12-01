import { describe, expect, it, vi } from "vitest";
import {
  TOKEN_RENEW_MARGIN_S,
  buildStompHeaders,
  resolveStompHeaders,
  tokenNeedsRenewal,
} from "@/modules/support-chat/utils/stompHeaders";

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A JWT-shaped token that expires `inSeconds` after `nowMs` (the signature is never checked). */
const tokenExpiringIn = (inSeconds: number, nowMs: number) => `${b64({ alg: "HS256" })}.${b64({ exp: Math.floor(nowMs / 1000) + inSeconds })}.sig`;
const NOW = 1_800_000_000_000;

describe("tokenNeedsRenewal", () => {
  it("vencido o por vencer en menos de un minuto: hay que renovar", () => {
    expect(tokenNeedsRenewal(tokenExpiringIn(-10, NOW), NOW)).toBe(true);
    expect(tokenNeedsRenewal(tokenExpiringIn(TOKEN_RENEW_MARGIN_S - 1, NOW), NOW)).toBe(true);
  });

  it("con margen de sobra no se renueva", () => {
    expect(tokenNeedsRenewal(tokenExpiringIn(600, NOW), NOW)).toBe(false);
  });

  it("un token que no se puede leer no cuenta como vencido (el servidor decide)", () => {
    expect(tokenNeedsRenewal("no-es-un-jwt", NOW)).toBe(false);
  });
});

describe("buildStompHeaders", () => {
  it("lleva el Bearer; sin token conecta anónimo", () => {
    expect(buildStompHeaders("abc")).toEqual({ Authorization: "Bearer abc" });
    expect(buildStompHeaders(null)).toEqual({});
  });
});

describe("resolveStompHeaders", () => {
  it("con un token vigente lo usa sin renovar", async () => {
    const renewSession = vi.fn();
    const token = tokenExpiringIn(600, NOW);
    const headers = await resolveStompHeaders({ getToken: () => token, renewSession, now: () => NOW });
    expect(headers).toEqual({ Authorization: `Bearer ${token}` });
    expect(renewSession).not.toHaveBeenCalled();
  });

  it("con un token por vencer renueva la sesión y conecta con el token NUEVO (el del momento, no uno capturado antes)", async () => {
    const stale = tokenExpiringIn(5, NOW);
    const fresh = tokenExpiringIn(3600, NOW);
    let current = stale;
    const renewSession = vi.fn(async () => {
      current = fresh;
    });
    const headers = await resolveStompHeaders({ getToken: () => current, renewSession, now: () => NOW });
    expect(renewSession).toHaveBeenCalledTimes(1);
    expect(headers).toEqual({ Authorization: `Bearer ${fresh}` });
  });

  it("si la renovación FALLA rechaza: conectar igual sería anónimo y el servidor rechazaría la suscripción (el que llama cuenta un fallo y espera)", async () => {
    const stale = tokenExpiringIn(-1, NOW);
    await expect(
      resolveStompHeaders({
        getToken: () => stale,
        renewSession: () => Promise.reject(new Error("offline")),
        now: () => NOW,
      })
    ).rejects.toThrow("offline");
  });

  it("sin sesión: conexión anónima", async () => {
    expect(await resolveStompHeaders({ getToken: () => null, renewSession: vi.fn() })).toEqual({});
  });
});
