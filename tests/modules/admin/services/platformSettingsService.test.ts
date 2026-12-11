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
  getBillingTermsService,
  getContactInfoService,
  updateBillingTermsService,
  updateContactInfoService,
} from "@/modules/admin/services/platformSettingsService";
import type { BillingTerms, ContactInfo } from "@/modules/admin/types/platformSettings";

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
