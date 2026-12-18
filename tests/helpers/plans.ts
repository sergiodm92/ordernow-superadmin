import type { Plan } from "@/modules/admin/types/plan";
import type { PricingFeature } from "@/modules/admin/types/platformSettings";

/** Un plan como lo devuelve GET /plans del backend actual (con precios ARS, `active`, `includedModules`, `maxMenus` y lo que dice la página de precios). */
export const makePlan = (overrides: Partial<Plan> = {}): Plan => ({
  id: 3,
  planType: "PRO",
  displayName: "Pro",
  description: "Plan profesional",
  maxMenuItems: 500,
  maxTables: 100,
  maxEmployees: 50,
  maxCategories: 100,
  maxMenus: 3,
  maxOptionGroups: 30,
  maxPromotions: 30,
  deliveryEnabled: true,
  manualOrdersOnly: false,
  includedModules: ["ORDERS", "KITCHEN", "SALON", "TABLES"],
  recommended: false,
  sellable: true,
  pricingFeatures: ["QR", "KITCHEN", "TABLES"],
  supportOnboarding: "SESSION",
  supportWhatsapp: false,
  deliveryAddonPriceArs: null,
  invoicingAddonPriceArs: null,
  monthlyPriceUsd: 9.99,
  yearlyPriceUsd: 99.9,
  monthlyPriceArs: 29900,
  yearlyPriceArs: 299000,
  active: true,
  createdAt: "2026-03-14T09:30:00.000Z",
  updatedAt: "2026-10-26T15:00:00.000Z",
  ...overrides,
});

/** One line of the pricing-page catalog as GET /platform-settings/pricing-features returns it. */
export const makePricingFeature = (overrides: Partial<PricingFeature> = {}): PricingFeature => ({
  code: "QR",
  labelEs: "Carta online con QR",
  labelEn: "Online menu with QR",
  displayOrder: 0,
  ...overrides,
});

const DEFAULT_FEATURES: [string, string, string][] = [
  ["QR", "Carta online con QR", "Online menu with QR"],
  ["KITCHEN", "Cocina y caja en tiempo real", "Real-time kitchen and cashier"],
  ["TABLES", "Salón y mesas con pedidos por mesa", "Floor and tables with table orders"],
  ["OPTIONS", "Extras y opciones en cada plato", "Extras and options on every dish"],
  ["PROMOTIONS", "Promociones y descuentos", "Promotions and discounts"],
  ["PAYMENTS", "Pagos online a tu propia cuenta", "Online payments to your own account"],
  ["BRAND", "Carta con el estilo de tu negocio y filtro de alérgenos", "Menu in your own style with an allergen filter"],
  ["ACCOUNTS", "Cuentas, favoritos y seguimiento para tus clientes", "Accounts, favorites and tracking for your customers"],
  ["SPLIT", "Cada comensal paga su parte desde la mesa", "Each diner pays their share from the table"],
];

/** The catalog the backend starts with: the nine lines the pricing page always had, in order. */
export const makePricingCatalog = (): PricingFeature[] =>
  DEFAULT_FEATURES.map(([code, labelEs, labelEn], displayOrder) => ({ code, labelEs, labelEn, displayOrder }));
