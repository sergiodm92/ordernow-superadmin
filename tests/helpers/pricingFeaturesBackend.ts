import type { Mock } from "vitest";
import type { PricingFeature } from "@/modules/admin/types/platformSettings";

/** The catalog service functions a test mocks (the ones the screens call). */
type CatalogServiceMock = {
  getPricingFeaturesService: Mock;
  createPricingFeatureService: Mock;
  updatePricingFeatureService: Mock;
  reorderPricingFeaturesService: Mock;
  deletePricingFeatureService: Mock;
};

const renumbered = (features: PricingFeature[]): PricingFeature[] =>
  features.map((feature, displayOrder) => ({ ...feature, displayOrder }));

/**
 * A pretend backend for the pricing-page catalog: the service mocks read and write one list, like the real
 * endpoints do (a rename shows up in the next read, a delete takes the line away, a reorder renumbers).
 * `removedFromPlans` is what every delete answers. Call it again to start over with another catalog.
 */
export const installFakePricingBackend = (
  service: CatalogServiceMock,
  initial: PricingFeature[],
  { removedFromPlans = 2 }: { removedFromPlans?: number } = {}
) => {
  let catalog = initial.map((feature) => ({ ...feature }));

  service.getPricingFeaturesService.mockImplementation(async () => catalog.map((feature) => ({ ...feature })));
  service.createPricingFeatureService.mockImplementation(async (payload: { labelEs: string; labelEn: string }) => {
    const created = {
      code: payload.labelEs.toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
      ...payload,
      displayOrder: catalog.length,
    };
    catalog = [...catalog, created];
    return created;
  });
  service.updatePricingFeatureService.mockImplementation(
    async (code: string, payload: { labelEs?: string; labelEn?: string }) => {
      catalog = catalog.map((feature) => (feature.code === code ? { ...feature, ...payload } : feature));
      return catalog.find((feature) => feature.code === code);
    }
  );
  service.reorderPricingFeaturesService.mockImplementation(async (codes: string[]) => {
    catalog = renumbered(codes.map((code) => catalog.find((feature) => feature.code === code)!));
    return catalog.map((feature) => ({ ...feature }));
  });
  service.deletePricingFeatureService.mockImplementation(async (code: string) => {
    catalog = renumbered(catalog.filter((feature) => feature.code !== code));
    return { removedFromPlans };
  });

  return { getCatalog: () => catalog };
};
