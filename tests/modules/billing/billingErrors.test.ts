import { describe, expect, it } from "vitest";
import { AxiosError } from "axios";
import {
  billingErrorMessage,
  isPaymentClaimClosedError,
  isWordedBillingError,
  isWordedPaymentClaimError,
  isWordedPlanAssignmentError,
  paymentClaimErrorMessage,
  planAssignmentErrorMessage,
  receiptDownloadErrorMessage,
} from "@/modules/billing/utils/billingErrors";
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

  it("a plan that is not active (the 400 'The plan LIGHT is inactive') is worded in Spanish with the plan name", () => {
    const error = makeAxiosError(400, "The plan LIGHT is inactive");

    expect(billingErrorMessage(error)).toBe(
      "El plan Light no está activo, así que no se puede usar. Actívalo en Planes (revisa antes sus límites y precios) o elige otro. No se guardó nada."
    );
    // So the interceptor does not toast the English text on top of it.
    expect(isWordedBillingError(error)).toBe(true);
  });

  it("only that exact 400 is worded: another 400, or the same text with another status, keeps the backend's own message", () => {
    expect(billingErrorMessage(makeAxiosError(400, "Plan not found"))).toBeUndefined();
    expect(billingErrorMessage(makeAxiosError(400, "The plan LIGHT is inactive, really"))).toBeUndefined();
    expect(billingErrorMessage(makeAxiosError(409, "The plan LIGHT is inactive"))).toBeUndefined();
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
    ["PLAN_ASSIGNMENT_IS_PER_RESTAURANT", /Un plan se da a un restaurante, no al dueño/],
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

describe("comprobantes: confirmar y rechazar", () => {
  it("PAYMENT_CLAIM_NOT_PENDING dice qué pasó según context.status, y que no se registró otro pago", () => {
    expect(billingErrorMessage(makeCodedAxiosError(409, "PAYMENT_CLAIM_NOT_PENDING", "x", { status: "CONFIRMED" }))).toBe(
      "Este comprobante ya estaba confirmado (quizás por otro administrador): su pago ya está registrado. No se registró otro."
    );
    expect(billingErrorMessage(makeCodedAxiosError(409, "PAYMENT_CLAIM_NOT_PENDING", "x", { status: "REJECTED" }))).toMatch(/ya estaba rechazado/);
    expect(billingErrorMessage(makeCodedAxiosError(409, "PAYMENT_CLAIM_NOT_PENDING", "x"))).toMatch(/ya no está pendiente/);
  });

  it("un 404 al confirmar o rechazar es un comprobante que el restaurante retiró", () => {
    expect(paymentClaimErrorMessage(makeAxiosError(404, "Payment claim not found"))).toMatch(/puede que el restaurante lo haya retirado/);
    expect(isWordedPaymentClaimError(makeAxiosError(404, "x"))).toBe(true);
    // Elsewhere a 404 keeps its own wording (the interceptor's).
    expect(billingErrorMessage(makeAxiosError(404, "x"))).toBeUndefined();
  });

  it("los rechazos del registro (proveedor, plan sin precio) se dicen igual que en «Registrar pago»", () => {
    expect(paymentClaimErrorMessage(makeCodedAxiosError(409, "PLAN_PRICE_NOT_CONFIGURED", "x"))).toMatch(/no tiene precio mensual/);
    expect(paymentClaimErrorMessage(makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "x"))).toMatch(/cobra con un proveedor/);
    expect(paymentClaimErrorMessage(makeAxiosError(400, "reason must be shorter"))).toBeUndefined();
  });

  it("solo «ya no está pendiente» y «ya no existe» cierran el comprobante: un 409 del registro deja corregir", () => {
    expect(isPaymentClaimClosedError(makeCodedAxiosError(409, "PAYMENT_CLAIM_NOT_PENDING", "x"))).toBe(true);
    expect(isPaymentClaimClosedError(makeAxiosError(404, "x"))).toBe(true);
    expect(isPaymentClaimClosedError(makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "x"))).toBe(false);
    expect(isPaymentClaimClosedError(makeCodedAxiosError(409, "PLAN_PRICE_NOT_CONFIGURED", "x"))).toBe(false);
  });

  it("el 404 al abrir el archivo de un comprobante habla del comprobante, no de un pago", () => {
    expect(receiptDownloadErrorMessage(makeAxiosError(404, "x"), "claim")).toBe("Este comprobante ya no existe: puede que el restaurante lo haya retirado.");
    expect(receiptDownloadErrorMessage(makeAxiosError(404, "x"))).toBe("Este pago no tiene comprobante, o ya no existe.");
  });
});

describe("planAssignmentErrorMessage: el PUT del plan del dueño", () => {
  const perRestaurant = makeCodedAxiosError(409, "PLAN_ASSIGNMENT_IS_PER_RESTAURANT", "A plan is given to one restaurant, not to its owner", { planType: "PRO" });

  it("un plan pago no se da al dueño: lo dice en español y manda a Bonificaciones o a registrar un pago", () => {
    const message = planAssignmentErrorMessage(perRestaurant);

    expect(message).toMatch(/Un plan se da a un restaurante, no al dueño/);
    expect(message).toMatch(/Bonificaciones/);
    expect(message).toMatch(/registra un pago/);
    expect(message).toMatch(/No se guardó nada/);
    expect(message).not.toMatch(/A plan is given/);
    // So the interceptor does not toast the English text on top of it.
    expect(isWordedPlanAssignmentError(perRestaurant)).toBe(true);
  });

  it("es el mismo texto que el de billingErrorMessage, para cualquier otra pantalla de cobros que lo reciba", () => {
    expect(billingErrorMessage(perRestaurant)).toBe(planAssignmentErrorMessage(perRestaurant));
  });

  it("el rechazo del proveedor no se redacta aquí: el backend lo dice en español para esta acción y el interceptor lo muestra", () => {
    const billed = makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "El usuario tiene una suscripción que cobra STRIPE", { paymentProvider: "STRIPE" });

    expect(planAssignmentErrorMessage(billed)).toBeUndefined();
    expect(isWordedPlanAssignmentError(billed)).toBe(false);
    expect(isWordedPlanAssignmentError(new Error("network"))).toBe(false);
  });
});
