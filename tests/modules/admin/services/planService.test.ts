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
  createPlanService,
  deletePlanService,
  getPlansService,
  updatePlanService,
} from "@/modules/admin/services/planService";
import type { CreatePlanDto, UpdatePlanDto } from "@/modules/admin/types/plan";

const createDto: CreatePlanDto = {
  planType: "PRO",
  displayName: "Pro",
  description: "Plan profesional",
  maxMenuItems: 500,
  maxTables: -1,
  maxEmployees: 50,
  maxCategories: 100,
  maxMenus: 3,
  maxOptionGroups: 30,
  maxPromotions: 30,
  deliveryEnabled: true,
  monthlyPriceUsd: 49.99,
  yearlyPriceUsd: 499.9,
  monthlyPriceArs: 29900,
  yearlyPriceArs: null,
  active: true,
  recommended: true,
  sellable: true,
  pricingFeatures: ["QR", "KITCHEN"],
  supportOnboarding: "SESSION",
  supportWhatsapp: false,
  deliveryAddonPriceArs: 12000,
  invoicingAddonPriceArs: 15000,
};

const savedPlan = { id: 3, ...createDto };

beforeEach(() => {
  vi.clearAllMocks();
  api.put.mockResolvedValue({ data: { success: true, data: savedPlan } });
  api.post.mockResolvedValue({ data: { success: true, data: savedPlan } });
});

describe("updatePlanService", () => {
  const { planType: _planType, ...updateFields } = createDto;
  const update: UpdatePlanDto = { id: 3, ...updateFields };

  it("hace PUT /plans/:id con el id en la URL y fuera del cuerpo", async () => {
    await updatePlanService(update);

    expect(api.put).toHaveBeenCalledTimes(1);
    const [url, body] = api.put.mock.calls[0];
    expect(url).toBe("/plans/3");
    expect(body).not.toHaveProperty("id");
    expect(body).toEqual(updateFields);
  });

  it("nunca manda planType: el backend rechaza con 400 las propiedades que no conoce", async () => {
    // Un llamador viejo (o un `any`) puede seguir pasándolo: el servicio lo saca igual.
    await updatePlanService({ ...update, planType: "PRO" } as UpdatePlanDto);

    const [, body] = api.put.mock.calls[0];
    expect(body).not.toHaveProperty("planType");
    expect(Object.keys(body)).not.toContain("planType");
  });

  it("no modifica el objeto que recibe", async () => {
    const input = { ...update, planType: "PRO" } as UpdatePlanDto;
    await updatePlanService(input);

    expect(input).toHaveProperty("id", 3);
    expect(input).toHaveProperty("planType", "PRO");
  });

  it("manda null en un precio ARS para borrarlo, y los demás campos tal cual", async () => {
    await updatePlanService({ id: 3, monthlyPriceArs: null, active: false });

    const [, body] = api.put.mock.calls[0];
    expect(body).toEqual({ monthlyPriceArs: null, active: false });
  });

  it("manda el límite de cartas con los demás límites, también -1 (ilimitado) y 0", async () => {
    await updatePlanService(update);
    await updatePlanService({ id: 3, maxMenus: -1 });
    await updatePlanService({ id: 3, maxMenus: 0 });

    expect(api.put.mock.calls[0][1]).toHaveProperty("maxMenus", 3);
    expect(api.put.mock.calls[1][1]).toEqual({ maxMenus: -1 });
    expect(api.put.mock.calls[2][1]).toEqual({ maxMenus: 0 });
  });

  it("manda una lista de módulos vacía tal cual: reemplaza la lista del plan, no se descarta", async () => {
    await updatePlanService({ id: 3, includedModules: [] });

    const [, body] = api.put.mock.calls[0];
    expect(body).toHaveProperty("includedModules");
    expect(body).toEqual({ includedModules: [] });
  });

  it("manda tal cual lo que dice la página de precios, también las órdenes de borrar (null)", async () => {
    const body = {
      recommended: false,
      sellable: false,
      pricingFeatures: [],
      supportOnboarding: null,
      supportWhatsapp: false,
      deliveryAddonPriceArs: null,
      invoicingAddonPriceArs: null,
    } as const;

    await updatePlanService({ id: 3, ...body });

    expect(api.put.mock.calls[0][1]).toEqual(body);
  });

  it("manda la marca de solo pedidos manuales, también apagada: es la orden de volver a aceptar los de la carta", async () => {
    await updatePlanService({ id: 3, manualOrdersOnly: true });
    await updatePlanService({ id: 3, manualOrdersOnly: false });

    expect(api.put.mock.calls[0][1]).toEqual({ manualOrdersOnly: true });
    expect(api.put.mock.calls[1][1]).toEqual({ manualOrdersOnly: false });
  });

  it("devuelve el plan del sobre { data } de la respuesta", async () => {
    await expect(updatePlanService(update)).resolves.toEqual(savedPlan);
  });
});

describe("createPlanService", () => {
  it("hace POST /plans con planType incluido", async () => {
    const result = await createPlanService(createDto);

    expect(api.post).toHaveBeenCalledWith("/plans", createDto);
    expect(api.post.mock.calls[0][1]).toHaveProperty("planType", "PRO");
    expect(api.post.mock.calls[0][1]).toHaveProperty("maxMenus", 3);
    expect(result).toEqual(savedPlan);
  });

  it("manda una lista de módulos vacía en el alta: un plan sin módulos", async () => {
    await createPlanService({ ...createDto, includedModules: [] });

    expect(api.post.mock.calls[0][1]).toHaveProperty("includedModules", []);
  });

  it("manda la marca de solo pedidos manuales", async () => {
    await createPlanService({ ...createDto, manualOrdersOnly: true });

    expect(api.post.mock.calls[0][1]).toHaveProperty("manualOrdersOnly", true);
  });

  it("manda lo que dice la página de precios", async () => {
    await createPlanService(createDto);

    expect(api.post.mock.calls[0][1]).toMatchObject({
      recommended: true,
      sellable: true,
      pricingFeatures: ["QR", "KITCHEN"],
      supportOnboarding: "SESSION",
      supportWhatsapp: false,
      deliveryAddonPriceArs: 12000,
      invoicingAddonPriceArs: 15000,
    });
  });
});

describe("el resto de los servicios de planes sigue igual", () => {
  it("getPlansService lista con GET /plans", async () => {
    api.get.mockResolvedValue({ data: { data: [savedPlan] } });

    await expect(getPlansService()).resolves.toEqual([savedPlan]);
    expect(api.get).toHaveBeenCalledWith("/plans");
  });

  // El interceptor mostraría "Data integrity violation" (409 si una suscripción usa el plan): la
  // pantalla de planes redacta ese mensaje ella misma, así que el servicio apaga el toast.
  it("deletePlanService hace DELETE /plans/:id y apaga el toast del interceptor", async () => {
    api.delete.mockResolvedValue({});

    await deletePlanService(7);
    expect(api.delete).toHaveBeenCalledWith("/plans/7", { skipErrorToast: true });
  });

  // Desactivar un plan es PUT con active=false (y reactivarlo, active=true): no hay llamada aparte.
  it("no existe un servicio de desactivar: el interruptor Activo del PUT lo cubre", async () => {
    const service = await import("@/modules/admin/services/planService");
    expect(service).not.toHaveProperty("deactivatePlanService");
  });
});
