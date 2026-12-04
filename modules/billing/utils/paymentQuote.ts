import type { BillingQuote, BillingQuotePrice } from "../types/billing";
import { addMonths } from "./billingDates";

// What the payment form works out from the quote of the restaurant. It is a HINT: the server decides the
// list price, the discount and the period, and it records whatever amount is typed.

/** The most months one payment can buy, and the fewest. */
export const MIN_PAYMENT_MONTHS = 1;
export const MAX_PAYMENT_MONTHS = 12;

/** What the backend accepts as an amount received (the DTO's `minimum` and `maximum`). */
export const MIN_PAYMENT_AMOUNT = 0.01;
export const MAX_PAYMENT_AMOUNT = 9_999_999_999.99;

// Work in cents: 0.1 + 0.2 is not 0.3 in floating point, and the amounts are compared to the cent.
const toCents = (pesos: number): number => Math.round(pesos * 100);

export interface PaymentQuote {
  planType: string;
  /** The list price of ONE month, in pesos. */
  monthlyPrice: number;
  months: number;
  /** The list price of the months bought: monthly price times months. */
  listAmount: number;
  /** The percent off the running PERCENT_DISCOUNT grant gives to a payment registered now; null without one. */
  discountPercent: number | null;
  /** What a payment of these months should be: the list price less the discount, to the cent. */
  expectedAmount: number;
}

export const findQuotePrice = (quote: BillingQuote | undefined, planType: string): BillingQuotePrice | undefined =>
  quote?.prices.find((price) => price.planType === planType);

/**
 * The expected amount of `months` of `planType`, or null when it cannot be worked out: the plan is not in the
 * quote, its monthly price is not set yet, or the months are not a whole number from 1 to 12.
 */
export const quotePayment = (quote: BillingQuote | undefined, planType: string, months: number): PaymentQuote | null => {
  const price = findQuotePrice(quote, planType);
  if (!quote || !price || price.monthlyPriceArs == null) return null;
  if (!Number.isInteger(months) || months < MIN_PAYMENT_MONTHS || months > MAX_PAYMENT_MONTHS) return null;

  const listCents = toCents(price.monthlyPriceArs) * months;
  const discountPercent = quote.discount?.discountPercent ?? null;
  const expectedCents = discountPercent ? Math.round((listCents * (100 - discountPercent)) / 100) : listCents;

  return {
    planType,
    monthlyPrice: price.monthlyPriceArs,
    months,
    listAmount: listCents / 100,
    discountPercent,
    expectedAmount: expectedCents / 100,
  };
};

/** True when the amount typed is not the quote, to the cent. The payment is still registered as typed. */
export const amountDiffersFromQuote = (amount: number, quote: PaymentQuote): boolean => toCents(amount) !== toCents(quote.expectedAmount);

/** An amount as it goes into the amount field: whole pesos plain ("63000"), cents with a comma ("63000,50"). */
export const formatAmountInput = (amount: number): string => {
  const cents = toCents(amount);
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ",");
};

// An amount is digits with an optional one or two decimals after a dot or a comma. "126.000" is refused on
// purpose: it could be one hundred twenty-six thousand or 126 with three decimals, and reading it wrong
// would record a payment a thousand times smaller without a word.
const AMOUNT_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

/** The amount typed as a number, or undefined when it is empty or not a plain amount. */
export const parseAmountInput = (text: string): number | undefined => {
  const trimmed = text.trim();
  if (!AMOUNT_PATTERN.test(trimmed)) return undefined;
  return Number(trimmed.replace(",", "."));
};

export interface CoveragePreview {
  start: Date;
  /** The first day NOT covered (the period is half-open). */
  end: Date;
}

/** "Cubre del X al Y": where `months` months starting at `start` end. A hint: the server decides. */
export const coveragePreview = (start: Date, months: number): CoveragePreview | null => {
  if (Number.isNaN(start.getTime())) return null;
  if (!Number.isInteger(months) || months < MIN_PAYMENT_MONTHS || months > MAX_PAYMENT_MONTHS) return null;
  return { start, end: addMonths(start, months) };
};
