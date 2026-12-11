import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const services = vi.hoisted(() => ({
  getPricingFeaturesService: vi.fn(),
  createPricingFeatureService: vi.fn(),
  updatePricingFeatureService: vi.fn(),
  reorderPricingFeaturesService: vi.fn(),
  deletePricingFeatureService: vi.fn(),
  getContactInfoService: vi.fn(),
  updateContactInfoService: vi.fn(),
  getBillingTermsService: vi.fn(),
  updateBillingTermsService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => services);

const planServices = vi.hoisted(() => ({
  getPlansService: vi.fn(),
  createPlanService: vi.fn(),
  updatePlanService: vi.fn(),
  deletePlanService: vi.fn(),
}));
vi.mock("@/modules/admin/services/planService", () => planServices);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import {
  PRICING_FEATURES_QUERY_KEY,
  useCreatePricingFeature,
  useDeletePricingFeature,
  usePricingFeatures,
  useReorderPricingFeatures,
  useUpdatePricingFeature,
} from "@/modules/admin/hooks/usePlatformSettings";
import { PLANS_QUERY_KEY, usePlans } from "@/modules/admin/hooks/usePlans";
import { makeAxiosError } from "../../../helpers/rbac";
import { makePlan, makePricingCatalog, makePricingFeature } from "../../../helpers/plans";

const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, invalidate, wrapper };
};

/** The query keys invalidateQueries was called with. */
const invalidatedKeys = (invalidate: ReturnType<typeof setup>["invalidate"]) =>
  invalidate.mock.calls.map(([filters]) => (filters as { queryKey: unknown }).queryKey);

beforeEach(() => {
  vi.clearAllMocks();
  services.getPricingFeaturesService.mockResolvedValue(makePricingCatalog());
});

describe("usePricingFeatures", () => {
  it("lee el catálogo, ya ordenado por el backend", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => usePricingFeatures(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(makePricingCatalog());
    expect(services.getPricingFeaturesService).toHaveBeenCalledTimes(1);
  });

  it("comparte una sola lectura entre los componentes que lo usan", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => [usePricingFeatures(), usePricingFeatures()], { wrapper });

    await waitFor(() => expect(result.current[0].isSuccess).toBe(true));
    expect(services.getPricingFeaturesService).toHaveBeenCalledTimes(1);
  });

  it("si la lectura falla lo dice: isError, sin datos", async () => {
    services.getPricingFeaturesService.mockRejectedValue(new Error("boom"));
    const { wrapper } = setup();
    const { result } = renderHook(() => usePricingFeatures(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});

describe("useCreatePricingFeature", () => {
  it("agrega, avisa y vuelve a leer SOLO el catálogo", async () => {
    services.createPricingFeatureService.mockResolvedValue(makePricingFeature({ code: "NUEVA" }));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreatePricingFeature(), { wrapper });

    await act(() => result.current.mutateAsync({ labelEs: "Nueva", labelEn: "New" }));

    expect(services.createPricingFeatureService).toHaveBeenCalledWith({ labelEs: "Nueva", labelEn: "New" });
    expect(toast.success).toHaveBeenCalledWith("Función agregada");
    expect(invalidatedKeys(invalidate)).toEqual([PRICING_FEATURES_QUERY_KEY]);
  });

  it("si falla no avisa éxito ni vuelve a leer nada (el interceptor ya avisó el motivo)", async () => {
    services.createPricingFeatureService.mockRejectedValue(makeAxiosError(400, "labelEs should not be empty"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreatePricingFeature(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ labelEs: "", labelEn: "" })).rejects.toBeDefined();
    });

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe("useUpdatePricingFeature", () => {
  it("guarda por código, avisa y vuelve a leer SOLO el catálogo: ningún plan cambia", async () => {
    services.updatePricingFeatureService.mockResolvedValue(makePricingFeature());
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useUpdatePricingFeature(), { wrapper });

    await act(() => result.current.mutateAsync({ code: "QR", payload: { labelEs: "Carta con QR" } }));

    expect(services.updatePricingFeatureService).toHaveBeenCalledWith("QR", { labelEs: "Carta con QR" });
    expect(toast.success).toHaveBeenCalledWith("Función guardada");
    expect(invalidatedKeys(invalidate)).toEqual([PRICING_FEATURES_QUERY_KEY]);
  });

  it("si falla (404: el catálogo ya cambió) no avisa éxito y vuelve a leer el catálogo", async () => {
    services.updatePricingFeatureService.mockRejectedValue(makeAxiosError(404, "Pricing feature not found"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useUpdatePricingFeature(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ code: "QR", payload: { labelEs: "x" } })).rejects.toBeDefined();
    });

    expect(toast.success).not.toHaveBeenCalled();
    expect(invalidatedKeys(invalidate)).toEqual([PRICING_FEATURES_QUERY_KEY]);
  });
});

describe("useReorderPricingFeatures", () => {
  it("manda el catálogo entero en el orden nuevo y lo que contesta el backend queda en el caché, sin pedirlo otra vez", async () => {
    const reordered = [...makePricingCatalog()].reverse();
    services.reorderPricingFeaturesService.mockResolvedValue(reordered);
    const { wrapper, client, invalidate } = setup();
    const { result } = renderHook(() => useReorderPricingFeatures(), { wrapper });

    const codes = reordered.map((feature) => feature.code);
    await act(() => result.current.mutateAsync(codes));

    expect(services.reorderPricingFeaturesService).toHaveBeenCalledWith(codes);
    expect(client.getQueryData(PRICING_FEATURES_QUERY_KEY)).toEqual(reordered);
    expect(invalidate).not.toHaveBeenCalled();
    expect(services.getPricingFeaturesService).not.toHaveBeenCalled();
  });

  it("si falla (400: el catálogo cambió desde otro lado) vuelve a leer el catálogo", async () => {
    services.reorderPricingFeaturesService.mockRejectedValue(makeAxiosError(400, "codes must name every feature"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useReorderPricingFeatures(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync(["QR"])).rejects.toBeDefined();
    });

    expect(invalidatedKeys(invalidate)).toEqual([PRICING_FEATURES_QUERY_KEY]);
  });
});

describe("useDeletePricingFeature", () => {
  it("elimina, avisa, y vuelve a leer el catálogo Y los planes (los planes que la tenían ya no la tienen)", async () => {
    services.deletePricingFeatureService.mockResolvedValue({ removedFromPlans: 2 });
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useDeletePricingFeature(), { wrapper });

    let answer: { removedFromPlans: number } | undefined;
    await act(async () => {
      answer = await result.current.mutateAsync("QR");
    });

    expect(services.deletePricingFeatureService).toHaveBeenCalledWith("QR");
    expect(answer).toEqual({ removedFromPlans: 2 });
    expect(toast.success).toHaveBeenCalledWith("Función eliminada");
    const keys = invalidatedKeys(invalidate);
    expect(keys).toHaveLength(2);
    expect(keys).toContainEqual(PRICING_FEATURES_QUERY_KEY);
    expect(keys).toContainEqual(PLANS_QUERY_KEY);
  });

  it("los planes que estaban en pantalla se piden otra vez de verdad", async () => {
    planServices.getPlansService.mockResolvedValue([makePlan({ pricingFeatures: ["QR", "KITCHEN"] })]);
    services.deletePricingFeatureService.mockResolvedValue({ removedFromPlans: 1 });
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ plans: usePlans(), remove: useDeletePricingFeature() }), { wrapper });
    await waitFor(() => expect(result.current.plans.plans).toHaveLength(1));
    expect(planServices.getPlansService).toHaveBeenCalledTimes(1);

    planServices.getPlansService.mockResolvedValue([makePlan({ pricingFeatures: ["KITCHEN"] })]);
    await act(() => result.current.remove.mutateAsync("QR"));

    await waitFor(() => expect(result.current.plans.plans[0].pricingFeatures).toEqual(["KITCHEN"]));
    expect(planServices.getPlansService).toHaveBeenCalledTimes(2);
  });

  it("si falla no avisa éxito ni relee los planes (nada se quitó), pero sí el catálogo", async () => {
    services.deletePricingFeatureService.mockRejectedValue(makeAxiosError(404, "Pricing feature not found"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useDeletePricingFeature(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync("QR")).rejects.toBeDefined();
    });

    expect(toast.success).not.toHaveBeenCalled();
    expect(invalidatedKeys(invalidate)).toEqual([PRICING_FEATURES_QUERY_KEY]);
  });
});
