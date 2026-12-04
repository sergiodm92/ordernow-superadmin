import { describe, expect, it } from "vitest";
import { AxiosError } from "axios";
import { billingErrorMessage, isWordedBillingError, receiptDownloadErrorMessage } from "@/modules/billing/utils/billingErrors";
import { makeAxiosError, makeCodedAxiosError } from "../../helpers/rbac";

describe("billingErrorMessage: los 409 del backend, en español", () => {
  it("un proveedor cobra al dueño: nombra el local y el proveedor del contexto", () => {
    const error = makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "The restaurant is billed by STRIPE", {
      establishmentId: 12,
      establishmentName: "La Parrilla",
      paymentProvider: "STRIPE",
    });

    const message = billingErrorMessage(error);

    expect(message).toContain("«La Parrilla»");
    expect(message).toContain("Stripe");
    expect(message).toContain("cancelarla");
    expect(message).not.toMatch(/The restaurant/);
  });

  it("sin contexto igual explica el rechazo, sin inventar un proveedor", () => {
    expect(billingErrorMessage(makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "billed"))).toMatch(/Stripe o Mercado Pago/);
  });

  it("superposición de bonificaciones: nombra el local cuando se lo conoce", () => {
    const error = makeCodedAxiosError(409, "SUBSCRIPTION_GRANT_OVERLAP", "overlaps", { establishmentId: 15, conflictingGrantId: "g1" });

    expect(billingErrorMessage(error, { establishmentNames: new Map([[15, "La Pizzería"]]) })).toContain("«La Pizzería»");
    expect(billingErrorMessage(error)).toMatch(/Uno de los restaurantes/);
    expect(billingErrorMessage(error)).toMatch(/No se creó ninguna/);
  });

  it.each([
    ["SUBSCRIPTION_GRANT_ALREADY_REVOKED", /ya estaba revocada/],
    ["SUBSCRIPTION_GRANT_ENDED", /ya terminó/],
    ["SUBSCRIPTION_PAYMENT_NOT_MANUAL", /Stripe o Mercado Pago/],
    ["SUBSCRIPTION_PAYMENT_ALREADY_VOIDED", /ya estaba anulado/],
    ["SUBSCRIPTION_PAYMENT_VOIDED", /no admite un comprobante/],
    ["PLAN_PRICE_NOT_CONFIGURED", /no tiene precio mensual/],
    ["INVALID_FILE", /PDF, JPEG, PNG o WebP/],
    ["FILE_TOO_LARGE", /10 MB/],
    ["PRIVATE_STORAGE_NOT_CONFIGURED", /almacenamiento de comprobantes/],
    ["PRIVATE_STORAGE_UNAVAILABLE", /no responde/],
  ])("%s", (code, expected) => {
    expect(billingErrorMessage(makeCodedAxiosError(409, code, "english text for developers"))).toMatch(expected);
  });

  it("FILE_UPLOAD_ERROR no tiene redacción: las rutas de comprobantes no lo devuelven (devuelven PRIVATE_STORAGE_*)", () => {
    expect(billingErrorMessage(makeCodedAxiosError(500, "FILE_UPLOAD_ERROR", "x"))).toBeUndefined();
  });

  it("un 413 sin código también es 'demasiado pesado'", () => {
    expect(billingErrorMessage(makeAxiosError(413, "Payload too large"))).toMatch(/10 MB/);
  });

  it("un rechazo sin redacción propia devuelve undefined: queda el aviso del interceptor", () => {
    expect(billingErrorMessage(makeAxiosError(400, "amount must not be less than 0.01"))).toBeUndefined();
    expect(billingErrorMessage(makeAxiosError(404, "Establishments not found: 3"))).toBeUndefined();
    expect(billingErrorMessage(makeCodedAxiosError(409, "SOMETHING_ELSE", "x"))).toBeUndefined();
    expect(billingErrorMessage(new Error("boom"))).toBeUndefined();
    expect(billingErrorMessage(new AxiosError("Network Error", "ERR_NETWORK"))).toBeUndefined();
  });
});

describe("isWordedBillingError", () => {
  it("es true solo cuando hay redacción propia: así el interceptor no avisa dos veces", () => {
    expect(isWordedBillingError(makeCodedAxiosError(409, "SUBSCRIPTION_GRANT_OVERLAP", "x"))).toBe(true);
    expect(isWordedBillingError(makeAxiosError(500, "boom"))).toBe(false);
  });
});

describe("receiptDownloadErrorMessage", () => {
  it("lee el estado, porque la descarga responde un Blob y no hay código", () => {
    expect(receiptDownloadErrorMessage(makeAxiosError(404, "x"))).toMatch(/no tiene comprobante/);
    expect(receiptDownloadErrorMessage(makeAxiosError(503, "x"))).toMatch(/almacenamiento/);
    expect(receiptDownloadErrorMessage(makeAxiosError(500, "x"))).toMatch(/No se pudo abrir/);
    expect(receiptDownloadErrorMessage(new AxiosError("Network Error", "ERR_NETWORK"))).toMatch(/conectar/);
  });
});
