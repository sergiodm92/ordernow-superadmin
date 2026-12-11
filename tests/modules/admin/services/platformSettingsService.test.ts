import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  createPricingFeatureService,
  deletePricingFeatureService,
  getBillingTermsService,
  getContactInfoService,
  getPricingFeaturesService,
  reorderPricingFeaturesService,
  updateBillingTermsService,
  updateContactInfoService,
  updatePricingFeatureService,
} from "@/modules/admin/services/platformSettingsService";
import type { BillingTerms, ContactInfo } from "@/modules/admin/types/platformSettings";
import { makePricingCatalog, makePricingFeature } from "../../../helpers/plans";

const contact: ContactInfo = {
  email: "hola@ordernow.com",
  phone: "+54 11 5555-0100",
  phoneHours: "Lun-Vie 9:00 - 18:00",
  whatsappDisplay: "+54 11 5555-0200",
  whatsappNumber: "5491155550200",
  officeAddressEs: "Av. Corrientes 1234, Piso 8\nBuenos Aires, Argentina",
  officeAddressEn: null,
  updatedAt: "2026-12-10T15:00:00.000Z",
};

const terms: BillingTerms = {
  terms: [
    { months: 1, discountPercent: 0 },
    { months: 3, discountPercent: 5 },
    { months: 6, discountPercent: 10 },
    { months: 12, discountPercent: 20 },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("contacto de OrderNow", () => {
  it("lee con GET /platform-settings/contact, desenvuelve { data } y apaga el toast del interceptor", async () => {
    api.get.mockResolvedValue({ data: { success: true, data: contact } });

    await expect(getContactInfoService()).resolves.toEqual(contact);
    expect(api.get).toHaveBeenCalledWith("/platform-settings/contact", { skipErrorToast: true });
  });

  it("guarda con PUT /platform-settings/contact, manda el cuerpo tal cual y devuelve lo guardado", async () => {
    api.put.mockResolvedValue({ data: { success: true, data: contact } });
    const payload = { phone: null, email: "hola@ordernow.com" };

    await expect(updateContactInfoService(payload)).resolves.toEqual(contact);
    expect(api.put).toHaveBeenCalledWith("/platform-settings/contact", payload);
  });

  it("un fallo al guardar lo avisa el interceptor: el servicio no apaga su toast", async () => {
    api.put.mockResolvedValue({ data: { data: contact } });

    await updateContactInfoService({ phone: "1" });

    expect(api.put.mock.calls[0]).toHaveLength(2);
  });
});

describe("descuentos por varios meses", () => {
  it("lee con GET /platform-settings/billing-terms y devuelve los cuatro períodos", async () => {
    api.get.mockResolvedValue({ data: { success: true, data: terms } });

    await expect(getBillingTermsService()).resolves.toEqual(terms);
    expect(api.get).toHaveBeenCalledWith("/platform-settings/billing-terms", { skipErrorToast: true });
  });

  it("guarda con PUT /platform-settings/billing-terms y devuelve lo guardado", async () => {
    api.put.mockResolvedValue({ data: { success: true, data: terms } });
    const payload = { terms: [{ months: 6 as const, discountPercent: 10 }] };

    await expect(updateBillingTermsService(payload)).resolves.toEqual(terms);
    expect(api.put).toHaveBeenCalledWith("/platform-settings/billing-terms", payload);
  });
});

describe("funciones de la página de precios", () => {
  const catalog = makePricingCatalog();
  const created = makePricingFeature({
    code: "REPORTES_DE_VENTAS",
    labelEs: "Reportes de ventas",
    labelEn: "Sales reports",
    displayOrder: 9,
  });

  it("lee con GET /platform-settings/pricing-features, desenvuelve { data } y apaga el toast del interceptor", async () => {
    api.get.mockResolvedValue({ data: { success: true, data: catalog } });

    await expect(getPricingFeaturesService()).resolves.toEqual(catalog);
    expect(api.get).toHaveBeenCalledWith("/platform-settings/pricing-features", { skipErrorToast: true });
  });

  it("agrega con POST /platform-settings/pricing-features, manda las dos líneas y devuelve la función nueva", async () => {
    api.post.mockResolvedValue({ data: { success: true, data: created } });
    const payload = { labelEs: "Reportes de ventas", labelEn: "Sales reports" };

    await expect(createPricingFeatureService(payload)).resolves.toEqual(created);
    expect(api.post).toHaveBeenCalledWith("/platform-settings/pricing-features", payload);
  });

  it("renombra con PUT /platform-settings/pricing-features/{code}, manda solo lo que cambió y devuelve la función", async () => {
    api.put.mockResolvedValue({ data: { success: true, data: created } });

    await expect(updatePricingFeatureService("REPORTES_DE_VENTAS", { labelEn: "Sales reports" })).resolves.toEqual(created);
    expect(api.put).toHaveBeenCalledWith("/platform-settings/pricing-features/REPORTES_DE_VENTAS", {
      labelEn: "Sales reports",
    });
  });

  it("el código va codificado en la URL", async () => {
    api.put.mockResolvedValue({ data: { data: created } });
    api.delete.mockResolvedValue({ data: { data: { removedFromPlans: 0 } } });

    await updatePricingFeatureService("A/B ?", { labelEs: "x" });
    await deletePricingFeatureService("A/B ?");

    expect(api.put.mock.calls[0][0]).toBe("/platform-settings/pricing-features/A%2FB%20%3F");
    expect(api.delete.mock.calls[0][0]).toBe("/platform-settings/pricing-features/A%2FB%20%3F");
  });

  it("ordena con POST /platform-settings/pricing-features/reorder, manda { codes } y devuelve el catálogo", async () => {
    const reordered = [...catalog].reverse();
    api.post.mockResolvedValue({ data: { success: true, data: reordered } });
    const codes = reordered.map((feature) => feature.code);

    await expect(reorderPricingFeaturesService(codes)).resolves.toEqual(reordered);
    expect(api.post).toHaveBeenCalledWith("/platform-settings/pricing-features/reorder", { codes });
  });

  it("elimina con DELETE /platform-settings/pricing-features/{code} y devuelve de cuántos planes se quitó", async () => {
    api.delete.mockResolvedValue({ data: { success: true, data: { removedFromPlans: 2 } } });

    await expect(deletePricingFeatureService("QR")).resolves.toEqual({ removedFromPlans: 2 });
    expect(api.delete).toHaveBeenCalledWith("/platform-settings/pricing-features/QR");
  });

  it("las escrituras no apagan el toast del interceptor: un fallo lo avisa él con el mensaje del backend", async () => {
    api.post.mockResolvedValue({ data: { data: created } });
    api.put.mockResolvedValue({ data: { data: created } });
    api.delete.mockResolvedValue({ data: { data: { removedFromPlans: 0 } } });

    await createPricingFeatureService({ labelEs: "a", labelEn: "b" });
    await updatePricingFeatureService("QR", { labelEs: "x" });
    await reorderPricingFeaturesService(["QR"]);
    await deletePricingFeatureService("QR");

    expect(api.post.mock.calls[0]).toHaveLength(2);
    expect(api.put.mock.calls[0]).toHaveLength(2);
    expect(api.post.mock.calls[1]).toHaveLength(2);
    expect(api.delete.mock.calls[0]).toHaveLength(1);
  });
});
