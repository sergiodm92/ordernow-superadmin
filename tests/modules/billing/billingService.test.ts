import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  BILLING_PAGE_SIZE,
  RECEIPT_UPLOAD_TIMEOUT_MS,
  confirmPaymentClaimService,
  createGrantsService,
  getEstablishmentBillingService,
  getGrantsPageService,
  getPaymentClaimReceiptService,
  getPaymentClaimsPageService,
  getPaymentsPageService,
  getPendingPaymentClaimsCountService,
  getReceiptService,
  registerPaymentService,
  rejectPaymentClaimService,
  revokeGrantService,
  uploadReceiptService,
  voidPaymentService,
} from "@/modules/billing/services/billingService";
import { makeAxiosError, makeCodedAxiosError } from "../../helpers/rbac";
import { makeBilling, makeGrant, makePage, makePayment, makePaymentClaim } from "../../helpers/billing";

const envelope = (data: unknown) => ({ data: { success: true, message: "ok", data } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getPaymentsPageService", () => {
  it("pide la página 0-based con los filtros tal cual, a /subscriptions/admin/payments", async () => {
    api.get.mockResolvedValue(envelope(makePage([makePayment()])));
    const query = { page: 2, size: BILLING_PAGE_SIZE, establishmentId: 12, status: "VOIDED" as const, from: "2026-12-01T03:00:00.000Z" };

    await getPaymentsPageService(query);

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/payments", { params: query });
  });

  it("devuelve la página con el id del restaurante y los montos como número (bigint y numeric pueden llegar como texto)", async () => {
    const raw = makePayment({ establishmentId: "12" as unknown as number, amount: "126000.50" as unknown as number, listAmount: "135000" as unknown as number });
    api.get.mockResolvedValue(envelope(makePage([raw], { totalElements: 41, totalPages: 3 })));

    const page = await getPaymentsPageService({ page: 0, size: 20 });

    expect(page.content[0]).toMatchObject({ establishmentId: 12, amount: 126000.5, listAmount: 135000 });
    expect(page).toMatchObject({ totalElements: 41, totalPages: 3 });
  });

  it("un pago de Stripe o Mercado Pago (sin restaurante ni precio de lista) conserva los null: no los vuelve 0", async () => {
    const provider = makePayment({ establishmentId: null, establishmentName: null, listAmount: null, source: "STRIPE", method: null });
    api.get.mockResolvedValue(envelope(makePage([provider])));

    const page = await getPaymentsPageService({ page: 0, size: 20 });

    expect(page.content[0].establishmentId).toBeNull();
    expect(page.content[0].listAmount).toBeNull();
  });

  it("si el contenido no es una lista, devuelve una vacía en vez de romper", async () => {
    api.get.mockResolvedValue(envelope({ content: null, totalElements: 0, totalPages: 0, size: 20, number: 0 }));

    await expect(getPaymentsPageService({ page: 0, size: 20 })).resolves.toMatchObject({ content: [] });
  });
});

describe("registerPaymentService", () => {
  const body = {
    establishmentId: 12,
    planType: "PRO" as const,
    months: 3,
    amount: 150000,
    currency: "ARS" as const,
    method: "BANK_TRANSFER" as const,
    paidAt: "2026-12-04T15:00:00.000Z",
  };

  it("hace POST con el cuerpo sin agregarle campos (el backend rechaza los que no declara) y devuelve el pago", async () => {
    api.post.mockResolvedValue(envelope(makePayment()));

    const payment = await registerPaymentService(body);

    expect(api.post).toHaveBeenCalledWith("/subscriptions/admin/payments", body, { skipErrorToast: expect.any(Function) });
    expect(payment.id).toBe(makePayment().id);
  });

  it("el aviso del interceptor se omite solo para los rechazos que el panel redacta en español", async () => {
    api.post.mockResolvedValue(envelope(makePayment()));
    await registerPaymentService(body);
    const skip = api.post.mock.calls[0][2].skipErrorToast as (error: unknown) => boolean;

    expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "…", { paymentProvider: "STRIPE" }))).toBe(true);
    expect(skip(makeCodedAxiosError(409, "PLAN_PRICE_NOT_CONFIGURED", "…"))).toBe(true);
    // A 400 that names a field and a network failure keep the interceptor's own toast.
    expect(skip(makeAxiosError(400, "amount must not be less than 0.01"))).toBe(false);
    expect(skip(new Error("Network Error"))).toBe(false);
  });

  it("deja pasar el error para que el diálogo conserve lo que se escribió", async () => {
    const failure = makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "billed");
    api.post.mockRejectedValue(failure);

    await expect(registerPaymentService(body)).rejects.toBe(failure);
  });
});

describe("uploadReceiptService", () => {
  it("hace PUT multipart con UN archivo en el campo `receipt` y nada más, con un tiempo de espera largo", async () => {
    api.put.mockResolvedValue(envelope(makePayment()));
    const file = new File(["%PDF-1.4"], "transferencia.pdf", { type: "application/pdf" });

    await uploadReceiptService("pay-1", file);

    const [url, form, config] = api.put.mock.calls[0];
    expect(url).toBe("/subscriptions/admin/payments/pay-1/receipt");
    expect(form).toBeInstanceOf(FormData);
    expect(Array.from((form as FormData).keys())).toEqual(["receipt"]);
    expect((form as FormData).get("receipt")).toBe(file);
    expect(config.timeout).toBe(RECEIPT_UPLOAD_TIMEOUT_MS);
    expect(RECEIPT_UPLOAD_TIMEOUT_MS).toBeGreaterThan(10_000);
    // The JSON content type of the client must not be forced: the browser has to write the multipart boundary.
    expect(config.headers).toBeUndefined();
  });

  it("palabrea el archivo inválido, el demasiado grande y el almacenamiento caído; no el resto", async () => {
    api.put.mockResolvedValue(envelope(makePayment()));
    await uploadReceiptService("pay-1", new File(["x"], "a.pdf"));
    const skip = api.put.mock.calls[0][2].skipErrorToast as (error: unknown) => boolean;

    expect(skip(makeCodedAxiosError(400, "INVALID_FILE", "…"))).toBe(true);
    expect(skip(makeCodedAxiosError(413, "FILE_TOO_LARGE", "…"))).toBe(true);
    expect(skip(makeCodedAxiosError(503, "PRIVATE_STORAGE_NOT_CONFIGURED", "…"))).toBe(true);
    expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_PAYMENT_VOIDED", "…"))).toBe(true);
    expect(skip(makeAxiosError(500, "boom"))).toBe(false);
  });

  it("en silencio (el flujo de registro avisa por su cuenta) el interceptor no avisa de ninguna falla", async () => {
    api.put.mockResolvedValue(envelope(makePayment()));

    await uploadReceiptService("pay-1", new File(["x"], "a.pdf"), { silent: true });

    expect(api.put.mock.calls[0][2].skipErrorToast).toBe(true);
  });
});

describe("getReceiptService", () => {
  it("lee el comprobante como Blob con el cliente autenticado (no con un enlace) y devuelve el tipo detectado", async () => {
    const blob = new Blob(["%PDF-"], { type: "application/pdf" });
    api.get.mockResolvedValue({ data: blob, headers: { "content-type": "application/pdf; charset=binary" } });

    const result = await getReceiptService("pay-1");

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/payments/pay-1/receipt", { responseType: "blob", skipErrorToast: true });
    expect(result.blob).toBe(blob);
    expect(result.contentType).toBe("application/pdf");
  });

  it("sin cabecera de tipo usa el del Blob", async () => {
    const blob = new Blob(["x"], { type: "image/png" });
    api.get.mockResolvedValue({ data: blob, headers: {} });

    await expect(getReceiptService("pay-1")).resolves.toMatchObject({ contentType: "image/png" });
  });
});

describe("voidPaymentService y revokeGrantService", () => {
  it("anular manda solo el motivo", async () => {
    api.post.mockResolvedValue(envelope(makePayment({ status: "VOIDED" })));

    const payment = await voidPaymentService("pay-1", "Registrado dos veces");

    expect(api.post).toHaveBeenCalledWith("/subscriptions/admin/payments/pay-1/void", { reason: "Registrado dos veces" }, { skipErrorToast: expect.any(Function) });
    expect(payment.status).toBe("VOIDED");
  });

  it("revocar manda solo el motivo y devuelve la bonificación con el id numérico", async () => {
    api.post.mockResolvedValue(envelope(makeGrant({ state: "REVOKED", establishmentId: "12" as unknown as number })));

    const grant = await revokeGrantService("grant-1", "Local equivocado");

    expect(api.post).toHaveBeenCalledWith("/subscriptions/admin/grants/grant-1/revoke", { reason: "Local equivocado" }, { skipErrorToast: expect.any(Function) });
    expect(grant).toMatchObject({ state: "REVOKED", establishmentId: 12 });
  });

  it("palabrea el 409 de un pago ya anulado y el de una bonificación ya revocada", async () => {
    api.post.mockResolvedValue(envelope(makePayment()));
    await voidPaymentService("pay-1", "x");
    const skip = api.post.mock.calls[0][2].skipErrorToast as (error: unknown) => boolean;

    expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_PAYMENT_ALREADY_VOIDED", "…"))).toBe(true);
    expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_GRANT_ALREADY_REVOKED", "…"))).toBe(true);
  });
});

describe("getGrantsPageService y createGrantsService", () => {
  it("la lista pide la página 0-based con los filtros y devuelve los ids numéricos", async () => {
    api.get.mockResolvedValue(envelope(makePage([makeGrant({ establishmentId: "12" as unknown as number })])));

    const page = await getGrantsPageService({ page: 1, size: 20, type: "PERCENT_DISCOUNT", state: "ACTIVE" });

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/grants", { params: { page: 1, size: 20, type: "PERCENT_DISCOUNT", state: "ACTIVE" } });
    expect(page.content[0].establishmentId).toBe(12);
  });

  it("crear manda el cuerpo tal cual y devuelve las bonificaciones en el orden de la respuesta", async () => {
    const created = [makeGrant({ id: "g1", establishmentId: 12 }), makeGrant({ id: "g2", establishmentId: 15 })];
    api.post.mockResolvedValue(envelope(created));
    const body = { establishmentIds: [12, 15], type: "FREE_PERIOD" as const, planType: "PRO" as const, months: 3, reason: "Lanzamiento" };

    const result = await createGrantsService(body);

    expect(api.post).toHaveBeenCalledWith("/subscriptions/admin/grants", body, { skipErrorToast: expect.any(Function) });
    expect(result.map((grant) => grant.id)).toEqual(["g1", "g2"]);
  });

  it("palabrea la superposición y el cobro de un proveedor", async () => {
    api.post.mockResolvedValue(envelope([]));
    await createGrantsService({ establishmentIds: [12], type: "FREE_PERIOD", planType: "PRO", months: 1, reason: "x" });
    const skip = api.post.mock.calls[0][2].skipErrorToast as (error: unknown) => boolean;

    expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_GRANT_OVERLAP", "…", { conflictingGrantId: "g" }))).toBe(true);
    expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "…"))).toBe(true);
  });
});

describe("getEstablishmentBillingService", () => {
  it("pide el resumen del restaurante por su id, sin aviso del interceptor (la pestaña muestra su propio error)", async () => {
    api.get.mockResolvedValue(envelope(makeBilling()));

    const billing = await getEstablishmentBillingService(12);

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/establishments/12/billing", { skipErrorToast: true });
    expect(billing.entitlement.state).toBe("ACTIVE");
  });

  it("coerciona el id y los montos de los pagos y las bonificaciones que trae, y tolera listas ausentes", async () => {
    const raw = makeBilling({
      establishmentId: "12" as unknown as number,
      payments: [makePayment({ amount: "50000" as unknown as number })],
      grants: [makeGrant({ establishmentId: "12" as unknown as number })],
    });
    api.get.mockResolvedValue(envelope(raw));

    const billing = await getEstablishmentBillingService(12);

    expect(billing.establishmentId).toBe(12);
    expect(billing.payments[0].amount).toBe(50000);
    expect(billing.grants[0].establishmentId).toBe(12);

    api.get.mockResolvedValue(envelope({ ...makeBilling(), payments: undefined, grants: undefined }));
    await expect(getEstablishmentBillingService(12)).resolves.toMatchObject({ payments: [], grants: [] });
  });
});

describe("comprobantes que mandan los restaurantes", () => {
  it("la bandeja pide la página 0-based con el estado siempre y el restaurante si lo hay, y devuelve el id del restaurante como número", async () => {
    api.get.mockResolvedValue(envelope(makePage([makePaymentClaim({ establishmentId: "12" as unknown as number })], { totalElements: 21, totalPages: 2 })));
    const query = { page: 1, size: BILLING_PAGE_SIZE, status: "PENDING" as const, establishmentId: 12 };

    const page = await getPaymentClaimsPageService(query);

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/payment-claims", { params: query });
    expect(page.content[0].establishmentId).toBe(12);
    expect(page).toMatchObject({ totalElements: 21, totalPages: 2 });
  });

  it("en silencio (el aviso del tab) no deja que el interceptor muestre un toast", async () => {
    api.get.mockResolvedValue(envelope(makePage([])));

    await getPaymentClaimsPageService({ page: 0, size: 1, status: "PENDING", establishmentId: 12 }, { silent: true });

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/payment-claims", {
      params: { page: 0, size: 1, status: "PENDING", establishmentId: 12 },
      skipErrorToast: true,
    });
  });

  it("el contador de pendientes nunca muestra un toast (se consulta cada minuto) y devuelve un número", async () => {
    api.get.mockResolvedValue(envelope({ pending: "3" }));

    await expect(getPendingPaymentClaimsCountService()).resolves.toBe(3);
    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/payment-claims/pending-count", { skipErrorToast: true });
  });

  it("el archivo de un comprobante se baja como Blob por el cliente autenticado, con el tipo detectado", async () => {
    api.get.mockResolvedValue({ data: new Blob(["x"]), headers: { "content-type": "image/png; charset=binary" } });

    const file = await getPaymentClaimReceiptService("claim-1");

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/payment-claims/claim-1/receipt", { responseType: "blob", skipErrorToast: true });
    expect(file.contentType).toBe("image/png");
  });

  it("confirmar manda el cuerpo tal cual y devuelve el reclamo y el pago normalizados", async () => {
    const body = { planType: "PRO" as const, months: 1, amount: 50000, currency: "ARS" as const, method: "BANK_TRANSFER" as const, paidAt: "2026-12-03T15:00:00.000Z" };
    api.post.mockResolvedValue(
      envelope({
        claim: makePaymentClaim({ status: "CONFIRMED", establishmentId: "12" as unknown as number }),
        payment: makePayment({ amount: "50000" as unknown as number, establishmentId: "12" as unknown as number }),
      })
    );

    const result = await confirmPaymentClaimService("claim-1", body);

    expect(api.post).toHaveBeenCalledWith("/subscriptions/admin/payment-claims/claim-1/confirm", body, { skipErrorToast: expect.any(Function) });
    expect(result.claim).toMatchObject({ status: "CONFIRMED", establishmentId: 12 });
    expect(result.payment).toMatchObject({ amount: 50000, establishmentId: 12 });
  });

  it("confirmar o rechazar: el panel dice los 409 y el 404 (comprobante retirado); el resto lo muestra el interceptor", async () => {
    api.post.mockResolvedValue(envelope(makePaymentClaim({ status: "REJECTED" })));
    await rejectPaymentClaimService("claim-1", "El monto no coincide");
    api.post.mockResolvedValue(envelope({ claim: makePaymentClaim(), payment: makePayment() }));
    await confirmPaymentClaimService("claim-1", {} as never);

    for (const call of api.post.mock.calls) {
      const skip = call[2].skipErrorToast as (error: unknown) => boolean;
      expect(skip(makeCodedAxiosError(409, "PAYMENT_CLAIM_NOT_PENDING", "not pending", { status: "CONFIRMED" }))).toBe(true);
      expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "billed"))).toBe(true);
      expect(skip(makeAxiosError(404, "Payment claim not found"))).toBe(true);
      expect(skip(makeAxiosError(400, "reason must be shorter"))).toBe(false);
    }
  });

  it("rechazar manda solo el motivo", async () => {
    api.post.mockResolvedValue(envelope(makePaymentClaim({ status: "REJECTED", rejectReason: "El monto no coincide" })));

    const claim = await rejectPaymentClaimService("claim-1", "El monto no coincide");

    expect(api.post).toHaveBeenCalledWith("/subscriptions/admin/payment-claims/claim-1/reject", { reason: "El monto no coincide" }, { skipErrorToast: expect.any(Function) });
    expect(claim.status).toBe("REJECTED");
  });
});
