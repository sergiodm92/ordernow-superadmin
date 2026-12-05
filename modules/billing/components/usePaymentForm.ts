"use client";

import { useState } from "react";
import type { BillablePlanType, EstablishmentBilling, ManualPaymentMethod } from "../types/billing";
import { parseDateInput, startOfDayInstant, toDateInputValue } from "../utils/billingDates";
import { amountDiffersFromQuote, coveragePreview, findQuotePrice, formatAmountInput, parseAmountInput, quotePayment } from "../utils/paymentQuote";
import {
  parseMonths,
  validateRegisterPayment,
  type RegisterPaymentErrors,
  type RegisterPaymentForm,
} from "../validations/registerPaymentValidation";

/**
 * The plan a payment is for until the admin picks one.
 *
 * - A LOCKED restaurant has no plan now: it comes back with `lastPlanType`, the plan of its last coverage. It is the
 *   one its owner's lock screen quotes, so the one a transfer was made for. When there is none (nothing ever covered
 *   it, or a backend that does not send it) NOTHING is suggested: the admin picks the plan on purpose, never the
 *   cheapest by accident.
 * - Otherwise, the plan the restaurant has now (a renewal), else the first plan of the price list that has a price.
 */
export const defaultPlanType = (billing: EstablishmentBilling | undefined): BillablePlanType | "" => {
  if (!billing) return "";
  const prices = billing.quote.prices;
  const isOffered = (plan: BillablePlanType | null | undefined): plan is BillablePlanType =>
    !!plan && prices.some((price) => price.planType === plan);

  if (billing.entitlement.state === "LOCKED") {
    const last = billing.entitlement.lastPlanType;
    return isOffered(last) ? last : "";
  }
  const current = billing.entitlement.planType;
  if (isOffered(current)) return current;
  return (prices.find((price) => price.monthlyPriceArs != null) ?? prices[0])?.planType ?? "";
};

interface PaymentFormOptions {
  /** "YYYY-MM-DD" the "Fecha del pago" field starts on until the admin changes it. Default: today. */
  defaultPaidAt?: string;
}

/**
 * The terms of a manual payment (plan, months, start, amount, method, day, reference, notes) of ONE restaurant, shared
 * by "Registrar pago" and "Confirmar pago" (a receipt a restaurant sent). The amount follows the quote of the
 * restaurant (the list price of the months, less the discount it would get) until the admin types one; the server
 * records what is typed. The dialog owns the restaurant, its billing and the submit; `PaymentTermsFields` draws this.
 */
export const usePaymentForm = (establishmentId: number | null, billing: EstablishmentBilling | undefined, options: PaymentFormOptions = {}) => {
  const [planChoice, setPlanChoice] = useState<BillablePlanType | "">("");
  const [months, setMonths] = useState("1");
  const [periodStart, setPeriodStart] = useState("");
  // null = the amount follows the quote.
  const [amountText, setAmountText] = useState<string | null>(null);
  const [method, setMethod] = useState<ManualPaymentMethod>("BANK_TRANSFER");
  // "" = the default day (today, unless the dialog says another one).
  const [paidAt, setPaidAt] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<RegisterPaymentErrors>({});

  const now = new Date();
  const quote = billing?.quote;

  const planType = planChoice || defaultPlanType(billing);
  const monthsNumber = parseMonths(months);
  const paymentQuote = planType ? quotePayment(quote, planType, monthsNumber) : null;
  const amount = amountText ?? (paymentQuote ? formatAmountInput(paymentQuote.expectedAmount) : "");
  const typedAmount = parseAmountInput(amount);
  const amountIsOffQuote = paymentQuote !== null && typedAmount !== undefined && amountDiffersFromQuote(typedAmount, paymentQuote);
  const planWithoutPrice = !!quote && !!planType && findQuotePrice(quote, planType)?.monthlyPriceArs == null;
  // The quote is there but no plan was suggested (a LOCKED restaurant with no last plan): the admin has to pick one
  // before anything can be sent.
  const planMissing = !!quote && quote.prices.length > 0 && !planType;

  const form: RegisterPaymentForm = {
    establishmentId,
    planType,
    months,
    periodStart,
    amount,
    method,
    paidAt: paidAt || options.defaultPaidAt || toDateInputValue(now),
    reference,
    notes,
  };

  // Where the coverage would start: the day typed, or where the quote says the restaurant's coverage ends.
  const typedStart = periodStart ? parseDateInput(periodStart) : null;
  const coverageStart = typedStart ? startOfDayInstant(typedStart, now) : quote ? new Date(quote.nextPeriodStart) : null;
  const preview = coverageStart ? coveragePreview(coverageStart, monthsNumber) : null;

  // The owner's subscription covers the restaurant. When a provider bills it and it is still in force the server
  // refuses the payment (409); a plan OrderNow assigned has the same source and is accepted: the notice says both.
  const billedByProvider = billing?.entitlement.source === "SUBSCRIPTION" && billing.entitlement.state !== "ENDING";

  const clearError = (field: keyof RegisterPaymentForm) => setErrors((current) => ({ ...current, [field]: undefined }));

  const reset = () => {
    setPlanChoice("");
    setMonths("1");
    setPeriodStart("");
    setAmountText(null);
    setMethod("BANK_TRANSFER");
    setPaidAt("");
    setReference("");
    setNotes("");
    setErrors({});
  };

  /** Shows what is wrong field by field. True when the form can be sent. */
  const validate = (): boolean => {
    const found = validateRegisterPayment(form, now);
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  return {
    now,
    form,
    errors,
    clearError,
    validate,
    reset,
    quote,
    planType,
    paymentQuote,
    typedAmount,
    amountIsOffQuote,
    planWithoutPrice,
    planMissing,
    preview,
    billedByProvider,
    setPlanChoice,
    setMonths,
    setPeriodStart,
    setAmountText,
    setMethod,
    setPaidAt,
    setReference,
    setNotes,
  };
};

export type PaymentFormState = ReturnType<typeof usePaymentForm>;
