import type { PricingFeature } from "../types/platformSettings";

/** The most characters a line of the pricing page can have, in each language (the backend's limit). */
export const PRICING_FEATURE_LABEL_MAX_LENGTH = 120;

/** The codes of the catalog, in the order the pricing page reads them. */
export const pricingFeatureCodes = (catalog: readonly PricingFeature[]): string[] => catalog.map((feature) => feature.code);

/**
 * The Spanish line of a feature by its code. A code the catalog does not have (a plan read before the feature
 * was deleted, or a catalog that could not be read) shows as the code itself, so the screen never goes blank.
 */
export const pricingFeatureLabel = (catalog: readonly PricingFeature[] | undefined, code: string): string =>
  catalog?.find((feature) => feature.code === code)?.labelEs ?? code;

/** A selection of codes kept to what the catalog still has, in the catalog's order. */
export const keepCatalogCodes = (selected: readonly string[], catalogCodes: readonly string[]): string[] =>
  catalogCodes.filter((code) => selected.includes(code));

/** Why a line of the pricing page cannot be saved, or `undefined` when it can. */
export const pricingFeatureLabelError = (text: string): string | undefined => {
  const trimmed = text.trim();
  if (trimmed === "") return "No puede estar vacío.";
  if (trimmed.length > PRICING_FEATURE_LABEL_MAX_LENGTH) {
    return `No puede superar los ${PRICING_FEATURE_LABEL_MAX_LENGTH} caracteres.`;
  }
  return undefined;
};

/**
 * The whole catalog's codes after moving one a place up (-1) or down (+1). The reorder endpoint wants every code
 * in the new order. `null` when it cannot move (it is not there, or it is already first / last).
 */
export const moveFeatureCode = (catalogCodes: readonly string[], code: string, step: -1 | 1): string[] | null => {
  const from = catalogCodes.indexOf(code);
  const to = from + step;
  if (from === -1 || to < 0 || to >= catalogCodes.length) return null;
  const next = [...catalogCodes];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};

/** The sentence that says how many plans lost a deleted feature. */
export const removedFromPlansMessage = (label: string, removedFromPlans: number): string => {
  if (removedFromPlans <= 0) return `«${label}» se eliminó. Ningún plan la tenía.`;
  const plans = removedFromPlans === 1 ? "1 plan" : `${removedFromPlans} planes`;
  return `«${label}» se eliminó y se quitó de ${plans}.`;
};
