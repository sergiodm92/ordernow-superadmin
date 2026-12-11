import type { BillingTerm, DiscountedTermMonths } from "../types/platformSettings";
import { formatArsPrice } from "./formatPrice";

/** The periods that can carry a discount: every one but the monthly payment, which is the list price. */
export const DISCOUNTED_TERM_MONTHS: readonly DiscountedTermMonths[] = [3, 6, 12];

/** The biggest discount for paying ahead (the backend refuses more: a plan is never given away). */
export const MAX_TERM_DISCOUNT_PERCENT = 90;

/** The plan price the on-screen example uses. It is only an illustration: it is not read from any plan. */
export const EXAMPLE_MONTHLY_PRICE_ARS = 39_000;

/** The discount a period carries in what the backend answered. A period it did not list carries none. */
export const termDiscountOf = (terms: readonly BillingTerm[] | undefined, months: number): number =>
  terms?.find((term) => term.months === months)?.discountPercent ?? 0;

/** "6 meses": the label of a period. */
export const termLabel = (months: number): string => `${months} meses`;

/**
 * What a plan of `EXAMPLE_MONTHLY_PRICE_ARS` costs for `months` months with `percent` off, to put a number
 * next to the field: "Un plan de $ 39.000 por mes, 6 meses con 10 % de descuento: $ 210.600".
 */
export function termExample(months: number, percent: number): string {
  const total = Math.round((EXAMPLE_MONTHLY_PRICE_ARS * months * (100 - percent)) / 100);
  return `Con ${percent} %, ${months} meses de un plan de ${formatArsPrice(EXAMPLE_MONTHLY_PRICE_ARS)} salen ${formatArsPrice(total)}.`;
}
