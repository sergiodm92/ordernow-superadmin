import type { BillablePlanType, ConfirmPaymentClaimBody, ManualPaymentMethod, RegisterManualPaymentBody } from "../types/billing";
import { daysBetween, paidAtInstant, parseDateInput, startOfDayInstant, toDateInputValue } from "../utils/billingDates";
import {
  MAX_PAYMENT_AMOUNT,
  MAX_PAYMENT_MONTHS,
  MIN_PAYMENT_AMOUNT,
  MIN_PAYMENT_MONTHS,
  parseAmountInput,
} from "../utils/paymentQuote";

export const PAYMENT_REFERENCE_MAX_LENGTH = 120;
export const PAYMENT_NOTES_MAX_LENGTH = 500;

/** How far an explicit period start may be from now, before or after (the backend refuses more as a typo). */
export const MAX_PERIOD_START_DISTANCE_DAYS = 365;
/** How old the day the money arrived can be (five years). */
export const MAX_PAID_AT_AGE_DAYS = 1825;

export interface RegisterPaymentForm {
  /** null until a restaurant is picked. */
  establishmentId: number | null;
  planType: BillablePlanType | "";
  /** Text of the months field: validated, then sent as a number. */
  months: string;
  /** "YYYY-MM-DD"; "" = the server decides (right after the coverage the restaurant has). */
  periodStart: string;
  /** Text of the amount field. */
  amount: string;
  method: ManualPaymentMethod;
  /** "YYYY-MM-DD", the day the money arrived. */
  paidAt: string;
  reference: string;
  notes: string;
}

export type RegisterPaymentErrors = Partial<Record<keyof RegisterPaymentForm, string>>;

export const AMOUNT_FORMAT_MESSAGE =
  "Escribe el monto sin separador de miles y con coma o punto para los centavos (ej. 126000 o 126000,50).";

/** The months of the form as a number, or NaN when it is not a whole number. */
export const parseMonths = (text: string): number => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

/** What is wrong with the form, field by field. An empty object means it can be sent. */
export const validateRegisterPayment = (form: RegisterPaymentForm, now: Date = new Date()): RegisterPaymentErrors => {
  const errors: RegisterPaymentErrors = {};

  if (form.establishmentId === null) errors.establishmentId = "Elige el restaurante que pagó.";
  if (!form.planType) errors.planType = "Elige el plan que se paga.";

  const months = parseMonths(form.months);
  if (!Number.isInteger(months) || months < MIN_PAYMENT_MONTHS || months > MAX_PAYMENT_MONTHS) {
    errors.months = `Los meses son un número entero de ${MIN_PAYMENT_MONTHS} a ${MAX_PAYMENT_MONTHS}.`;
  }

  if (form.amount.trim() === "") {
    errors.amount = "Escribe el monto que recibiste.";
  } else {
    const amount = parseAmountInput(form.amount);
    if (amount === undefined) errors.amount = AMOUNT_FORMAT_MESSAGE;
    else if (amount < MIN_PAYMENT_AMOUNT) errors.amount = "El monto tiene que ser de $ 0,01 o más.";
    else if (amount > MAX_PAYMENT_AMOUNT) errors.amount = "El monto es demasiado grande.";
  }

  const paidDay = parseDateInput(form.paidAt);
  if (!paidDay) {
    errors.paidAt = "Elige el día en que llegó el dinero.";
  } else if (toDateInputValue(paidDay) > toDateInputValue(now)) {
    errors.paidAt = "El dinero no puede haber llegado en el futuro.";
  } else if (daysBetween(paidAtInstant(paidDay, now), now) > MAX_PAID_AT_AGE_DAYS) {
    errors.paidAt = "El pago no puede ser de hace más de cinco años.";
  }

  if (form.periodStart.trim() !== "") {
    const start = parseDateInput(form.periodStart);
    if (!start) errors.periodStart = "El inicio del período no es una fecha válida.";
    else if (Math.abs(daysBetween(now, startOfDayInstant(start, now))) > MAX_PERIOD_START_DISTANCE_DAYS) {
      errors.periodStart = "El inicio tiene que estar a menos de un año de hoy, antes o después. Revisa que no sea un error de año.";
    }
  }

  if (form.reference.length > PAYMENT_REFERENCE_MAX_LENGTH) {
    errors.reference = `La referencia admite hasta ${PAYMENT_REFERENCE_MAX_LENGTH} caracteres.`;
  }
  if (form.notes.length > PAYMENT_NOTES_MAX_LENGTH) {
    errors.notes = `Las notas admiten hasta ${PAYMENT_NOTES_MAX_LENGTH} caracteres.`;
  }

  return errors;
};

/**
 * The body of POST /subscriptions/admin/payments. Only the fields the DTO declares (the backend answers
 * 400 to any other), and an optional one only when it has a value. Call it with a form that validated.
 */
export const toRegisterPaymentBody = (form: RegisterPaymentForm, now: Date = new Date()): RegisterManualPaymentBody => {
  const paidDay = parseDateInput(form.paidAt) as Date;
  const body: RegisterManualPaymentBody = {
    establishmentId: form.establishmentId as number,
    planType: form.planType as BillablePlanType,
    months: parseMonths(form.months),
    amount: parseAmountInput(form.amount) as number,
    currency: "ARS",
    method: form.method,
    paidAt: paidAtInstant(paidDay, now).toISOString(),
  };

  const start = form.periodStart.trim() === "" ? null : parseDateInput(form.periodStart);
  if (start) body.periodStart = startOfDayInstant(start, now).toISOString();
  if (form.reference.trim()) body.reference = form.reference.trim();
  if (form.notes.trim()) body.notes = form.notes.trim();
  return body;
};

/**
 * The body of POST /subscriptions/admin/payment-claims/{claimId}/confirm: the same as a registration but WITHOUT
 * `establishmentId` (the backend answers 400 to it there: the restaurant is the one that sent the receipt).
 */
export const toConfirmPaymentClaimBody = (form: RegisterPaymentForm, now: Date = new Date()): ConfirmPaymentClaimBody => {
  // `establishmentId` is dropped on purpose (forbidNonWhitelisted).
  const { establishmentId: _fromTheClaim, ...body } = toRegisterPaymentBody(form, now);
  return body;
};
