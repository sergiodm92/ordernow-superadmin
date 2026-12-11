import type { Schemas } from "@/types/api";

/** Lo que la página pública de precios puede decir que tiene un plan. */
export type PricingFeature = Schemas["PricingFeature"];

/** Cómo acompaña OrderNow la puesta en marcha de un restaurante en un plan con soporte. */
export type SupportOnboarding = Schemas["SupportOnboarding"];

/**
 * Los rótulos de las funciones de la página de precios. Es texto comercial: lo que anuncia el plan, no lo que
 * impone (eso lo hacen los límites y los módulos). El orden de las claves es el orden en que se ofrecen.
 * Con `Record`, una función nueva del backend no compila hasta que acá se le ponga su rótulo.
 */
const PRICING_FEATURE_LABELS: Record<PricingFeature, string> = {
  QR: "Carta online con QR",
  KITCHEN: "Cocina y caja en tiempo real",
  TABLES: "Salón y mesas con pedidos por mesa",
  OPTIONS: "Extras y opciones en cada plato",
  PROMOTIONS: "Promociones y descuentos",
  PAYMENTS: "Pagos online a tu propia cuenta",
  BRAND: "Carta con el estilo de tu negocio y filtro de alérgenos",
  ACCOUNTS: "Cuentas, favoritos y seguimiento para tus clientes",
  SPLIT: "Cada comensal paga su parte desde la mesa",
};

/** Las nueve funciones, en el orden en que las lee la página de precios. */
export const PRICING_FEATURES = Object.keys(PRICING_FEATURE_LABELS) as [PricingFeature, ...PricingFeature[]];

export const pricingFeatureLabel = (feature: PricingFeature): string => PRICING_FEATURE_LABELS[feature];

/** Los niveles de soporte, del que menos acompaña al que más. */
const SUPPORT_LABELS: Record<SupportOnboarding, string> = {
  GUIDE: "Guía paso a paso",
  SESSION: "Sesión para cargar la carta",
  SESSION_FOLLOW_UP: "Sesión y seguimiento",
};

export const SUPPORT_LEVELS = Object.keys(SUPPORT_LABELS) as [SupportOnboarding, ...SupportOnboarding[]];

/**
 * El select de soporte necesita un valor de texto para "sin soporte" (el backend lo guarda como null; un
 * `<SelectItem>` no puede tener valor vacío).
 */
export const NO_SUPPORT = "NONE";
export type SupportChoice = SupportOnboarding | typeof NO_SUPPORT;

export const NO_SUPPORT_LABEL = "Sin soporte";

/** Los valores del select, "Sin soporte" primero. */
export const SUPPORT_CHOICE_VALUES: [SupportChoice, ...SupportChoice[]] = [NO_SUPPORT, ...SUPPORT_LEVELS];

/** Las opciones del select, con su rótulo. */
export const SUPPORT_CHOICES: readonly { value: SupportChoice; label: string }[] = SUPPORT_CHOICE_VALUES.map((value) => ({
  value,
  label: value === NO_SUPPORT ? NO_SUPPORT_LABEL : SUPPORT_LABELS[value],
}));

/** El soporte de un plan como valor del select: sin soporte (null) o sin dato es "Sin soporte". */
export const toSupportChoice = (support: SupportOnboarding | null | undefined): SupportChoice => support ?? NO_SUPPORT;

/** Lo que se manda al backend: "Sin soporte" es null. */
export const fromSupportChoice = (choice: SupportChoice): SupportOnboarding | null =>
  choice === NO_SUPPORT ? null : choice;

/** El rótulo del soporte de un plan, para la tabla y el detalle. */
export const supportLabel = (support: SupportOnboarding | null | undefined): string =>
  support ? SUPPORT_LABELS[support] : NO_SUPPORT_LABEL;
